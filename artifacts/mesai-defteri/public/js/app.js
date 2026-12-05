// /tablo: şef modu, yalnız salt okunur ekip tablosu
const CHIEF = /^\/tablo\/?$/.test(location.pathname) || /[?&]tablo\b/.test(location.search);
if (CHIEF) document.documentElement.classList.add('chief');
// <svg x-i=ad /> → Lucide ikonu #i-ad
addEventListener('alpine:init', () => Alpine.directive('i', (el, {expression: x}) => {
  el.classList.add('ic'); el.setAttribute('aria-hidden', true); el.innerHTML = `<use href="#i-${x}"/>`;
}));

const AYLAR = 'Ocak Şubat Mart Nisan Mayıs Haziran Temmuz Ağustos Eylül Ekim Kasım Aralık'.split(' ');
const p2 = n => String(n).padStart(2, '0'),
  ymOf = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}`,
  iso = d => `${ymOf(d)}-${p2(d.getDate())}`,
  nums = s => String(s).split('-').map(Number),
  toDate = (s, n = 0) => { const [y, m, d] = nums(s); return new Date(y, m - 1, d + n); },
  isLeave = t => String(t || '').startsWith('izin-'),
  legacy = e => e.date.endsWith('-00'), // eski tip devreden saat (gün 00)
  calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  uid = (p, n) => `${p}-${Date.now()}-${Math.random().toString(36).slice(2, 2 + n)}`,
  dailyOf = p => Number(p?.dailyHours) || 7.5,
  restOf = p => p?.restDay ?? 0,
  teamOf = p => p.team === 'tunel' || p.team === 'ofis' ? p.team : 'yol',
  r2 = x => Math.round(x * 100) / 100,
  num = v => Number(String(v).trim().replace(',', '.')),
  sumH = a => a.reduce((s, x) => s + x.saat, 0),
  group = (m, k, e) => { const l = m.get(k); l ? l.push(e) : m.set(k, [e]); },
  fx = p => ({'x-transition:enter': p + '-in', 'x-transition:enter-start': p + '-from', 'x-transition:enter-end': p + '-to', 'x-transition:leave': p + '-out', 'x-transition:leave-start': p + '-to', 'x-transition:leave-end': p + '-from'}),
  nf = o => new Intl.NumberFormat('tr-TR', o),
  hoursFmt = nf({maximumFractionDigits: 1}),
  moneyFmt = nf({style: 'currency', currency: 'TRY', maximumFractionDigits: 2}),
  daysFmt = nf({minimumFractionDigits: 2, maximumFractionDigits: 2}),
  longDate = new Intl.DateTimeFormat('tr-TR', {day: 'numeric', month: 'long', year: 'numeric'}),
  getItem = k => { try { return localStorage.getItem(k); } catch { return null; } },
  setItem = (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  read = k => { try { return JSON.parse(getItem(k)); } catch { return null; } },
  valid = (l, f = () => 1) => Array.isArray(l) ? l.filter(x => x && typeof x === 'object' && x.id && f(x)) : [],
  blankPerson = team => ({name: '', role: '', team, netSalary: 65000, dailyHours: 7.5, restDay: 0, cumulativeTaxBase: 0, startDate: '', leaveCarry: 0});

const fixedHol = Object.fromEntries(['01-01 Yılbaşı', '04-23 Ulusal Egemenlik ve Çocuk Bayramı', '05-01 Emek ve Dayanışma Günü', "05-19 Atatürk'ü Anma, Gençlik ve Spor Bayramı",
  '07-15 Demokrasi ve Millî Birlik Günü', '08-30 Zafer Bayramı', '10-29 Cumhuriyet Bayramı'].map(s => [s.slice(0, 5), ['resmi', s.slice(6)]]));
fixedHol['10-28'] = ['arife', 'Cumhuriyet Bayramı arifesi (yarım gün)'];
const relHol = {};
for (const s of ['R2025-03-30', 'K2025-06-06', 'R2026-03-20', 'K2026-05-27', 'R2027-03-09', 'K2027-05-16']) {
  const name = (s[0] === 'R' ? 'Ramazan' : 'Kurban') + ' Bayramı', day = s.slice(1);
  relHol[iso(toDate(day, -1))] = ['arife', name + ' arifesi (yarım gün)'];
  for (let i = 0; i < (s[0] === 'R' ? 3 : 4); i++) relHol[iso(toDate(day, i))] = ['bayram', `${name} ${i + 1}. gün`];
}
const holidayOf = date => relHol[date] || fixedHol[date.slice(5)] || null,
  holType = date => { const h = holidayOf(date)?.[0]; return h === 'bayram' ? 'bayram' : h ? 'holiday' : ''; };

// Haritacı avatarı (id'den türetilir)
// Dokunma sesleri: dosya yok, WebAudio ile kısa sentez sesler
const sfx = (() => {
  let ctx;
  const tone = (f1, f2, dur, vol, type = 'sine') => {
    try {
      ctx ||= new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
      o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
    } catch {}
  };
  return {
    tap: () => tone(1500, 700, 0.04, 0.09, 'triangle'),
    open: () => { tone(420, 840, 0.14, 0.06); },
    close: () => { tone(760, 380, 0.12, 0.06); },
    page: () => { tone(600, 900, 0.07, 0.05); setTimeout(() => tone(900, 1200, 0.06, 0.04), 55); },
  };
})();
const avatarCache = new Map();
const avatar = (p, size = '') => {
  if (p?.photo) return `<span class="avatar photo ${size}" aria-hidden="true"><img src="${p.photo}" alt="" decoding="async"></span>`;
  const s = String(p?.id || '') + '|' + (p?.name || ''), ck = s + '|' + size;
  if (avatarCache.has(ck)) return avatarCache.get(ck);
  let h = 2166136261; // FNV-1a
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  const pick = (n, k) => Math.floor(h / k) % n, [sk, sk2] = [['#f0cfb2', '#dcae8f'], ['#dcab87', '#c4916c'], ['#b88360', '#9c6a49']][pick(3, 7)], hc = ['#2a2421', '#4b3425', '#6e5846', '#8a8580'][pick(4, 23)],
    beard = pick(3, 311) === 0, acc = pick(4, 1291), prop = pick(5, 4099),
    path = (d, f = hc) => `<path fill="${f}" d="${d}"/>`,
    line = (c, w, d) => `<path fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" d="${d}"/>`,
    circ = (f, cx, cy, r) => `<circle fill="${f}" cx="${cx}" cy="${cy}" r="${r}"/>`,
    rect = (f, x, y, w, h, rx) => `<rect fill="${f}" x="${x}" y="${y}" width="${w}" height="${h}"${rx ? ` rx="${rx}"` : ''}/>`,
    hand = (x, y) => circ(sk, x, y, 1.7), pole = path('M25.3 6.5h1.4V32h-1.4z', '#9aa3a6');
  const hair = [path('M10.1 14.2c-.4-4.4 2.2-7.2 5.9-7.2s6.3 2.8 5.9 7.2c-.5-1.7-1.3-2.9-2.3-3.6-2.1.9-5.4.9-7.2 0-1 .7-1.8 1.9-2.3 3.6z'),
    path('M10 14.6c-.6-4.8 2.3-7.7 6.2-7.7 3.7 0 6.4 2.6 5.9 7.3-.4-1.6-1-2.7-1.8-3.4-2.8.2-5.6-.6-7.3-2.1-.6 1.9-1.6 3.8-3 5.9z'),
    path('M10.2 15.6c-.2-1.4.1-2.6.6-3.4l.8 3zM21.8 15.6c.2-1.4-.1-2.6-.6-3.4l-.8 3z') + path('M9.5 12.8a6.5 6.5 0 0 1 13 0z', '#e8bb4f') + path('M8.2 12.4h15.6v1.7H8.2zM15.3 6.4h1.4v6h-1.4z', '#cf9f34'),
    path('M9.6 16.2c-1-5.6 1.9-9.6 6.4-9.6s7.4 4 6.4 9.6c-.4-2.2-.9-3.6-1.6-4.6-1.6.7-3.4 1-4.8 1s-3.2-.3-4.8-1c-.7 1-1.2 2.4-1.6 4.6z'),
    `<g fill="${hc}"><circle cx="11.2" cy="11.4" r="2.2"/><circle cx="13.6" cy="9" r="2.4"/><circle cx="16.4" cy="8.2" r="2.5"/><circle cx="19.1" cy="9.1" r="2.4"/><circle cx="21" cy="11.5" r="2.1"/></g>`,
    path('M10.1 15.8c-.4-1.8-.2-3.6.6-4.7l.9 4.2zM21.9 15.8c.4-1.8.2-3.6-.6-4.7l-.9 4.2z')][pick(6, 61)];
  const props = [
    `<g>${path('M25.2 1.5h1.6V32h-1.6z', '#f3f1ea')}${path('M25.2 1.5h1.6v4h-1.6zM25.2 9.5h1.6v4h-1.6zM25.2 17.5h1.6v4h-1.6zM25.2 25.5h1.6v4h-1.6z', '#d9483b')}</g>`,
    `<g>${pole}<ellipse fill="#f3f4f1" cx="26" cy="5.4" rx="3.6" ry="1.5"/>${path('M22.4 5.4c0 .9 1.6 1.6 3.6 1.6s3.6-.7 3.6-1.6v.7c0 .9-1.6 1.6-3.6 1.6s-3.6-.7-3.6-1.6z', '#cfd4d2')}${rect('#232a2d', 23.4, 17.5, 5.2, 3.6, '.5')}${rect('#7fc7e8', 24.1, 18.1, 3.8, 2.4)}</g>`,
    `<g>${pole}${circ('#e9edec', 26, 4.6, 2.9)}${circ('#e8a33a', 26, 4.6, 1.9)}<path fill="#fff" opacity=".6" d="M25.1 3.6l1.6 1-1.6 1z"/></g>`,
    `<g>${line('#6f6a5e', '.9', 'M5.6 24.5 2.5 32M5.6 24.5V32M5.6 24.5 8.7 32')}${rect('#e8bb4f', 2.6, 17.4, 6, 6.2, '.6')}${rect('#232a2d', 3.6, 19.2, 2.3, 1.9)}${circ('#232a2d', 7.4, 20.2, 1.2)}${circ('#7fc7e8', 7.4, 20.2, '.55')}${path('M4 16.2h3.2v1.2H4z', '#cf9f34')}</g>`,
    `<g>${rect('#232a2d', 12.4, 25.2, 7.2, 5.2, '.7')}${rect('#7fc7e8', 13.1, 25.9, 5.8, 3.1)}${path('M14 27.6l1.3-1 1.2.8 1.4-1.2v2.3H14z', '#f08a24')}</g>${hand(12.4, 28.6)}${hand(19.6, 28.6)}`][prop] + (prop < 3 ? hand(26, 24.6) : '');
  const html = `<span class="avatar c${pick(6, 1) + 1} ${size}" aria-hidden="true"><svg viewBox="0 0 32 32">${prop === 3 ? props : ''}<path class="av-body" d="M4.5 32c0-6 4.6-9.4 11.5-9.4s11.5 3.4 11.5 9.4z"/>`
    + (pick(2, 2087) ? '' : path('M5.6 32c.3-4.6 2.6-7.8 7-8.9l1.6 8.9zM26.4 32c-.3-4.6-2.6-7.8-7-8.9L17.8 32z', '#f08a24') + path('M6.2 28.4h6.9l.2 1.3H6zM18.7 28.4h6.9l.2 1.3h-7.3z', '#eef2e8'))
    + path('M13.7 18.8h4.6v4.4L16 25.4l-2.3-2.2z', sk2) + circ(sk2, 10.3, 15.2, 1.35) + circ(sk2, 21.7, 15.2, 1.35) + `<ellipse fill="${sk}" cx="16" cy="14.6" rx="5.8" ry="6.5"/>`
    + (beard ? path('M10.3 15.9c.3 3.9 2.7 6.2 5.7 6.2s5.4-2.3 5.7-6.2c-.6 1.3-1.4 2-2.2 2.2-.9-.9-2.1-1.3-3.5-1.3s-2.6.4-3.5 1.3c-.8-.2-1.6-.9-2.2-2.2z') : '')
    + (acc === 1 ? path('M11.6 14.1h3.9l-.3 1.9c-.1.6-.6 1-1.2 1h-1c-.6 0-1.1-.4-1.2-1zM16.5 14.1h3.9l-.2 1.9c-.1.6-.6 1-1.2 1h-1c-.6 0-1.1-.4-1.2-1zM15.4 14.3h1.2v.6h-1.2z', '#1b2023') + '<path fill="#fff" opacity=".35" d="M12.2 14.5h1.2l-.9 1.2z"/>'
      : '<g fill="#2a2421"><circle cx="13.8" cy="15" r=".8"/><circle cx="18.2" cy="15" r=".8"/></g>' + line(hc, '.85', 'M12.7 13.1h2.2M17.1 13.1h2.2'))
    + line(sk2, '.8', 'M16 15.6v1.5')
    + (acc === 2 ? path('M13.2 17.7c1-1 1.9-1.1 2.8-.5.9-.6 1.8-.5 2.8.5-.4.7-1.2.9-1.8.6-.4-.2-.7-.4-1-.4s-.6.2-1 .4c-.6.3-1.4.1-1.8-.6z') : '')
    + line(beard ? '#e9c6ad' : '#9a5a48', '.85', 'M14.6 18.5q1.4 1 2.8 0') + hair + (prop === 3 ? '' : props) + '</svg></span>';
  avatarCache.set(ck, html);
  return html;
};

