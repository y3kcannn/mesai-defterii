// supabase-js v2'nin kullanılan alt kümesi: PostgREST (select/upsert/delete) + realtime postgres_changes
window.supabase = { createClient(url, key, opts = {}) {
  const base = url.replace(/\/$/, ''), go = opts.global?.fetch || fetch, enc = encodeURIComponent;
  // Hata fırlatılmaz, { data, error } döner; ağ hatasında error.code boştur
  const req = async (path, method, headers, body) => {
    let r, text;
    try { r = await go(`${base}/rest/v1/${path}`, { method, headers: { apikey: key, authorization: `Bearer ${key}`, ...headers }, body }); text = await r.text(); }
    catch (e) { return { data: null, error: { message: `${e?.name ?? 'FetchError'}: ${e?.message}`, code: '' } }; }
    if (r.ok) return { data: text ? JSON.parse(text) : null, error: null };
    let e; try { e = JSON.parse(text); } catch {}
    return { data: null, error: e?.message ? e : { message: text || `HTTP ${r.status}` } };
  };
  const minimal = 'return=minimal';
  const from = t => ({
    upsert(rows) {
      rows = [].concat(rows);
      const cols = [...new Set(rows.flatMap(Object.keys))].map(c => `"${c}"`) + '';
      return req(`${t}?on_conflict=id&columns=${enc(cols)}`, 'POST', { 'content-type': 'application/json', prefer: 'resolution=merge-duplicates,' + minimal }, JSON.stringify(rows));
    },
    delete: () => ({ in: (c, ids) => req(`${t}?${c}=in.(${ids.map(v => enc(`"${String(v).replace(/[\\"]/g, '\\$&')}"`))})`, 'DELETE', { prefer: minimal }) }),
    select(s = '*') {
      let o = '';
      return { order(c, { ascending = true } = {}) { o = `&order=${c}.${ascending ? 'a' : 'de'}sc`; return this; }, then: (a, b) => req(`${t}?select=${enc(s)}${o}`, 'GET').then(a, b) };
    },
  });
  // Phoenix kanalı: 25 sn heartbeat (yanıtsızsa yeniden bağlan), 10 sn katılma zaman aşımı, 1/2/5/10 sn geri çekilme
  const channel = name => {
    const subs = [], topic = 'realtime:' + name;
    let ws, ref = 0, joinRef, hbRef, status, hb, jt, tries = 0, cb;
    const send = (tp, event, payload, join) => { const r = '' + ++ref; if (ws?.readyState == 1) ws.send(JSON.stringify({ topic: tp, event, payload, ref: r, join_ref: join ? r : undefined })); return r; };
    const set = (s, e) => { status = s; cb?.(s, e); };
    const reconnect = () => {
      if (status == 'SUBSCRIBED') set('CHANNEL_ERROR', Error('koptu'));
      clearInterval(hb); clearTimeout(jt);
      if (ws) { ws.onclose = ws.onmessage = null; try { ws.close(); } catch {} ws = null; }
      setTimeout(connect, [1e3, 2e3, 5e3][tries++] ?? 1e4);
    };
    const connect = () => {
      ws = new WebSocket(`${base.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${enc(key)}&vsn=1.0.0`);
      ws.onopen = () => {
        joinRef = send(topic, 'phx_join', { config: { postgres_changes: subs.map(s => s.f) }, access_token: key }, 1);
        jt = setTimeout(() => { set('TIMED_OUT'); reconnect(); }, 1e4);
        hbRef = null; hb = setInterval(() => hbRef ? reconnect() : hbRef = send('phoenix', 'heartbeat', {}), 25e3);
      };
      ws.onmessage = m => {
        let x; try { x = JSON.parse(m.data); } catch { return; }
        const { event, payload: p, ref: r } = x;
        if (x.topic == 'phoenix') { if (r == hbRef) hbRef = null; }
        else if (x.topic != topic) {}
        else if (event == 'phx_reply' && r == joinRef) {
          clearTimeout(jt);
          if (p?.status == 'ok') { tries = 0; set('SUBSCRIBED'); } else { set('CHANNEL_ERROR', Error(JSON.stringify(p?.response))); reconnect(); }
        } else if (event == 'phx_error' || event == 'phx_close') { set(event == 'phx_close' ? 'CLOSED' : 'CHANNEL_ERROR'); reconnect(); }
        else if (event == 'postgres_changes') {
          const d = p?.data || {}, e = { schema: d.schema, table: d.table, commit_timestamp: d.commit_timestamp, eventType: d.type, new: d.record || {}, old: d.old_record || {}, errors: d.errors };
          subs.forEach(({ f, fn }) => (f.event == '*' || f.event == d.type) && fn(e));
        }
      };
      ws.onclose = reconnect;
    };
    const ch = { on(_, f, fn) { subs.push({ f, fn }); return ch; }, subscribe(fn) { cb = fn; connect(); return ch; } };
    return ch;
  };
  return { from, channel };
} };
