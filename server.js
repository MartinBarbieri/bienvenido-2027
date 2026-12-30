const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { WebSocketServer } = require('ws');
const QR = require('qrcode');

const DATA = process.env.DATA_DIR || __dirname;
const MUSIC = process.env.MUSIC_DIR || path.join(__dirname, 'musica');
const SAVE = path.join(DATA, 'partida.json'), SONGS = path.join(DATA, 'canciones.json');
let PORT = Number(process.env.PORT) || 3000;
const COLORS = ['#FFC531', '#FF7A5C', '#6FD3FF', '#FF9BD2', '#B9F25C', '#C9B0FF', '#FFFFFF', '#FFA02E'];
const GAMES = ['mesa', 'papeles', 'nota', 'trivia'];
const RULES = {
  mesa: 'Con los ojos cerrados y una pinza, guarden la mayor cantidad de caramelos en el bowl.\nCada caramelo vale 1 punto.',
  papeles: 'De a dos y abrazados, alisen la mayor cantidad de bollos de papel.\nCada papel liso vale 1 punto.',
  nota: 'Suenan los primeros segundos de una canción.\nEl primer grupo que toca el pulsador responde.\nSi le erra, queda afuera de esa canción y siguen los demás.\nCada canción vale 5 puntos.',
  trivia: 'Una pregunta por turno, sin tiempo.\nPrimero sale la categoría: elijan quién los representa.\nPueden contestar directo o pedir las opciones.\nBien suma 1 punto. Si le erran, puede quedar en 0 o restar 1.'
};
const id = () => crypto.randomBytes(9).toString('hex');
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { if (e.code !== 'ENOENT') console.error('No pude leer', f, e.message); return d; } };
// OneDrive o el antivirus pueden bloquear un archivo por un rato: se reintenta sin frenar el juego y nunca se cierra el servidor.
const WAITS = [50, 100, 200, 400, 800, 1500, 3000], pending = new Map(), failed = new Set();
const writeNow = (f, txt) => { fs.writeFileSync(f + '.tmp', txt); fs.renameSync(f + '.tmp', f); if (failed.delete(f)) console.log('Listo, ya se pudo guardar', path.basename(f)); };
const warnSave = (f, e) => { failed.add(f); console.error(`\n  OJO: no pude guardar ${path.basename(f)} (${e.code || e.message}). El juego sigue andando; se vuelve a intentar con el próximo cambio.\n  Si se repite, pausá OneDrive y no cierres esta ventana.\n`); };
function writeJSON(f, o) {
  const txt = JSON.stringify(o, null, 1);
  if (pending.has(f)) clearTimeout(pending.get(f).timer); // lo nuevo reemplaza a lo que esperaba reintento
  const go = n => {
    try { writeNow(f, txt); pending.delete(f); }
    catch (e) { if (n < WAITS.length) pending.set(f, { txt, timer: setTimeout(go, WAITS[n], n + 1) }); else { pending.delete(f); warnSave(f, e); } }
  };
  go(0);
}
function flushWrites() { // al cerrar: últimos intentos, esperando de verdad
  for (const [f, { txt, timer }] of pending) {
    clearTimeout(timer);
    for (let n = 0; ; n++) { try { writeNow(f, txt); break; } catch (e) { if (n >= 5) { warnSave(f, e); break; } Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, WAITS[n]); } }
  }
  pending.clear();
}
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const fresh = (rules = RULES) => ({
  phase: 'lobby', joinOpen: true, teams: [], game: null, view: 'rules',
  scores: { mesa: {}, papeles: {}, nota: {}, trivia: {} }, done: {}, rules: { ...rules }, value: 5,
  nota: { secs: 5, round: null, used: [] }, trivia: null
});
let S = Object.assign(fresh(), readJSON(SAVE, {}));
let lib = Object.assign({ playlist: '', songs: [] }, readJSON(SONGS, {}));
let cmd = { seq: 0, type: 'stop' }, undo = [], ip = null;
// Al reiniciar el servidor no queda audio sonando.
if (S.nota.round && S.nota.round.status === 'loading') S.nota.round.status = 'ready';

