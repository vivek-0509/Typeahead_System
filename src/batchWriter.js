class BatchWriter {
  constructor({ store, cache, trending, metrics, size, flushIntervalMs, initialCount }) {
    this.store = store;
    this.cache = cache;
    this.trending = trending;
    this.metrics = metrics;
    this.size = size;
    this.flushIntervalMs = flushIntervalMs;
    this.initialCount = initialCount;
    this.buffer = new Map();
    this.pendingCount = 0;
    this.totalSubmissions = 0;
    this.timer = null;
  }

  start() {
    this.timer = setInterval(() => this.flush(), this.flushIntervalMs);
    if (this.timer.unref) this.timer.unref();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.flush();
  }

  submit(query) {
    this.buffer.set(query, (this.buffer.get(query) || 0) + 1);
    this.pendingCount += 1;
    this.totalSubmissions += 1;
    if (this.pendingCount >= this.size) this.flush();
  }

  flush() {
    if (this.buffer.size === 0) return;

    const aggregated = this.buffer;
    this.buffer = new Map();
    this.pendingCount = 0;

    this.store.applyBatch(aggregated, this.initialCount);
    this.trending.record(aggregated);
    this.invalidate(aggregated).catch((error) => console.error(`Cache invalidation failed: ${error.message}`));
    this.metrics.recordFlush();
  }

  async invalidate(aggregated) {
    const tasks = [];
    for (const query of aggregated.keys()) {
      for (let i = 1; i <= query.length; i++) {
        const prefix = query.slice(0, i);
        tasks.push(this.cache.invalidate(`basic:${prefix}`));
        tasks.push(this.cache.invalidate(`recency:${prefix}`));
      }
    }
    await Promise.all(tasks);
  }

  pending() {
    return this.pendingCount;
  }
}

module.exports = BatchWriter;
