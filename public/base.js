const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const NAMES = { mesa: 'Mesa Vacía', papeles: 'Papeles Lisos', nota: 'En una nota', trivia: 'Cultura general' };
function connect(role, on, token) {
  let ws, tries = 0, bar = document.createElement('div');
  bar.className = 'sincon'; bar.textContent = 'Reconectando…'; bar.hidden = true; document.body.append(bar);
  const open = () => {
    clearTimeout(open.t); const w = ws = new WebSocket(`ws://${location.host}/ws?role=${role}&token=${(token && token()) || ''}`);
    w.onopen = () => { tries = 0; bar.hidden = true; };
    w.onmessage = e => on(JSON.parse(e.data));
    w.onclose = () => { if (w !== ws) return; bar.hidden = false; open.t = setTimeout(open, Math.min(2000, 200 * ++tries)); };
  };
  open();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ws.readyState > 1) open(); });
  return m => { if (ws.readyState === 1) { ws.send(JSON.stringify(m)); return true; } return false; };
}