function mesaiDefteri() {
  const saved = {}, kept = {}, memos = {}, slid = new WeakSet();
  let index, syncing, syncAgain, chartTimer, netRaf, cropImg, pointers;
  const save = (k, v) => {
    try { const j = JSON.stringify(v); if (saved[k] !== j) localStorage.setItem(k, saved[k] = j); }
    catch (e) { delete saved[k]; console.error('Cihaza kaydedilemedi:', e); }
  };
  const entryIndex = list => {
    const n = list.length, src = Alpine.raw(list);
    if (index?.src === src && index.n === n) return index;
    const add2 = (map, k1, k2, e) => { let m = map.get(k1); if (!m) map.set(k1, m = new Map()); group(m, k2, e); };
    const month = new Map(), cal = new Map(), paid = new Map(), leave = new Map(), annual = new Map();
    for (const e of src) {
      add2(month, e.paidMonth || e.date.slice(0, 7), e.personId, e);
      if (!legacy(e)) add2(cal, e.date.slice(0, 7), e.personId, e);
      if (e.paidMonth) group(paid, e.paidMonth, e);
      if (isLeave(e.type)) { const s = leave.get(e.personId); s ? s.add(e.date) : leave.set(e.personId, new Set([e.date])); }
      if (e.type === 'izin-yillik') group(annual, e.personId, e);
    }
    return index = {src, n, month, cal, paid, leave, annual};
  };
  const memo = (name, key, fn) => {
    const m = memos[name];
    return m && m.key.length === key.length && m.key.every((k, i) => k === key[i]) ? m.value : (memos[name] = {key, value: fn()}).value;
  };

  return {
    today: new Date(), online: navigator.onLine, syncPending: 0, syncError: null, chief: CHIEF, chartMenu: false, chartCol: '', chartRh: '', appMenu: false, from: 'ledger', drawer: '', staffBack: false, sound: getItem('mesai-ses') !== '0', view: CHIEF ? 'chart' : 'ledger', people: [], entries: [], selectedId: null, chartPrev: null, photoId: null, crop: null, crew: 'yol', lockOpen: false,
    pat: null, patFirst: '', patMsg: '', newPattern: '', theme: document.documentElement?.dataset.theme || 'light', netShown: 0, year: new Date().getFullYear(), month: new Date().getMonth(),
    result: null, calcError: false, calcErrorMessage: '', modal: '', editingEntry: null, editingPerson: null,
    entryForm: {day: 1, ym: '', carry: false, mode: 'work', type: 'normal', hours: 2, hoursText: '2'}, hourPresets: [.5, 1, 1.5, 2, 3, 4],
    personForm: blankPerson(), toast: '', toastTimer: null, chartShow: {weekday: true, weekend: true, holiday: false, bayram: false, leave: false, ...read('mesai-tablo-goster')}, // / ve /tablo aynı seçimi kullanır
    unlockedIds: [], flashKey: '', flashIds: [], flashTimer: null, removePin: false,
    weekdays: 'PZT SAL ÇAR PER CUM CMT PAZ'.split(' '), dayNames: 'Pazar Pazartesi Salı Çarşamba Perşembe Cuma Cumartesi'.split(' '), restDayOptions: [1, 2, 3, 4, 5, 6, 0],
    // değer, ad, takvim/tablo kısaltması, açıklama
    leaveTypes: [['yillik', 'Yıllık izin', 'YILLIK', 'Y', 'Ücretli'], ['haftalik', 'Haftalık izin', 'HI', 'HI', 'Ücretli · hafta tatili yerine'], ['ucretsiz', 'Ücretsiz izin', 'ÜCRETSİZ', 'Ü', 'Günlük ücret kesilir'],
      ['rapor', 'Raporlu', 'RAPOR', 'R', 'Maaştan düşülür'], ['mazeret', 'Mazeret izni', 'MAZERET', 'M', 'Ücretli']].map(([v, label, short, mini, note]) => ({value: 'izin-' + v, label, short, mini, note})),
    entryTypes: [{value: 'normal', label: 'Normal'}, {value: 'holiday', label: 'Resmî tatil'}, {value: 'bayram', label: 'Bayram'}],
    chartTypes: [['weekday', 'Hafta içi'], ['weekend', 'Hafta tatili'], ['holiday', 'Resmî tatil'], ['bayram', 'Bayram'], ['leave', 'İzin']],
    themes: {light: 'Açık', dark: 'Koyu'},
    bdFx: fx('bd'),
    dlg: n => ({'x-show': `modal==='${n}'`, '@click.stop': '', 'aria-modal': 'true', role: 'dialog', 'aria-labelledby': n + '-title', ...fx('dlg')}),
    closer: {type: 'button', class: 'btn btn-icon close-button', '@click': 'closeModal()', 'aria-label': 'Kapat'},
    pad: t => ({':class': '{error:pat?.error}', '@pointerdown.prevent': `patDown($event,'${t}')`, '@pointermove.prevent': 'patMove($event)', '@pointerup': 'patUp()', '@pointercancel': 'patUp()'}),
    rowEv: Object.fromEntries('pointerdown pointerover contextmenu click'.split(' ').map(t => ['@' + t, 'cellEvent($event)'])),
    rtCells: Array.from({length: 15}, (_, i) => `<rect class="rt-cell c${i % 4}" style="--d:${i * 15}ms" x="${38 + i % 5 * 13}" y="${53 + (i / 5 | 0) * 11}" width="11" height="9"/>`).join(''),
    avatar,

    init() {
      document.addEventListener('touchstart', () => {}, {passive: true}); // iOS :active için
      document.addEventListener('pointerdown', e => { if (this.sound && e.target.closest('button,.day-cell,.cg-cell,select,input[type=date]')) sfx.tap(); }, {passive: true});
      this.$watch('drawer', (v, o) => { if (this.sound && !!v !== !!o) (v ? sfx.open : sfx.close)(); });
      this.$watch('modal', (v, o) => { if (this.sound && !!v !== !!o) (v ? sfx.open : sfx.close)(); });
      this.$watch('view', () => { if (this.sound) sfx.page(); });
      // Çekmece: sola çekince açılır, parmağı izler; sağa çekince ya da dışına dokununca kapanır
      let sx = 0, sy = 0, st = 0, mode = 0, el = null, base = 1, p = 1;
      const bg = () => document.querySelector('.drawer-bg');
      const mq = matchMedia('(orientation:portrait) and (max-width:760px)'), onMq = e => { if (e.matches && this.drawer === 'chart') this.drawer = ''; };
      mq.addEventListener ? mq.addEventListener('change', onMq) : mq.addListener?.(onMq);
      addEventListener('touchstart', e => {
        const name = this.view === 'chart' ? 'chart' : 'settings', t = e.touches[0];
        mode = (this.view === 'ledger' || this.view === 'chart') && !(this.chief && name === 'settings') && !this.modal && e.touches.length === 1 && !e.target.closest('.pattern-pad,input,select,textarea') ? 0 : -1;
        if (this.drawer && this.drawer !== name) mode = -1;
        if (name === 'chart' && matchMedia('(orientation:portrait) and (max-width:760px)').matches) mode = -1; // dik ekranda çizelge yok, ayarı da yok
        el = document.querySelector(`.drawer[data-d=${name}]`); base = this.drawer === name ? 0 : 1; sx = t.clientX; sy = t.clientY; st = e.timeStamp;
      }, {passive: true});
      addEventListener('touchmove', e => {
        if (mode < 0) return;
        const t = e.touches[0], dx = t.clientX - sx, dy = t.clientY - sy;
        if (!mode) { if (Math.abs(dx) > 10 && Math.abs(dx) > 1.5 * Math.abs(dy) && (base ? dx < 0 : dx > 0)) mode = 1; else if (Math.abs(dy) > 10) mode = -1; else return; el.style.transition = bg().style.transition = 'none'; }
        p = Math.min(1, Math.max(0, base + dx / el.offsetWidth));
        el.style.transform = `translateX(${p * 100}%)`; bg().style.opacity = 1 - p; bg().style.visibility = 'visible';
      }, {passive: true});
      const reset = () => { if (el) el.style.transition = el.style.transform = ''; bg()?.removeAttribute('style'); };
      addEventListener('touchcancel', () => { if (mode === 1) { mode = -1; reset(); } }, {passive: true});
      addEventListener('touchend', e => {
        if (mode !== 1) return; mode = -1;
        const v = (e.changedTouches[0].clientX - sx) / Math.max(1, e.timeStamp - st), open = v < -0.4 || (v <= 0.4 && p < 0.5);
        reset();
        this.drawer = open ? el.dataset.d : '';
      }, {passive: true});
      const P = read('mesai-defteri-people');
      if (P === null) { // örnek veri: gün + tür (normal/holiday/bayram) + saat
        const pre = ymOf(new Date()) + '-', T = {n: 'normal', h: 'holiday', b: 'bayram'};
        let k = 0;
        this.people = ['ali:Ali Demir:Harita mühendisi', 'emre:Emre Kaya:Harita teknikeri', 'hasan:Hasan Yıldız:Saha teknisyeni'].map(s => {
          const [id, name, role] = s.split(':');
          return {id: 'demo-' + id, name, role, netSalary: 65000, dailyHours: 7.5, restDay: 0, cumulativeTaxBase: 680000, example: true};
        });
        this.entries = ['ali 2n3 3h5 8n2.5 9h4 14b7 18n3 22h6 26n2', 'emre 1n2 8n3 17h4 19b5', 'hasan 3h4 15n2.5'].flatMap(s => {
          const [pid, ...xs] = s.split(' ');
          return xs.map(x => { const [, d, t, h] = x.match(/(\d+)(.)(.+)/); return {id: 'd' + ++k, personId: 'demo-' + pid, date: pre + p2(d), type: T[t], hours: +h}; });
        });
        this.persist();
      } else { this.people = valid(P); this.entries = valid(read('mesai-defteri-entries'), e => e.personId && /^\d{4}-\d{2}-\d{2}$/.test(e.date)); }
      this.selectedId = this.preferredId();

      const B = bulut, flush = () => B.flush().catch(() => {}), on = (t, f) => addEventListener(t, f);
      B.reset(this.people, this.entries);
      (B.onChange = () => { this.syncPending = B.pending; this.syncError = B.error; if (B.reachable !== null) this.online = B.reachable; })();
      B.onDrained = () => this.sync();
      B.onRejected = () => this.notify('Bir kayıt sunucuya kaydedilemedi');
      if (B.on) { this.sync(); B.listen(() => this.sync()); }
      let wake = 0;
      const resume = () => {
        const now = Date.now(); if (now - wake < 1000) return; wake = now;
        this.today = new Date();
        if (B.on) { flush(); this.sync(); }
      };
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') resume(); });
      window.addEventListener('focus', resume);
      window.addEventListener('pageshow', resume);
      // iptal edilen x-show geçişi hatası zararsız
      const cancelled = e => { if ((e.reason || e.error)?.isFromCancelledTransition) e.preventDefault(); };
      on('unhandledrejection', cancelled); on('error', cancelled);
      on('storage', () => { for (const k in saved) delete saved[k]; });
      on('online', () => { this.online = true; flush(); this.sync(); this.calculate(); });
      on('offline', () => { this.online = false; });
      // Tablo alanının genişliği izlenir: ilk ölçümde sığdır + bugüne kaydır; sonra yalnız genişlik değişince sığdır
      // (iOS'ta kaydırırken adres çubuğu yükseklik değiştirir; bu kaydırmayı sıfırlamamalı)
      let lastW = 0;
      const ro = new ResizeObserver(([x]) => { const w = Math.round(x.contentRect.width); if (!w || w === lastW) return; const first = !lastW; lastW = w; first ? this.chartScroll() : this.chartFit(); });
      this.$nextTick(() => { const g = document.querySelector('.chart-grid'); if (g) ro.observe(g); });
      on('pointerup', () => { this.selecting = false; });
      on('keydown', e => {
        if (this.view !== 'chart' || !this.sel || this.modal) return;
        if (e.key === 'Escape') this.sel = null;
        else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && !String(getSelection()).trim()) { e.preventDefault(); this.copySel(); }
      });
      this.$watch('chartShow', v => setItem('mesai-tablo-goster', JSON.stringify(v)), {deep: true});
      this.$watch('selectedId', id => { if (id && this.chartPrev === null) setItem('mesai-defteri-secili', id); this.calculate(); });
      this.$watch('month', () => { this.sel = null; this.calculate(); if (this.view === 'chart') this.chartScroll(); });
      this.$watch('year', () => this.calculate());
      this.$watch('view', v => { this.sel = null; if (v === 'chart') this.chartScroll(); });
      this.netShown = this.netSlip?.net || 0;
      this.$watch('netSlip', s => this.tweenNet(s?.net || 0));
      this.calculate();
      if ('serviceWorker' in navigator) on('load', () => navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).catch(() => {}));
    },
    preferredId() {
      const id = getItem('mesai-defteri-secili'), l = this.crewPeople;
      return l.some(p => p.id === id) ? id : l[0]?.id || null;
    },

    // '65.000,50', '65000,50', '65000.50' → 65000.5
    parseMoney(v) {
      let t = String(v ?? '').replace(/[^\d.,]/g, '');
      if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
      else if ((t.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(t)) t = t.replace(/\./g, '');
      const n = r2(parseFloat(t));
      return Number.isFinite(n) ? n : 0;
    },
    moneyInput(v) { const n = Number(v); return Number.isFinite(n) && n ? n.toLocaleString('tr-TR', {minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2}) : ''; },
    formatHours: v => hoursFmt.format(Number(v || 0)),
    fmtDays: v => daysFmt.format(v),
    money: v => v == null || !Number.isFinite(Number(v)) ? '—' : moneyFmt.format(Number(v)),
    firstName: n => { const w = (n || '').trim().split(/\s+/); return w.find(x => !x.endsWith('.')) || w[0] || ''; }, // 'A. Server' → Server

    get crewPeople() { return this.people.filter(p => teamOf(p) === this.crew); },

    get activePerson() { return this.people.find(p => p.id === this.selectedId) || null; },
    isLocked(p) { return this.hasLock(p) && !this.unlockedIds.includes(p.id); },
    hasLock: p => String(p?.pinHash || '').startsWith('pat:'),
    get salaryLocked() { return this.isLocked(this.activePerson); },
    get formLocked() { return !!this.editingPerson && this.isLocked(this.editingPerson); },
    async hashPin(id, pin) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`mesai:${id}:${pin}`)))].map(b => p2(b.toString(16))).join(''); },
    unlock(id) { if (id && !this.unlockedIds.includes(id)) this.unlockedIds.push(id); },
    lockSalary() { this.unlockedIds = this.unlockedIds.filter(id => id !== this.selectedId); },
    get dotCls() { const o = this.online, e = this.syncError; return {offline: !o || e, pending: o && !e && this.syncPending}; },

    // Desen: 3×3 nokta, en az 4
    patDown(e, target) { e.currentTarget.setPointerCapture?.(e.pointerId); this.pat = {target, seq: [], cur: null, error: false}; this.patMove(e); },
    patMove(e) {
      const p = this.pat; if (!p?.target) return;
      const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      p.cur = {x, y};
      const c = Math.floor(x * 3), rw = Math.floor(y * 3), i = rw * 3 + c, last = p.seq.at(-1);
      if (c < 0 || c > 2 || rw < 0 || rw > 2 || Math.hypot(x - (c + .5) / 3, y - (rw + .5) / 3) > .13 || p.seq.includes(i)) return;
      if (last != null) { // üstünden atlanan ara nokta da eklenir (0→2)
        const lr = Math.floor(last / 3), lc = last % 3, mid = (lr + rw) / 2 * 3 + (lc + c) / 2;
        if ((lr + rw) % 2 === 0 && (lc + c) % 2 === 0 && !p.seq.includes(mid)) p.seq.push(mid);
      }
      p.seq.push(i);
      navigator.vibrate?.(8);
    },
    async patUp() {
      const p = this.pat; if (!p?.target) return;
      const seq = p.seq.join('-'), target = p.target, a = this.activePerson;
      p.target = p.cur = null;
      if (p.seq.length < 4) { if (p.seq.length) this.patFail(target === 'set' ? 'En az 4 nokta birleştirin' : ''); }
      else if (target === 'unlock') {
        if ('pat:' + await this.hashPin(a.id, 'pat:' + seq) === a.pinHash) { this.unlock(a.id); this.pat = null; } else this.patFail('Desen hatalı');
      }
      else if (!this.patFirst) { this.patFirst = seq; this.patMsg = 'Onaylamak için deseni tekrar çizin'; this.pat = null; }
      else if (this.patFirst === seq) { this.newPattern = seq; this.patMsg = 'Desen hazır'; this.pat = null; }
      else { this.patFirst = ''; this.patFail('Desenler eşleşmedi, baştan çizin'); }
    },
    patFail(msg) {
      this.pat.error = true;
      if (msg) this.patMsg = msg;
      setTimeout(() => { if (this.pat?.error) this.pat = null; }, 600);
      navigator.vibrate?.([30, 40, 30]);
    },
    patXY: i => [(i % 3 + .5) / 3 * 100, (Math.floor(i / 3) + .5) / 3 * 100],
    patDot(i) { const [x, y] = this.patXY(i); return `left:${x}%;top:${y}%`; },
    patPoints() {
      const p = this.pat, s = p?.seq || [], pts = s.map(i => this.patXY(i).join());
      if (p?.target && p.cur && s.length) pts.push(`${p.cur.x * 100},${p.cur.y * 100}`);
      return pts.join(' ');
    },
    patOn(i) { return (this.pat?.seq || []).includes(i); },
    patReset() { this.patFirst = this.newPattern = ''; this.patMsg = 'Deseni çizin (en az 4 nokta)'; this.pat = null; },

    get syncLabel() {
      const n = this.syncPending;
      return !this.online ? 'ÇEVRİMDIŞI' + (n ? ` · ${n} BEKLİYOR` : '') : this.syncError ? 'HATA · YENİDEN DENENİYOR' : n ? 'KAYDEDİLİYOR…' : bulut.on ? 'KAYDEDİLDİ' : 'ÇEVRİMİÇİ';
    },

    get monthName() { return AYLAR[this.month]; },
    get monthDays() { return new Date(this.year, this.month + 1, 0).getDate(); },
    get monthKey() { return `${this.year}-${p2(this.month + 1)}`; },
    leaveOf(type) { return this.leaveTypes.find(t => t.value === type); },
    leaveLabel(type) { return this.leaveOf(type)?.label || 'İzin'; },
    get monthEntries() { return this.activePerson && entryIndex(this.entries).month.get(this.monthKey)?.get(this.selectedId) || []; },
    get calendarEntries() { return this.activePerson && entryIndex(this.entries).cal.get(this.monthKey)?.get(this.selectedId) || []; },
    get workEntries() { return this.monthEntries.filter(e => !isLeave(e.type)); },
    get leaveEntries() { return this.monthEntries.filter(e => isLeave(e.type)); },
    get hasExamples() { return this.people.some(p => p.example); },
    nextMonthKey(ym) { const [y, m] = nums(ym); return ymOf(new Date(y, m, 1)); },
    monthLabel(ym) { const [y, m] = nums(ym); return AYLAR[m - 1] + ' ' + y; },
    dateKey(day) { return `${this.monthKey}-${p2(day)}`; },

    get netSlip() {
      const p = this.activePerson, r = this.result; if (!p || !r) return null;
      const salary = Number(p.netSalary) || 0;
      return {salary, lines: r.lines, net: r.net};
    },
    get unpaidDays() { return this.leaveEntries.filter(e => e.type === 'izin-ucretsiz' || e.type === 'izin-rapor').length; },
    get deductedDays() { return this.result?.deductedDays || 0; },
    get unpaidDeduction() { return this.result?.deduction || 0; },

    get breakdown() {
      const p = this.activePerson; if (!p) return [];
      return memo('breakdown', [p, p.id, p.dailyHours, p.restDay, entryIndex(this.entries), this.year, this.month], () => this.buildBreakdown(p));
    },
    buildBreakdown(p) {
      const rows = [['weekday', 'Hafta içi', 'normal', 'hafta-ici'], ['weekend', 'Hafta tatili', 'rest', 'hafta-tatili'], ['holiday', 'Resmî tatil', 'holiday', 'resmi-tatil'], ['bayram', 'Bayram', 'bayram', 'bayram'], ['overflow', '7,5 saati aşan (tatil)', 'normal', 'tatil-asim']]
        .map(([key, label, cls, satir]) => ({key, label, cls, satir, hours: 0}));
      let carry = 0;
      for (const e of this.workEntries) {
        const parts = this.parts(e, p);
        if (e.paidMonth) carry += legacy(e) ? Number(e.hours) || 0 : sumH(parts); // önceki aydan, ayrı satırda
        else for (const x of parts) rows.find(r => r.satir === x.satir).hours += x.saat;
      }
      if (carry) rows.push({key: 'carry', label: 'Önceki aydan', cls: 'normal', hours: carry});
      const out = rows.filter(r => r.key !== 'overflow' || r.hours).map(({satir, ...r}) => ({...r, days: r.hours / dailyOf(p)}));
      for (const t of this.leaveTypes) {
        const n = this.leaveEntries.filter(e => e.type === t.value).length;
        if (n) out.push({key: t.value, label: t.label, cls: 'leave ' + t.value, hours: 0, days: n, leave: true});
      }
      return out;
    },
    get breakdownTotal() { return this.breakdown.reduce((s, r) => s + (r.leave ? 0 : r.hours), 0); },

    leaveSet(pid) { return entryIndex(this.entries).leave.get(pid) || new Set(); },
    // haftada izin varsa hafta tatili çalışması normal gün
    restLost(e, p) { return !!p && e.type === 'normal' && !e.paidMonth && hesapla.izinliHafta(e.date, this.leaveSet(p.id)); },
    parts(e, p) { return hesapla.parcala(e, {gunluk: dailyOf(p), haftaTatili: restOf(p), izinler: this.leaveSet(p.id)}); },
    paidHours(e, p) { return !p || isLeave(e.type) ? Number(e.hours) || 0 : sumH(this.parts(e, p)); },

    calculate() {
      const p = this.activePerson;
      this.calcError = false;
      if (!p) return this.result = null;
      this.calcErrorMessage = '';
      try {
        this.result = hesapla({netSalary: Number(p.netSalary) || 0, dailyHours: dailyOf(p), restDay: restOf(p),
          entries: this.workEntries.map(({date, type, hours, paidMonth}) => ({date, type, hours, paidMonth})), leaveDates: [...this.leaveSet(p.id)], unpaidDays: this.unpaidDays, monthDays: this.monthDays});
      } catch (e) {
        this.result = null; this.calcError = true; this.calcErrorMessage = e instanceof Error ? e.message : 'Hesaplanamadı';
        console.error('Hesaplama hatası:', e);
      }
    },

    // Yıllık izin: İş K. md. 53–56
    leaveDayCounts(e, p) { return toDate(e.date).getDay() !== restOf(p) && !holidayOf(e.date); },
    get hasLeave() { return !!this.leaveBalance && !this.leaveBalance.noStart; },
    get leaveBalance() {
      const p = this.activePerson; if (!p) return null;
      return memo('leave', [p, p.id, p.startDate, p.leaveCarry, p.restDay, this.today, entryIndex(this.entries)], () => this.buildLeaveBalance(p));
    },
    buildLeaveBalance(p) {
      const sd = String(p.startDate || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(sd)) return {noStart: true};
      const [sy, sm, sdd] = nums(sd), now = this.today, rate = k => k < 5 ? 14 : k < 15 ? 20 : 26;
      const years = Math.max(0, now.getFullYear() - sy - (new Date(now.getFullYear(), sm - 1, sdd) > now));
      let earned = 0;
      for (let k = 1; k <= years; k++) earned += rate(k);
      const carry = Number(p.leaveCarry) || 0, all = entryIndex(this.entries).annual.get(p.id) || [], used = all.filter(e => this.leaveDayCounts(e, p)).length;
      return {years, earned, carry, used, skipped: all.length - used, left: earned + carry - used, nextRate: rate(years + 1), next: longDate.format(new Date(sy + years + 1, sm - 1, sdd)), start: longDate.format(toDate(sd))};
    },

    // ── Ekip tablosu ──
    get chartTodayDay() { const t = this.today; return t.getFullYear() === this.year && t.getMonth() === this.month ? t.getDate() : 0; },
    get chartLead() {
      const mk = this.monthKey, set = new Set();
      for (const e of entryIndex(this.entries).paid.get(mk) || []) if (!legacy(e) && e.date.slice(0, 7) !== mk && !isLeave(e.type)) set.add(e.date);
      if (!set.size) return [];
      const ds = [...set].sort(), span = Math.round((new Date(this.year, this.month, 0) - toDate(ds[0])) / 864e5) + 1;
      return span <= 14 ? Array.from({length: span}, (_, k) => iso(toDate(ds[0], k))) : ds;
    },
    get chartLegacy() { return (entryIndex(this.entries).paid.get(this.monthKey) || []).some(legacy); },
    get chartDays() { return memo('chartDays', [this.year, this.month, this.today, entryIndex(this.entries)], () => this.buildChartDays()); },
    buildChartDays() {
      const wd = 'Pz Pt Sa Ça Pe Cu Ct'.split(' '), today = this.chartTodayDay, lead = this.chartLead, hol = k => holidayOf(k) ? 'hol-' + holidayOf(k)[0] : '';
      return lead.map((k, i) => ({key: k, day: nums(k)[2], lead: true, wd: AYLAR[nums(k)[1] - 1].slice(0, 3), cls: ['lead', i === lead.length - 1 ? 'lead-end' : '', hol(k)].join(' ')}))
        .concat(Array.from({length: this.monthDays}, (_, i) => {
          const d = i + 1, k = this.dateKey(d);
          return {key: k, day: d, wd: wd[new Date(this.year, this.month, d).getDay()], cls: [hol(k), d === today ? 'today' : ''].join(' ')};
        }));
    },
    get chartRows() {
      const s = this.chartShow, key = [this.year, this.month, this.today, entryIndex(this.entries), this.flashKey, this.flashIds, s.weekday, s.weekend, s.holiday, s.bayram, s.leave];
      for (const p of this.crewPeople) key.push(p, p.id, p.name, p.photo, p.restDay, p.dailyHours);
      return memo('chartRows', key, () => this.buildChartRows());
    },
    buildChartRows() {
      const mk = this.monthKey, today = this.chartTodayDay, show = this.chartShow, cols = this.chartDays, {flashKey, flashIds, formatHours: fh} = this;
      const byPerson = entryIndex(this.entries).month.get(mk) || new Map(), colDay = cols.map(c => toDate(c.key).getDay());
      return this.crewPeople.map((p, i) => {
        const rest = restOf(p), own = byPerson.get(p.id) || [], byDate = new Map(), isRest = e => toDate(e.date).getDay() === rest, flashOn = flashIds.includes(p.id);
        let carry = 0, total = 0;
        for (const e of own) {
          if (e.paidMonth && legacy(e)) { if (!isLeave(e.type)) carry += this.paidHours(e, p); }
          else if (!e.paidMonth || e.date.slice(0, 7) !== mk) group(byDate, e.date, e);
        }
        const cat = e => e.type === 'fazla' || e.type === 'normal' && (e.paidMonth || !isRest(e)) ? 'weekday' : e.type === 'normal' ? 'weekend' : e.type;
        const isRestWork = e => e.type === 'normal' && !e.paidMonth && isRest(e) && !this.restLost(e, p);
        const restParts = e => { const ps = this.parts(e, p), ht = sumH(ps.filter(x => x.satir === 'hafta-tatili')); return {weekend: ht, weekday: sumH(ps) - ht}; };
        const shown = e => {
          if (!isRestWork(e)) return show[cat(e)] ? this.paidHours(e, p) : 0;
          const r = restParts(e); return (show.weekend ? r.weekend : 0) + (show.weekday ? r.weekday : 0);
        };
        for (const e of own) if (!isLeave(e.type)) total += shown(e);
        const cells = cols.map((col, ci) => {
          const d = col.day, list = byDate.get(col.key) || [], work = list.filter(x => !isLeave(x.type)), e = list.find(x => isLeave(x.type)) || work[0];
          const cls = [colDay[ci] === rest ? 'rest' : '', !col.lead && d === today ? 'today' : '', col.lead ? 'lead' : '', col.lead && col.cls.includes('lead-end') ? 'lead-end' : '', flashOn && flashKey === col.key ? 'just-saved' : ''];
          let text = '';
          if (work.length > 1) {
            const sum = work.reduce((s, x) => s + shown(x), 0);
            if (sum > 0) {
              const k = work.find(x => shown(x) > 0), c = cat(k);
              cls.push(c === 'weekend' && show.weekend ? 'weekend' : k.type === 'fazla' || c === 'weekend' ? 'normal' : k.type);
              text = fh(sum);
            }
          } else if (e && isLeave(e.type)) { if (show.leave) { cls.push('leave'); text = this.leaveOf(e.type)?.mini || 'İ'; } }
          else if (e && isRestWork(e)) { // 'HT+2', 'HT' ya da '2'
            const x = r2(restParts(e).weekday);
            if (show.weekend) { cls.push('weekend'); text = x > 0 && show.weekday ? 'HT+' + fh(x) : 'HT'; }
            else if (show.weekday && x > 0) { cls.push('normal'); text = fh(x); }
          } else if (e && show[cat(e)]) {
            cls.push(cat(e) === 'weekend' ? 'weekend' : e.type === 'fazla' ? 'normal' : e.type);
            text = fh(this.paidHours(e, p));
          }
          return {key: col.key, day: d, lead: !!col.lead, cls: cls.join(' '), text};
        });
        return {id: p.id, i, name: p.name, first: this.firstName(p.name), av: avatar(p), cells, carry: carry ? fh(carry) : '', total: total ? fh(total) : ''};
      });
    },

    // ── Takvim ──
    cellText(c) {
      const x = r2(c.hours - this.restHours);
      return !c.restWork ? this.formatHours(c.hours) : x > 0 ? 'HT +' + this.formatHours(x) : 'HT';
    },
    get calendarCells() {
      const p = this.activePerson;
      return memo('calendar', [p, p?.id, p?.restDay, p?.dailyHours, this.selectedId, this.year, this.month, this.today, entryIndex(this.entries), this.flashKey, this.flashIds], () => this.buildCalendarCells());
    },
    buildCalendarCells() {
      const p = this.activePerson, sel = this.selectedId, mk = this.monthKey, {year: Y, month: M, flashKey} = this;
      const start = (new Date(Y, M, 1).getDay() + 6) % 7, days = this.monthDays, prevDays = new Date(Y, M, 0).getDate();
      const rest = restOf(p), todayDay = this.chartTodayDay, flashOn = this.flashIds.includes(sel), byDate = new Map(), inbound = new Map();
      for (const e of this.calendarEntries) group(byDate, e.date, e);
      if (p) for (const e of entryIndex(this.entries).paid.get(mk) || []) if (e.personId === sel && !legacy(e) && e.date.slice(0, 7) < mk && !isLeave(e.type)) group(inbound, e.date, e);
      const paidSum = l => l.reduce((s, e) => s + this.paidHours(e, p), 0);
      return Array.from({length: Math.ceil((start + days) / 7) * 7}, (_, i) => {
        const day = i - start + 1, current = day > 0 && day <= days, actual = day < 1 ? prevDays + day : day > days ? day - days : day;
        const dt = new Date(Y, M, day), dk = current ? this.dateKey(day) : '', dIso = iso(dt);
        const all = current ? byDate.get(dk) || [] : [], entries = all.filter(e => !isLeave(e.type)), leave = all.find(e => isLeave(e.type));
        const h = holidayOf(dIso), inb = !current && day < 1 ? inbound.get(dIso) || [] : [], isRest = dt.getDay() === rest, has = t => entries.some(e => e.type === t);
        return {
          key: `${dt.getFullYear()}-${dt.getMonth()}-${actual}`, // 0 tabanlı ay; yalnız x-for anahtarı
          inbound: inb[0] || null, inboundText: inb.length ? this.formatHours(paidSum(inb)) : '',
          day: actual, current, weekend: isRest, special: h?.[0] || '', specialName: h?.[1] || '',
          today: current && day === todayDay, flash: current && flashKey === dk && flashOn,
          entryCount: entries.length, hours: paidSum(entries), moved: entries.some(e => e.paidMonth),
          restWork: current && isRest && entries.some(e => e.type === 'normal' && !this.restLost(e, p)),
          hasHoliday: has('holiday'), hasBayram: has('bayram'), leave: leave?.type || '', leaveShort: leave ? this.leaveOf(leave.type)?.short : '',
        };
      });
    },
    dayOption(day) { return p2(day) + '  /  ' + this.weekdayFor(day); },
    weekdayFor(day) { return this.weekdays[(this.formDate(day).getDay() + 6) % 7]; },

    // ── Kayıt penceresi ──
    get ef() { return this.entryForm; },
    formDate(day) { const [y, m] = nums(this.entryForm.ym || this.monthKey); return new Date(y, m - 1, day); },
    get formMonthDays() { const d = this.formDate(1); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); },
    get formMonthLabel() { const d = this.formDate(1); return AYLAR[d.getMonth()] + ' ' + d.getFullYear(); },
    defaultType: date => holType(date) || 'normal',
    openMulti() {
      if (!this.crewPeople.length) return;
      const now = new Date(), day = now.getFullYear() === this.year && now.getMonth() === this.month ? now.getDate() : 1;
      this.newEntry({day, ym: this.monthKey, carry: false, mode: 'work', multi: true, people: this.selectedId ? [this.selectedId] : [], type: this.defaultType(this.dateKey(day))}, 2);
    },
    toggleMultiPerson(id) { const l = this.entryForm.people; this.entryForm.people = l.includes(id) ? l.filter(x => x !== id) : [...l, id]; },
    get pastMonths() { return Array.from({length: 12}, (_, i) => ymOf(new Date(this.year, this.month - 1 - i, 1))); },
    openCarry() {
      if (!this.activePerson) return;
      const ym = this.pastMonths[0], [y, m] = nums(ym);
      this.newEntry({day: new Date(y, m, 0).getDate(), ym, carry: false, past: true, payMonth: this.monthKey, moved: true, mode: 'work', type: 'normal', restWorked: false});
    },
    openEntry(day) {
      if (!this.activePerson) return;
      const k = this.dateKey(day), ex = this.calendarEntries.find(e => e.date === k);
      ex ? this.editEntry(ex) : this.newEntry({day, ym: this.monthKey, carry: false, mode: 'work', type: this.defaultType(k), restWorked: false, moved: false});
    },
    newEntry(form, hours) {
      this.editingEntry = null;
      this.entryForm = {...form, hours: 0, hoursText: ''};
      this.setHours(hours ?? (this.restMode ? 0 : 2)); // özel günde ek saat 0
      this.modal = 'entry';
    },
    editEntry(entry) {
      const leave = isLeave(entry.type), paid = !legacy(entry) && !!entry.paidMonth, h = Number(entry.hours) || 0;
      this.editingEntry = entry;
      this.entryForm = {moved: paid, past: paid && this.monthKey === entry.paidMonth, payMonth: paid ? entry.paidMonth : '', day: Number(entry.date.slice(-2)), ym: entry.date.slice(0, 7), carry: legacy(entry),
        mode: leave ? 'leave' : 'work', type: entry.type, hours: 0, hoursText: '', restWorked: !leave && entry.type !== 'fazla'};
      // özel günde kayıtlı saat = günlük saat + ek; pencerede yalnız ek
      this.setHours(this.restOn ? Math.max(0, r2(h - this.restHours)) : h);
      this.modal = 'entry';
    },
    setMode(mode) {
      const f = this.entryForm, l = isLeave(f.type);
      f.mode = mode;
      f.type = mode === 'leave' ? l ? f.type : 'izin-yillik' : l ? 'normal' : f.type;
    },
    setHours(h) { this.entryForm.hours = h; this.entryForm.hoursText = String(h).replace('.', ','); },
    parseHours() { this.entryForm.hours = num(this.entryForm.hoursText) || 0; },
    get restHours() { return dailyOf(this.activePerson); },
    get isRestDay() { return !this.entryForm.carry && this.formDate(Number(this.entryForm.day)).getDay() === restOf(this.activePerson); },
    get formIso() { return iso(this.formDate(Number(this.entryForm.day))); },
    get dayKind() { const f = this.entryForm; return f.carry ? 'normal' : holType(f.day ? this.formIso : '') || (this.isRestDay ? 'rest' : 'normal'); },
    get restMode() { const f = this.entryForm; return !f.multi && !f.carry && f.mode !== 'leave' && this.dayKind !== 'normal'; },
    get restOn() { return this.restMode && this.entryForm.restWorked; },
    get restWeekLost() { return this.dayKind === 'rest' && !!this.entryForm.day && hesapla.izinliHafta(this.formIso, this.leaveSet(this.selectedId)); },
    get dayKindInfo() {
      return {
        rest: ['Hafta tatilinde çalışıldı', this.restWeekLost ? 'ödenmez · haftada izin var' : '×1,5', 'rest'],
        holiday: ['Resmî tatilde çalışıldı', '×1', 'holiday'],
        bayram: ['Bayramda çalışıldı', '×2', 'bayram'],
      }[this.dayKind] || ['', '', ''];
    },

    saveEntry() {
      const f = this.entryForm, a = this.activePerson, ed = this.editingEntry, say = m => this.notify(m), bad = () => say('Geçerli bir süre girin');
      if (f.multi) return this.saveMulti();
      if (!a) return;
      const leave = f.mode === 'leave' && !f.carry, rest = this.restMode, ym = f.ym || this.monthKey, date = `${ym}-${p2(f.day)}`;
      if (leave && f.type === 'izin-yillik' && !this.leaveDayCounts({date}, a)) return say('Hafta tatili ve resmî tatil yıllık izinden sayılmaz');
      if (!f.carry && !leave && !rest) f.type = 'normal';
      const text = f.hoursText; // boşsa hazır düğmeyle seçilen değer
      let hours = leave ? 0 : text == null || String(text).trim() === '' ? Number(f.hours) : num(text);
      if (rest && f.restWorked) {
        if (!Number.isFinite(hours) || hours < 0) return bad();
        hours += this.restHours;
        f.type = this.dayKind === 'rest' ? 'normal' : this.dayKind;
      } else if (rest) f.type = 'fazla'; // gün ayrıca ödendi
      if (!leave && (!Number.isFinite(hours) || hours <= 0)) return bad();
      if (leave && !isLeave(f.type)) f.type = 'izin-yillik';
      if (!f.carry && hours > 24) return say('Günlük en fazla 24 saat girilebilir');
      f.hours = r2(hours);
      const day = Number(f.day), sid = this.selectedId;
      if (!f.carry && !(Number.isInteger(day) && day >= 1 && day <= this.formMonthDays)) return say('Geçerli bir gün seçin');
      if (f.past) f.moved = true;
      const moved = !!f.moved && !leave, same = e => e.personId === sid && e.date === date;
      const twin = f.past && !ed && this.entries.find(e => same(e) && e.paidMonth === (f.payMonth || this.monthKey));
      if (twin) { say('Bu günün kaydı açıldı'); return this.editEntry(twin); }
      if (!f.carry && this.entries.some(e => same(e) && e.id !== ed?.id && !!e.paidMonth === moved)) return say('Bu güne ait bir kayıt zaten var');
      const entry = {id: ed?.id || uid('m', 5), personId: sid, date, type: f.type, hours: Number(f.hours),
        ...(f.carry ? {paidMonth: ed?.paidMonth || this.monthKey} : moved ? {paidMonth: f.payMonth || this.nextMonthKey(ym)} : {})};
      if (ed) this.entries = this.entries.map(e => e.id === entry.id ? entry : e);
      else this.entries.push(entry);
      this.saved(entry, leave ? this.leaveLabel(entry.type) + ' kaydedildi' : 'Mesai kaydedildi');
    },
    saved(e, msg) {
      this.persist(); this.closeModal(); this.calculate();
      if (!e.paidMonth) this.flash(e.date, [e.personId]);
      this.notify(msg);
    },
    // ekibe kayıt: o gün kaydı olan atlanır
    saveMulti() {
      const f = this.entryForm, leave = f.mode === 'leave', hours = leave ? 0 : num(f.hoursText ?? f.hours);
      if (!f.people.length) return this.notify('En az bir personel seçin');
      if (!leave && !(hours > 0 && hours <= 24)) return this.notify('Geçerli bir süre girin');
      const date = `${f.ym || this.monthKey}-${p2(f.day)}`, wd = toDate(date).getDay(), skipped = [];
      let added = 0;
      for (const personId of f.people) {
        const p = this.people.find(x => x.id === personId);
        if (this.entries.some(e => e.personId === personId && e.date === date)) { skipped.push(p?.name); continue; }
        // hafta tatiline denk gelen normal mesaiye günlük saat eklenir
        this.entries.push({id: uid('m', 5), personId, date, type: f.type, hours: r2(!leave && f.type === 'normal' && wd === restOf(p) ? dailyOf(p) + hours : hours)});
        added++;
      }
      this.persist(); this.closeModal(); this.calculate(); this.flash(date, f.people);
      this.notify(skipped.length ? `${added} kişiye eklendi · ${skipped.join(', ')} için o gün kayıt var` : `${added} kişiye ${leave ? this.leaveLabel(f.type).toLocaleLowerCase('tr-TR') : 'mesai'} eklendi`);
    },
    deleteEntry() {
      const gone = this.editingEntry; if (!gone) return;
      this.entries = this.entries.filter(e => e.id !== gone.id);
      this.saved(gone, 'Kayıt silindi');
    },

    // ── Personel ──
    go(v) { this.from = this.drawer ? 'settings' : 'ledger'; this.drawer = ''; this.view = v; },
    back() { this.view = 'ledger'; this.from = 'ledger'; },
    selectPerson(id) { if (CHIEF) return; this.selectedId = id; this.view = 'ledger'; },
    openPersonForm(person = null) {
      this.editingPerson = person; this.removePin = this.lockOpen = false; this.patReset();
      this.personForm = person ? {restDay: 0, team: 'yol', ...person} : blankPerson(this.crew);
      this.modal = 'person';
    },
    async savePerson() {
      const pf = this.personForm, ed = this.editingPerson, name = String(pf.name || '').trim(), locked = this.formLocked;
      if (!name) return;
      if (this.patFirst && !this.newPattern) return this.notify('Deseni onaylamak için tekrar çizin');
      const rec = {id: ed?.id || uid('p', 4), name, role: String(pf.role || '').trim(), team: teamOf(pf), netSalary: Number(pf.netSalary) >= 0 ? Number(pf.netSalary) : 65000, dailyHours: Number(pf.dailyHours) || 7.5,
        restDay: Number(pf.restDay) || 0, cumulativeTaxBase: Number(pf.cumulativeTaxBase) || 0, startDate: String(pf.startDate || ''), leaveCarry: Number(pf.leaveCarry) || 0, example: false,
        ...(pf.photo !== undefined && {photo: pf.photo || ''})};
      if (locked) { rec.netSalary = ed.netSalary; rec.cumulativeTaxBase = ed.cumulativeTaxBase; } // kilitliyken maaş değişmez
      if (this.newPattern && !locked) { rec.pinHash = 'pat:' + await this.hashPin(rec.id, 'pat:' + this.newPattern); this.unlock(rec.id); }
      else if (ed?.pinHash && !(this.removePin && !locked)) rec.pinHash = ed.pinHash;
      if (ed) this.people = this.people.map(p => p.id === rec.id ? rec : p);
      else { this.people.push(rec); this.selectedId = rec.id; }
      this.persist(); this.closeModal(); this.view = 'ledger'; this.calculate();
      this.notify(ed ? 'Personel bilgileri güncellendi' : 'Personel eklendi');
    },
    dropPeople(ids, msg) {
      this.people = this.people.filter(p => !ids.has(p.id));
      this.entries = this.entries.filter(e => !ids.has(e.personId));
      if (ids.has(this.selectedId)) this.selectedId = this.people[0]?.id || null;
      this.persist(); this.calculate(); this.notify(msg);
    },
    removePerson(person) { if (confirm(`${person.name} ve tüm kayıtları silinsin mi?`)) this.dropPeople(new Set([person.id]), 'Personel silindi'); },
    clearExamples() { if (this.hasExamples && confirm('Örnek veriler silinsin mi?')) this.dropPeople(new Set(this.people.filter(p => p.example).map(p => p.id)), 'Örnek veriler silindi'); },

    // ── Fotoğraf ──
    get photoPerson() { return this.people.find(p => p.id === this.photoId) || null; },
    formPhoto() { const id = this.editingPerson?.id; if (id) { this.closeModal(); this.openPhoto(id); } },
    openPhoto(id) { this.photoId = id; this.modal = 'photo'; },
    setPersonPhoto(id, photo) { this.people = this.people.map(p => p.id === id ? {...p, photo} : p); this.persist(); this.notify(photo ? 'Fotoğraf güncellendi' : 'Fotoğraf kaldırıldı'); },
    putPhoto(back, url) { if (back === 'photo' && this.photoId) this.setPersonPhoto(this.photoId, url); else { this.personForm = {...this.personForm, photo: url}; return true; } },
    pickPhoto(ev) {
      const f = ev.target.files?.[0];
      ev.target.value = '';
      if (!f) return;
      if (f.type === 'image/gif') return this.pickGif(f);
      const url = URL.createObjectURL(f), img = new Image();
      img.onload = () => { cropImg = img; this.crop = {src: url, w: img.width, h: img.height, zoom: 1, x: 0, y: 0, back: this.modal}; this.modal = 'crop'; this.$nextTick(() => this.cropReset()); };
      img.onerror = () => { URL.revokeObjectURL(url); this.notify('Fotoğraf okunamadı'); };
      img.src = url;
    },
    async pickGif(f) {
      if (f.size > 15 * 1024 * 1024) return this.notify('GIF en fazla 15 MB olabilir');
      const back = this.modal;
      this.notify('GIF yükleniyor…');
      try { if (this.putPhoto(back, await bulut.uploadPhoto(f, back === 'photo' && this.photoId || this.personForm?.id || 'yeni'))) this.notify('GIF eklendi'); }
      catch { this.notify('GIF yüklenemedi, bağlantıyı kontrol edin'); }
    },
    cropBox() { return this.$refs.cropBox?.clientWidth || 300; },
    cropScale() { const c = this.crop; return this.cropBox() / Math.min(c.w, c.h) * c.zoom; },
    cropClamp() { const c = this.crop, V = this.cropBox(), s = this.cropScale(); c.x = Math.min(0, Math.max(V - c.w * s, c.x)); c.y = Math.min(0, Math.max(V - c.h * s, c.y)); },
    // ortalanır; portrede yüz için biraz yukarıdan
    cropReset() { const c = this.crop, V = this.cropBox(), s = this.cropScale(); c.x = (V - c.w * s) / 2; c.y = (V - c.h * s) * (c.h > c.w ? .3 : .5); this.cropClamp(); },
    get cropStyle() { const c = this.crop; if (!c) return ''; const s = this.cropScale(); return `width:${c.w * s}px;height:${c.h * s}px;transform:translate(${c.x}px,${c.y}px)`; },
    setCropZoom(z, cx, cy) {
      const c = this.crop, V = this.cropBox(), s0 = this.cropScale();
      cx ??= V / 2; cy ??= V / 2;
      const ix = (cx - c.x) / s0, iy = (cy - c.y) / s0;
      c.zoom = Math.min(4, Math.max(1, z));
      const s1 = this.cropScale();
      c.x = cx - ix * s1; c.y = cy - iy * s1;
      this.cropClamp();
    },
    cropDown(e) { e.currentTarget.setPointerCapture?.(e.pointerId); (pointers ||= new Map()).set(e.pointerId, {x: e.clientX, y: e.clientY}); },
    cropMove(e) {
      const m = pointers; if (!m?.has(e.pointerId)) return;
      const prev = m.get(e.pointerId), cur = {x: e.clientX, y: e.clientY};
      if (m.size === 1) { this.crop.x += cur.x - prev.x; this.crop.y += cur.y - prev.y; this.cropClamp(); }
      else if (m.size === 2) { // iki parmak: mesafe oranında
        const o = [...m].find(([k]) => k !== e.pointerId)[1], d0 = Math.hypot(prev.x - o.x, prev.y - o.y), r = e.currentTarget.getBoundingClientRect();
        if (d0 > 0) this.setCropZoom(this.crop.zoom * Math.hypot(cur.x - o.x, cur.y - o.y) / d0, (cur.x + o.x) / 2 - r.left, (cur.y + o.y) / 2 - r.top);
      }
      m.set(e.pointerId, cur);
    },
    cropUp(e) { pointers?.delete(e.pointerId); },
    cropWheel(e) { const r = e.currentTarget.getBoundingClientRect(); this.setCropZoom(this.crop.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX - r.left, e.clientY - r.top); },
    cropCancel() { const back = this.crop?.back; URL.revokeObjectURL(this.crop?.src); this.crop = pointers = cropImg = null; this.modal = back || ''; return back; },
    cropSave() {
      const c = this.crop, s = this.cropScale(), V = this.cropBox(), cv = document.createElement('canvas'), g = cv.getContext('2d');
      cv.width = cv.height = 480;
      g.imageSmoothingQuality = 'high';
      g.drawImage(cropImg, -c.x / s, -c.y / s, V / s, V / s, 0, 0, 480, 480);
      let q = .85, d = cv.toDataURL('image/jpeg', q);
      while (d.length > 100000 && q > .4) d = cv.toDataURL('image/jpeg', q -= .1);
      this.putPhoto(this.cropCancel(), d);
    },

    // ── Görünüm ──
    toggleTheme(ev, to) {
      const r = document.documentElement, b = ev?.currentTarget?.getBoundingClientRect(), order = Object.keys(this.themes), t = to || order[(order.indexOf(this.theme) + 1) % order.length];
      if (t === this.theme) return;
      if (b) {
        const x = b.left + b.width / 2, y = b.top + b.height / 2, set = (k, v) => r.style.setProperty(k, v + 'px');
        set('--vx', x); set('--vy', y); set('--vr', Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)));
      }
      const meta = (n, v) => document.querySelector(`meta[name=${n}]`)?.setAttribute('content', v);
      const apply = () => {
        this.theme = r.dataset.theme = t;
        setItem('mesai-tema', t);
        meta('theme-color', {light: '#ece5d3', dark: '#1d1b17'}[t]);
        meta('apple-mobile-web-app-status-bar-style', t === 'light' ? 'default' : 'black-translucent');
      };
      if (document.startViewTransition && !calm()) document.startViewTransition(apply).ready.catch(() => {});
      else apply();
    },
    slideMonth(dir) {
      if (calm()) return;
      const rm = el => el.classList.remove('slide-next', 'slide-prev');
      this.$nextTick(() => document.querySelectorAll('.day-grid,.cg-table').forEach(el => {
        rm(el);
        if (!el.getClientRects().length) return; // gizli sekme
        if (!slid.has(el)) { slid.add(el); el.addEventListener('animationend', e => { if (e.target === el && e.animationName.startsWith('slide-')) rm(el); }); }
        void el.offsetWidth; // animasyon baştan
        el.classList.add(dir > 0 ? 'slide-next' : 'slide-prev');
      }));
    },
    tweenNet(to) {
      const from = Number(this.netShown) || 0;
      to = Number(to) || 0;
      if (from === to) return;
      cancelAnimationFrame(netRaf);
      if (calm() || !from) return this.netShown = to;
      const t0 = performance.now();
      const step = now => {
        const k = Math.min(1, (now - t0) / 550);
        this.netShown = r2(from + (to - from) * (1 - (1 - k) ** 3));
        if (k < 1) return netRaf = requestAnimationFrame(step);
        this.netShown = to;
        const n = this.$refs.net;
        if (n) { n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump'); }
      };
      netRaf = requestAnimationFrame(step);
    },
    chartCell(id, c) {
      if (CHIEF) return;
      const e = c.lead && this.entries.find(x => x.personId === id && x.date === c.key && x.paidMonth === this.monthKey);
      if (c.lead && !e) return;
      if (this.chartPrev === null) this.chartPrev = this.selectedId || '';
      this.selectedId = id;
      e ? this.editEntry(e) : this.openEntry(c.day);
    },
    chartGrid() { const g = document.querySelector('.chart-grid'); return g?.clientWidth ? g : null; },
    // Gün sütunları alana tam sığar (64 ad + 77 önceki ay + 68 toplam)
    chartFit() {
      const g = this.chartGrid(); if (!g) return;
      const ph = matchMedia('(pointer:coarse)').matches, w = g.clientWidth - 132 - (this.chartLegacy ? 77 : 0) - 2, d = this.chartDays.length;
      if (ph) { // telefon: tüm ay ve tüm kişiler tek ekranda
        this.chartCol = ((w - (d - 1)) / d).toFixed(2) + 'px';
        const rows = this.chartRows.length, h = g.parentElement.getBoundingClientRect().bottom - g.getBoundingClientRect().top - 2 - 34 - rows;
        this.chartRh = Math.max(12, Math.min(44, Math.floor(h / rows))) + 'px'; return;
      }
      const n = Math.max(1, Math.min(d, Math.floor((w + 1) / 41)));
      this.chartCol = ((w - (n - 1)) / n).toFixed(2) + 'px'; // Alpine :style'ı her çizimde yeniden yazar; genişlik durumda tutulur
    },
    chartScroll() {
      clearTimeout(chartTimer);
      chartTimer = setTimeout(() => {
        this.chartFit();
        const g = this.chartGrid(), c = g?.querySelector('.cg-day.today');
        if (g) g.scrollLeft = c ? Math.max(0, c.offsetLeft - 65 - Math.floor((g.clientWidth - 134) / 2 / c.offsetWidth) * (c.offsetWidth + 1)) : 0;
      }, 60);
    },

    // Tabloda Excel gibi alan seçimi
    sel: null, selecting: false, selDragged: false, selSkip: false, selStart: null,
    get selBox() { const s = this.sel; return s && {r0: Math.min(s.ar, s.fr), r1: Math.max(s.ar, s.fr), c0: Math.min(s.ac, s.fc), c1: Math.max(s.ac, s.fc)}; },
    get selCount() { const b = this.selBox; return b ? (b.r1 - b.r0 + 1) * (b.c1 - b.c0 + 1) : 0; },
    inSel(ri, ci) { const s = this.sel; return !!s && (ri - s.ar) * (ri - s.fr) <= 0 && (ci - s.ac) * (ci - s.fc) <= 0; },
    selEnd(ri, ci) { this.sel.fr = ri; this.sel.fc = ci; },
    cellEvent(e) {
      const el = e.target.closest('.cg-cell'); if (!el) return;
      const {r, ri, c, ci} = Alpine.$data(el);
      switch (e.type) {
        case 'pointerdown':
          if (e.button > 0) return;
          if (e.pointerType !== 'mouse') return; // seçme/kopyalama yalnız bilgisayarda
          if (e.shiftKey && this.sel) { this.selEnd(ri, ci); this.selSkip = true; }
          else { this.selecting = true; this.selDragged = false; this.selStart = {ri, ci}; }
          return;
        case 'pointerover':
          if (!this.selecting) return;
          if (this.selDragged) return this.selEnd(ri, ci);
          this.selDragged = true; this.sel = {ar: this.selStart.ri, ac: this.selStart.ci, fr: ri, fc: ci};
          return;
        case 'contextmenu': if (this.sel) e.preventDefault(); return;
        case 'click':
          if (this.selSkip) this.selSkip = false;
          else if (this.selDragged) this.selDragged = false;
          else { this.sel = null; this.chartCell(r.id, c); }
      }
    },
    selCol(ci, e) {
      const n = this.chartRows.length; if (!n) return;
      if (e.shiftKey && this.sel) Object.assign(this.sel, {ar: 0, fr: n - 1, fc: ci});
      else this.sel = {ar: 0, ac: ci, fr: n - 1, fc: ci};
    },
    copySel() {
      const b = this.selBox;
      if (b) return this.clip(this.chartRows.slice(b.r0, b.r1 + 1).map(r => r.cells.slice(b.c0, b.c1 + 1).map(c => c.text).join('\t')).join('\n'), 'Kopyalandı');
    },
    copyRow(r) { return this.clip(r.cells.filter(c => !c.lead).map(c => /^[\d.,]+$/.test(c.text) ? c.text : '').join('\t'), `${r.first} kopyalandı`); },
    async clip(text, done) {
      try { await navigator.clipboard.writeText(text); this.notify(done); }
      catch { this.notify('Kopyalanamadı'); }
    },
    keep(view, key) { return this.view === view || !(key in kept) ? kept[key] = this[key] : kept[key]; },
    goMonth(y, m) {
      const d = (y - this.year) * 12 + m - this.month, t = new Date(y, m, 1);
      this.month = t.getMonth(); this.year = t.getFullYear();
      if (d) this.slideMonth(d);
    },
    changeMonth(delta) { this.goMonth(this.year, this.month + delta); },
    goCurrentMonth() { this.goMonth(this.today.getFullYear(), this.today.getMonth()); },

    // ── Kayıt ve eşitleme ──
    persist() { save('mesai-defteri-people', this.people); save('mesai-defteri-entries', this.entries); bulut.track(this.people, this.entries); },
    // çağrılar sıraya alınır
    sync() {
      if (!bulut.on) return Promise.resolve();
      if (syncing) { syncAgain = true; return syncing; }
      return syncing = (async () => { do { syncAgain = false; await this.syncOnce(); } while (syncAgain); })().finally(() => { syncing = null; });
    },
    async syncOnce() {
      try {
        let data = await bulut.pull();
        // ilk kez bağlanan cihaz, bulut boşsa yerel kayıtları yükler
        if (!data.people.length && this.people.length && !getItem('mesai-defteri-bulut')) { bulut.reset([], []); bulut.track(this.people, this.entries); data = await bulut.pull(); }
        setItem('mesai-defteri-bulut', '1');
        // çekme sürerken yerel değişiklik olduysa üstüne yazılmaz
        this.persist();
        if (bulut.pending || bulut.version !== data.version) return;
        bulut.reset(data.people, data.entries);
        this.people = data.people; this.entries = data.entries;
        this.persist();
        if (!this.people.some(p => p.id === this.selectedId)) this.selectedId = this.preferredId();
        this.calculate();
      } catch (e) { console.error('Eşitleme hatası:', e); }
    },

    toggleSound() { this.sound = !this.sound; setItem('mesai-ses', this.sound ? '1' : '0'); if (this.sound) sfx.tap(); },
    openStaff() { this.staffBack = true; this.modal = 'staff'; },
    closeModal() {
      if (this.chartPrev !== null) { this.selectedId = this.chartPrev; this.chartPrev = null; }
      if (this.modal === 'staff') this.staffBack = false;
      this.modal = this.staffBack && ['person', 'photo', 'crop'].includes(this.modal) ? 'staff' : ''; this.editingEntry = this.editingPerson = null;
    },
    flash(date, ids) { this.flashKey = date; this.flashIds = ids || []; clearTimeout(this.flashTimer); this.flashTimer = setTimeout(() => { this.flashKey = ''; }, 700); },
    notify(msg) { this.toast = msg; clearTimeout(this.toastTimer); this.toastTimer = setTimeout(() => this.toast = '', 2600); },
  };
}
