// Statik PWA derlemesi: public/ -> dist/
// - sürüm: $APP_VERSION, yoksa git kısa SHA ($COMMIT_REF / $GITHUB_SHA / git), yoksa içerik özeti
// - index.html: yerel <script defer src> dosyaları sırasıyla tek bundle.js'e birleşir (defer sırası korunur),
//   yerel js/css adreslerine ?v=<sürüm>, window.APP_VERSION + /version.json yeni yayın denetimi eklenir
// - sw.js: '__APP_VERSION__' değişir (yeni baytlar => tarayıcı yeni SW'yi kurar); SHELL = sayfanın ?v='li
//   js/css adresleri + public/sw.js SHELL'indeki diğer dosyalar
// - küçültme (esbuild kuruluysa; değilse düz kopya): js (top-level adlar korunur: betikler/HTML birbirini
//   adla çağırır; esbuild dönüşümü global adları zaten yeniden adlandırmaz), css, index.html (yorumlar,
//   etiketler arası boşluk; öznitelik değerlerine dokunulmaz)
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname ?? new URL('.', import.meta.url).pathname, '..'), pub = join(root, 'public'), dist = join(root, 'dist');
const read = f => readFileSync(join(dist, f), 'utf8'), write = (f, s) => writeFileSync(join(dist, f), s);

