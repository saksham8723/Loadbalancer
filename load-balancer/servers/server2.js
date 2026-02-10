import express from 'express';

const app = express();
const PORT = 3002;
const SERVER_ID = 'server-2';
const PROCESSING_TIME_MS = 500; // Fixed processing time
const CAPACITY = 2; // Can handle 2 concurrent requests (based on weight)

let activeRequests = 0;

app.get('/', async (req, res) => {
  // Check if server is at capacity
  if (activeRequests >= CAPACITY) {
    return res.status(503).json({
      serverId: SERVER_ID,
      port: PORT,
      error: 'Server is busy',
      busy: true,
      activeRequests,
      capacity: CAPACITY
    });
  }

  // Increment active requests
  activeRequests++;
  const requestStartTime = Date.now();

  try {
    // Simulate fixed processing time
    await new Promise(resolve => setTimeout(resolve, PROCESSING_TIME_MS));

    const processingTime = Date.now() - requestStartTime;
    
    res.json({
      serverId: SERVER_ID,
      port: PORT,
      timestamp: new Date().toISOString(),
      processingTimeMs: processingTime,
      activeRequests: activeRequests - 1, // Before decrement
      capacity: CAPACITY
    });
  } catch (err) {
    res.status(500).json({
      serverId: SERVER_ID,
      port: PORT,
      error: err.message
    });
  } finally {
    // Decrement active requests
    activeRequests = Math.max(0, activeRequests - 1);
  }
});

// Status endpoint to check if server is busy
app.get('/status', (req, res) => {
  const isBusy = activeRequests >= CAPACITY;
  res.json({
    serverId: SERVER_ID,
    port: PORT,
    busy: isBusy,
    activeRequests,
    capacity: CAPACITY,
    available: CAPACITY - activeRequests
  });
});

app.listen(PORT, () => {
  console.log(`${SERVER_ID} listening on ${PORT} (Capacity: ${CAPACITY}, Processing Time: ${PROCESSING_TIME_MS}ms)`);
});
