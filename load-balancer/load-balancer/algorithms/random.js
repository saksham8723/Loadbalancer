/**
 * Random Load Balancing Algorithm
 * Selects a random server from the available pool
 * Filters out busy servers first
 */
import axios from 'axios';

export async function random(servers) {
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

  // Select a random server from available servers
  const randomIndex = Math.floor(Math.random() * serversToChooseFrom.length);
  return serversToChooseFrom[randomIndex];
}