function scanMusic() {
  let files = []; try { files = fs.readdirSync(MUSIC).filter(f => /\.(mp3|m4a|wav|ogg|aac)$/i.test(f)); } catch {}
  const old = new Map(lib.songs.map(s => [s.id, s]));
  lib.songs = lib.songs.filter(s => s.type === 'yt').concat(files.map(f => old.get('f:' + f) || { id: 'f:' + f, type: 'file', src: '/musica/' + encodeURIComponent(f), title: f.replace(/\.[^.]+$/, ''), start: 0 }));
  writeJSON(SONGS, lib);
}
scanMusic();

const ips = () => Object.entries(os.networkInterfaces()).flatMap(([n, l]) => l.filter(a => a.family === 'IPv4' && !a.internal).map(a => ({ n, a: a.address })))
  .map(x => ({ ...x, w: (/^192\.168\./.test(x.a) ? 0 : /^10\./.test(x.a) ? 1 : 2) + (/virtual|vethernet|vmware|vbox|docker|wsl|tailscale|utun|bridge/i.test(x.n) || /^192\.168\.56\./.test(x.a) ? 10 : 0) }))
  .sort((a, b) => a.w - b.w).map(x => x.a);
const joinUrl = () => { const l = ips(); if (!l.includes(ip)) ip = l[0] || 'localhost'; return `http://${ip}:${PORT}`; };
let qr = { url: '', svg: '' };
async function refreshQR() { const u = joinUrl(); if (u !== qr.url) { const svg = await QR.toString(u, { type: 'svg', margin: 1, color: { dark: '#08261E', light: '#FFF3D6' } }); qr = { url: u, svg }; broadcast(); } }

const team = t => S.teams.find(x => x.id === t);
const sc = (g, t) => S.scores[g][t] || 0;
const total = t => GAMES.reduce((n, g) => n + (S.done[g] ? sc(g, t) : 0), 0);
const rank = f => { const l = S.teams.map(t => ({ id: t.id, name: t.name, color: t.color, pts: f(t.id) })).sort((a, b) => b.pts - a.pts); l.forEach(x => x.pos = 1 + l.filter(y => y.pts > x.pts).length); return l; };
const song = () => S.nota.round && lib.songs.find(s => s.id === S.nota.round.song);
const conns = new Set();
const online = t => [...conns].some(c => c.team === t);
const turn = () => { const T = S.trivia; if (!T) return null; return T.order[T.i % T.order.length]; };

function view(c) {
  const R = S.nota.round, T = S.trivia, q = T && T.qs[T.i];
  if (c.role === 'mando') {
    const t = team(c.team); let b = 'idle';
    if (t && S.phase === 'game' && S.game === 'nota' && S.view === 'play') {
      b = 'wait';
      if (R) b = R.buzzed === t.id && R.status === 'buzzed' ? 'mine' : R.status === 'buzzed' ? 'locked' : R.out.includes(t.id) && R.status !== 'revealed' ? 'out' : R.status === 'open' ? 'go' : 'wait';
    }
    return { team: t ? { name: t.name, color: t.color } : null, joinOpen: S.joinOpen, buzzer: b, who: b === 'locked' && team(R.buzzed) ? team(R.buzzed).name : null };
  }
  const admin = c.role === 'admin', shown = R && R.status === 'revealed', s = song();
  const v = {
    phase: S.phase, game: S.game, view: S.view, rules: S.rules, done: S.done, url: qr.url, qr: qr.svg, value: S.value, joinOpen: S.joinOpen,
    teams: S.teams.map(t => ({ id: t.id, name: t.name, color: t.color, online: online(t.id) })),
    total: rank(total), partial: S.game ? rank(t => sc(S.game, t)) : [],
    nota: { status: R ? R.status : null, buzzed: R && R.buzzed, winner: R && R.winner, out: R ? R.out : [], song: s && (admin || shown) ? s.title : null, n: S.nota.used.length },
    trivia: T ? { i: T.i, n: T.qs.length, started: T.started, over: T.i >= T.qs.length, turn: turn(), cat: q && T.started ? q.cat : null, shown: !!T.shown, mark: T.mark ?? null, q: q && (admin || T.shown) ? q.q : null, options: q && (admin || T.options) ? q.opts : null, optionsShown: T.options, revealed: T.revealed, answer: q && (admin || T.revealed) ? q.a : null, answerText: q && (admin || T.revealed) ? q.opts[q.a] : null } : null
  };
  if (admin) Object.assign(v, { scores: S.scores, secs: S.nota.secs, lib, cmd, song: s || null, audio: c === audioOwner(), undo: undo.length, ips: ips(), ip, left: lib.songs.filter(x => !x.bad && !S.nota.used.includes(x.id)).length, uneven: T ? Math.min(T.i + (T.revealed || T.mark != null ? 1 : 0), T.qs.length) % T.order.length : 0, tvs: [...conns].filter(x => x.role === 'tv').length });
  return v;
}
const audioOwner = () => [...conns].filter(c => c.role === 'admin').pop();
const send = (c, o) => c.ws.readyState === 1 && c.ws.send(JSON.stringify(o));
function broadcast() { for (const c of conns) send(c, { t: 'state', s: view(c) }); }
let timer; const save = () => { clearTimeout(timer); timer = setTimeout(() => writeJSON(SAVE, S), 100); };
const audio = (type, x = {}) => { cmd = { seq: cmd.seq + 1, type, ...x }; };
const snap = () => { const { teams, joinOpen, rules, ...r } = S; undo.push(JSON.stringify(r)); if (undo.length > 60) undo.shift(); };
const num = (n, a, b) => { n = Math.round(Number(n)); if (!Number.isFinite(n)) throw Error('Número inválido'); return Math.max(a, Math.min(b, n)); };
const cleanName = n => String(n || '').trim().replace(/\s+/g, ' ').slice(0, 20);
const taken = (n, not) => S.teams.find(t => t.id !== not && t.name.toLowerCase() === n.toLowerCase());

