const WORDS = require('./words');
const byLang = {};
const byDiff = { 1: 0, 2: 0, 3: 0 };
const seen = new Set();
for (const w of WORDS) {
  byLang[w.lang] = (byLang[w.lang] || 0) + 1;
  if (w.lang === 'az') byDiff[w.difficulty] = (byDiff[w.difficulty] || 0) + 1;
  const k = `${w.lang}:${w.answer}`;
  if (seen.has(k)) throw new Error(`Duplicate: ${k}`);
  seen.add(k);
  if (!w.answer || !w.question || !w.category || ![1, 2, 3].includes(w.difficulty)) {
    throw new Error(`Invalid entry: ${JSON.stringify(w)}`);
  }
}
if ((byLang.az || 0) < 500) throw new Error(`AZ count < 500: ${byLang.az}`);
console.log('Words valid:', byLang, 'AZ diff:', byDiff, 'Total:', WORDS.length);
