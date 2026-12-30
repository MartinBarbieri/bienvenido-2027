// Reproduce la música en el panel: YouTube o archivos locales.
const Rep = (() => {
  const au = new Audio(); let yt, ytReady, seq = null, S = null, job = null, chk = null, loaded = null, aborted = false;
  const R = { busy: false };
  function player() {
    return ytReady || (ytReady = new Promise((ok, no) => {
      const fail = m => { ytReady = null; no(Error(m)); };
      const t = setTimeout(() => fail('No pude abrir YouTube. Revisá internet.'), 12000);
      const make = () => { yt = new YT.Player('ytp', { width: '100%', height: '100%', playerVars: { rel: 0, playsinline: 1, origin: location.origin }, events: { onReady: () => { clearTimeout(t); ok(yt); }, onError: e => ytError(e.data) } }); };
      if (window.YT && YT.Player) return make();
      window.onYouTubeIframeAPIReady = make; const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { clearTimeout(t); s.remove(); fail('No pude abrir YouTube. Revisá internet.'); }; document.head.append(s);
    }));
  }
  function ytError(c) {
    if (c === 153) { if (chk) chk('config'); return toast('YouTube rechazó el reproductor (error 153). Abrí el panel como localhost, en Chrome.'); }
    const why = c === 100 ? 'El video no existe o es privado' : [101, 150].includes(c) ? 'El dueño no permite reproducirlo fuera de YouTube' : `Error ${c} de YouTube`;
    if (chk) return chk(why);
    if (S && S.song && S.song.type === 'yt' && loaded === S.song.id) { job = null; send({ t: 'songFail', id: S.song.id, why }); toast('Esa canción no se puede usar: ' + why + '.'); }
  }
  au.onerror = () => { if (S && S.song && S.song.type === 'file' && au.getAttribute('src')) { job = null; send({ t: 'songFail', id: S.song.id, why: 'No se puede leer el archivo' }); toast('No pude leer ese archivo.'); } };
  const pos = s => s.type === 'yt' ? yt && yt.getCurrentTime ? yt.getCurrentTime() || 0 : 0 : au.currentTime;
  const playing = s => s.type === 'yt' ? yt && yt.getPlayerState && yt.getPlayerState() === 1 : !au.paused && au.readyState > 2;
  const seek = (s, t) => s.type === 'yt' ? yt.seekTo(t, true) : (au.currentTime = t);
  const stop = () => { job = null; au.pause(); if (yt && yt.pauseVideo && loaded) try { yt.pauseVideo(); } catch {} };
  async function load(s) {
    if (s.type === 'yt') { au.pause(); await player(); if (loaded !== s.id) { yt.unMute(); yt.cueVideoById({ videoId: s.src, startSeconds: s.start }); loaded = s.id; } }
    else { if (yt && loaded) { yt.stopVideo(); loaded = null; } if (au.dataset.id !== s.id) { au.src = s.src; au.dataset.id = s.id; au.load(); } }
  }
  async function start(s, secs, q, more) {
    const fresh = s.type === 'yt' && loaded !== s.id; await load(s); if (q !== seq) return;
    const from = more && !fresh ? Math.max(s.start, pos(s)) : s.start;
    job = { s, q, from, end: from + secs, t0: Date.now(), ok: false, sent: false, first: null, warned: false, retry: 0 };
    if (s.type === 'yt') { const st = yt.getPlayerState(); if (!more && [0, 1, 2, 3].includes(st)) yt.seekTo(from, true); yt.setVolume(100); yt.playVideo(); }
    else { if (Math.abs(au.currentTime - from) > .05) au.currentTime = from; au.play().catch(e => { if (e.name === 'NotAllowedError') toast('Hacé clic en esta página y tocá Reproducir de nuevo.'); }); }
  }
  setInterval(() => {
    const j = job; if (!j) return; const p = pos(j.s), age = Date.now() - j.t0;
    if (!playing(j.s)) { if (!j.warned && age > 12000 && !j.sent) { j.warned = true; toast('La canción no arranca. Si hay una publicidad, esperá; si no, tocá Saltear.'); } return; }
    if (!j.ok) { // esperar a que el salto al inicio se haga efectivo
      if (p > j.from + 1.5 || p < j.from - 1.5) { if (age > 1000 * (j.retry + 1) && j.retry < 4) { j.retry++; seek(j.s, j.from); } return; }
      j.ok = true; j.first = p; return;
    }
    if (!j.sent && p > j.first) { j.sent = true; send({ t: 'started', seq: j.q }); }
    if (p >= j.end) stop();
  }, 40);
  let ac; function beep() { try { ac = ac || new AudioContext(); ac.resume(); [[330, 0], [440, .13]].forEach(([f, d]) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + d; o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(.22, t); g.gain.exponentialRampToValueAtTime(.001, t + .28); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .3); }); } catch {} }
  R.onState = s => {
    S = s; const c = s.cmd, first = seq === null, changed = c.seq !== seq; seq = c.seq;
    if (first || !changed) return;
    if (!s.audio) return stop();
    if (chk) { aborted = true; chk('cancelado'); }
    if (c.type === 'buzz') { stop(); beep(); } else if (c.type === 'stop') stop();
    else if (s.song) { if (c.type === 'cue') { stop(); load(s.song).catch(e => toast(e.message)); } else start(s.song, c.secs, c.seq, c.type === 'more').catch(e => toast(e.message)); }
  };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  R.importar = async text => {
    const ids = [], lists = []; let mix = false;
    for (const w of String(text).split(/[\s,]+/).filter(Boolean)) { let u; try { u = new URL(/^https?:/.test(w) ? w : 'https://' + w); } catch { continue; } if (!/(^|\.)(youtube\.com|youtu\.be)$/.test(u.hostname)) continue;
      const l = u.searchParams.get('list'), v = u.searchParams.get('v') || (u.hostname.endsWith('youtu.be') ? u.pathname.slice(1) : (u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/) || [])[1]);
      if (l && !/^(RD|WL|LL)/.test(l)) lists.push(l); else if (v) { ids.push(v); if (l) mix = true; } else if (l) mix = true; }
    if (!ids.length && !lists.length) return toast(mix ? 'Esa es una lista personal o un mix automático. Creá una playlist pública o no listada.' : 'No encontré ningún link de YouTube.');
    if (S.phase === 'game' && S.game === 'nota' && S.nota.status && S.nota.status !== 'revealed') return toast('Terminá la canción actual antes de cargar más.');
    toast('Cargando…');
    for (const list of lists) send({ t: 'addList', list });
    if (ids.length) send({ t: 'addYT', ids });
  };
  R.probar = async () => {
    if (chk) return; if (S.phase === 'game' && S.view === 'play') return toast('Probalas antes de empezar a jugar.');
    aborted = false; const L = S.lib.songs.filter(s => s.type === 'yt'); let bad = 0, unk = 0;
    try { await player(); } catch (e) { return toast(e.message); }
    for (let i = 0; i < L.length && !aborted; i++) { const s = L[i]; toast(`Probando ${i + 1} de ${L.length}…`); yt.mute(); let iv;
      const r = await new Promise(ok => { chk = ok; const t0 = Date.now(); loaded = null; yt.loadVideoById({ videoId: s.src, startSeconds: s.start }); iv = setInterval(() => { const d = yt.getVideoData && yt.getVideoData(); if (yt.getPlayerState() === 1 && d && d.video_id === s.src && yt.getCurrentTime() > 0) ok('ok'); else if (Date.now() - t0 > 9000) ok('lento'); }, 100); }); clearInterval(iv);
      if (r === 'config' || r === 'cancelado') break; const d = yt.getVideoData && yt.getVideoData();
      if (r === 'ok') send({ t: 'songSet', id: s.id, bad: '', ...(/^Video [\w-]{11}$/.test(s.title) && d && d.title ? { title: d.title } : {}) }); else if (r === 'lento') unk++; else { bad++; send({ t: 'songSet', id: s.id, bad: r }); } }
    chk = null; loaded = null; if (!aborted) { yt.stopVideo(); toast(`Prueba terminada: ${L.length - bad - unk} andan, ${bad} no se pueden usar${unk ? `, ${unk} no respondieron a tiempo` : ''}.`); } yt.unMute();
  };
  return R;
})();
