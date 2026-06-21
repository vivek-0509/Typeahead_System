const fs = require('fs');
const path = require('path');

const SOURCE = 'https://norvig.com/ngrams/count_1w.txt';

async function main() {
  console.log(`Downloading word frequency data from ${SOURCE}`);
  const response = await fetch(SOURCE);
  if (!response.ok) throw new Error(`Download failed with status ${response.status}`);

  const text = await response.text();
  const lines = text.split('\n');
  const rows = ['query,count'];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const tab = trimmed.indexOf('\t');
    if (tab === -1) continue;

    const word = trimmed.slice(0, tab).trim().toLowerCase();
    const count = trimmed.slice(tab + 1).trim();
    if (!word || word.includes(',') || Number.isNaN(parseInt(count, 10))) continue;

    rows.push(`${word},${count}`);
  }

  const outPath = path.join(__dirname, 'queries.csv');
  fs.writeFileSync(outPath, rows.join('\n') + '\n');
  console.log(`Wrote ${rows.length - 1} queries to ${path.relative(process.cwd(), outPath)}`);
}

main().catch((error) => {
  console.error('Could not download the dataset.');
  console.error(error.message);
  console.error('If you are offline, generate a local dataset instead: npm run seed:offline');
  process.exit(1);
});
