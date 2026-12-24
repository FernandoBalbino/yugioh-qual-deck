// Monta as fichas dos decks (o que faz, como joga, campo final) a partir de scripts/fichas/*.txt e confere cada carta na lista do deck.
// Uso: node scripts/fichas.mjs   (depois do scripts/decks.mjs; precisa do cache scripts/.cache-api.json)
// Formato, um bloco por deck:
//   == Nome do deck
//   faz: uma frase            1: / 2: / 3: os três passos          vez: turno do oponente          fraco: ponto fraco
//   campo: Carta*; [Carta]; (Carta); Carta@p   na ordem em que entram: * chefe, [ ] baixada, ( ) em defesa, @p escala de Pêndulo, @m0…@m4 @e0 @e1 zona fixa
// No texto, {Carta} vira o nome oficial em português. Basta um trecho do nome em inglês que só exista em uma carta da lista.
import { readFileSync, writeFileSync, readdirSync, rmSync, mkdirSync } from 'node:fs';
import { nossa } from './pt-nossa.mjs';
// igual ao do decks.mjs, que não dá para importar sem rodar o gerador inteiro
const slug = n => n.toLowerCase().replace(/☆/g, '-').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const at = p => new URL(p, import.meta.url);
const cache = JSON.parse(readFileSync(at('./.cache-api.json'), 'utf8'));
globalThis.window = {}; new Function('window', readFileSync(at('../data.js'), 'utf8'))(window);
const BY = new Map(window.DECKS.map(d => [d.n, d]));

// nome e texto oficiais em português: banco do YGOPRODeck e, para o que falta lá, o da Konami (scripts/pt-oficial.mjs); sem tradução oficial entra a nossa (scripts/pt-nossa.txt)
if (!cache.ptText) {
  const api = async q => (await (await fetch('https://db.ygoprodeck.com/api/v7/cardinfo.php' + q)).json()).data;
  const [en, pt] = await Promise.all([api(''), api('?language=pt')]);
  cache.ptText = Object.fromEntries(pt.filter(c => c.name !== c.name_en).map(c => [c.name_en, [c.name, c.desc]]));
  cache.enName = Object.fromEntries(en.map(c => [c.id, c.name]));
  cache.enText = Object.fromEntries(en.flatMap(c => c.card_images.map(i => [i.id, c.desc])));
  delete cache.pt;
  writeFileSync(at('./.cache-api.json'), JSON.stringify(cache));
}
const key = n => n.toLowerCase().replace(/[^a-z0-9★☆]/g, ''); // o yugiohmeta escreve "Maliss P" onde o oficial é "Maliss <P>"
const PT = Object.fromEntries(Object.entries(cache.ptText).map(([n, v]) => [key(n), v]));
const NOSSA = nossa();
for (const list of [JSON.parse(readFileSync(at('./pt-oficial.json'), 'utf8')), NOSSA]) for (const [id, v] of Object.entries(list)) // a nossa por último: só preenche o que falta
  if (v && cache.enName[id]) {
    const k = key(cache.enName[id]), t = [v[0], v[2] ? `[Efeito de Pêndulo]\n${v[2]}\n[Efeito de Monstro]\n${v[1]}` : v[1]];
    PT[k] = !PT[k] || /\[ ?Pendulum Effect ?\]/.test(PT[k][1]) ? t : PT[k]; // o YGOPRODeck deixa o efeito de Pêndulo em inglês
  }

