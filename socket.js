// Isolated module: uses only the /pole namespace.
const { randomUUID } = require('crypto');
const { Game } = require('./engine');
module.exports = function attach(io) {
  const nsp = io.of('/pole'), rooms = new Map();
  const send = code => {
    const r = rooms.get(code);
    nsp.to(code).emit('state', { ...r.game.view(), code, viewers: r.viewers.size });
  };
  nsp.on('connection', s => {
    let code, token;
    const on = (ev, fn) => s.on(ev, (d, ack) => {
      try { const out = fn(d || {}); if (code) send(code); ack?.({ ok: true, ...out }); }
      catch (e) { ack?.({ ok: false, error: e.message }); }
    });
    const enter = (c, d) => {
      const r = rooms.get(c);
      if (!r) throw new Error('Otaq tapılmadı');
      if (code) throw new Error('Artıq otaqdasınız');
      const old = r.game.players.find(p => p.id === d.token);
      if (old) { token = old.id; old.online = true; }
      else if (!d.spectate) { const id = randomUUID(); r.game.join(id, d.name); token = id; }
      else r.viewers.add(s.id);
      code = c; r.name = r.name || d.name; s.data.name = String(old?.name || d.name || 'Tamaşaçı').slice(0, 20); s.join(c);
      return { code, token };
    };
    on('create', d => {
      const c = randomUUID().slice(0, 6);
      rooms.set(c, { game: new Game(d.lang), viewers: new Set(), owner: null });
      const out = enter(c, d); rooms.get(c).owner = out.token; return out;
    });
    on('join', d => enter(String(d.code), d));
    on('next', () => { const r = rooms.get(code); if (!r || r.owner !== token) throw new Error('Yalnız otaq sahibi'); r.game.next(); });
    on('act', d => { if (!token) throw new Error('Siz tamaşaçısınız'); rooms.get(code).game.act(token, d.type, d.value); });
    on('chat', d => { if (code) nsp.to(code).emit('chat', { name: s.data.name, text: String(d.text || '').slice(0, 200) }); });
    s.on('disconnect', () => {
      const r = rooms.get(code); if (!r) return;
      r.viewers.delete(s.id);
      const p = r.game.players.find(x => x.id === token); if (p) p.online = false;
      send(code);
    });
  });
  return { rooms };
};
