// Simula pessoas respondendo ao quiz detalhado: quem "é" cada deck tem que achar esse deck no top 5.
// Uso: node scripts/teste-afinidade.mjs [pessoas por caso]
import { readFileSync } from 'node:fs';
import { affinity, nextQuestion, inGame, TYPES, turnSize, SIZES } from '../afinidade.js';
const window = {}; new Function('window', readFileSync('data.js', 'utf8'))(window);
const D = window.DECKS, free = D.filter(d => d.t !== 'S'), N = Number(process.argv[2]) || 120;
let s = 7; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
// quem responde usa os gostos do deck-alvo, com uma dose de dúvida
const like = (t, d, o) => {
  if (t === 'turno') return 1 - Math.abs(turnSize(d) - o);
  if (typeof o === 'string' && t === 'odeia') return 1 - (d.lv[o] || 0) / 2;
  const b = D.find(x => x.n === o);
  if (!b || !['monstros', 'efeitos', 'mesas', 'maos'].includes(t)) return (d.lv[o] || 0) / 2;
  const same = Object.keys(d.lv).filter(k => b.lv[k]).length / Math.sqrt(Object.keys(d.lv).length * Object.keys(b.lv).length || 1);
  const r = d.r.some(x => b.r.includes(x)) ? 1 : 0;
  return t === 'monstros' ? r * 0.7 + (d.a === b.a) * 0.3 : t === 'maos' ? (same + r) / 2 : same;
};
const people = { decidida: 9, indecisa: 3 };
let bad = 0;
for (const [who, beta] of Object.entries(people)) {
  const hit = Object.fromEntries(SIZES.map(n => [n, 0])), first = Object.fromEntries(SIZES.map(n => [n, 0])), top = [], fifth = [], left = [];
  for (let i = 0; i < N; i++) {
    const d = free[Math.floor(rnd() * free.length)], a = [];
    while (a.length < 20) {
      const q = nextQuestion(D, a, { can: x => x.t !== 'S', rnd });
      if (!q || q.opts.length < 3 || q.type === a.at(-1)?.type) { bad++; break; }
      const w = q.opts.map(o => Math.exp(beta * like(q.type, d, o))); let r = rnd() * w.reduce((x, y) => x + y, 0), pick = 0;
      while (pick < w.length - 1 && (r -= w[pick]) > 0) pick++;
      a.push({ ...q, pick });
      if (hit[a.length] == null) continue;
      if (a.length === 12 && TYPES.some(t => !a.some(q => q.type === t))) bad++;
      const rank = affinity(D, a).filter(x => x.d.t !== 'S').sort((x, y) => y.p - x.p), at = rank.findIndex(x => x.d === d);
      if (at < 5) hit[a.length]++; if (!at) first[a.length]++;
      if (a.length === 12) { top.push(rank[0].pct); fifth.push(rank[4].pct); left.push(inGame(affinity(D, a))); }
    }
  }
  const med = x => x.sort((p, q) => p - q)[x.length >> 1], pc = n => Math.round(n / N * 100) + '%';
  console.log(`${who}: no top 5 com ${SIZES.map(n => `${n} perguntas ${pc(hit[n])} (1º ${pc(first[n])})`).join(', ')}; afinidade do 1º ${med(top)}%, do 5º ${med(fifth)}%; ainda no páreo com 12: ${med(left)}`);
  if (who === 'decidida' && hit[12] / N < 0.7) bad++;
}
console.log(bad ? `FALHOU: ${bad}` : 'ok');
process.exit(bad ? 1 : 0);