// nome em português + marca de tradução nossa (não oficial), que o site avisa no zoom
const ours = new Set(Object.entries(NOSSA).filter(([id, v]) => PT[key(cache.enName[id])]?.[0] === v[0]).map(([id]) => key(cache.enName[id])));
const ptOf = n => [PT[key(n)]?.[0] || n, PT[key(n)]?.[1] || '', ...(ours.has(key(n)) ? [1] : [])];
const codeOf = Object.fromEntries(Object.entries(cache.enName).map(([id, n]) => [n, +id])); // capa que não está na lista (proibida ou arte alternativa)
const errors = [], out = {};
// mão inicial de exemplo (quiz detalhado): 5 cartas do Main Deck que são do deck mesmo, sem hand trap nem carta que aparece em listas de muitos decks
const seen = {}; for (const d of window.DECKS) { const l = JSON.parse(readFileSync(at(`../lists/${slug(d.n)}.json`), 'utf8')); for (const r of l.nolist ? l.pool : l.main) seen[r[1]] = (seen[r[1]] || 0) + 1; }
const EXTRA = /Fusion|Synchro|Xyz|Link/;
const hand = (rows, d, campo) => rows.filter(r => { const c = cache.cards[r[0]]; return r[3] && c && !EXTRA.test(c.mt.join()) && !c.ht && (seen[r[1]] < 9 || d.k.includes(r[1])); })
  .sort((a, b) => d.k.includes(b[1]) - d.k.includes(a[1]) || campo.some(c => c.p === b[3]) - campo.some(c => c.p === a[3]) || b[2] - a[2]).slice(0, 5);
