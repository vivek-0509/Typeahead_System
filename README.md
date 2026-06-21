# Search Typeahead System

A search typeahead application similar to the suggestion feature seen in search
engines and e-commerce platforms. As the user types, the system returns the most
popular matching queries. When a user submits a search, the query count is
updated. The focus of the project is the backend data system: how query counts
are stored, how suggestions are served quickly through a distributed cache, how
the cache is routed with consistent hashing, how trending searches are ranked,
and how write pressure is reduced with batching.

## Features

- Prefix suggestions returning up to 10 matches, sorted by count in descending order.
- Search submission that returns a dummy response and updates the query count.
- A distributed cache on Redis, split across multiple logical nodes and routed with consistent hashing.
- Cache entries that expire by time to live in Redis and are invalidated when counts change.
- Trending searches with two ranking modes: basic by overall count and recency aware.
- Batched writes that aggregate repeated queries and flush by size or on a timer.
- A web UI with a search box, live suggestion dropdown, trending section, loading and error states, and keyboard navigation.
- A stats endpoint reporting cache hit rate, suggestion latency percentiles, and store read and write counts.

## Tech stack

- Backend: Node.js with Express.
- Frontend: plain HTML, CSS, and JavaScript with no build step.
- Cache: Redis, used as the distributed cache layer.
- Primary store: an in memory trie and count map, built from scratch so the prefix lookup can be explained in full.

The cache is split across several logical nodes. Each logical node is a separate
Redis logical database, and a consistent hashing ring decides which node owns a
given key. The ring is keyed by node id, so moving from logical databases on one
Redis to separate Redis instances only means changing each node from a database
index to a host and port. The routing code does not change. This keeps the project
easy to run locally while showing the same distribution behaviour a real multi
node cache would have.

## Architecture

```
Browser UI (public/)
   |
   |  GET /suggest, POST /search, GET /trending, GET /cache/debug, GET /stats
   v
Express server (src/server.js)
   |
   +-- /suggest  --> Redis cache --(miss)--> Primary store (Trie + counts)
   |                  consistent hashing      ^
   |                  picks the owner node    |
   |                                                 |
   +-- /search   --> Batch writer buffer --(flush)---+--> updates counts
   |                                         |
   |                                         +--> records recent activity (trending)
   |                                         +--> invalidates affected cache prefixes
   |
   +-- /trending --> Trending module (basic by count, recency aware by blended score)
   |
   +-- /stats    --> Metrics (hit rate, latency percentiles, read and write counts)
```

### Suggestion request flow

1. The browser sends `GET /suggest?q=<prefix>` after a short debounce.
2. The server builds a cache key from the ranking mode and the prefix.
3. The consistent hashing ring maps the key to one cache node.
4. On a cache hit the stored suggestions are returned right away.
5. On a cache miss the primary store walks the trie for all words under the prefix, ranks them, keeps the top 10, stores the result in the owning cache node with a time to live, and returns it.

### Search submission flow

1. The browser sends `POST /search` with the query.
2. The server pushes the query into the batch buffer and immediately returns `{ "message": "Searched" }`.
3. The batch writer flushes when the buffer reaches the configured size or when the flush timer fires.
4. On flush the aggregated counts are applied to the primary store, recent activity is recorded for trending, and the cache entries for the affected prefixes are invalidated so the next read recomputes fresh suggestions.

## Project structure

```
.
|-- data/
|   |-- download_dataset.js     downloads Norvig word frequency data to queries.csv
|   `-- generate_dataset.js     offline fallback dataset generator
|-- public/
|   |-- index.html              search UI
|   |-- style.css               styles
|   `-- app.js                  frontend logic, debounce, keyboard navigation
|-- scripts/
|   `-- benchmark.js            load generator and performance report
|-- src/
|   |-- config.js               all tunable settings in one place
|   |-- trie.js                 prefix index
|   |-- store.js                primary store: trie plus count map
|   |-- consistentHashing.js    hash ring with virtual nodes
|   |-- cache.js                distributed cache over the ring
|   |-- batchWriter.js          buffer and flush for writes
|   |-- trending.js             basic and recency aware ranking
|   |-- metrics.js              hit rate and latency percentiles
|   |-- loadData.js             dataset loader
|   `-- server.js               Express server and routes
|-- package.json
`-- README.md
```

## Setup and run

Requirements: Node.js version 18 or newer, and Redis.

Install and start Redis first. On macOS with Homebrew:

```
brew install redis
brew services start redis
```

Or run it in the foreground in its own terminal with `redis-server`.

Then start the application:

```
npm install
npm run seed
npm start
```

Then open `http://localhost:3000` in a browser.

