// Run with Node 18+ from this directory. Pass two git refs to reproduce a snapshot.
// The Expo mirror supplies Google's per-style variants. Next.js supplies variable
// weight ranges including endpoints missing from Google's static API response.
import { writeFile } from 'node:fs/promises';

const [expo = 'main', next = 'canary'] = process.argv.slice(2);
async function json(path) {
  const response = await fetch('https://raw.githubusercontent.com/' + path);
  if (!response.ok) throw new Error(path + ' returned HTTP ' + response.status);
  return response.json();
}

const [{ items }, metadata] = await Promise.all([
  json(`expo/google-fonts/${expo}/font-packages/font-directory/fontDirectory.json`),
  json(`vercel/next.js/${next}/packages/font/src/google/font-data.json`),
]);

// Tuple: family, category, normal weights, italic weights, optional [min, max].
const rows = items.map(({ family, category, variants }) => {
  const normal = [], italic = [];
  for (const variant of variants) {
    // The Material Symbols FILL axis is separate from font weight.
    if (variant.endsWith('filled')) continue;
    const weight = Number(variant.replace(/italic$|^regular$/, '') || 400);
    if (!Number.isInteger(weight) || weight < 1 || weight > 1000)
      throw new Error(`Unexpected variant for ${family}: ${variant}`);
    (variant.endsWith('italic') ? italic : normal).push(weight);
  }
  if (!family || !category || !(normal.length || italic.length)) throw new Error('Invalid font record');
  const sort = (a, b) => a - b;
  const row = [family, category, normal.sort(sort), italic.sort(sort)];
  const axis = metadata[family]?.axes?.find(a => a.tag === 'wght');
  if (axis) row.push([axis.min, axis.max]);
  else if (family.startsWith('Material Symbols')) row.push([100, 700]);
  return row;
}).sort(([a], [b]) => a.localeCompare(b, 'en'));
if (new Set(rows.map(row => row[0])).size !== rows.length || rows.length < 1900 ||
    rows.filter(row => row[4]).length < 500) throw new Error('Duplicate or incomplete catalog');
await writeFile('google-fonts.json', '[\n' + rows.map(row => JSON.stringify(row)).join(',\n') + '\n]\n');
console.log(`Saved ${rows.length} families`);
