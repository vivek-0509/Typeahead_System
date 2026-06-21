const express = require('express');
const path = require('path');

const config = require('./config');
const Store = require('./store');
const DistributedCache = require('./cache');
const Metrics = require('./metrics');
const Trending = require('./trending');
const BatchWriter = require('./batchWriter');
const loadDataset = require('./loadData');

const store = new Store();
const cache = new DistributedCache(config.cache);
const metrics = new Metrics(config.metrics);
const trending = new Trending({ store, ...config.trending });
const batchWriter = new BatchWriter({ store, cache, trending, metrics, ...config.batch });

function normalize(value) {
  return (value || '').toString().trim().toLowerCase();
}

function rankingMode(value) {
  return value === 'recency' ? 'recency' : 'basic';
}

function asyncRoute(handler) {
  return (req, res) => handler(req, res).catch((error) => {
    res.status(500).json({ message: 'Internal error', error: error.message });
  });
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/suggest', asyncRoute(async (req, res) => {
  const prefix = normalize(req.query.q);
  const mode = rankingMode(req.query.mode);

  if (prefix === '') {
    return res.json({ prefix, mode, source: 'empty', suggestions: [] });
  }

  const start = process.hrtime.bigint();
  const key = `${mode}:${prefix}`;
  const cached = await cache.get(key);

  let suggestions;
  let source;
  if (cached.hit) {
    suggestions = cached.value;
    source = 'cache';
  } else {
    const matches = store.getMatches(prefix);
    const ranked = mode === 'recency'
      ? trending.rankSuggestions(matches)
      : matches.sort((a, b) => b.count - a.count);
    suggestions = ranked.slice(0, config.maxSuggestions);
    await cache.set(key, suggestions);
    source = 'store';
  }

  const latency = Number(process.hrtime.bigint() - start) / 1e6;
  metrics.recordSuggest(latency, cached.hit);

  res.json({ prefix, mode, source, node: cached.node, suggestions });
}));

app.post('/search', (req, res) => {
  const query = normalize(req.body && req.body.query);
  if (query === '') {
    return res.status(400).json({ message: 'query is required' });
  }
  batchWriter.submit(query);
  res.json({ message: 'Searched' });
});

app.get('/trending', (req, res) => {
  const mode = rankingMode(req.query.mode);
  const n = parseInt(req.query.n, 10) || config.trending.size;
  const list = mode === 'recency' ? trending.recencyAware(n) : trending.basic(n);
  res.json({ mode, trending: list });
});

app.get('/cache/debug', asyncRoute(async (req, res) => {
  const prefix = normalize(req.query.prefix);
  const mode = rankingMode(req.query.mode);
  const key = `${mode}:${prefix}`;
  const { node, hit } = await cache.inspect(key);
  res.json({ prefix, mode, key, node, hit });
}));

app.get('/stats', asyncRoute(async (req, res) => {
  const writeReduction = store.writeCount > 0
    ? Number((batchWriter.totalSubmissions / store.writeCount).toFixed(2))
    : 0;

  res.json({
    suggest: {
      requests: metrics.suggestRequests,
      cacheHits: metrics.cacheHits,
      cacheMisses: metrics.cacheMisses,
      hitRate: metrics.hitRate(),
      latencyMs: {
        average: metrics.average(),
        p50: metrics.percentile(50),
        p95: metrics.percentile(95),
        p99: metrics.percentile(99),
      },
    },
    store: {
      queries: store.size(),
      reads: store.readCount,
      writes: store.writeCount,
    },
    batch: {
      submissions: batchWriter.totalSubmissions,
      pending: batchWriter.pending(),
      flushes: metrics.flushes,
      writeReduction,
    },
    cache: await cache.stats(),
  });
}));

async function start() {
  const loaded = loadDataset(store);

  try {
    await cache.connect();
  } catch (error) {
    console.error('Could not connect to Redis.');
    console.error('Start Redis first, for example: redis-server (or: brew services start redis)');
    process.exit(1);
  }

  trending.start();
  batchWriter.start();

  const server = app.listen(config.port, () => {
    console.log(`Loaded ${loaded} queries into the store`);
    console.log(`Cache ring ready with ${cache.nodeIds.length} Redis nodes`);
    console.log(`Server listening on http://localhost:${config.port}`);
  });

  const shutdown = () => {
    batchWriter.stop();
    trending.stop();
    server.close(async () => {
      await cache.quit();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();
