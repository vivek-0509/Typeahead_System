const fs = require('fs');
const path = require('path');
const config = require('./config');

function loadDataset(store) {
  const file = path.join(__dirname, '..', config.dataFile);
  if (!fs.existsSync(file)) {
    throw new Error(`Dataset not found at ${config.dataFile}. Run "npm run seed" to generate it.`);
  }

  const text = fs.readFileSync(file, 'utf8');
  const lines = text.split('\n');
  let loaded = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (i === 0 && line.toLowerCase().startsWith('query,')) continue;

    const comma = line.lastIndexOf(',');
    if (comma === -1) continue;

    const query = line.slice(0, comma).trim().toLowerCase();
    const count = parseInt(line.slice(comma + 1).trim(), 10);
    if (!query || Number.isNaN(count)) continue;

    store.load(query, count);
    loaded += 1;
  }

  return loaded;
}

module.exports = loadDataset;
