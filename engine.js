const { randomInt } = require('crypto');
const WORDS = require('./words');
const RULES = { vowelCost: 250, prizeSector: 1000, prizes: ['Samovar','Televizor','Səyahət','Qutu'], superLetters: 4,
  sectors: [100,'PASS',200,300,'DOUBLE',400,500,'PRIZE',600,700,'BANKRUPT',800,900,'EXTRA',1000] };
const ALPHA = { az:'ABCÇDEƏFGĞHXIİJKQLMNOÖPRSŞTUÜVYZ', ru:'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ', en:'ABCDEFGHIJKLMNOPQRSTUVWXYZ' };
const VOWELS = { az:'AEƏIİOÖUÜ', ru:'АЕЁИОУЫЭЮЯ', en:'AEIOU' };
const ROUNDS = ['1-ci raund','2-ci raund','3-cü raund','Final','Superfinal'];
const need = (ok, msg) => { if (!ok) throw new Error(msg); };

class Game {
  constructor(lang = 'az', rules = {}, rand = randomInt) {
    this.lang = ALPHA[lang] ? lang : 'az'; this.rules = { ...RULES, ...rules }; this.rand = rand;
    this.players = []; this.stage = -1; this.phase = 'lobby'; this.winners = []; this.used = []; this.deck = []; this.say = 'Xoş gəlmisiniz! Yeddi oyunçu gözləyirik.';
  }
  join(id, name) {
    need(this.phase === 'lobby' && this.players.length < 7, 'Yer yoxdur');
    this.players.push({ id, name: String(name || 'Oyunçu').slice(0, 20), score: 0, letters: [], out: false, prizes: [], online: true });
  }
  get current() { return this.seats[this.turn]; }
  upper(s) { return String(s ?? '').trim().toLocaleUpperCase(this.lang); }
  next() {
    need(['lobby','roundEnd'].includes(this.phase), 'Raund hələ bitməyib');
    if (this.phase === 'lobby') { need(this.players.length === 7, '7 oyunçu lazımdır'); this.deck = WORDS.filter(w => w.lang === this.lang); }
    const s = ++this.stage, p = this.players, w = this.winners;
    this.seats = [[p[0],p[1],p[2]], [w[0],p[3],p[4]], [w[1],p[5],p[6]], [w[0],w[1],w[2]], [w[3]]][s];
    this.seats.forEach(x => Object.assign(x, { score: 0, letters: [], out: false }));
    this.q = this.deck.splice(this.rand(this.deck.length), 1)[0];
    Object.assign(this, { turn: 0, used: [], spin: null, extra: false, phase: s === 4 ? 'super' : 'spin' });
    this.say = `${ROUNDS[s]}. ${this.seats.map(x => x.name).join(', ')}. Sual: ${this.q.question}`;
  }
  pass(msg) {
    if (this.extra) { this.extra = false; this.phase = 'spin'; this.say = `${msg} Əlavə gediş sizi xilas etdi.`; return; }
    for (let i = 1; i <= this.seats.length; i++) {
      const t = (this.turn + i) % this.seats.length;
      if (!this.seats[t].out) { this.turn = t; this.phase = 'spin'; this.say = `${msg} Növbə: ${this.current.name}.`; return; }
    }
    this.win([...this.seats].sort((a, b) => b.score - a.score)[0], msg);
  }
  win(p, msg = '') {
    this.winners[this.stage] = p; this.phase = 'roundEnd';
    this.say = `${msg} Cavab: ${this.q.answer}. Raundun qalibi ${p.name}!`;
  }
  reveal(letter) { this.used.push(letter); return [...this.q.answer].filter(c => c === letter).length; }
  solved() { return [...this.q.answer].every(c => this.used.includes(c)); }
  act(id, type, value) {
    const p = this.seats?.[this.turn];
    need(p && p.id === id, 'Sizin növbəniz deyil');
    const L = this.upper(value), vowel = VOWELS[this.lang].includes(L);
    const letter = () => need(L.length === 1 && ALPHA[this.lang].includes(L) && !this.used.includes(L), 'Bu hərfi seçmək olmaz');
    if (type === 'spin') {
      need(this.phase === 'spin', 'İndi fırlatmaq olmaz');
      const index = this.rand(this.rules.sectors.length), v = this.rules.sectors[index];
      this.spin = { index, value: v, n: (this.spin?.n || 0) + 1 };
      if (v === 'PASS') return this.pass('Pas!');
      if (v === 'BANKRUPT') { p.score = 0; return this.pass('Müflis!'); }
      if (v === 'EXTRA') { this.extra = true; this.say = 'Əlavə gediş! Yenidən fırladın.'; return; }
      this.phase = v === 'PRIZE' ? 'prize' : 'letter';
      this.say = v === 'PRIZE' ? 'Prize sektoru! Mükafat, yoxsa oyun?' : `${v}. Samit hərf deyin.`;
    } else if (type === 'prize') {
      need(this.phase === 'prize', 'Mükafat təklifi yoxdur');
      if (value === 'take') {
        const item = this.rules.prizes[this.rand(this.rules.prizes.length)];
        p.prizes.push(item); p.out = true; this.extra = false; return this.pass(`${p.name} mükafat götürdü: ${item}.`);
      }
      this.spin.value = this.rules.prizeSector; this.phase = 'letter'; this.say = 'Oyun davam edir! Samit hərf deyin.';
    } else if (type === 'letter' || type === 'vowel') {
      const buy = type === 'vowel';
      need(this.phase === (buy ? 'spin' : 'letter'), 'İndi hərf seçmək olmaz'); letter();
      need(vowel === buy, buy ? 'Sait seçin' : 'Samit seçin');
      if (buy) { need(p.score >= this.rules.vowelCost, 'Xal çatmır'); p.score -= this.rules.vowelCost; }
      const n = this.reveal(L); p.letters.push(L);
      if (!n) return this.pass(`${L} hərfi yoxdur.`);
      if (!buy) p.score = this.spin.value === 'DOUBLE' ? p.score * 2 : p.score + this.spin.value * n;
      if (this.solved()) return this.win(p);
      this.phase = 'spin'; this.say = `${L} hərfi var: ${n} dəfə!`;
    } else if (type === 'solve') {
      need(['spin','letter'].includes(this.phase), 'İndi cavab demək olmaz');
      if (L === this.q.answer) return this.win(p, 'Düzgün!');
      p.out = true; this.extra = false; this.pass(`Səhv! ${p.name} raunddan çıxır.`);
    } else if (type === 'superLetter') {
      need(this.phase === 'super', 'Superfinal deyil'); letter(); this.reveal(L);
      if (this.used.length === this.rules.superLetters) { this.phase = 'superSolve'; this.say = 'İndi sözü deyin. Bir cəhdiniz var.'; }
    } else if (type === 'superSolve') {
      need(this.phase === 'superSolve', 'Əvvəlcə hərfləri seçin');
      this.superWon = L === this.q.answer; this.phase = 'end';
      this.say = `${this.superWon ? 'Superoyun qazanıldı!' : 'Təəssüf, səhv.'} Cavab: ${this.q.answer}. Çempion: ${p.name}.`;
    } else need(false, 'Naməlum əmr');
  }
  view() {
    const done = ['roundEnd','end'].includes(this.phase);
    const pub = ({ id, ...p }) => p; // id is the reconnect secret
    return { lang: this.lang, phase: this.phase, round: ROUNDS[this.stage] || 'Lobbi', say: this.say, spin: this.spin, sectors: this.rules.sectors,
      alphabet: [...ALPHA[this.lang]], vowels: VOWELS[this.lang], used: this.used, question: this.q?.question, turn: this.turn,
      board: this.q ? [...this.q.answer].map(c => done || this.used.includes(c) ? c : null) : [],
      lobby: this.players.map(p => p.name), seats: (this.seats || []).map(pub) };
  }
}
module.exports = { Game, RULES };