The seed step writes `data/queries.csv` and only needs to be run once. The server
reads that file into the store on startup. By default the three cache nodes are
three logical Redis databases on the local Redis at port 6379. This is set in
`src/config.js` under `cache.nodes`. To run the cache on three separate Redis
instances instead, change each node to its own host and port and start those
instances.

## Dataset

The dataset is Peter Norvig's word frequency list, `count_1w.txt`. It holds the
333,333 most frequent words from the Google Web Trillion Word Corpus along with a
real count for each one. It is published at https://norvig.com/ngrams/. A real
count per entry is exactly what the suggestion ranking and the trending logic need.

`npm run seed` downloads the list and converts it to a two column `query,count`
file at `data/queries.csv`:

```
query,count
the,23135851162
of,13151942776
and,12997637966
```

The loader reads that file into the store on startup. If you are offline,
`npm run seed:offline` builds a local dataset of 100,000 queries instead, using
`data/generate_dataset.js`, which combines common terms and assigns counts on a
Zipf like distribution.

To use any other open source dataset, replace `data/queries.csv` with a file in
the same `query,count` format. If a dataset does not include counts, the counts can
be derived by aggregating duplicate rows.

## API

| Method | Path | Purpose |
| ------ | ---- | ------- |
| GET | `/suggest?q=<prefix>&mode=<basic or recency>` | Up to 10 prefix matches. `mode` is optional and defaults to `basic`. |
| POST | `/search` | Body `{ "query": "..." }`. Records the search and returns `{ "message": "Searched" }`. |
| GET | `/trending?mode=<basic or recency>&n=<count>` | Trending queries. `mode` and `n` are optional. |
| GET | `/cache/debug?prefix=<prefix>&mode=<basic or recency>` | Shows which cache node owns the key and whether it is currently cached. |
| GET | `/stats` | Cache hit rate, latency percentiles, store reads and writes, batch numbers, and cache node sizes. |

Examples:

```
curl "http://localhost:3000/suggest?q=iph"
curl -X POST "http://localhost:3000/search" -H "Content-Type: application/json" -d '{"query":"iphone 15 pro"}'
curl "http://localhost:3000/trending?mode=recency"
curl "http://localhost:3000/cache/debug?prefix=iph"
curl "http://localhost:3000/stats"
```

## Storage and caching

The primary store has two parts. A trie indexes every query by character so that
all words under a prefix can be found by walking down the prefix path and
collecting the words below it. A map holds the count for each query. Suggestions
are computed by collecting the matches for a prefix, sorting them by count, and
keeping the top 10.

A short prefix can match many queries, so recomputing on every keystroke would be
wasteful. The Redis cache sits in front of the store. Each suggestion result is
stored under the key `mode:prefix`. The entry is written with a time to live, so
Redis expires it on its own and stale results do not remain forever. When counts
change through a batch flush, the affected prefixes are deleted from Redis directly
so the next read recomputes fresh suggestions rather than waiting for the time to
live to end.

### Consistent hashing

The cache is split across several logical nodes, and each logical node is a
separate Redis logical database. Consistent hashing decides which node owns a key.
Each node is placed at many points on a hash ring using virtual nodes, which
spreads keys evenly. To find the owner of a key, the key is hashed and the next
node clockwise on the ring is chosen. Using many virtual nodes per node avoids the
uneven distribution that a small number of points would cause, and it means that
adding or removing a node only moves a small share of keys rather than reshuffling
everything. The ring works on node ids, so the same routing applies whether a node
is a Redis database index or a separate Redis instance on its own host and port.

`GET /cache/debug?prefix=<prefix>` shows this routing. The same prefix always maps
to the same node, and different prefixes spread across the nodes. The `/stats`
endpoint reports how many entries each node holds, which shows the spread in
practice.

## Trending searches

There are two ranking modes, exposed through both `/trending` and the `mode`
parameter on `/suggest`.

Basic ranking sorts queries by their overall stored count. Historically popular
queries appear first.

Recency aware ranking blends historical popularity with recent activity. The five
points the assignment asks about:

1. How recent searches are tracked. The trending module keeps a recent activity score for each query. Every batch flush adds the number of recent searches to that score.
2. How recent activity affects ranking. The final score is a weighted blend of two normalized parts: the historical count divided by the current maximum count, and the recent score divided by the current maximum recent score. Both weights default to 0.5 and are configurable.
3. How a short lived spike is prevented from ranking high forever. A background timer multiplies every recent score by a decay factor on a fixed interval. A query that stops being searched loses its recent score over time and falls back to its historical position. This is exponential time decay.
4. How the cache stays correct when rankings change. Suggestion results are cached per mode, so the recency results use their own keys. Each batch flush invalidates the affected prefixes for both modes, and the short time to live bounds how stale any cached result can be. Trending lists themselves are computed on demand so they always reflect the latest scores.
5. Trade-offs. A shorter time to live and a faster decay interval give fresher rankings but cause more recomputation and more cache misses. The blend weights trade all time popularity against responsiveness to current activity. Keeping recent activity as a single decayed score per query is simple to reason about and cheap to maintain, at the cost of not modelling longer term trends such as weekly cycles.