function draw() {
  let pool = lib.songs.filter(s => !s.bad && !S.nota.used.includes(s.id));
  if (!pool.length) throw Error(lib.songs.length ? 'No quedan canciones sin usar.' : 'Primero cargá canciones.');
  const s = pool[crypto.randomInt(pool.length)];
  S.nota.used.push(s.id);
  S.nota.round = { song: s.id, status: 'ready', buzzed: null, out: [], winner: null };
  audio('cue');
}
function startTrivia() {
  const raw = readJSON(path.join(__dirname, 'preguntas.json'), null);
  if (!Array.isArray(raw) || !raw.length) throw Error('preguntas.json está vacío o tiene un error de formato.');
  if (!S.teams.length) throw Error('No hay grupos.');
  const k = crypto.randomInt(S.teams.length), ids = S.teams.map(t => t.id);
  S.trivia = { order: ids.slice(k).concat(ids.slice(0, k)), i: 0, started: false, shown: false, options: false, revealed: false, mark: null,
    qs: raw.map(r => { const opts = shuffle([r.respuesta, ...r.incorrectas].map(String)); return { cat: r.categoria, q: r.pregunta, opts, a: opts.indexOf(String(r.respuesta)) }; }) };
}
const needQ = shown => { const T = S.trivia; if (!T || !T.started || T.i >= T.qs.length || !!T.shown !== shown) throw Error('Esa acción ya no corresponde.'); return T; };
const needRound = (...st) => { const r = S.nota.round; if (!r || !st.includes(r.status)) throw Error('Esa acción ya no corresponde.'); return r; };

