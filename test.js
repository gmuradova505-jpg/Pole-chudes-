const http = require('http');
const assert = require('assert');
const { Server } = require('socket.io');
const client = require('socket.io-client');

require('./validate-words');

const srv = http.createServer();
const io = new Server(srv);
const { rooms } = require('./socket')(io);
const call = (s, e, d = {}) => new Promise(r => s.emit(e, d, r));

srv.listen(0, async () => {
  const open = () => client(`http://localhost:${srv.address().port}/pole`, { forceNew: true, transports: ['websocket'] });
  const socks = Array.from({ length: 7 }, open);
  const tokens = [];
  const { code, token } = await call(socks[0], 'create', { name: 'P0', avatar: '👑', lang: 'az', difficulty: 1 });
  tokens.push(token);
  for (let i = 1; i < 7; i++) tokens.push((await call(socks[i], 'join', { code, name: 'P' + i })).token);

  // Profile update test
  assert((await call(socks[0], 'profile', { name: 'Ramin', avatar: '⚡', bio: 'Kapitan' })).ok);

  const viewer = open();
  let seen;
  viewer.on('state', s => seen = s);
  assert((await call(viewer, 'join', { code, spectate: true })).ok);
  assert(!(await call(viewer, 'act', { type: 'spin' })).ok);

  const g = rooms.get(code).game;
  for (let round = 0; round < 4; round++) {
    assert((await call(socks[0], 'next')).ok);
    const i = tokens.indexOf(g.current.id);
    // Wrong solve passes turn
    const wrongTurn = g.turn;
    assert((await call(socks[i], 'act', { type: 'solve', value: 'SƏHV_CAVAB_X' })).ok);
    assert(g.turn !== wrongTurn);
    // Correct solve ends round immediately
    const curId = g.current.id;
    assert((await call(socks[g.turn], 'act', { type: 'solve', value: g.q.answer })).ok);
    assert(g.phase === 'roundEnd');
    if (round === 1) {
      socks[0].disconnect();
      socks[0] = open();
      assert((await call(socks[0], 'join', { code, token: tokens[0], name: 'Ramin' })).ok);
    }
  }

  // Superfinal -> game ends with champion
  await call(socks[0], 'next');
  const si = tokens.indexOf(g.current.id);
  for (const l of ['B', 'K', 'M', 'A']) {
    const avail = g.alphabet.find(ch => !g.used.includes(ch));
    assert((await call(socks[si], 'act', { type: 'superLetter', value: avail })).ok);
  }
  assert((await call(socks[si], 'act', { type: 'superSolve', value: g.q.answer })).ok);
  await new Promise(r => setTimeout(r, 120));
  assert(seen.phase === 'end' && Boolean(seen.champion));

  // Bot spin cap test
  const { Game, RULES } = require('./engine');
  const bg = new Game('az', { maxBotSpinsPerTurn: 1 }, () => RULES.sectors.indexOf('EXTRA'));
  for (let k = 0; k < 7; k++) bg.join('b' + k, 'B' + k);
  bg.players[0].isBot = true;
  bg.next();
  bg.act('b0', 'spin');
  bg.act('b0', 'spin');
  assert(bg.phase === 'letter');

  console.log('BÜTÜN v3 TESTLƏR KEÇDİ');
  process.exit(0);
});
