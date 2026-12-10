// Loads the Worker the way build.mjs bundles it, with small stub assets instead of the real dist files.
import fs from 'node:fs';
const stub = text => ({type: 'text/html', etag: '"stub"', data: Buffer.from(text).toString('base64')});
export async function loadWorker() {
 const assets = {'/admin/index.html': stub('Editorial desk'), '/dashboard/index.html': stub('Trader dashboard'), '/signin/index.html': stub('Continue with Google')};
 const modules = ['worker/http.js', 'worker/schema.js', 'worker/auth-google.js', 'worker/user-api.js', 'worker/admin-api.js', 'worker/api.js'];
 const source = ['const assets=' + JSON.stringify(assets) + ';', 'const proprSeed=null, riseSeed=null;', ...modules.map(path => fs.readFileSync(path, 'utf8'))].join('\n');
 return (await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))).default;
}
