// Isolated module: uses only the /pole namespace.
const { randomUUID } = require('crypto');
const { Game } = require('./engine');
const BOT_NAMES = {
  az: ['Aysel (Bot)', 'Murad (Bot)', 'Nigar (Bot)', 'Elvin (Bot)', 'Leyla (Bot)', 'Tural (Bot)'],
  ru: ['Анна (Бот)', 'Максим (Бот)', 'Елена (Бот)', 'Артём (Бот)', 'Мария (Бот)', 'Иван (Бот)'],
  en: ['Maya (Bot)', 'Leo (Bot)', 'Chloe (Bot)', 'Noah (Bot)', 'Zoe (Bot)', 'Liam (Bot)']
};

module.exports = function attach(io) {
  const nsp = io.of('/pole'), rooms = new Map();
  const makeCode = () => { let c; do { c = randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase(); } while (rooms.has(c)); return c; };

  const isBot = p => Boolean(p && p.isBot);

  const scheduleBotIfNeeded = code => {
    const r = rooms.get(code); if (!r) return;
    clearTimeout(r.botTimer); r.botTimer = null;
    const g = r.game;
    const cur = g.current;
    if (!cur || !isBot(cur)) return;
    if (!['spin', 'letter', 'prize', 'super', 'superSolve'].includes(g.phase)) return;

    r.botTimer = setTimeout(() => {
      const room = rooms.get(code); if (!room) return;
      const game = room.game;
      const bot = game.current;
      if (!bot || !isBot(bot)) return;
      try {
        if (game.phase === 'spin') {
          const vowels = [...game.vowels];
          const availVowels = vowels.filter(l => !game.used.includes(l));
          if (bot.score >= game.rules.vowelCost && availVowels.length && game.rand(100) < 35) {
            game.act(bot.id, 'vowel', availVowels[game.rand(availVowels.length)]);
          } else {
            game.act(bot.id, 'spin');
          }
        } else if (game.phase === 'prize') {
          game.act(bot.id, game.rand(100) < 25 ? 'take' : 'play');
        } else if (game.phase === 'letter') {
          const alpha = [...game.alphabet];
          const consonants = alpha.filter(l => !game.vowels.includes(l) && !game.used.includes(l));
          const preferred = ['T', 'R', 'S', 'N', 'L', 'D', 'M', 'K', 'B', 'P', 'C', 'Ş', 'Ç', 'Ğ'].filter(l => consonants.includes(l));
          const pool = preferred.length ? preferred : consonants;
          if (pool.length) game.act(bot.id, 'letter', pool[game.rand(pool.length)]);
          else game.timeout();
        } else if (game.phase === 'super') {
          const alpha = [...game.alphabet].filter(l => !game.used.includes(l));
          if (alpha.length) game.act(bot.id, 'superLetter', alpha[game.rand(alpha.length)]);
        } else if (game.phase === 'superSolve') {
          const answer = game.q?.answer || '';
          const ok = game.rand(100) < 40;
          game.act(bot.id, 'superSolve', ok ? answer : 'X');
        }
      } catch (e) {
        game.timeout();
      }
      send(code);
    }, 1450);
  };

  const fillBots = (room, count) => {
    const g = room.game;
    if (g.phase !== 'lobby') throw new Error('Botları yalnız lobbidə əlavə etmək olar');
    const names = BOT_NAMES[g.lang] || BOT_NAMES.az;
    let added = 0, idx = 0;
    while (g.players.length < 7 && (count == null || added < count)) {
      const base = names[idx % names.length];
      const label = idx >= names.length ? `${base} ${idx + 1}` : base;
      const id = 'bot-' + randomUUID();
      g.join(id, label);
      const p = g.players.find(x => x.id === id);
      if (p) { p.isBot = true; p.online = true; }
      added++; idx++;
    }
    return added;
  };

  const send = code => {
    const r = rooms.get(code); if (!r) return;
    const g = r.game, key = [g.stage, g.turn, g.phase, g.used.length, g.spin?.n].join(':');
    const hasHumanOnline = g.players.some(p => p.online && !p.isBot);
    const hasBot = g.players.some(p => p.isBot);
    const live = ['spin', 'letter', 'prize', 'super', 'superSolve'].includes(g.phase) && (hasHumanOnline || hasBot);
    if (!live || r.key !== key) {
      clearTimeout(r.timer); r.key = live ? key : null; r.deadline = 0;
      if (live && !isBot(g.current)) {
        const ms = Math.max(1, Number(g.rules.turnSeconds) * 1000); r.deadline = Date.now() + ms;
        r.timer = setTimeout(() => { r.key = null; g.timeout(); send(code); }, ms);
      }
    }
    const view = g.view();
    view.seats = view.seats.map((s, i) => ({ ...s, isBot: Boolean(g.seats?.[i]?.isBot) }));
    const curSeat = g.seats?.[g.turn];
    const botKey = `${curSeat?.name || ''}:${key}`;
    if (curSeat?.isBot && r.lastBotAnnounced !== botKey && ['spin', 'letter', 'prize', 'super', 'superSolve'].includes(g.phase)) {
      r.lastBotAnnounced = botKey;
      const lines = {
        spin: 'Çarxı fırladıram...',
        letter: 'Hərf seçirəm...',
        prize: 'Mükafatı ölçüb-biçirəm...',
        super: 'Superfinal hərfini seçirəm...',
        superSolve: 'Son cavabı yoxlayıram...'
      };
      nsp.to(code).emit('chat', { name: curSeat.name, text: lines[g.phase] || 'Düşünürəm...' });
    }
    nsp.to(code).emit('state', { ...view, code, viewers: r.viewers.size, hasBots: hasBot, timeLeft: r.deadline ? Math.max(0, r.deadline - Date.now()) : 0 });
    scheduleBotIfNeeded(code);
  };

  const cleanup = code => {
    const r = rooms.get(code); if (!r) return;
    if (!r.game.players.some(p => p.online && !p.isBot) && !r.viewers.size) {
      clearTimeout(r.timer); clearTimeout(r.botTimer);
      r.cleanupTimer = setTimeout(() => {
        const latest = rooms.get(code);
        if (latest && !latest.game.players.some(p => p.online && !p.isBot) && !latest.viewers.size) {
          clearTimeout(latest.timer); clearTimeout(latest.botTimer); rooms.delete(code);
        }
      }, 5 * 60 * 1000);
    } else { clearTimeout(r.cleanupTimer); }
  };

  nsp.on('connection', s => {
    let code, token, isViewer = false;
    const on = (ev, fn) => s.on(ev, (d, ack) => {
      try { const out = fn(d || {}); if (code) send(code); ack?.({ ok: true, ...out }); }
      catch (e) { ack?.({ ok: false, error: e.message }); }
    });
    const enter = (c, d) => {
      const r = rooms.get(c); if (!r) throw new Error('Otaq tapılmadı');
      if (code) throw new Error('Artıq otaqdasınız');
      const old = d.token && r.game.players.find(p => p.id === d.token);
      if (old) {
        if (old.online) throw new Error('Bu oyunçu artıq başqa bağlantı ilə oyundadır');
        token = old.id; old.online = true;
      } else if (!d.spectate) {
        const id = randomUUID(); r.game.join(id, d.name); token = id;
      } else { r.viewers.add(s.id); isViewer = true; }
      code = c; s.data.name = String(old?.name || d.name || 'Tamaşaçı').slice(0, 20); s.join(c);
      clearTimeout(r.cleanupTimer); return { code, token, isOwner: r.owner === token };
    };
    on('create', d => {
      if (code) throw new Error('Artıq otaqdasınız');
      const c = makeCode(); rooms.set(c, { game: new Game(d.lang), viewers: new Set(), owner: null, timer: null, botTimer: null, cleanupTimer: null, key: null, deadline: 0 });
      const out = enter(c, d); rooms.get(c).owner = out.token; out.isOwner = true;
      if (d.soloBots) fillBots(rooms.get(c));
      return out;
    });
    on('fillBots', d => {
      const r = rooms.get(code); if (!r) throw new Error('Otaq tapılmadı'); if (r.owner && r.owner !== token) throw new Error('Yalnız otaq sahibi bot əlavə edə bilər'); if (!r.owner) r.owner = token;
      return { added: fillBots(r, d.count) };
    });
    on('join', d => enter(String(d.code || '').trim().toUpperCase(), d));
    on('next', () => {
      const r = rooms.get(code); if (!r) throw new Error('Otaq tapılmadı');
      const hasBots = r.game.players.some(p => p.isBot);
      if (r.owner && r.owner !== token && !hasBots) throw new Error('Yalnız otaq sahibi raundu başlada bilər');
      if (!r.owner) r.owner = token;
      r.lastBotAnnounced = null; r.game.next();
    });
    on('finishRound', () => {
      const r = rooms.get(code); if (!r) throw new Error('Otaq tapılmadı');
      const hasBots = r.game.players.some(p => p.isBot);
      if (r.owner && r.owner !== token && !hasBots) throw new Error('Yalnız otaq sahibi raundu bitirə bilər');
      clearTimeout(r.timer); clearTimeout(r.botTimer);
      r.lastBotAnnounced = null;
      r.game.finishRoundNow('Raundu bitir / Oyunu yekunlaşdır düyməsi basıldı.');
    });
    on('act', d => { if (!token) throw new Error('Tamaşaçı oyun hərəkəti edə bilməz'); const r = rooms.get(code); if (!r) throw new Error('Otaq tapılmadı'); r.game.act(token, d.type, d.value); });
    on('chat', d => {
      if (!code) throw new Error('Əvvəlcə otağa qoşulun');
      const text = String(d.text || '').trim().slice(0, 160); if (!text) return;
      const now = Date.now(); s.data.lastChat = s.data.lastChat || 0;
      if (now - s.data.lastChat < 700) throw new Error('Mesaj göndərmək üçün bir az gözləyin');
      s.data.lastChat = now; nsp.to(code).emit('chat', { name: s.data.name, text });
    });
    s.on('disconnect', () => {
      const r = rooms.get(code); if (!r) return;
      if (isViewer) r.viewers.delete(s.id);
      const p = r.game.players.find(x => x.id === token); if (p) p.online = false;
      if (r.owner === token) {
        const nextOwner = r.game.players.find(x => x.online && !x.isBot);
        r.owner = nextOwner?.id || null;
      }
      send(code); cleanup(code);
    });
  });
  return { rooms };
};
