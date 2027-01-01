/* One live subscription per player. Stream timestamps, never the device clock,
   decide whether an arriving track can replace the one on screen. */
window.aifmLive = function (render) {
  const base = 'https://radio.aifm.su/api/';
  let latest = 0, signature = '', source, retry, timer, active, generation = 0;
  let due = 0, warmed, received = 0, lastPush = 0;
  function schedule() {
    clearTimeout(timer);
    const left = due - Date.now();
    const normal = Date.now() - lastPush < 30000 ? 25000 : 9000;
    const delay = !received ? 1600 : !due || left < -20000 ? normal :
      left <= 14000 ? 1100 : Math.min(normal, left - 13000);
    timer = setTimeout(refresh, delay);
  }
  function apply(data, push) {
    const np = data?.now_playing, song = np?.song;
    const stamp = Number(np?.played_at);
    if (!song || !stamp || stamp < latest || (!song.title && !song.artist)) return;
    if (push) lastPush = Date.now();
    const next = data.playing_next?.song;
    const key = JSON.stringify([stamp, song.artist, song.title, song.art, next?.art, next?.title]);
    if (latest !== stamp || !due || !push) {
      due = np.duration > 0 ? Date.now() + 1000 * (np.duration - (np.elapsed || 0)) : 0;
    }
    received = Date.now();
    latest = stamp;
    schedule();
    if (key === signature && push) return;
    const changed = key !== signature;
    render(data, changed);
    signature = key;
    if (next?.art && next.art !== warmed?.src) {
      warmed = new Image();
      warmed.src = next.art;
    }
  }
  async function refresh() {
    clearTimeout(timer);
    const id = ++generation;
    active?.abort();
    const controller = active = new AbortController();
    const limit = setTimeout(() => controller.abort(), 3200);
    try {
      const r = await fetch(base + 'nowplaying/aifm', {cache:'no-store', signal:controller.signal});
      if (r.ok) {
        const data = await r.json();
        if (id === generation) apply(data, false);
      }
    } catch { /* EventSource stays connected independently. */ }
    finally {
      clearTimeout(limit);
      if (id === generation) schedule();
    }
  }
  function connect() {
    if (!window.EventSource || source) return;
    const params = new URLSearchParams({cf_connect:JSON.stringify({subs:{'station:aifm':{recover:true}}})});
    const es = source = new EventSource(base + 'live/nowplaying/sse?' + params);
    es.onmessage = event => {
      if (es !== source || !event.data) return;
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      const sub = msg.connect?.subs?.['station:aifm'];
      const row = msg.pub || sub?.publications?.slice(-1)[0] || msg.connect?.data?.[0];
      if (row?.data?.np) apply(row.data.np, true);
    };
    es.onerror = () => {
      if (es !== source) return;
      es.close();
      source = null;
      clearTimeout(retry);
      retry = setTimeout(connect, 5000 + Math.random()*3000);
      if (!received || Date.now()-received > 4000) refresh();
    };
  }
  function start() { connect(); refresh(); }
  window.addEventListener('pagehide', () => {
    generation++;
    active?.abort();
    source?.close();
    source = null;
    clearTimeout(retry);
    clearTimeout(timer);
  });
  window.addEventListener('pageshow', e => { if (e.persisted) start(); });
  window.addEventListener('online', start);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });
  start();
  return {refresh, fresh: () => !!received && Date.now()-received < 35000};
};
