// Builds the browser version for homeschoolparamedic.com/app/. Usage: npm run build:web -- <output folder>
const { execSync } = require('child_process'), fs = require('fs'), path = require('path');
const out = process.argv[2];
if (!out) { console.error('usage: npm run build:web -- <output folder>'); process.exit(1); }
execSync(`npx expo export -p web --output-dir ${JSON.stringify(path.resolve(out))}`, { stdio: 'inherit', env: { ...process.env, CI: '1', WEB_BASE: '/app' } });
const page = path.join(out, 'index.html');
fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace('</title>', '</title>\n    <meta name="robots" content="noindex" />\n    <meta name="theme-color" content="#0d0f12" />'));
fs.rmSync(path.join(out, 'metadata.json'), { force: true });
