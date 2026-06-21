const fs = require('fs');
const path = require('path');

function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = mulberry32(987654321);

const curated = [
  ['iphone', 100000],
  ['iphone 15', 85000],
  ['iphone charger', 60000],
  ['samsung galaxy', 72000],
  ['samsung tv', 41000],
  ['laptop', 67000],
  ['gaming laptop', 39000],
  ['wireless headphones', 58000],
  ['bluetooth speaker', 35000],
  ['mechanical keyboard', 31000],
  ['gaming mouse', 33000],
  ['java tutorial', 40000],
  ['python tutorial', 46000],
  ['javascript tutorial', 37000],
  ['data structures', 29000],
  ['system design', 34000],
  ['running shoes', 44000],
  ['office chair', 27000],
  ['smart watch', 38000],
  ['air fryer', 30000],
  ['coffee maker', 26000],
  ['power bank', 32000],
  ['usb cable', 24000],
  ['led monitor', 22000],
  ['external hard drive', 21000],
  ['noise cancelling earbuds', 28000],
  ['ergonomic keyboard', 19000],
  ['standing desk', 23000],
  ['graphics card', 36000],
  ['ssd 1tb', 25000],
];

const brands = ['apple', 'samsung', 'sony', 'dell', 'hp', 'lenovo', 'asus', 'acer', 'nike', 'adidas', 'puma', 'bosch', 'philips', 'canon', 'nikon', 'lg', 'xiaomi', 'oneplus', 'google', 'microsoft', 'logitech', 'corsair', 'razer', 'jbl', 'boat', 'realme', 'oppo', 'vivo', 'intel', 'amd', 'nvidia', 'seagate', 'kingston', 'sandisk', 'tplink', 'netgear', 'fitbit', 'garmin', 'gopro', 'dyson'];
const products = ['phone', 'laptop', 'tablet', 'headphones', 'earbuds', 'charger', 'cable', 'case', 'cover', 'monitor', 'keyboard', 'mouse', 'speaker', 'camera', 'watch', 'router', 'printer', 'drive', 'card', 'adapter', 'stand', 'desk', 'chair', 'lamp', 'bottle', 'backpack', 'shoes', 'jacket', 'bag', 'wallet'];
const modifiers = ['best', 'cheap', 'new', 'used', 'wireless', 'portable', 'fast', 'budget', 'premium', 'compact', 'gaming', 'mini', 'pro', 'max', 'smart', 'foldable', 'rechargeable', 'waterproof', 'lightweight', 'durable', 'classic', 'modern', 'silent', 'rgb', 'slim'];
const categories = ['electronics', 'fashion', 'home', 'kitchen', 'sports', 'office', 'travel', 'gaming', 'fitness', 'audio'];
const actions = ['buy', 'best', 'cheap', 'review', 'compare'];

const TOTAL = 100000;
const targetCombos = TOTAL - curated.length;

const seen = new Set(curated.map((row) => row[0]));
const combos = [];

function push(query) {
  if (seen.has(query)) return false;
  seen.add(query);
  combos.push(query);
  return combos.length >= targetCombos;
}

const patterns = [
  () => {
    for (const m of modifiers) for (const b of brands) for (const p of products) if (push(`${m} ${b} ${p}`)) return true;
    return false;
  },
  () => {
    for (const b of brands) for (const p of products) for (const m of modifiers) if (push(`${b} ${p} ${m}`)) return true;
    return false;
  },
  () => {
    for (const b of brands) for (const m of modifiers) for (const p of products) if (push(`${b} ${m} ${p}`)) return true;
    return false;
  },
  () => {
    for (const a of actions) for (const b of brands) for (const p of products) if (push(`${a} ${b} ${p}`)) return true;
    return false;
  },
  () => {
    for (const c of categories) for (const m of modifiers) for (const p of products) if (push(`${c} ${m} ${p}`)) return true;
    return false;
  },
  () => {
    for (const b of brands) for (const p of products) if (push(`${b} ${p}`)) return true;
    return false;
  },
];

for (const pattern of patterns) {
  if (pattern()) break;
}

for (let i = combos.length - 1; i > 0; i--) {
  const j = Math.floor(random() * (i + 1));
  const temp = combos[i];
  combos[i] = combos[j];
  combos[j] = temp;
}

const rows = curated.slice();
const maxComboCount = 18000;
for (let i = 0; i < combos.length; i++) {
  const count = Math.max(1, Math.round(maxComboCount / Math.pow(i + 1, 0.7)));
  rows.push([combos[i], count]);
}

const outPath = path.join(__dirname, 'queries.csv');
const lines = ['query,count'];
for (const [query, count] of rows) lines.push(`${query},${count}`);
fs.writeFileSync(outPath, lines.join('\n') + '\n');

console.log(`Wrote ${rows.length} queries to ${path.relative(process.cwd(), outPath)}`);