You can see the difference live. Search the same query several times, then switch
the ranking control to recency aware. The query climbs the trending list even
when its all time count is lower than the leaders, and it drifts back down once
the searches stop and the score decays.

## Batch writes

Writing to the store on every single search would create one write per request.
The batch writer reduces this. Each submission is added to a buffer that
aggregates repeated queries by counting them. The buffer is flushed when it
reaches the configured number of submissions or when the flush timer fires,
whichever comes first. On flush the aggregated counts are applied to the store in
one pass.

Write reduction measured with the included benchmark on a local machine:

- Mixed skewed traffic over a set of hot queries: about 2.3 times fewer store writes than submissions.
- A single trending query submitted in a burst: about 25 times fewer writes, which equals the batch size, because a full batch of the same query collapses into one write.

The reduction grows with how much the traffic repeats inside a flush window, which
is exactly the pattern that real search traffic shows.

### Failure trade-offs

Buffered submissions live in memory until the next flush. If the process crashes
between flushes, those submissions are lost. This is the cost of not writing
synchronously. The window is bounded by the flush size and the flush interval, so
the most that can be lost is one batch. A clean shutdown flushes the buffer before
exiting, so a normal stop does not lose data. For stronger durability the buffer
could be backed by a write ahead log or a persistent queue, which would trade some
latency for no loss. The current design favours low write pressure and simplicity,
which suits a count that can tolerate a small and bounded loss.

## Performance

Measured with `npm run benchmark` against a running server on a local machine,
with Redis running locally. The benchmark sends a stream of search submissions and
then 8,000 suggestion requests, and finally prints the server stats.

- Cache hit rate: about 99 percent under repeated prefix traffic.
- Suggestion latency measured inside the server, including the Redis round trip: p50 about 0.22 ms, p95 about 0.57 ms, p99 about 1 ms.
- Store reads: about 90 across 8,000 requests, because the cache absorbs the rest. This is the direct effect of caching on primary store load.
- Cache distribution across the three Redis nodes was close to even, for example 27, 23, and 21 entries, which shows the virtual node spread.
- Write reduction: about 2.3 times under mixed skewed traffic, and up to 25 times for a single hot query, which equals the batch size.

To reproduce:

```
npm start
# in another terminal
npm run benchmark
```

## Configuration

All settings live in `src/config.js`:

- `maxSuggestions`: how many suggestions to return.
- `cache.nodes`: the list of Redis cache nodes, each with a host, port, and database index.
- `cache.virtualNodesPerNode`: how many ring points each node gets.
- `cache.ttlSeconds`: cache entry time to live in Redis.
- `batch.size` and `batch.flushIntervalMs`: when the write buffer flushes.
- `trending.historyWeight` and `trending.recencyWeight`: the ranking blend.
- `trending.decayFactor` and `trending.decayIntervalMs`: how fast recent activity fades.

## Design decisions and trade-offs

- A trie gives prefix matches without scanning the whole dataset. Suggestions are computed on a cache miss and cached, so short prefixes that match many queries are only computed once per time to live window.
- Redis is the cache layer because it is built for low latency reads and has native key expiry, which is exactly the caching need here. The in memory trie stays the source of truth so prefix search is fast and every line of it can be explained.
- The cache is read through. The store is the source of truth and Redis is filled from it, so Redis can be cleared at any time without losing data.
- The cache nodes are logical Redis databases by default, which keeps local setup to a single Redis. The ring routes by node id, so the same code points at separate Redis instances by changing a node from a database index to a host and port.
- Consistent hashing with virtual nodes keeps the key spread even and limits how many keys move when the node set changes. A plain modulo over the node count would remap almost every key when a node is added or removed.
- Time to live plus targeted invalidation keeps cached suggestions consistent with the store after writes without a heavy bookkeeping layer.
- Recency uses a single decayed score per query. It is cheap and easy to explain, and the decay prevents brief spikes from sticking at the top.
- Batching trades a small bounded risk of losing buffered submissions for a large drop in write pressure.

## Limitations and future work

- The primary store is in memory, so query counts are rebuilt from the dataset on restart. A real deployment would back it with a database.
- The cache nodes are logical Redis databases on one Redis by default. The same ring code routes to separate Redis instances by changing each node to its own host and port.
- Trending uses a single decayed score and does not model longer cycles such as daily or weekly patterns.
- Durability of buffered writes could be added with a write ahead log if the use case needs it.
