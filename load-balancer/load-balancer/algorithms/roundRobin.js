/**
 * Round Robin Load Balancing Algorithm
 * Cycles through servers in order, distributing requests evenly
 */
let currentIndex = 0;

export function roundRobin(servers) {
  if (servers.length === 0) return null;
  const server = servers[currentIndex % servers.length];
  currentIndex = (currentIndex + 1) % servers.length;
  return server;
}

export function reset() {
  currentIndex = 0;
}

