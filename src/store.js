const Trie = require('./trie');

class Store {
  constructor() {
    this.trie = new Trie();
    this.counts = new Map();
    this.readCount = 0;
    this.writeCount = 0;
  }

  load(query, count) {
    if (!this.counts.has(query)) this.trie.insert(query);
    this.counts.set(query, count);
  }

  getMatches(prefix) {
    this.readCount += 1;
    const words = this.trie.wordsWithPrefix(prefix);
    const matches = new Array(words.length);
    for (let i = 0; i < words.length; i++) {
      matches[i] = { query: words[i], count: this.counts.get(words[i]) };
    }
    return matches;
  }

  getCount(query) {
    return this.counts.get(query) || 0;
  }

  applyBatch(aggregated, initialCount) {
    for (const [query, increment] of aggregated) {
      if (this.counts.has(query)) {
        this.counts.set(query, this.counts.get(query) + increment);
      } else {
        this.trie.insert(query);
        this.counts.set(query, initialCount + increment - 1);
      }
      this.writeCount += 1;
    }
  }

  topByCount(n) {
    const all = Array.from(this.counts.entries());
    all.sort((a, b) => b[1] - a[1]);
    const limit = Math.min(n, all.length);
    const out = new Array(limit);
    for (let i = 0; i < limit; i++) {
      out[i] = { query: all[i][0], count: all[i][1] };
    }
    return out;
  }

  size() {
    return this.counts.size;
  }
}

module.exports = Store;
