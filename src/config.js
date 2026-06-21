module.exports = {
  port: process.env.PORT || 3000,

  dataFile: 'data/queries.csv',
  maxSuggestions: 10,

  cache: {
    ttlSeconds: 30,
    virtualNodesPerNode: 120,
    nodes: [
      { id: 'cache-node-1', host: '127.0.0.1', port: 6379, db: 0 },
      { id: 'cache-node-2', host: '127.0.0.1', port: 6379, db: 1 },
      { id: 'cache-node-3', host: '127.0.0.1', port: 6379, db: 2 },
    ],
  },

  batch: {
    size: 25,
    flushIntervalMs: 1500,
    initialCount: 1,
  },

  trending: {
    size: 10,
    historyWeight: 0.5,
    recencyWeight: 0.5,
    decayFactor: 0.85,
    decayIntervalMs: 8000,
  },

  metrics: {
    latencySampleSize: 5000,
  },
};
