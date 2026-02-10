/**
 * Weighted Least Connections Load Balancing Algorithm
 * Selects the server with the lowest effective connections (connections / weight)
 * Higher weight = can handle more connections
 * Filters out busy servers first
 */
import axios from 'axios';

// Server weights: higher weight = more capacity
const serverWeights = {
  'server-1': 3,
  'server-2': 2,
  'server-3': 2,
  'server-4': 1
};

export async function weightedLeastConnections(servers) {
  if (servers.length === 0) return null;
  
  // Check status of all servers in parallel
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

  // Filter to only available (not busy) servers
  const availableServers = statusChecks
    .filter(result => result.status === 'fulfilled' && result.value.available && !result.value.status.busy)
    .map(result => result.value.server);

  // If no servers are available, fall back to all servers
  const serversToChooseFrom = availableServers.length > 0 ? availableServers : servers;
  
  // Calculate effective connections for each server and find the one with lowest
  let selectedServer = serversToChooseFrom[0];
  let minEffectiveConnections = (serversToChooseFrom[0].activeConnections / (serverWeights[serversToChooseFrom[0].id] || 1));
  
  for (const server of serversToChooseFrom) {
    const weight = serverWeights[server.id] || 1;
    const effectiveConnections = server.activeConnections / weight;
    
    if (effectiveConnections < minEffectiveConnections) {
      minEffectiveConnections = effectiveConnections;
      selectedServer = server;
    }
  }
  
  // Return the original server object (not a copy) so activeConnections can be updated
  return selectedServer;
}

export function getWeights() {
  return { ...serverWeights };
}
