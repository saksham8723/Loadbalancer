import express from 'express';
import axios from 'axios';
import cors from 'cors';
import { roundRobin } from './algorithms/roundRobin.js';
import { random } from './algorithms/random.js';
import { leastConnections } from './algorithms/leastConnections.js';
import { weightedLeastConnections } from './algorithms/weightedLeastConnections.js';

const app = express();
app.use(cors());
app.use(express.json());

const servers = [
  { id: 'server-1', url: 'http://localhost:3001', activeConnections: 0 },
  { id: 'server-2', url: 'http://localhost:3002', activeConnections: 0 },
  { id: 'server-3', url: 'http://localhost:3003', activeConnections: 0 },
  { id: 'server-4', url: 'http://localhost:3004', activeConnections: 0 }
];

const algorithms = ['round-robin', 'random', 'least-connections', 'weighted-least-connections'];
let currentAlgorithm = 'round-robin';

// Helper function to check server status and filter busy servers
async function getAvailableServers() {
  const statusChecks = await Promise.allSettled(
    servers.map(server => 
      axios.get(`${server.url}/status`, { timeout: 1000 })
        .then(res => {
          // Update server's active connections from status
          server.activeConnections = res.data.activeRequests || 0;
          return { server, status: res.data, available: true };
        })
        .catch(() => ({ server, status: null, available: false }))
    )
  );

  return statusChecks
    .filter(result => result.status === 'fulfilled' && result.value.available && !result.value.status.busy)
    .map(result => result.value.server);
}

async function pickServer() {
  // All algorithms now check busy status
  switch (currentAlgorithm) {
    case 'least-connections':
      return await leastConnections(servers);
    case 'weighted-least-connections':
      return await weightedLeastConnections(servers);
    case 'random':
      return await random(servers);
    case 'round-robin':
      // Round robin also checks busy status
      const availableServers = await getAvailableServers();
      const serversToUse = availableServers.length > 0 ? availableServers : servers;
      return roundRobin(serversToUse);
    default:
      return roundRobin(servers);
  }
}

// Queue & processing
let queue = []; 
let nextJobId = 1;
let processing = false;
let paused = false;
const processedLogs = []; 
let nextSeq = 1;

async function processOne(job) {
  // Capture current algorithm at processing time (not queue time)
  const algorithmAtProcessing = currentAlgorithm;
  const selected = await pickServer();
  
  if (!selected) {
    processedLogs.push({
      seq: nextSeq++,
      algorithm: algorithmAtProcessing,
      targetServer: 'none',
      targetUrl: 'none',
      latencyMs: 0,
      serverResponse: { error: 'No available servers' },
      timestamp: Date.now()
    });
    return;
  }

  const start = Date.now();
  selected.activeConnections += 1;
  
  try {
    const response = await axios.get(`${selected.url}/`, { timeout: 10000 });
    const latencyMs = Date.now() - start;
    
    // Update server's active connections from response if available
    if (response.data.activeRequests !== undefined) {
      selected.activeConnections = response.data.activeRequests;
    }
    
    processedLogs.push({
      seq: nextSeq++,
      algorithm: algorithmAtProcessing,
      targetServer: selected.id,
      targetUrl: selected.url,
      latencyMs,
      serverResponse: response.data,
      timestamp: Date.now()
    });
    if (processedLogs.length > 500) processedLogs.splice(0, processedLogs.length - 500);
  } catch (err) {
    // If server is busy (503), don't increment connection count
    if (err.response?.status === 503) {
      selected.activeConnections = Math.max(0, selected.activeConnections - 1);
    }
    
    processedLogs.push({
      seq: nextSeq++,
      algorithm: algorithmAtProcessing,
      targetServer: selected.id,
      targetUrl: selected.url,
      latencyMs: 0,
      serverResponse: { error: err.response?.data?.error || err.message },
      timestamp: Date.now()
    });
    if (processedLogs.length > 500) processedLogs.splice(0, processedLogs.length - 500);
  } finally {
    // Only decrement if we successfully sent the request
    // (busy servers already decremented in catch)
    if (!selected.activeConnections || selected.activeConnections > 0) {
      // Connection tracking is now handled by server status
    }
  }
}

