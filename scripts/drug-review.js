// Writes the drug records as JSON for the "Drug library review" page.
// Usage: node scripts/drug-review.js <out.json>
const { execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const out = process.argv[2];
if (!out) { console.error('Usage: node scripts/drug-review.js <out.json>'); process.exit(1); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drugs-')), js = path.join(dir, 'drugs.js');
execFileSync('npx', ['-y', 'esbuild', path.join(__dirname, '../src/drugs/index.ts'), '--bundle', '--platform=node', '--log-level=error', `--outfile=${js}`], { stdio: 'inherit' });
const { ALL_DRUGS, SOURCES, GROUPS } = require(js);
fs.writeFileSync(out, JSON.stringify({ groups: GROUPS, sources: SOURCES, drugs: ALL_DRUGS }));
console.log(`${ALL_DRUGS.length} drugs`);