// o que a mesa faz com o oponente (scripts/mesas.txt): deck -> [[trecho da carta, frase, trava?]]
const MESAS = Object.fromEntries(readFileSync(at('./mesas.txt'), 'utf8').replace(/\r/g, '').split(/^== /m).slice(1).map(b => {
  const [name, ...lines] = b.trim().split('\n');
  return [name.trim(), lines.filter(Boolean).map(l => { const i = l.indexOf(': '); return [l.slice(0, i).replace(/^!/, ''), l.slice(i + 2).trim(), l[0] === '!']; })];
}));
const LOCK = /cannot|can only|can also only|neither player|skip|instead|negate|become|changed? to|discard 1 card or/i; // toda trava tem que proibir, limitar ou trocar algo no texto oficial
const M_ORDER = [2, 1, 3, 0, 4], S_ORDER = [2, 1, 3, 0, 4];
for (const file of readdirSync(at('./fichas/')).filter(f => f.endsWith('.txt')).sort()) {
  for (const block of readFileSync(at('./fichas/' + file), 'utf8').replace(/\r/g, '').split(/^== /m).slice(1)) {
    const [name, ...lines] = block.trim().split('\n');
    const fail = m => errors.push(`${file} · ${name}: ${m}`);
    const d = BY.get(name.trim());
    if (!d) { fail('deck não existe em data.js'); continue; }
    const f = Object.fromEntries(lines.filter(l => l.includes(':')).map(l => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
    for (const k of ['faz', '1', '2', '3', 'vez', 'fraco', 'campo']) if (!f[k]) fail('falta ' + k);
    const l = JSON.parse(readFileSync(at(`../lists/${slug(d.n)}.json`), 'utf8'));
    const rows = l.nolist ? l.pool : [...l.main, ...l.extra];
    const find = q => {
      const low = q.toLowerCase().trim().replace(/=$/, ''), exact = rows.filter(r => r[1].toLowerCase() === low);
      const hits = exact.length ? exact : rows.filter(r => r[1].toLowerCase().includes(low)); // "Nome=" só documenta que o trecho é o nome inteiro
      const names = [...new Set(hits.map(r => r[1]))];
      if (names.length !== 1) { fail(names.length ? `"${q}" serve para: ${names.join(' / ')}` : `"${q}" não está na lista`); return null; }
      if (!hits[0][3]) { fail(`"${q}" sem código oficial: rode scripts/passcodes.mjs`); return null; }
      return hits[0];
    };
    // toda carta citada vai junto com o código oficial, o nome e o efeito: [id do yugiohmeta, nome, texto em português, 1 = tradução nossa]
    const cartas = {}, put = r => { cartas[r[3]] = [r[0], ...ptOf(r[1])]; return r[3]; };
    const text = (t = '') => t.replace(/\{([^}]+)\}/g, (_, q) => { const r = find(q); return r ? `[[${put(r)}]]` : q; });
    // campo final: cada carta ganha uma zona válida
    const used = new Set(), copies = {};
    const free = zs => zs.find(z => !used.has(z));
    const campo = (f.campo || '').split(';').map(x => x.trim()).filter(Boolean).map(x => {
      const at_ = x.match(/@(\w+)$/)?.[1], y = x.replace(/@\w+$/, ''), boss = y.endsWith('*'), z0 = y.replace(/\*$/, '');
      const set = /^\[.*\]$/.test(z0), def = /^\(.*\)$/.test(z0), r = find(z0.replace(/^[[(]|[\])]$/g, ''));
      if (!r) return null;
      const c = cache.cards[r[0]];
      if (!c) { fail(`sem dados de ${r[1]} no cache: rode scripts/decks.mjs`); return null; }
      copies[r[1]] = (copies[r[1]] || 0) + 1;
      if (copies[r[1]] > r[2]) fail(`campo usa ${copies[r[1]]}× ${r[1]}, a lista tem ${r[2]}`);
      if (c.ht && !d.k.includes(r[1])) fail(`hand trap no campo: ${r[1]}`);
      const monster = c.t === 'Monster';
      let z = at_ === 'p' ? free(['s0', 's4']) : at_
        || (monster ? (c.mt.includes('Link') && free(['e0']) ? 'e0' : free(M_ORDER.map(i => 'm' + i))) : c.r === 'Field' ? free(['f']) : free(S_ORDER.map(i => 's' + i)));
      if (!z || used.has(z)) { fail(`sem zona livre para ${r[1]}`); return null; }
      if (at_ === 'p' && !c.mt.includes('Pendulum')) fail(`${r[1]} não é Pêndulo`);
      if (z[0] === 'e' && !/Fusion|Synchro|Xyz|Link|Pendulum/.test(c.mt.join())) fail(`${r[1]} não pode ficar na Zona de Monstro Extra`);
      if (def && c.mt.includes('Link')) fail(`Link não fica em defesa: ${r[1]}`);
      used.add(z);
      return { p: put(r), z, ...(boss && { b: 1 }), ...(set && { s: 1 }), ...(def && { d: 1 }) };
    }).filter(Boolean);
    if (!campo.some(c => c.b)) fail('campo sem chefe (*)');
    if (campo.length < 2) fail('campo com menos de 2 cartas');
    if (f.faz?.length > 190) fail(`"faz" tem ${f.faz.length} letras (máximo 190)`);
    if (out[d.n]) fail('ficha repetida');
    const best = hand(rows, d, campo), mao = [...best, ...best.filter(r => r[2] > 1)].slice(0, 5).map(put); // poucas cartas próprias: repete uma que o deck usa 2 ou 3 vezes
    if (mao.length < 5) fail(`mão com ${mao.length} cartas`);
    // resumo da mesa: a carta citada tem que estar no campo final
    const names = Object.fromEntries(campo.map(c => [c.p, cache.enName[c.p] || rows.find(r => r[3] === c.p)[1]])), mesa = (MESAS[d.n] || []).map(([q, t, lock]) => {
      const exact = q.endsWith('='), low = q.replace(/=$/, '').toLowerCase(), hits = Object.entries(names).filter(([, n]) => exact ? n.toLowerCase() === low : n.toLowerCase().includes(low));
      if (hits.length !== 1) { fail(`mesa: "${q}" ${hits.length ? 'serve para ' + hits.map(h => h[1]).join(' / ') : 'não está no campo'}`); return null; }
      if (t.length > 88) fail(`mesa: frase com ${t.length} letras: ${t}`);
      if (lock && cache.enText && !LOCK.test(cache.enText[hits[0][0]] || '')) fail(`mesa: trava sem proibição no texto de ${hits[0][1]}`);
      return [+hits[0][0], t, ...(lock ? [1] : [])];
    }).filter(Boolean);
    if (!mesa.length || mesa.length > 3) fail(`mesa com ${mesa.length} frases (de 1 a 3)`);
    out[d.n] = { mesa, faz: text(f.faz), como: [text(f['1']), text(f['2']), text(f['3'])], vez: text(f.vez), fraco: text(f.fraco), campo, mao, cartas, capa: rows.find(r => r[0] === d.cover)?.[3] || codeOf[cache.cards[d.cover]?.n || d.k[0]] };
  }
}
const missing = window.DECKS.filter(d => !out[d.n]);
console.log(`${Object.keys(out).length} fichas · faltam ${missing.filter(d => d.t !== 'S').length} liberados e ${missing.filter(d => d.t === 'S').length} proibidos`);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

// cartas de exemplo do quiz detalhado: matérias -> resultado de cada tipo de invocação, e uma carta para cada jeito de jogar
const MECHS = {
  Fusion: [['Elemental HERO Avian', 'Elemental HERO Burstinatrix'], 'Elemental HERO Flame Wingman'], Synchro: [['Junk Synchron', 'Speed Warrior'], 'Junk Warrior'],
  Xyz: [['Gagaga Magician', 'Goblindbergh'], 'Number 39: Utopia'], Link: [['Cyberse Gadget', 'Backup Secretary', 'Dotscaper'], 'Decode Talker'],
  Ritual: [['Dark Magician', 'Kuriboh'], 'Black Luster Soldier'], Pendulum: [['Stargazer Magician', 'Timegazer Magician'], 'Odd-Eyes Pendulum Dragon'],
  Main: [['Skilled Dark Magician'], 'Dark Magician'], Tribute: [['Kuriboh'], 'Summoned Skull'], Flip: [[], 'Man-Eater Bug'], Spirit: [[], 'Yata-Garasu'],
  Union: [['X-Head Cannon', 'Z-Metal Tank'], 'Y-Dragon Head'], Toon: [['Toon World'], 'Toon Dark Magician Girl'], Normal: [[], 'Red-Eyes Black Dragon'],
};
new Function('window', readFileSync(at('../cards.js'), 'utf8'))(window);
const idOf = Object.fromEntries(Object.entries(cache.cards).map(([id, c]) => [c.n, id])), demo = { mechs: {}, tags: {}, campo: [], cartas: {} };
const putDemo = n => { const p = codeOf[n]; if (!p) throw new Error('carta de exemplo sem código: ' + n); demo.cartas[p] = [idOf[n] || '', ...ptOf(n)]; return p; };
for (const [k, [mat, res]] of Object.entries(MECHS)) { demo.mechs[k] = [mat.map(putDemo), putDemo(res)]; demo.campo.push({ p: demo.mechs[k][1], b: 1 }); }
for (const [k, [, n]] of Object.entries(window.UI_CARDS)) if (!MECHS[k] && !/^(dif|hero|fisico|digital|Gemini)/.test(k)) demo.tags[k] = putDemo(n);
const uiPt = Object.fromEntries(Object.values(window.UI_CARDS).map(([id, n]) => [id, [putDemo(n), ptOf(n)[0]]])); // cartas das opções e da abertura em português
demo.capa = codeOf['Kuriboh']; // arte da tela "Simples ou Detalhado"
out['_demo'] = demo;

const DIR = at('../guides/');
mkdirSync(DIR, { recursive: true });
for (const f of readdirSync(DIR)) rmSync(new URL(f, DIR));
for (const [n, g] of Object.entries(out)) writeFileSync(new URL((n === '_demo' ? n : slug(n)) + '.json', DIR), JSON.stringify(g));
const plain = g => g.faz.replace(/\[\[(\d+)\]\]/g, (_, p) => g.cartas[p][1]);
writeFileSync(at('../guides.js'), `// gerado por scripts/fichas.mjs\nwindow.GUIDES = ${JSON.stringify(Object.fromEntries(Object.entries(out).filter(([n]) => n !== '_demo').map(([n, g]) => [n, [plain(g), g.capa]])))};\nwindow.UI_PT = ${JSON.stringify(uiPt)};\n`);

// nome em português de cada carta das listas: [id, nome em inglês, cópias, código, nome em português, 1 = tradução nossa]
for (const d of window.DECKS) {
  const f = at(`../lists/${slug(d.n)}.json`), l = JSON.parse(readFileSync(f, 'utf8'));
  for (const k of ['main', 'extra', 'side', 'pool']) l[k]?.forEach(r => { const [n, , o] = ptOf(r[1]); r.splice(4, 2, n, ...(o ? [1] : [])); });
  writeFileSync(f, JSON.stringify(l));
}