// Distribute multiple requests across servers based on algorithm and capacity
async function distributeRequestsBatch(jobs) {
  if (jobs.length === 0) return;
  
  // Get current status of all servers
  const statusChecks = await Promise.allSettled(
    servers.map(server => 
      axios.get(`${server.url}/status`, { timeout: 1000 })
        .then(res => {
          server.activeConnections = res.data.activeRequests || 0;
          server.capacity = res.data.capacity || 1;
          server.available = res.data.available || 0;
          server.busy = res.data.busy || false;
          return { server, status: res.data };
        })
        .catch(() => {
          server.busy = true;
          server.available = 0;
          return { server, status: null };
        })
    )
  );

  const availableServers = statusChecks
    .filter(result => result.status === 'fulfilled' && !result.value.server.busy)
    .map(result => result.value.server);

  if (availableServers.length === 0) {
    // No servers available, process sequentially
    for (const job of jobs) {
      await processOne(job);
    }
    return;
  }

  // Distribute requests based on algorithm
  const assignments = [];
  
  if (currentAlgorithm === 'weighted-least-connections' || currentAlgorithm === 'least-connections') {
    // Smart distribution: assign requests to servers based on available capacity
    const serverWeights = { 'server-1': 3, 'server-2': 2, 'server-3': 2, 'server-4': 1 };
    
    // Track how many requests we've assigned to each server in this batch
    const batchAssignments = {};
    availableServers.forEach(s => { batchAssignments[s.id] = 0; });
    
    for (const job of jobs) {
      // Filter to servers with available capacity (both from status and batch assignments)
      const serversWithCapacity = availableServers.filter(s => {
        const totalAssigned = (s.activeConnections || 0) + (batchAssignments[s.id] || 0);
        return totalAssigned < s.capacity;
      });
      
      if (serversWithCapacity.length === 0) {
        // No capacity available, will be handled by processOne
        assignments.push({ job, server: null });
        continue;
      }
      
      let selected = null;
      
      if (currentAlgorithm === 'weighted-least-connections') {
        // Find server with lowest effective connections (considering batch assignments)
        selected = serversWithCapacity.reduce((min, server) => {
          const weight = serverWeights[server.id] || 1;
          const minWeight = serverWeights[min.id] || 1;
          // Include batch assignments in effective connections calculation
          const minTotal = (min.activeConnections || 0) + (batchAssignments[min.id] || 0);
          const serverTotal = (server.activeConnections || 0) + (batchAssignments[server.id] || 0);
          const minEffective = minTotal / minWeight;
          const serverEffective = serverTotal / weight;
          return serverEffective < minEffective ? server : min;
        });
      } else {
        // Least connections: find server with fewest total connections (including batch)
        selected = serversWithCapacity.reduce((min, server) => {
          const minTotal = (min.activeConnections || 0) + (batchAssignments[min.id] || 0);
          const serverTotal = (server.activeConnections || 0) + (batchAssignments[server.id] || 0);
          return serverTotal < minTotal ? server : min;
        });
      }
      
      if (selected) {
        assignments.push({ job, server: selected });
        batchAssignments[selected.id] = (batchAssignments[selected.id] || 0) + 1;
        // Update available count for next iteration
        selected.available = Math.max(0, selected.capacity - (selected.activeConnections || 0) - batchAssignments[selected.id]);
      } else {
        assignments.push({ job, server: null });
      }
    }
  } else {
    // Round robin or random: distribute evenly, respecting capacity
    let serverIndex = 0;
    const batchAssignments = {};
    availableServers.forEach(s => { batchAssignments[s.id] = 0; });
    
    for (const job of jobs) {
      // Filter to servers with available capacity (including batch assignments)
      const available = availableServers.filter(s => {
        const totalAssigned = (s.activeConnections || 0) + (batchAssignments[s.id] || 0);
        return totalAssigned < s.capacity;
      });
      
      if (available.length === 0) {
        assignments.push({ job, server: null });
        continue;
      }
      
      let selected = null;
      
      if (currentAlgorithm === 'round-robin') {
        selected = available[serverIndex % available.length];
        serverIndex++;
      } else {
        // Random: select randomly from available servers
        selected = available[Math.floor(Math.random() * available.length)];
      }
      
      if (selected) {
        assignments.push({ job, server: selected });
        batchAssignments[selected.id] = (batchAssignments[selected.id] || 0) + 1;
        selected.available = Math.max(0, selected.capacity - (selected.activeConnections || 0) - batchAssignments[selected.id]);
      } else {
        assignments.push({ job, server: null });
      }
    }
  }

  // Process all assignments in parallel
  await Promise.all(
    assignments.map(({ job, server }) => {
      if (server) {
        return processOneWithServer(job, server);
      } else {
        return processOne(job);
      }
    })
  );
}

