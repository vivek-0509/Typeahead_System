class Trending {
  constructor({ store, size, historyWeight, recencyWeight, decayFactor, decayIntervalMs }) {
    this.store = store;
    this.size = size;
    this.historyWeight = historyWeight;
    this.recencyWeight = recencyWeight;
    this.decayFactor = decayFactor;
    this.decayIntervalMs = decayIntervalMs;
    this.recent = new Map();
    this.timer = null;
  }

  start() {
    this.timer = setInterval(() => this.decay(), this.decayIntervalMs);
    if (this.timer.unref) this.timer.unref();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
  }

  record(aggregated) {
    for (const [query, increment] of aggregated) {
      this.recent.set(query, (this.recent.get(query) || 0) + increment);
    }
  }

  decay() {
    for (const [query, score] of this.recent) {
      const next = score * this.decayFactor;
      if (next < 0.1) this.recent.delete(query);
      else this.recent.set(query, next);
    }
  }

  basic(n) {
    return this.store.topByCount(n || this.size);
  }

  recencyAware(n) {
    const limit = n || this.size;
    const candidates = new Set();
    for (const query of this.recent.keys()) candidates.add(query);
    for (const item of this.store.topByCount(limit * 5)) candidates.add(item.query);

    let maxHistory = 1;
    let maxRecent = 1;
    for (const query of candidates) {
      maxHistory = Math.max(maxHistory, this.store.getCount(query));
      maxRecent = Math.max(maxRecent, this.recent.get(query) || 0);
    }

    const scored = [];
    for (const query of candidates) {
      const count = this.store.getCount(query);
      const recentScore = this.recent.get(query) || 0;
      const score = this.historyWeight * (count / maxHistory) + this.recencyWeight * (recentScore / maxRecent);
      scored.push({
        query,
        count,
        recentScore: Number(recentScore.toFixed(2)),
        score: Number(score.toFixed(4)),
      });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit);
  }

  rankSuggestions(items) {
    let maxHistory = 1;
    let maxRecent = 1;
    for (const item of items) {
      maxHistory = Math.max(maxHistory, item.count);
      maxRecent = Math.max(maxRecent, this.recent.get(item.query) || 0);
    }
    return items
      .map((item) => {
        const recentScore = this.recent.get(item.query) || 0;
        const score = this.historyWeight * (item.count / maxHistory) + this.recencyWeight * (recentScore / maxRecent);
        return { query: item.query, count: item.count, score: Number(score.toFixed(4)) };
      })
      .sort((a, b) => b.score - a.score);
  }
}

module.exports = Trending;
