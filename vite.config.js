import {defineConfig, loadEnv} from 'vite';
import preact from '@preact/preset-vite';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const here = import.meta.dirname;
const root = resolve(here, 'web');

// Public static pages (legal, about, 404) share the homepage header, footer and stylesheet.
const PAGES = ['privacy', 'terms', 'disclosure', 'risk', 'giveaway-terms', 'about', 'firm-watch'];

// Plain modules shared by the trader/admin apps (imported from src/shared) and the public site
// (served unbundled at /site/<name>, e.g. the giveaway form's country list and the Trust Score).
const SHARED_PUBLIC = ['countries.js', 'trust.js'];
function sharedCountries() {
  const file = name => resolve(root, 'src/shared', name);
  return {
    name: 'shared-public-modules',
    configureServer(server) {
      for (const name of SHARED_PUBLIC) server.middlewares.use('/site/' + name, (req, res) => { res.setHeader('Content-Type', 'text/javascript'); res.end(readFileSync(file(name), 'utf8')); });
    },
    generateBundle() { for (const name of SHARED_PUBLIC) this.emitFile({type: 'asset', fileName: 'site/' + name, source: readFileSync(file(name), 'utf8')}); }
  };
}

// Pre-renders public content into the HTML so search engines see firm names, codes and FAQs without JavaScript.
function siteContent(env) {
  const site = (env.VITE_SITE_URL || 'https://fundedfauj.web.app').replace(/\/$/, '');
  const partial = name => readFileSync(resolve(root, 'partials', name + '.html'), 'utf8');
  const faq = JSON.parse(readFileSync(resolve(here, 'content/faq.json'), 'utf8'));
  let firmsPromise = null;
  // Live catalog from Firestore at build time when configured; content/firms.json as fallback.
  const loadFirms = () => firmsPromise ||= (async () => {
    const seed = JSON.parse(readFileSync(resolve(here, 'content/firms.json'), 'utf8')).firms;
    const project = env.VITE_FIREBASE_PROJECT_ID, key = env.VITE_FIREBASE_API_KEY;
    if (!project || env.VITE_FIRESTORE_EMULATOR) return seed;
    try {
      const res = await fetch(`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/config/catalog?key=${key}`, {signal: AbortSignal.timeout(8000)});
      if (!res.ok) return seed;
      const decode = v => v == null ? null : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue
        : 'booleanValue' in v ? v.booleanValue : 'arrayValue' in v ? (v.arrayValue.values || []).map(decode)
        : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, decode(x)])) : null;
      const firms = decode((await res.json()).fields?.firms);
      return Array.isArray(firms) && firms.length ? firms : seed;
    } catch { return seed; }
  })();
  const render = () => import(pathToFileURL(resolve(root, 'public/site/render.mjs')).href);
  const jsonld = () => {
    const graph = [
      {'@type': 'Organization', '@id': site + '/#org', name: 'FundedFauj', url: site + '/', logo: site + '/apple-touch-icon.png', slogan: "Don't just get funded. Get paid."},
      {'@type': 'WebSite', '@id': site + '/#website', name: 'FundedFauj', url: site + '/', inLanguage: 'en-IN', publisher: {'@id': site + '/#org'}},
      {'@type': 'FAQPage', mainEntity: faq.map(x => ({'@type': 'Question', name: x.q, acceptedAnswer: {'@type': 'Answer', text: x.a}}))}
    ];
    return `<script type="application/ld+json">${JSON.stringify({'@context': 'https://schema.org', '@graph': graph}).replace(/</g, '\\u003c')}</script>`;
  };
  const esc = v => String(v).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
  return {
    name: 'fundedfauj-site-content',
    enforce: 'pre',
    async transformIndexHtml(html) {
      if (!html.includes('<!--HEAD-->') && !html.includes('%SITE_URL%')) return html;
      let out = html
        .replace('<!--HEAD-->', partial('head'))
        .replace('<!--HEADER-->', partial('header'))
        .replace('<!--FOOTER-->', partial('footer'))
        .replaceAll('%SITE_REDIRECT%', env.VITE_SITE_REDIRECT === '1' ? site : '')
        .replaceAll('%SITE_URL%', site);
      if (out.includes('<!--JSONLD-->')) out = out.replace('<!--JSONLD-->', jsonld());
      if (out.includes('<!--FAQ-->')) out = out.replace('<!--FAQ-->', faq.map((x, i) => `<details${i ? '' : ' open'}><summary>${esc(x.q)}</summary><p>${esc(x.a)}</p></details>`).join('\n'));
      if (out.includes('<!--FIRM_ROWS-->')) {
        const [{firmRows, ranked}, firms] = await Promise.all([render(), loadFirms()]);
        const data = JSON.stringify(ranked(firms)).replace(/</g, '\\u003c');
        out = out.replace('<!--FIRM_ROWS-->', firmRows(firms)).replace('</main>', `</main>\n<script type="application/json" id="firm-data">${data}</script>`);
      }
      return out;
    },
    generateBundle() {
      this.emitFile({type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /app\n\nSitemap: ${site}/sitemap.xml\n`});
      const today = new Date().toISOString().slice(0, 10);
      const urls = ['/', '/about', ...PAGES.filter(p => p !== 'about').map(p => '/' + p)];
      this.emitFile({type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${site}${u === '/' ? '/' : u}</loc><lastmod>${today}</lastmod><changefreq>${u === '/' ? 'daily' : 'monthly'}</changefreq><priority>${u === '/' ? '1.0' : '0.5'}</priority></url>`).join('\n')}\n</urlset>\n`});
    }
  };
}

// Multi-page build: homepage, static pages, sign-in, trader app and admin app.
export default defineConfig(({mode}) => {
  const env = loadEnv(mode, here, 'VITE_');
  return {
    root,
    publicDir: resolve(root, 'public'),
    envDir: here,
    plugins: [siteContent(env), sharedCountries(), preact()],
    build: {
      outDir: resolve(here, 'build'),
      emptyOutDir: true,
      target: 'es2022',
      rollupOptions: {
        input: {
          home: resolve(root, 'index.html'),
          notfound: resolve(root, '404.html'),
          ...Object.fromEntries(PAGES.map(p => [p, resolve(root, p, 'index.html')])),
          signin: resolve(root, 'signin/index.html'),
          app: resolve(root, 'app/index.html'),
          admin: resolve(root, 'admin/index.html')
        }
      }
    },
    server: {port: 5173}
  };
});
