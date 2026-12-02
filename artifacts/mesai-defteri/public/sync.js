// Supabase senkronizasyonu: yerel değişiklikleri kuyruğa alır, gönderilene kadar tekrar dener; uzaktaki değişiklikleri dinler.
const bulut = (() => {
  const on = !!(typeof SUPABASE_URL != 'undefined' && SUPABASE_URL && SUPABASE_KEY && typeof supabase != 'undefined');
  const TIMEOUT = 15e3, QKEY = 'mesai-defteri-kuyruk', FKEY = 'mesai-defteri-gonderilemeyen';
  // Her isteğe zaman aşımı: iOS'ta arka plana alınan sayfada askıda kalan istek kuyruğu kilitlemesin
  const timedFetch = (url, init = {}) => {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), TIMEOUT), s = init.signal;
    if (s) s.aborted ? ctl.abort() : s.addEventListener('abort', () => ctl.abort(), { once: true });
    return fetch(url, { ...init, signal: ctl.signal }).finally(() => clearTimeout(timer));
  };
  // accessToken verilince oturum/auth kilidi kurulmaz (iOS'ta donan sayfada takılmasın); istekler publishable anahtarla gider
  const db = on && supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { accessToken: async () => null, global: { fetch: timedFetch } });
  const num = (v, d = 0) => Number.isFinite(+v) ? +v : d, team = t => t == 'tunel' || t == 'ofis' ? t : 'yol';
  const toRow = {
    people: p => ({
      id: p.id, name: p.name || '', role: p.role || '', net_salary: num(p.netSalary), daily_hours: num(p.dailyHours, 7.5), rest_day: num(p.restDay), team: team(p.team), shift: [1, 2, 3].includes(+p.shift) ? +p.shift : null,
      cumulative_tax_base: num(p.cumulativeTaxBase), start_date: p.startDate || null, leave_carry: num(p.leaveCarry), example: !!p.example, pin_hash: p.pinHash || null,
      ...(p.photo !== undefined && { photo: p.photo || null }), // fotoğrafı hiç yüklenmemiş kayıt sunucudakini silmesin
    }),
    entries: e => ({ id: e.id, person_id: e.personId, date: e.date, type: e.type, hours: num(e.hours), paid_month: e.paidMonth || null }),
  };
  const fromRow = {
    people: r => ({
      id: r.id, name: r.name, role: r.role || '', netSalary: +r.net_salary, dailyHours: +r.daily_hours, restDay: +(r.rest_day ?? 0), team: team(r.team),
      cumulativeTaxBase: +r.cumulative_tax_base, startDate: r.start_date || '', leaveCarry: +(r.leave_carry ?? 0), example: !!r.example,
      ...(r.shift && { shift: +r.shift }), ...(r.pin_hash && { pinHash: r.pin_hash }), ...(r.photo && { photo: r.photo }),
    }),
    entries: r => ({ id: r.id, personId: r.person_id, date: r.date, type: r.type, hours: +r.hours, ...(r.paid_month && { paidMonth: r.paid_month }) }),
  };
  const load = k => { try { const v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.error('Kuyruk kaydedilemedi:', e); } };
  // Bozuk kuyruk öğesi (null, eksik alan) flush'ı sonsuza dek kilitlemesin
  const valid = q => (q?.t == 'people' || q?.t == 'entries') && (q.op == 'upsert' ? !!q.row?.id : q.op == 'delete' && q.id != null);
  let queue = load(QKEY).filter(valid), failed = load(FKEY), last, flushing, retry, version = 0;
  const saveQueue = () => store(QKEY, queue);
  const index = (people, entries) => ({
    people: new Map(people.map(p => [p.id, JSON.stringify(toRow.people(p))])),
    entries: new Map(entries.map(e => [e.id, JSON.stringify(toRow.entries(e))])),
  });
  // Supabase hata nesnesi ({message, code}) → okunur mesajlı Error (code korunur); konsolda "[object Object]" çıkmasın
  const err = e => e instanceof Error ? e : Object.assign(Error(e?.message || 'Bilinmeyen hata'), typeof e == 'object' && e);
  const withTimeout = p => {
    let timer;
    return Promise.race([p, new Promise((_, rej) => timer = setTimeout(() => rej(Error('Zaman aşımı')), TIMEOUT + 2e3))]).finally(() => clearTimeout(timer));
  };
  // Tekrar denemekle düzelmeyecek hatalar: geçersiz veri (22xxx), bütünlük (23xxx), bozuk istek gövdesi
  const permanent = ({ code = '' }) => /^2[23]\d{3}$|^21000$|^PGRST102$/.test(code);
  const later = () => api.flush().catch(() => {});

  const api = {
    on, error: null,
    reachable: null, // son istek sunucuya ulaştı mı (navigator.onLine iOS'ta güvenilir değil)
    onChange() {}, onDrained() {},
    onRejected() {}, // sunucu bir kaydı kalıcı olarak reddetti (ör. CHECK kısıtı); arayüz uyarı gösterir
    get pending() { return queue.length; },
    get version() { return version; },
    get failed() { return failed; },
    // Hareketli profil fotoğrafı (GIF) depolamaya yüklenir; kayıtta yalnız adresi tutulur
    async uploadPhoto(file, id) {
      if (!on) throw Error('Bağlantı yok');
      const path = encodeURIComponent(`${id}-${Date.now()}.gif`), o = `${SUPABASE_URL}/storage/v1/object/`, ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 18e4);
      try {
        const r = await fetch(o + 'avatars/' + path, { method: 'POST', body: file, signal: ctl.signal, headers: { apikey: SUPABASE_KEY, authorization: 'Bearer ' + SUPABASE_KEY, 'content-type': 'image/gif', 'cache-control': 'max-age=31536000' } });
        if (!r.ok) throw Error(r.status);
        return o + 'public/avatars/' + path;
      } finally { clearTimeout(timer); }
    },
    // Karşılaştırma tabanını ayarlar (kuyruğa bir şey eklemeden)
    reset(people, entries) { last = index(people, entries); },
    // Son tabana göre farkları kuyruğa ekler ve göndermeyi dener
    track(people, entries) {
      if (!on) return;
      const cur = index(people, entries);
      if (last) {
        const ups = t => [...cur[t]].filter(([id, j]) => last[t].get(id) !== j).map(([, j]) => ({ op: 'upsert', t, row: JSON.parse(j) }));
        const dels = t => [...last[t].keys()].filter(id => !cur[t].has(id)).map(id => ({ op: 'delete', t, id }));
        const items = [...ups('people'), ...ups('entries'), ...dels('entries'), ...dels('people')];
        if (items.length) { queue.push(...items); saveQueue(); version++; }
      }
      last = cur;
      this.onChange();
      later();
    },
    // navigator.onLine'a bakılmaz (iOS'ta yanlışlıkla false olabiliyor); çevrimdışıysak istek hızla düşer ve tekrar denenir
    flush() {
      if (flushing) return flushing;
      if (!on || !queue.length) return Promise.resolve();
      return flushing = (async () => {
        let single = false;
        while (queue.length) {
          // Aynı tablo ve işlemdeki ardışık değişiklikler tek istekte; hata olursa kaydı bulmak için tek tek
          const { op, t } = queue[0], end = queue.findIndex(q => q.op != op || q.t != t);
          const n = single ? 1 : end < 0 ? queue.length : end, batch = queue.slice(0, n);
          // Aynı kayıt iki kez upsert edilemez (Postgres 21000): son hâlini gönder
          const { error } = await withTimeout(op == 'upsert'
            ? db.from(t).upsert([...new Map(batch.map(q => [q.row.id, q.row])).values()])
            : db.from(t).delete().in('id', [...new Set(batch.map(q => q.id))]));
          if (error) {
            if (!permanent(error)) throw err(error);
            if (n > 1) { single = true; continue; }
            // Hiç gönderilemeyecek kayıt kuyruğu kilitlemesin; silinmez, ayrı saklanır (yedekte de çıkar)
            failed.push({ ...batch[0], error: { code: error.code, message: error.message }, at: new Date().toISOString() });
            store(FKEY, failed);
            // 23503: kişi başka cihazda silinmiş; kaydın kaybolması beklenen sonuç, uyarı gerekmez
            if (error.code != '23503') {
              console.error('Gönderilemeyen kayıt ayrıldı:', batch[0], err(error));
              try { this.onRejected(batch[0], error); } catch {}
            }
          }
          queue.splice(0, n); saveQueue(); single = false; this.reachable = true; this.onChange();
        }
        this.error = null; this.reachable = true;
        clearTimeout(retry);
      })().catch(e => {
        // Gönderilemedi: kuyruk korunur, 10 sn sonra tekrar denenir
        this.error = e?.message || 'Gönderilemedi';
        if (!e?.code) this.reachable = false; // ağ hatası / zaman aşımı
        clearTimeout(retry); retry = setTimeout(later, 1e4);
        throw e;
      }).finally(() => {
        flushing = null; this.onChange();
        if (!queue.length && !this.error) this.onDrained();
      });
    },
    async pull() {
      await this.flush();
      const v = version; // bu andan sonra yapılan yerel değişiklik gelen veriyi bayatlatır
      let p, e, error;
      try { [p, e] = await withTimeout(Promise.all([db.from('people').select('*').order('created_at'), db.from('entries').select('*')])); error = p.error || e.error; }
      catch (x) { error = x; } // zaman aşımı / ağ hatası
      if (!error?.code) this.reachable = !error;
      this.onChange(); // durum göstergesi başarılı okumadan sonra da güncellensin
      if (error) throw err(error);
      return { people: p.data.map(fromRow.people), entries: e.data.map(fromRow.entries), version: v };
    },
    // Bağlantı koptuğunda kaçırılan değişiklikler tekrar gönderilmez: yeniden bağlanınca bir kez çek
    listen(cb) {
      let timer, joined;
      const changed = () => { clearTimeout(timer); timer = setTimeout(cb, 300); };
      db.channel('mesai').on('postgres_changes', { event: '*', schema: 'public' }, changed)
        .subscribe(s => { if (s == 'SUBSCRIBED') { if (joined) changed(); joined = true; } });
    },
  };
  // Kuyruk boşalana kadar düzenli dene (zamanlayıcı iOS'ta dondurulsa bile sayfa geri gelince çalışır)
  if (on) setInterval(() => queue.length && !flushing && later(), 15e3);
  return api;
})();
