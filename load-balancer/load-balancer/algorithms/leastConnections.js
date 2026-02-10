/**
 * Least Connections Load Balancing Algorithm
 * Selects the server with the fewest active connections
 * Filters out busy servers first and updates connection counts from server status
 */
import axios from 'axios';

export async function leastConnections(servers) {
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

  // Select server with fewest active connections
  return serversToChooseFrom.reduce((min, server) => {
    return server.activeConnections < min.activeConnections ? server : min;
  }, serversToChooseFrom[0]);
}
