import fs from 'node:fs';
import {createHash} from 'node:crypto';

// Static files embedded in the Worker, served at '/' + path.
const pages = ['index.html', 'admin/index.html', 'dashboard/index.html', 'signin/index.html'];
const scripts = ['app.js', 'payouts.js', 'interactions.js', 'energy.js', 'ui.js', 'dashboard.js', 'admin.js'];
const styles = ['style.css', 'polish.css', 'dashboard.css'];
const images = ['logo.png', 'brand.svg', 'tradeify.svg', 'fundednext.png', 'mff.svg', 'breakout.png', 'alpha.svg', 'squad.svg', 'ftm.svg', 'instant.svg', 'fxify.svg'];
const typeOf = path => ({html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png'})[path.split('.').pop()];

const assets = {};
for (const path of [...pages, ...scripts, ...styles, ...images.map(name => 'assets/' + name)]) {
 const bytes = fs.readFileSync('dist/' + path);
 assets['/' + path] = {type: typeOf(path), etag: '"' + createHash('sha256').update(bytes).digest('hex').slice(0, 16) + '"', data: bytes.toString('base64')};
}

// Worker modules are concatenated into one ES module; api.js (with the default export) goes last.
export const modules = ['worker/http.js', 'worker/schema.js', 'worker/auth-google.js', 'worker/user-api.js', 'worker/admin-api.js',
 'worker/propr-chain.mjs', 'worker/rise-chain.mjs', 'worker/payout-feed.js', 'worker/api.js'];
const source = [
 'const assets=' + JSON.stringify(assets) + ';',
 'const proprSeed=' + fs.readFileSync('worker/propr-seed.json', 'utf8').trim() + ';',
 'const riseSeed=' + fs.readFileSync('worker/rise-seed.json', 'utf8').trim() + ';',
 ...modules.map(path => fs.readFileSync(path, 'utf8'))
].join('\n');
fs.mkdirSync('dist/server', {recursive: true});
fs.writeFileSync('dist/server/index.js', source);
