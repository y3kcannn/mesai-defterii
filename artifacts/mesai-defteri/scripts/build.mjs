// Static PWA build: public/ -> dist/ with cache-busting and a visible version.
// - version: $APP_VERSION, else git short SHA (Netlify: $COMMIT_REF), else content hash
// - dist/index.html: local <script src>/<link href> get ?v=<version>, plus an inline
//   snippet that sets window.APP_VERSION and checks /version.json for new deploys
// - dist/sw.js: '__APP_VERSION__' replaced (new bytes => browser installs new SW)
// - dist/version.json written
// - dist/sw.js SHELL: local <script>/<link rel=stylesheet> of index.html (with ?v=) + the
//   non-JS/CSS entries of public/sw.js's SHELL, so the precache always matches index.html
// - minify (dist only, when the optional devDependency esbuild is installed; otherwise
//   plain copy): local *.js except *.min.js (whitespace+syntax, top-level names kept since
//   the classic scripts call each other and HTML calls them by name), *.css, index.html
//   (comments, inter-tag whitespace; attribute values are never touched)
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const dist = join(root, 'dist');

function contentHash(dir) {
  const h = createHash('sha256');
  const walk = d => readdirSync(d).sort().forEach(f => {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p); else { h.update(f); h.update(readFileSync(p)); }
  });
  walk(dir);
  return h.digest('hex').slice(0, 8);
}

