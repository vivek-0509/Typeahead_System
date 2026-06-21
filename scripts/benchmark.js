const PORT = process.env.PORT || 3000;
const BASE = `http://localhost:${PORT}`;

const seedWords = ['iphone', 'samsung', 'laptop', 'wireless', 'gaming', 'best', 'cheap', 'python', 'java', 'shoes', 'monitor', 'keyboard', 'mouse', 'watch', 'camera', 'charger', 'speaker', 'tablet', 'router', 'budget'];

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function skewedPick(list) {
  const index = Math.floor(Math.pow(Math.random(), 3) * list.length);
  return list[index];
}

function prefixFor(word) {
  const length = 1 + Math.floor(Math.random() * Math.min(word.length, 4));
  return word.slice(0, length);
}

async function post(query) {
  await fetch(`${BASE}/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
}

async function suggest(prefix) {
  const start = process.hrtime.bigint();
  const response = await fetch(`${BASE}/suggest?q=${encodeURIComponent(prefix)}`);
  await response.json();
  return Number(process.hrtime.bigint() - start) / 1e6;
}

async function runPool(count, worker) {
  const concurrency = 20;
  let next = 0;
  const results = [];
  async function lane() {
    while (next < count) {
      const index = next++;
      results.push(await worker(index));
    }
  }
  await Promise.all(Array.from({ length: concurrency }, lane));
  return results;
}

function percentile(values, p) {
  const sorted = values.slice().sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[index].toFixed(3);
}

async function main() {
  console.log(`Benchmarking ${BASE}`);

  await runPool(6000, () => post(skewedPick(seedWords)));
  console.log('Sent 6000 search submissions');

  const latencies = await runPool(8000, () => suggest(prefixFor(pick(seedWords))));
  console.log('Sent 8000 suggestion requests');

  console.log('Client measured suggestion latency (ms):');
  console.log(`  p50 ${percentile(latencies, 50)}`);
  console.log(`  p95 ${percentile(latencies, 95)}`);
  console.log(`  p99 ${percentile(latencies, 99)}`);

  const stats = await (await fetch(`${BASE}/stats`)).json();
  console.log('Server stats:');
  console.log(JSON.stringify(stats, null, 2));
}

main().catch((error) => {
  console.error('Benchmark failed. Is the server running?');
  console.error(error.message);
  process.exit(1);
});
