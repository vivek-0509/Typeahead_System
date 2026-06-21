const crypto = require('crypto');

function hashKey(key) {
  return crypto.createHash('md5').update(key).digest().readUInt32BE(0);
}

class ConsistentHashRing {
  constructor(nodes, virtualNodesPerNode) {
    this.virtualNodesPerNode = virtualNodesPerNode;
    this.ring = [];
    for (const node of nodes) {
      for (let i = 0; i < virtualNodesPerNode; i++) {
        this.ring.push({ point: hashKey(`${node}#${i}`), node });
      }
    }
    this.ring.sort((a, b) => a.point - b.point);
  }

  getNode(key) {
    if (this.ring.length === 0) return null;

    const point = hashKey(key);
    if (point > this.ring[this.ring.length - 1].point) return this.ring[0].node;

    let lo = 0;
    let hi = this.ring.length - 1;
    let answer = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (this.ring[mid].point >= point) {
        answer = mid;
        hi = mid - 1;
      } else {
        lo = mid + 1;
      }
    }
    return this.ring[answer].node;
  }
}

module.exports = { ConsistentHashRing, hashKey };