const sha = () => {
  const ref = process.env.COMMIT_REF || process.env.GITHUB_SHA;
  if (ref) return ref.slice(0, 7);
  try { return execSync('git rev-parse --short HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }) + ''; } catch { return ''; }
};
const hash = () => {
  const h = createHash('sha256');
  for (const f of readdirSync(pub, { recursive: true }).sort()) try { h.update(f).update(readFileSync(join(pub, f))); } catch {} // klasörler atlanır
  return h.digest('hex').slice(0, 8);
};
const version = (process.env.APP_VERSION || sha().trim() || hash()).replace(/[^\w.-]/g, '');
// Görünen sürüm: 3.<yayın sırası>, GitHub Actions çalıştırma numarasından (49. yayın = 3.19)
const runNo = +process.env.GITHUB_RUN_NUMBER;
const label = process.env.APP_LABEL || (runNo > 30 ? `3.${runNo - 30}` : 'dev');
const builtAt = new Date().toISOString();

let esbuild;
try { esbuild = (await import('esbuild')).default; } catch {}
const tf = (code, loader, name) => esbuild ? esbuild.transformSync(code, { loader, minify: true, target: loader == 'js' ? 'es2020' : undefined, legalComments: 'inline', sourcefile: name }).code.trim() : code;

rmSync(dist, { recursive: true, force: true });
cpSync(pub, dist, { recursive: true, filter: f => !f.endsWith('.php') });
write('manifest.webmanifest', JSON.stringify(JSON.parse(read('manifest.webmanifest'))));
write('version.json', JSON.stringify({ version, label, builtAt }) + '\n');

// index.html: yerel defer betikleri tek dosyada (bir istek, ortak gzip sözlüğü)
let html = read('index.html');
const tags = [...html.matchAll(/<script defer src="\.\/([^"?#]+\.js)"><\/script>\s*/g)];
const parts = tags.map(([, f]) => (f.endsWith('.min.js') ? read(f) : tf(read(f), 'js', f)).replace(/;?\s*$/, ';'));
if (tags.length) {
  write('bundle.js', parts.join('\n') + '\n');
  tags.forEach(([, f]) => rmSync(join(dist, f)));
  html = html.replace(tags[0][0], '<script defer src="./bundle.js"></script>').replace(/<script defer src="\.\/[^"?#]+\.js"><\/script>\s*/g, m => m.includes('bundle.js') ? m : '');
}
html = html.replace(/(<(?:script|link)\b[^>]*?\s(?:src|href)="\.?\/[^"?#]+\.(?:js|css))"/g, `$1?v=${version}"`);
const snippet = `<meta name="app-version" content="${version}"><script>
window.APP_VERSION=${JSON.stringify(version)};window.APP_LABEL=${JSON.stringify(label)};window.APP_BUILT_AT=${JSON.stringify(builtAt)};
(function(){
  var V=window.APP_VERSION,K='app-update-reload',sw=navigator.serviceWorker;
  function reloadFor(v){try{if(sessionStorage.getItem(K)===v)return;sessionStorage.setItem(K,v);}catch(e){}location.reload();}
  function check(){
    if(navigator.onLine===false)return;
    if(sw&&sw.getRegistration)sw.getRegistration().then(function(r){r&&r.update().catch(function(){});});
    fetch('version.json?t='+Date.now(),{cache:'no-store'}).then(function(r){return r.ok?r.json():null;}).then(function(j){if(j&&j.version&&j.version!==V)reloadFor(j.version);}).catch(function(){});
  }
  if(sw){
    var had=!!sw.controller;
    sw.addEventListener('controllerchange',function(){if(had)check();had=true;});
    addEventListener('load',function(){sw.register('sw.js',{updateViaCache:'none'}).catch(function(){});});
  }
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')check();});
  addEventListener('pageshow',function(e){if(e.persisted)check();});
  addEventListener('load',function(){setTimeout(check,1500);});
})();
</script>`;
if (!html.includes('</head>')) throw Error('index.html has no </head>');
html = html.replace('</head>', () => snippet + '</head>');
if (esbuild) html = minifyHtml(html);
write('index.html', html);
// /tablo: şef modu aynı sayfa; base ile varlıklar kökten yüklenir
mkdirSync(join(dist, 'tablo'));
// kendi ana ekran ikonu ve adı
write('tablo/index.html', [[/<head[^>]*>/, m => m + '<base href="/">'], ['manifest.webmanifest', 'manifest-tablo.webmanifest'], ['icons/favicon-32.png', 'icons/tablo-favicon-32.png'],
  ['icons/apple-touch-icon.png', 'icons/tablo-apple-touch-icon.png'], ['apple-mobile-web-app-title content=Mesai', 'apple-mobile-web-app-title content=Tablo'], [/<title>[^<]*<\/title>/, '<title>Mesai Tablosu</title>']]
  .reduce((h, [a, b]) => { if (!(typeof a == 'string' ? h.includes(a) : a.test(h))) fail('tablo: bulunamadı ' + a); return h.replace(a, b); }, html));

// sw.js: SHELL sayfanın istediği ?v='li adreslerle aynı (ilk ziyaretin önbelleği tekrar indirmeden eşleşir)
let sw = read('sw.js').replaceAll('__APP_VERSION__', version);
const list = sw.match(/const SHELL = \[([^\]]*)\]/) || fail('sw.js: SHELL list not found');
const page = [...html.matchAll(/<(?:script|link)\b[^>]*?\s(?:src|href)="\.\/([^"#]+\.(?:js|css)\?v=[^"#]*)"/g)].map(m => m[1]);
const shell = [...new Set(['', ...page, ...[...list[1].matchAll(/'([^']*)'/g)].map(m => m[1]).filter(f => !/\.(js|css)$/.test(f))])];
sw = sw.replace(list[0], 'const SHELL = ' + JSON.stringify(shell));
if (sw.includes('__APP_VERSION__')) fail('sw.js: version placeholder not replaced');
write('sw.js', sw);

// index.html'in andığı ve sw.js'in önbelleğe aldığı her yerel dosya dist'te olmalı
const missing = [...new Set([...[...html.matchAll(/\s(?:src|href)="\.\/([^"?#]+)/g)].map(m => m[1]), ...shell.map(f => f.split('?')[0]).filter(Boolean)])]
  .filter(f => !existsSync(join(dist, f)));
if (missing.length) fail('referenced but missing in dist: ' + missing);

for (const f of readdirSync(dist, { recursive: true })) if (/(?<!\.min|^bundle)\.js$|\.css$/.test(f)) write(f, tf(read(f), f.slice(f.lastIndexOf('.') + 1), f) + '\n');

console.log(`built dist/ version=${version} label=${label} builtAt=${builtAt} minify=${esbuild ? 'esbuild ' + esbuild.version : 'off (esbuild not installed)'}`);

function fail(m) { throw Error(m); }

// Temkinli HTML küçültücü: etiketler, tırnak dışındaki öznitelik arası boşluk dışında aynen kopyalanır;
// script/style/pre/textarea gövdeleri korunur (satır içi klasik betik ve stil esbuild'den geçer, hata olursa
// özgün kalır); yorumlar atılır; blok/SVG etiketine bitişik yalnız-boşluk metin silinir, diğer boşluklar tek boşluk olur.
function minifyHtml(src) {
  const BLOCK = new Set('html head body meta link title script style noscript base div section main nav header footer aside article form fieldset legend ul ol li dl dt dd table thead tbody tfoot tr td th caption colgroup col p h1 h2 h3 h4 h5 h6 hr br template select option optgroup dialog details summary figure figcaption svg g defs symbol use path circle rect line polyline polygon ellipse lineargradient radialgradient stop clippath mask'.split(' '));
  const out = [];
  let i = 0, text = '', prev = '';
  const flush = next => {
    if (/\S/.test(text)) out.push(text.replace(/\s+/g, ' '));
    else if (text && !BLOCK.has(prev) && !BLOCK.has(next)) out.push(' ');
    text = '';
  };
  while (i < src.length) {
    if (src.startsWith('<!--', i)) {
      const end = src.indexOf('-->', i + 4);
      if (end < 0) fail('index.html: unterminated comment');
      if (src.startsWith('<!--[if', i)) { flush(''); out.push(src.slice(i, end + 3)); }
      i = end + 3;
      continue;
    }
    const m = /^<(\/?)([a-z][\w-]*|!doctype)/i.exec(src.slice(i, i + 40));
    if (!m) { text += src[i++]; continue; }
    // kapanan '>'a kadar tara (tırnak dışında), öznitelikler arası boşluğu teke indir
    let j = i + m[0].length, q = '', tag = m[0];
    for (; j < src.length; j++) {
      const c = src[j];
      if (q) { if (c == q) q = ''; }
      else if (c == '"' || c == "'") q = c;
      else if (c == '>') break;
      else if (/\s/.test(c)) { if (!tag.endsWith(' ')) tag += ' '; continue; }
      tag += c;
    }
    if (j >= src.length) fail('index.html: unterminated tag');
    tag = tag.replace(/ (\/?)$/, '$1') + '>';
    const name = m[2].toLowerCase();
    flush(name);
    out.push(tag);
    i = j + 1;
    prev = name;
    if (!m[1] && /^(script|style|pre|textarea)$/.test(name)) {
      const close = src.toLowerCase().indexOf('</' + name, i);
      if (close < 0) fail(`index.html: unterminated <${name}>`);
      let body = src.slice(i, close);
      const type = /\stype=["']?([^"'\s>]+)/i.exec(tag)?.[1];
      const loader = name == 'style' ? 'css' : name == 'script' && (!type || /^(text|application)\/javascript$/i.test(type)) && 'js';
      if (loader && body.trim()) try { body = tf(body, loader, `index.html <${name}>`); } catch (e) { console.warn(`inline ${name} kept as is:`, e.message); }
      out.push(body);
      i = close;
    }
  }
  flush('');
  return out.join('');
}