// Acciones que se pueden deshacer
const U = {
  start() { if (S.teams.length < 2) throw Error('Hacen falta al menos 2 grupos.'); S.phase = 'menu'; S.joinOpen = false; },
  lobby() { audio('stop'); S.phase = 'lobby'; S.joinOpen = true; },
  menu() { audio('stop'); haltRound(); S.phase = 'menu'; },
  podium() { audio('stop'); haltRound(); S.phase = 'podium'; },
  open(m) { if (!GAMES.includes(m.game)) throw Error('Juego inválido'); audio('stop'); haltRound(); S.phase = 'game'; S.game = m.game; S.view = 'rules'; },
  rules() { audio('stop'); haltRound(); S.view = 'rules'; },
  play() { if (S.game === 'trivia' && !S.trivia) startTrivia(); S.view = 'play'; },
  results(m) { // juegos de destreza
    if (!['mesa', 'papeles'].includes(S.game)) throw Error('Juego inválido');
    for (const t of S.teams) S.scores[S.game][t.id] = num((m.scores || {})[t.id] || 0, 0, 9999);
    S.done[S.game] = true; S.view = 'results';
  },
  finish() { audio('stop'); haltRound(); S.done[S.game] = true; S.view = 'results'; },
  score(m) { if (!GAMES.includes(m.game) || !team(m.team)) throw Error('Dato inválido'); S.scores[m.game][m.team] = num(m.set !== undefined ? m.set : sc(m.game, m.team) + Number(m.delta), -9999, 9999); },
  next() { draw(); },
  right() { const r = needRound('buzzed'); S.scores.nota[r.buzzed] = sc('nota', r.buzzed) + S.value; r.winner = r.buzzed; r.status = 'revealed'; },
  wrong() { const r = needRound('buzzed'); r.out.push(r.buzzed); r.buzzed = null; r.status = S.teams.every(t => r.out.includes(t.id)) ? 'ready' : 'open'; },
  reveal() { needRound('ready', 'loading', 'open', 'buzzed').status = 'revealed'; S.nota.round.buzzed = null; audio('stop'); },
  tstart() { S.trivia.started = true; },
  tshow() { needQ(false).shown = true; }, // primero se ve la categoría, después la pregunta
  toptions() { needQ(true).options = true; },
  treveal() { needQ(true).revealed = true; },
  tmark(m) { // resultado de la pregunta: -1, 0 o +1. Si se cambia, reemplaza al anterior
    const T = needQ(true), t = turn(); if (![-1, 0, 1].includes(m.v)) throw Error('Puntaje inválido');
    S.scores.trivia[t] = sc('trivia', t) + m.v - (T.mark || 0); T.mark = m.v;
  },
  tnext() { const T = needQ(true); T.i++; T.shown = T.options = T.revealed = false; T.mark = null; },
  trestart() { startTrivia(); S.scores.trivia = {}; }
};
function haltRound() { const r = S.nota.round; if (r && (r.status === 'loading' || r.status === 'open')) r.status = 'ready'; }
// Acciones sin deshacer
const A = {
  playSong(m) { // mode: start | more
    const r = needRound('ready', 'loading', 'open', 'revealed');
    if (m.secs) S.nota.secs = num(m.secs, 1, 600);
    if (r.status !== 'revealed' && r.status !== 'open') { if (S.teams.every(t => r.out.includes(t.id))) throw Error('Ya fallaron todos: revelá la canción.'); r.status = 'loading'; }
    audio(m.mode === 'more' ? 'more' : 'start', { secs: num(m.secs || S.nota.secs, 1, 600) });
  },
  stopSong() { audio('stop'); },
  started(m) { const r = S.nota.round; if (r && r.status === 'loading' && m.seq === cmd.seq) r.status = 'open'; },
  joinOpen(m) { S.joinOpen = !!m.on; },
  rename(m) { const n = cleanName(m.name), t = team(m.team); if (!t || !n) throw Error('Nombre inválido'); if (taken(n, t.id)) throw Error('Ese nombre ya existe.'); t.name = n; },
  remove(m) {
    S.teams = S.teams.filter(t => t.id !== m.team); GAMES.forEach(g => delete S.scores[g][m.team]);
    const r = S.nota.round; if (r) { r.out = r.out.filter(x => x !== m.team); if (r.buzzed === m.team) { r.buzzed = null; if (r.status === 'buzzed') r.status = 'open'; } }
    if (S.trivia) { const T = S.trivia, cur = turn(); if (cur === m.team) T.mark = null; let o = T.order.filter(x => x !== m.team); if (!o.length) S.trivia = null; else { const next = cur === m.team ? T.order[(T.order.indexOf(cur) + 1) % T.order.length] : cur; const p = o.indexOf(next), k = T.i % o.length; T.order = o.map((_, j) => o[(j - k + p + o.length * 2) % o.length]); } }
    undo = [];
  },
  setRules(m) { if (GAMES.includes(m.game)) S.rules[m.game] = String(m.text).slice(0, 1200); },
  value(m) { S.value = num(m.value, 1, 100); },
  ip(m) { if (ips().includes(m.ip)) { ip = m.ip; refreshQR(); } },
  reset() { audio('stop'); S = fresh(S.rules); undo = []; },
  undo() { if (!undo.length) return; Object.assign(S, JSON.parse(undo.pop())); audio('stop'); haltRound(); },
  scan() { scanMusic(); },
  clearSongs() { lib.playlist = ''; lib.songs = lib.songs.filter(s => s.type === 'file'); writeJSON(SONGS, lib); },
  songSet(m) { const s = lib.songs.find(x => x.id === m.id); if (!s) return; if (m.start !== undefined) s.start = num(m.start || 0, 0, 3600); if (m.title) s.title = String(m.title).slice(0, 200); if (m.bad !== undefined) s.bad = m.bad ? String(m.bad).slice(0, 80) : undefined; writeJSON(SONGS, lib); },
  songFail(m) { // el reproductor no pudo: marcar y, si nadie pulsó todavía, sortear otra
    A.songSet({ id: m.id, bad: m.why || 'No se puede reproducir' });
    const r = S.nota.round; if (r && r.song === m.id && ['ready', 'loading'].includes(r.status) && !r.out.length) { try { draw(); } catch (e) { S.nota.round = null; throw e; } }
  },
  songDel(m) { lib.songs = lib.songs.filter(s => s.id !== m.id); writeJSON(SONGS, lib); },
  resetUsed() { S.nota.used = S.nota.round ? [S.nota.round.song] : []; },
  async addList(m, c) { // lee la playlist desde la página de YouTube
    if (!/^[\w-]{10,60}$/.test(m.list)) throw Error('Ese link de playlist no parece válido.');
    let ids = [];
    try {
      const r = await fetch('https://www.youtube.com/playlist?hl=es&list=' + m.list, { headers: { 'user-agent': 'Mozilla/5.0', 'accept-language': 'es' }, signal: AbortSignal.timeout(12000) });
      const d = /ytInitialData\s*=\s*(\{.*?\});<\/script>/s.exec(await r.text());
      const walk = o => { if (!o || typeof o !== 'object') return; const v = o.playlistVideoRenderer && o.playlistVideoRenderer.videoId || o.lockupViewModel && o.lockupViewModel.contentId; if (/^[\w-]{11}$/.test(v || '')) ids.push(v); Object.values(o).forEach(walk); };
      if (d) walk(JSON.parse(d[1]));
    } catch {}
    if (!ids.length) throw Error('No pude leer la playlist. Fijate que sea pública o no listada, y que haya internet.');
    await A.addYT({ ids, playlist: m.list }, c);
  },
  async addYT(m, c) {
    const have = new Set(lib.songs.map(s => s.id));
    const ids = [...new Set(m.ids)].filter(x => /^[\w-]{11}$/.test(x) && !have.has('y:' + x)).slice(0, 300);
    if (m.playlist) lib.playlist = String(m.playlist).slice(0, 200);
    const add = ids.map(v => ({ id: 'y:' + v, type: 'yt', src: v, title: 'Video ' + v, start: 0 }));
    lib.songs.push(...add); writeJSON(SONGS, lib); broadcast();
    const q = [...add]; // títulos, de a 6 por vez
    await Promise.all(Array.from({ length: 6 }, async () => { while (q.length) { const s = q.shift(); try {
      const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + s.src), { signal: AbortSignal.timeout(8000) });
      if (r.ok) { const j = await r.json(); s.title = j.title + (/ - /.test(j.title) ? '' : ' (' + String(j.author_name).replace(/ - Topic$/, '') + ')'); }
      else if ([401, 403, 404].includes(r.status)) s.bad = 'YouTube no permite reproducirlo acá';
    } catch {} } }));
    writeJSON(SONGS, lib); send(c, { t: 'ok', m: `Se agregaron ${add.length} canciones.` });
  }
};