function gitSha() {
  const ref = process.env.COMMIT_REF || process.env.GITHUB_SHA;
  if (ref) return ref.slice(0, 7);
  try { return execSync('git rev-parse --short HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; }
}

const version = (process.env.APP_VERSION || gitSha() || contentHash(pub)).replace(/[^\w.-]/g, '');
// Görünen sürüm: 3.<yayın sırası>. GitHub Actions çalıştırma numarasından türetilir (49. yayın = 3.19).
const runNo = Number(process.env.GITHUB_RUN_NUMBER);
const label = process.env.APP_LABEL || (Number.isFinite(runNo) && runNo > 30 ? `3.${runNo - 30}` : 'dev');
const builtAt = new Date().toISOString();

let esbuild = null;
try { const m = await import('esbuild'); esbuild = m.default || m; } catch { /* plain copy */ }
const minJs = (code, name) => esbuild.transformSync(code, { loader: 'js', target: 'es2020', minifyWhitespace: true, minifySyntax: true, legalComments: 'inline', sourcefile: name }).code;

rmSync(dist, { recursive: true, force: true });
cpSync(pub, dist, { recursive: true });
for (const f of readdirSync(dist)) if (f.endsWith('.php')) rmSync(join(dist, f));

// version.json
writeFileSync(join(dist, 'version.json'), JSON.stringify({ version, label, builtAt }) + '\n');

// index.html
const idxPath = join(dist, 'index.html');
let html = readFileSync(idxPath, 'utf8');
html = html.replace(/(<(?:script|link)\b[^>]*?\s(?:src|href)=")((?:\.\/|\/)[^"?#]+\.(?:js|css))(")/g,
  (_, a, path, b) => `${a}${path}?v=${version}${b}`);

const snippet = `<meta name="app-version" content="${version}">
<script>
window.APP_VERSION=${JSON.stringify(version)};window.APP_LABEL=${JSON.stringify(label)};window.APP_BUILT_AT=${JSON.stringify(builtAt)};
(function(){
  var V=window.APP_VERSION,K='app-update-reload';
  function reloadFor(v){try{if(sessionStorage.getItem(K)===v)return;sessionStorage.setItem(K,v);}catch(e){}location.reload();}
  function check(){
    if(navigator.onLine===false)return;
    if(navigator.serviceWorker&&navigator.serviceWorker.getRegistration)navigator.serviceWorker.getRegistration().then(function(r){r&&r.update().catch(function(){});});
    fetch('version.json?t='+Date.now(),{cache:'no-store'}).then(function(r){return r.ok?r.json():null;}).then(function(j){if(j&&j.version&&j.version!==V)reloadFor(j.version);}).catch(function(){});
  }
  if('serviceWorker' in navigator){
    var had=!!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange',function(){if(had)check();had=true;});
    window.addEventListener('load',function(){navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(function(){});});
  }
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')check();});
  window.addEventListener('pageshow',function(e){if(e.persisted)check();});
  window.addEventListener('load',function(){setTimeout(check,1500);});
})();
</script>
`;
if (!html.includes('</head>')) throw new Error('index.html has no </head>');
html = html.replace('</head>', snippet + '</head>');
if (esbuild) html = minifyHtml(html);
writeFileSync(idxPath, html);

// sw.js: version stamp + SHELL derived from index.html. Versioned URLs are precached
// exactly as the page requests them, so the first visit's cache hits instead of refetching.
const swPath = join(dist, 'sw.js');
let swSrc = readFileSync(swPath, 'utf8').replaceAll('__APP_VERSION__', version);
const shellList = swSrc.match(/const SHELL = \[([^\]]*)\]/);
if (!shellList) throw new Error('sw.js: SHELL list not found');
const pageAssets = [...html.matchAll(/<(?:script|link)\b[^>]*?\s(?:src|href)="\.\/([^"#]+\.(?:js|css)\?v=[^"#]*)"/g)].map(m => m[1]);
const otherShell = [...shellList[1].matchAll(/'([^']*)'/g)].map(m => m[1]).filter(f => !/\.(?:js|css)$/.test(f));
const shell = [...new Set(['', ...pageAssets, ...otherShell])];
swSrc = swSrc.replace(shellList[0], 'const SHELL = ' + JSON.stringify(shell).replaceAll('"', "'"));
if (swSrc.includes('__APP_VERSION__')) throw new Error('sw.js: version placeholder not replaced');
writeFileSync(swPath, swSrc);

// Every local file referenced by index.html and precached by sw.js must exist in dist
// (a removed/renamed file would otherwise only show up as a broken offline install).
const refs = [
  ...[...html.matchAll(/\s(?:src|href)="\.\/([^"?#]+)/g)].map(m => m[1]),
  ...shell.map(f => f.split('?')[0]).filter(Boolean),
];
const missing = [...new Set(refs)].filter(f => !existsSync(join(dist, f)));
if (missing.length) throw new Error('referenced but missing in dist: ' + missing.join(', '));

// JS/CSS minify (after the checks above so failures point at source names)
if (esbuild) for (const f of readdirSync(dist)) {
  const p = join(dist, f);
  if (f.endsWith('.js') && !f.endsWith('.min.js')) writeFileSync(p, minJs(readFileSync(p, 'utf8'), f));
  else if (f.endsWith('.css')) writeFileSync(p, esbuild.transformSync(readFileSync(p, 'utf8'), { loader: 'css', minify: true, legalComments: 'inline', sourcefile: f }).code);
}

console.log(`built dist/ version=${version} label=${label} builtAt=${builtAt} minify=${esbuild ? 'esbuild ' + esbuild.version : 'off (esbuild not installed)'}`);
if (!existsSync(join(dist, 'version.json'))) process.exit(1);

// Conservative HTML minifier: tags are copied verbatim apart from whitespace between
// attributes (outside quotes); script/style/pre/textarea bodies are kept (inline classic
// scripts go through esbuild, falling back to the original on error); comments are dropped;
// whitespace-only text next to a block/SVG tag is removed, other whitespace runs become one space.
function minifyHtml(src) {
  const BLOCK = new Set('html head body meta link title script style noscript base div section main nav header footer aside article form fieldset legend ul ol li dl dt dd table thead tbody tfoot tr td th caption colgroup col p h1 h2 h3 h4 h5 h6 hr br template select option optgroup dialog details summary figure figcaption svg g defs symbol use path circle rect line polyline polygon ellipse lineargradient radialgradient stop clippath mask'.split(' '));
  const RAW = new Set(['script', 'style', 'pre', 'textarea']);
  const out = [];
  let i = 0, text = '', prevTag = '';
  const flush = nextTag => {
    if (text) {
      if (!/\S/.test(text)) { if (!BLOCK.has(prevTag) && !BLOCK.has(nextTag)) out.push(' '); }
      else out.push(text.replace(/\s+/g, ' '));
    }
    text = '';
  };
  while (i < src.length) {
    if (src.startsWith('<!--', i)) {
      const end = src.indexOf('-->', i + 4);
      if (end < 0) throw new Error('index.html: unterminated comment');
      if (src.startsWith('<!--[if', i)) { flush(''); out.push(src.slice(i, end + 3)); }
      i = end + 3;
      continue;
    }
    const m = /^<(\/?)([a-zA-Z][\w-]*|!doctype)/i.exec(src.slice(i, i + 40));
    if (!m) { text += src[i++]; continue; }
    // scan to the closing '>' outside quotes, collapsing whitespace between attributes
    let j = i + m[0].length, q = '', tag = src.slice(i, j);
    for (; j < src.length; j++) {
      const c = src[j];
      if (q) { tag += c; if (c === q) q = ''; continue; }
      if (c === '"' || c === "'") { q = c; tag += c; continue; }
      if (c === '>') break;
      if (/\s/.test(c)) { if (!/\s$/.test(tag)) tag += ' '; continue; }
      tag += c;
    }
    if (j >= src.length) throw new Error('index.html: unterminated tag');
    tag = tag.replace(/ (\/?)$/, '$1') + '>';
    const name = m[2].toLowerCase();
    flush(name);
    out.push(tag);
    i = j + 1;
    prevTag = name;
    if (!m[1] && RAW.has(name)) {
      const close = src.toLowerCase().indexOf('</' + name, i);
      if (close < 0) throw new Error('index.html: unterminated <' + name + '>');
      let body = src.slice(i, close);
      const type = /\stype=["']?([^"'\s>]+)/i.exec(tag);
      if (name === 'script' && body.trim() && (!type || /^(text|application)\/javascript$/i.test(type[1]))) {
        try { body = minJs(body, 'index.html <script>').trim(); } catch (e) { console.warn('inline script kept as is:', e.message); }
      }
      out.push(body);
      i = close;
    }
  }
  flush('');
  return out.join('');
}
