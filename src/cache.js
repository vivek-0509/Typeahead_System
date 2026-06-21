const { createClient } = require('redis');
const { ConsistentHashRing } = require('./consistentHashing');

class DistributedCache {
  constructor({ nodes, virtualNodesPerNode, ttlSeconds }) {
    this.ttlSeconds = ttlSeconds;
    this.nodeIds = nodes.map((node) => node.id);
    this.ring = new ConsistentHashRing(this.nodeIds, virtualNodesPerNode);
    this.clients = new Map();
    for (const node of nodes) {
      const client = createClient({
        socket: { host: node.host, port: node.port },
        database: node.db,
      });
      client.on('error', (error) => console.error(`Redis error on ${node.id}: ${error.message}`));
      this.clients.set(node.id, client);
    }
  }

  async connect() {
    await Promise.all(Array.from(this.clients.values()).map((client) => client.connect()));
  }

  async quit() {
    await Promise.all(Array.from(this.clients.values()).map((client) => client.quit()));
  }

  ownerOf(key) {
    return this.ring.getNode(key);
  }

  async get(key) {
    const node = this.ownerOf(key);
    const raw = await this.clients.get(node).get(key);
    if (raw === null) return { node, hit: false, value: null };
    return { node, hit: true, value: JSON.parse(raw) };
  }

  async set(key, value) {
    const node = this.ownerOf(key);
    await this.clients.get(node).set(key, JSON.stringify(value), { EX: this.ttlSeconds });
    return node;
  }

  async invalidate(key) {
    const node = this.ownerOf(key);
    return this.clients.get(node).del(key);
  }

  async inspect(key) {
    const node = this.ownerOf(key);
    const exists = await this.clients.get(node).exists(key);
    return { node, hit: exists === 1 };
  }

  async stats() {
    const perNode = {};
    let entries = 0;
    for (const [id, client] of this.clients) {
      const size = await client.dbSize();
      perNode[id] = size;
      entries += size;
    }
    return { nodes: this.nodeIds.length, perNode, entries };
  }
}

module.exports = DistributedCache;
