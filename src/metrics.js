class Metrics {
  constructor({ latencySampleSize }) {
    this.suggestRequests = 0;
    this.cacheHits = 0;
    this.cacheMisses = 0;
    this.flushes = 0;

    this.size = latencySampleSize;
    this.latencies = new Float64Array(latencySampleSize);
    this.cursor = 0;
    this.filled = 0;
  }

  recordSuggest(latencyMs, hit) {
    this.suggestRequests += 1;
    if (hit) this.cacheHits += 1;
    else this.cacheMisses += 1;

    this.latencies[this.cursor] = latencyMs;
    this.cursor = (this.cursor + 1) % this.size;
    if (this.filled < this.size) this.filled += 1;
  }

  recordFlush() {
    this.flushes += 1;
  }

  percentile(p) {
    if (this.filled === 0) return 0;
    const sample = Array.from(this.latencies.subarray(0, this.filled));
    sample.sort((a, b) => a - b);
    const index = Math.min(sample.length - 1, Math.floor((p / 100) * sample.length));
    return Number(sample[index].toFixed(3));
  }

  average() {
    if (this.filled === 0) return 0;
    let sum = 0;
    for (let i = 0; i < this.filled; i++) sum += this.latencies[i];
    return Number((sum / this.filled).toFixed(3));
  }

  hitRate() {
    const total = this.cacheHits + this.cacheMisses;
    if (total === 0) return 0;
    return Number((this.cacheHits / total).toFixed(4));
  }
}

module.exports = Metrics;