async function onMsg(c, m) {
  if (c.role === 'mando') {
    if (m.t === 'join') {
      const n = cleanName(m.name); if (!n) throw Error('Escribí el nombre del grupo.');
      const ex = taken(n);
      if (ex) { if (online(ex.id)) throw Error('Ese nombre ya está en uso.'); ex.token = id(); c.team = ex.id; send(c, { t: 'token', token: ex.token }); }
      else {
        if (!S.joinOpen) throw Error('El ingreso está cerrado. Pedile al organizador que lo abra.');
        if (S.teams.length >= 8) throw Error('Ya hay 8 grupos.');
        const t = { id: id(), token: id(), name: n, color: COLORS.find(x => !S.teams.some(y => y.color === x)) };
        S.teams.push(t); c.team = t.id; send(c, { t: 'token', token: t.token });
      }
    } else if (m.t === 'buzz') {
      const r = S.nota.round;
      if (!(S.phase === 'game' && S.game === 'nota' && S.view === 'play' && r && r.status === 'open' && team(c.team) && !r.out.includes(c.team))) return;
      r.status = 'buzzed'; r.buzzed = c.team; audio('buzz');
    } else return;
  } else if (c.role === 'admin') {
    if (Object.hasOwn(U, m.t)) { snap(); try { U[m.t](m); } catch (e) { undo.pop(); throw e; } }
    else if (Object.hasOwn(A, m.t)) await A[m.t](m, c); else return;
  } else return;
  save(); broadcast();
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.wav': 'audio/wav', '.ogg': 'audio/ogg' };
const local = q => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(q.socket.remoteAddress);
const server = http.createServer((q, r) => {
  let p; try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { r.writeHead(400); return r.end(); }
  let root = path.join(__dirname, 'public');
  if (p.startsWith('/musica/')) { if (!local(q)) { r.writeHead(403); return r.end(); } root = MUSIC; p = p.slice(7); }
  else if (p === '/admin') { if (!local(q)) { r.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' }); return r.end('El panel solo se abre desde la compu que corre el juego.'); } p = '/admin.html'; }
  else if (p === '/tele') p = '/tele.html'; else if (p === '/') p = '/mando.html';
  const f = path.join(root, p);
  if (!f.startsWith(root + path.sep)) { r.writeHead(403); return r.end(); }
  fs.stat(f, (e, st) => {
    if (e || !st.isFile()) { r.writeHead(404); return r.end('No existe'); }
    const h = { 'content-type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'no-cache', 'referrer-policy': 'strict-origin-when-cross-origin' };
    const m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || '');
    let a = 0, b = st.size - 1, code = 200;
    if (m) { a = +m[1]; if (m[2]) b = Math.min(b, +m[2]); if (a > b) { r.writeHead(416); return r.end(); } code = 206; h['content-range'] = `bytes ${a}-${b}/${st.size}`; }
    h['content-length'] = b - a + 1; r.writeHead(code, h);
    if (!st.size) return r.end();
    fs.createReadStream(f, { start: a, end: b }).on('error', () => r.destroy()).pipe(r);
  });
});
const wss = new WebSocketServer({ noServer: true, maxPayload: 1e5 });
server.on('upgrade', (q, sock, head) => {
  const u = new URL(q.url, 'http://x'), role = u.searchParams.get('role');
  let same = true; try { if (q.headers.origin) same = new URL(q.headers.origin).host === q.headers.host; } catch { same = false; }
  if (!same || !['admin', 'tv', 'mando'].includes(role) || (role === 'admin' && !local(q))) return sock.destroy();
  wss.handleUpgrade(q, sock, head, ws => {
    const c = { ws, role, alive: true }; q.socket.setNoDelay(true);
    if (role === 'mando') { const tk = u.searchParams.get('token'), t = tk && S.teams.find(x => x.token === tk); if (t) c.team = t.id; }
    conns.add(c); broadcast();
    ws.on('pong', () => c.alive = true); ws.on('error', () => {});
    ws.on('close', () => { conns.delete(c); broadcast(); });
    ws.on('message', async d => { try { const m = JSON.parse(d); if (m && typeof m.t === 'string') await onMsg(c, m); } catch (e) { send(c, { t: 'error', m: e.message }); broadcast(); } });
  });
});
setInterval(() => { for (const c of conns) { if (!c.alive) { c.ws.terminate(); continue; } c.alive = false; c.ws.ping(); } refreshQR(); }, 5000);
server.on('error', e => { if (e.code === 'EADDRINUSE' && PORT < 3010) { PORT++; server.listen(PORT, '0.0.0.0'); } else { console.error(e.message); process.exit(1); } });
server.on('listening', async () => {
  await refreshQR();
  console.log(`\n  BIENVENIDO 2027\n\n  Panel (tu compu):  http://localhost:${PORT}/admin\n  Tele:              http://localhost:${PORT}/tele\n  Celulares:         ${qr.url}\n\n  No cierres esta ventana mientras juegan.\n`);
  if (!process.env.NO_OPEN) { const u = `http://localhost:${PORT}/admin`, [x, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', u]] : process.platform === 'darwin' ? ['open', [u]] : ['xdg-open', [u]]; require('child_process').spawn(x, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); }
});
server.listen(PORT, '0.0.0.0');
const bye = () => { clearTimeout(timer); writeJSON(SAVE, S); flushWrites(); process.exit(0); };
process.on('SIGINT', bye); process.on('SIGTERM', bye);