// Process a single job with a pre-selected server (for batch processing)
async function processOneWithServer(job, selectedServer) {
  const algorithmAtProcessing = currentAlgorithm;
  const start = Date.now();
  
  try {
    const response = await axios.get(`${selectedServer.url}/`, { timeout: 10000 });
    const latencyMs = Date.now() - start;
    
    // Update server's active connections from response
    if (response.data.activeRequests !== undefined) {
      selectedServer.activeConnections = response.data.activeRequests;
    }
    
    processedLogs.push({
      seq: nextSeq++,
      algorithm: algorithmAtProcessing,
      targetServer: selectedServer.id,
      targetUrl: selectedServer.url,
      latencyMs,
      serverResponse: response.data,
      timestamp: Date.now()
    });
    if (processedLogs.length > 500) processedLogs.splice(0, processedLogs.length - 500);
  } catch (err) {
    if (err.response?.status === 503) {
      // Server became busy, update status
      selectedServer.activeConnections = Math.max(0, selectedServer.activeConnections - 1);
    }
    
    processedLogs.push({
      seq: nextSeq++,
      algorithm: algorithmAtProcessing,
      targetServer: selectedServer.id,
      targetUrl: selectedServer.url,
      latencyMs: 0,
      serverResponse: { error: err.response?.data?.error || err.message },
      timestamp: Date.now()
    });
    if (processedLogs.length > 500) processedLogs.splice(0, processedLogs.length - 500);
  }
}

async function processQueue() {
  if (processing) return;
  processing = true;
  try {
    while (queue.length > 0 && !paused) {
      // Process in batches to enable parallel distribution
      const batchSize = Math.min(queue.length, 20); // Process up to 20 at a time
      const batch = [];
      for (let i = 0; i < batchSize; i++) {
        if (queue.length > 0) {
          batch.push(queue.shift());
        }
      }
      
      if (batch.length > 0) {
        await distributeRequestsBatch(batch);
      }
    }
  } finally {
    processing = false;
  }
}

// Config endpoints
app.get('/config', (req, res) => {
  const algo = String(req.query.algorithm || '').toLowerCase();
  if (algorithms.includes(algo)) {
    currentAlgorithm = algo;
    console.log(`Algorithm changed to: ${currentAlgorithm}`);
    return res.json({ ok: true, algorithm: currentAlgorithm });
  }
  res.status(400).json({ ok: false, message: 'Invalid algorithm', allowed: algorithms });
});

app.get('/servers', (req, res) => {
  res.json({ servers, algorithm: currentAlgorithm });
});


app.get('/request', async (req, res) => {
  const selected = await pickServer();
  
  if (!selected) {
    return res.status(503).json({
      balancerAlgorithm: currentAlgorithm,
      targetServer: 'none',
      targetUrl: 'none',
      error: 'No available servers'
    });
  }

  const start = Date.now();
  selected.activeConnections += 1;
  
  try {
    const response = await axios.get(`${selected.url}/`, { timeout: 10000 });
    const latencyMs = Date.now() - start;
    
    // Update server's active connections from response if available
    if (response.data.activeRequests !== undefined) {
      selected.activeConnections = response.data.activeRequests;
    }
    
    res.json({
      balancerAlgorithm: currentAlgorithm,
      targetServer: selected.id,
      targetUrl: selected.url,
      latencyMs,
      serverResponse: response.data
    });
  } catch (err) {
    // If server is busy (503), don't increment connection count
    if (err.response?.status === 503) {
      selected.activeConnections = Math.max(0, selected.activeConnections - 1);
    }
    
    res.status(err.response?.status || 502).json({
      balancerAlgorithm: currentAlgorithm,
      targetServer: selected.id,
      targetUrl: selected.url,
      error: err.response?.data?.error || err.message
    });
  }
});

// Queue API Endpointß
app.post('/queue/enqueue', (req, res) => {
  const count = Number(req.query.count || req.body?.count || 1);
  const delay = String(req.query.delay ?? req.body?.delay ?? 'false') === 'true';
  const num = Number.isFinite(count) && count > 0 ? Math.min(count, 1000) : 1;
  const ids = [];
  for (let i = 0; i < num; i++) {
    const id = nextJobId++;
    queue.push({ id, delay });
    ids.push(id);
  }
  processQueue();
  res.json({ ok: true, enqueued: ids.length, ids, queueLength: queue.length });
});

app.get('/queue/status', (req, res) => {
  res.json({ queueLength: queue.length, paused, processing });
});

app.post('/queue/pause', (req, res) => {
  paused = true;
  res.json({ ok: true, paused });
});

app.post('/queue/resume', (req, res) => {
  paused = false;
  processQueue();
  res.json({ ok: true, paused });
});

app.get('/processed', (req, res) => {
  const since = Number(req.query.since || 0);
  const items = since > 0 ? processedLogs.filter(x => x.seq > since) : processedLogs;
  res.json({ items, latestSeq: nextSeq - 1 });
});

const PORT = 4000;
app.listen(PORT, () => {
  console.log(`Load balancer listening on ${PORT}`);
});
