// Gera data.js: para cada deck da tier list, lê a composição média nas APIs públicas do
// yugiohmeta.com (TCG > OCG) ou masterduelmeta.com e deriva mecânicas/estilo a partir do texto das cartas.
// Uso: node scripts/extract.mjs   (≈3 min; faz requisições sequenciais com pausa)
import { writeFileSync, readFileSync, existsSync } from 'node:fs';

const H = { 'User-Agent': 'Mozilla/5.0 (qual-deck fan site)', Accept: 'application/json' };
const YGO = 'https://www.yugiohmeta.com', MDM = 'https://www.masterduelmeta.com';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CACHE_FILE = new URL('./.cache.json', import.meta.url); // respostas da API (fora do git): rodar de novo é instantâneo
const cache = existsSync(CACHE_FILE) ? JSON.parse(readFileSync(CACHE_FILE, 'utf8')) : {};
async function get(url) {
  if (cache[url]) return cache[url];
  const j = await fetchJson(url);
  cache[url] = j;
  return j;
}
async function fetchJson(url) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: H });
    if (r.ok) { await sleep(120); return r.json(); }
    await sleep(1500);
  }
  throw new Error('falhou: ' + url);
}

// Tier list montada em 19/12/2026 (S = Tier 1–3 + variantes, proibidos no presencial). [nome, tier, selo, tops]
const TIERS = (`S|Elfnote|T1;S|Harpie/Amazoness|T1;S|Angelechy|T1;S|Sacred Beast|T2;S|Branded Chaos Ritual|T2;S|Yummy|T2;S|Artmage|T2;S|Toon|T2;S|Ars Magna Chaos Ritual|T2;S|Unchained|T3;S|Dark Magician Chaos Ritual|T3;S|Chaos Ritual|T3;S|Blitzclique|T3;S|Angelechy Toon|T3;S|Ryzeal Toon|T3;S|Raise Moon|T3;S|Toon Tri-Brigade|T3;S|Mitsurugi Chaos Ritual|T3;S|Rikka|T3;S|Synchrons|T3;S|Dracotail|T3;S|Branded|T3;S|Sacred Beast Chaos Ritual|VAR;S|Chaos Ritual Pile|VAR;S|Elfnote Kewl Tune|VAR;S|Angelechy Blitzclique|VAR;S|Ashtra Angelechy|VAR;S|Ashtra Blitzclique|VAR;S|Harpie/Amazoness Dracotail|VAR;S|Red Dragon Archfiend Chaos Ritual|VAR;S|Mitsurugi Yummy|VAR;S|Angelechy Chaos Ritual|VAR;S|Angelechy White Forest|VAR;S|Clown Crew Chaos Ritual|VAR`
  + `;A|Witchcrafter;A|Sky Striker;A|Maliss;A|Magistus Fairy Tail;A|Power Patron;A|Clown Crew;A|Tearlaments;A|Resonators;A|Blue-Eyes;A|Radiant Typhoon`
  + `;B|Dark Time Wizard;B|Invoked;B|Lunalight;B|Orcust;B|Phantom Knights;B|Ashtra;B|Sun God;B|R.B.;B|Destiny HERO;B|DoomZ;B|Mermail Atlantean;B|Rokket;B|Crystron Trains;B|Magnet Warrior;B|Cyber Dragon;B|Pendulum Magician;B|Regenesis;B|Runick;B|Umi`
  + `;C|Chimera;C|Odion;C|D/D/D;C|HEROs;C|Melffy;C|Memento;C|Stun;C|Tellarknight;C|Tenpai Dragon;C|Trirealm Rift;C|Azamina;C|Earth Machine;C|Gem-Knights;C|Phantom Knights Orcust;C|Pumpking Zombies;C|White Forest Azamina;C|Zenet;C|Banquet FTK;C|Dogmatika;C|Dragon Ruler;C|Exosister;C|Fiendsmith Control;C|K9;C|Kashtira;C|Kewl Tune;C|Marincess;C|Monarchs;C|Railway;C|Shaddoll;C|Snake-Eye;C|Voiceless Voice`
  + `;D|Code Talker;D|Dragon Link;D|Dragunity;D|Drytron;D|Endymion;D|Exodia;D|Galaxy Photon;D|Gimmick Puppet;D|GMX;D|Labrynth;D|Lightsworn;D|Predaplant;D|Purrely;D|Radiant Typhoon Zoodiac;D|Rescue-ACE;D|Ryzeal;D|Ryzeal Mitsurugi;D|Spright;D|Thunder Dragon;D|Vanquish Soul;D|Vanquish Soul K9;D|Warrior Combo;D|Ancient Gear;D|Arcana Force;D|Archfiend;D|Armed Dragon;D|B.E.S.;D|Blackwings;D|Bystial;D|Crystron;D|Cubic;D|Darklord;D|Dinomorphia;D|Dracoslayer;D|Enneacraft;D|Fire King;D|Fur Hire;D|Galaxy Tachyon;D|Ghostrick;D|Ghoti;D|Insect;D|Live☆Twin;D|Lunalight Tri-Brigade;D|Magical Musket;D|Magistus Charmer;D|Majespecter;D|Mekk-Knights;D|Melodious;D|Mikanko;D|Mimighoul;D|Nekroz;D|Odd-Eyes;D|Psychics;D|Reindsurm;D|Ryu-Ge;D|S-Force;D|Salamangreat;D|Speedroid;D|Spellbook;D|Springans;D|SPYRAL;D|Super Quant;D|Toybox White Forest;D|Utopia;D|Vaalmonica;D|Vendread;D|Volcanic;D|Winter Raven`)
  .split(';').map(s => s.split('|'));
const ALIAS = { 'Phantom Knights Orcust': ['Phantom Knight Orcust', 'Phantom Knights Orcust'] }; // nome muda entre os sites

async function deckType(site, name) {
  for (const n of ALIAS[name] || [name]) {
    const j = await get(`${site}/api/v1/deck-types?name=${encodeURIComponent(n)}`);
    if (j[0]) return j[0];
  }
}

const decks = [];
for (const [tier, name, badge] of TIERS) {
  let dt = await deckType(YGO, name), site = 'ygo', bd;
  if (dt) bd = [dt.deckBreakdownTCG, dt.deckBreakdownOCG, dt.deckBreakdown, dt.t3Breakdown].find(b => b?.cards?.length);
  if (!bd) {
    const m = await deckType(MDM, name);
    if (m?.deckBreakdown?.cards?.length) { dt = m; site = 'mdm'; bd = m.deckBreakdown; }
  }
  let cards;
  if (bd) cards = bd.cards.map(c => ({ id: c.card, per: c.totalPer ?? c.per, at: c.avgAt ?? c.at }));
  else if (dt) { // sem estatística: usa a lista mais recente
    const [td] = await get(`${site === 'ygo' ? YGO : MDM}/api/v1/top-decks?deckType=${dt._id}&limit=1&sort=-created`);
    if (td) cards = [...td.main, ...td.extra].map(c => ({ id: c.card._id, per: 100, at: c.amount }));
  }
  if (!cards) { console.warn('SEM DADOS:', name); continue; }
  const core = cards.filter(c => c.per >= 40);
  decks.push({ name, tier, badge, site: dt && site, lists: bd?.total || 1, core: core.length >= 12 ? core : cards });
  process.stdout.write('.');
}

// detalhes das cartas
const ids = [...new Set(decks.flatMap(d => d.core.map(c => c.id)))];
const CARD = {};
for (let i = 0; i < ids.length; i += 40) {
  for (const c of await get(`${YGO}/api/v1/cards?_id[$in]=${ids.slice(i, i + 40).join(',')}`)) CARD[c._id] = c;
}
const missing = ids.filter(id => !CARD[id]);
for (let i = 0; i < missing.length; i += 40) {
  for (const c of await get(`${MDM}/api/v1/cards?_id[$in]=${missing.slice(i, i + 40).join(',')}`)) CARD[c._id] = c;
}

const EXTRA = /Fusion|Synchro|Xyz|Link/;
const RACE = { Dragon: 'Dragões', Wyrm: 'Dragões', 'Sea Serpent': 'Criaturas do mar', Aqua: 'Criaturas do mar', Fish: 'Criaturas do mar', Warrior: 'Guerreiros', 'Beast-Warrior': 'Guerreiros', Spellcaster: 'Magos', Fairy: 'Fadas e anjos', Fiend: 'Demônios', Zombie: 'Zumbis', Machine: 'Máquinas', Cyberse: 'Máquinas', Beast: 'Bestas', 'Winged Beast': 'Bestas', Dinosaur: 'Dinossauros', Reptile: 'Dinossauros', Insect: 'Insetos e plantas', Plant: 'Insetos e plantas', Psychic: 'Psíquicos', Illusion: 'Psíquicos', Pyro: 'Elementais', Thunder: 'Elementais', Rock: 'Elementais', 'Divine-Beast': 'Deuses', 'Creator God': 'Deuses' };
const dtCount = c => new Set([...(c.deckTypes || []), ...(c.deckTypesTCG || []), ...(c.deckTypesOCG || [])]).size;
const has = (re, t) => re.test(t);

for (const d of decks) {
  const all = d.core.map(c => ({ ...c, c: CARD[c.id] })).filter(c => c.c);
  const own = all.filter(({ c }) => !c.handtrap && dtCount(c) < 15); // tira staples genéricas (Ash, Impermanence, Link genéricos…)
  const w = c => c.per / 100;
  const raw = {};
  const add = (k, v) => (raw[k] = (raw[k] || 0) + v);
  const races = {}, attrs = {};
  let complexity = 0, extraOwn = 0;
  for (const x of own) {
    const { c } = x, t = (c.description || '') + ' ' + (c.pendulumEffect || ''), mt = (c.monsterType || []).join(' ');
    const isExtra = has(EXTRA, mt) && c.type === 'Monster';
    complexity += t.length / 400;
    if (isExtra) {
      extraOwn += w(x);
      for (const m of ['Fusion', 'Synchro', 'Xyz', 'Link']) if (mt.includes(m)) add(m, w(x));
    } else {
      if (/Fusion Summon|Fusion Material/i.test(t)) add('Fusion', 1.5 * w(x));
      if (/Synchro Summon|Synchro Material/i.test(t)) add('Synchro', w(x));
      if (/Xyz Summon|Xyz Material|attach/i.test(t)) add('Xyz', w(x));
      if (/Link Summon|Link Material/i.test(t)) add('Link', 0.5 * w(x));
      if (mt.includes('Ritual') || c.race === 'Ritual' || /Ritual Summon/i.test(t)) add('Ritual', 1.5 * w(x));
      if (mt.includes('Pendulum')) add('Pendulum', w(x));
      if (c.type === 'Trap') add('traps', w(x));
      if (c.type === 'Monster' && /Special Summon/i.test(t)) add('combo', w(x));
    }
    if (c.type === 'Monster') {
      const r = RACE[c.race] || 'Outros';
      races[r] = (races[r] || 0) + w(x);
      if (c.attribute) attrs[c.attribute] = (attrs[c.attribute] || 0) + w(x);
    }
    if (has(/\bnegate\b/i, t)) add('negar', w(x));
    if (has(/\bdestroy\b/i, t)) add('destruir', w(x));
    if (has(/banish[^.]*(opponent|on the field|that (card|monster)|target)/i, t)) add('banir', w(x));
    if (has(/(return|shuffle)[^.]*(opponent|on the field|target)[^.]*(hand|Deck)|(return|shuffle)[^.]*(to the hand|into the (Main )?Deck)[^.]*opponent/i, t)) add('devolver', w(x));
    if (has(/(take|gain) control|Special Summon[^.]*from your opponent's|from your opponent's (GY|hand|Deck)[^.]*to your/i, t)) add('roubar', w(x));
    if (has(/\b(from|in) your GY\b|send[^.]*from your Deck to the GY/i, t)) add('cemiterio', w(x));
    if (has(/inflict[^.]*damage/i, t)) add('burn', w(x));
    if (c.floodgate || has(/(your opponent|neither player)[^.]*(cannot|can't) (activate|Special Summon|Normal Summon|add|attack|declare)/i, t)) add('stun', w(x));
    if (c.type === 'Monster' && has(/(gains?|increase)[^.]*ATK|attack (twice|all)|piercing|ATK becomes|double/i, t)) add('otk', w(x));
    if (has(/Quick Effect/i, t) && has(/negate|destroy|banish|return/i, t)) add('controle', w(x));
  }
  add('controle', raw.traps || 0);
  add('combo', extraOwn * 0.5);
  d.raw = raw;
  d.complexity = complexity + extraOwn * 0.4;
  const rs = Object.entries(races).sort((a, b) => b[1] - a[1]);
  d.races = rs.filter(([, v], i) => i === 0 || v >= rs[0][1] * 0.6).slice(0, 2).map(([k]) => k);
  d.attr = Object.entries(attrs).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  d.key = own.filter(x => x.c.type === 'Monster').sort((a, b) => b.per * b.at - a.per * a.at).slice(0, 4).map(x => x.c.name);
  d.extraOwn = extraOwn;
}

// níveis 0/1/2 por percentil entre os decks (evita todo deck ter tudo)
const pct = (k, lo, hi) => {
  const vals = decks.map(d => d.raw[k] || 0).filter(v => v > 0).sort((a, b) => a - b);
  const q = p => vals[Math.floor(p * (vals.length - 1))] || Infinity;
  const [a, b] = [Math.max(q(lo), 0.9), Math.max(q(hi), 1.8)];
  for (const d of decks) d.lv = { ...d.lv, [k]: (d.raw[k] || 0) >= b ? 2 : (d.raw[k] || 0) >= a ? 1 : 0 };
};
for (const k of ['negar', 'destruir', 'banir', 'devolver', 'roubar', 'cemiterio', 'burn', 'stun', 'otk', 'controle', 'combo', 'traps']) pct(k, 0.5, 0.78);
for (const d of decks) {
  const mech = ['Fusion', 'Synchro', 'Xyz', 'Link', 'Ritual', 'Pendulum'].map(m => [m, d.raw[m] || 0]);
  const top = Math.max(...mech.map(([, v]) => v));
  for (const [m, v] of mech) d.lv[m] = v >= 2 && v >= top * 0.5 ? 2 : v >= 1.5 ? 1 : 0;
  d.lv.Main = d.extraOwn < 1.5 && top < 1.5 ? 2 : 0;
}
// dificuldade conhecida de arquétipos clássicos; o resto fica com a estimativa pelo tamanho dos textos
const DIF = { Labrynth: 1, Stun: 1, 'Gem-Knights': 1, Monarchs: 1, 'Ancient Gear': 1, Exosister: 1, Purrely: 1, 'Rescue-ACE': 1, 'Mekk-Knights': 1, Runick: 1, 'Fire King': 1, Melodious: 1, 'Vanquish Soul': 1, Kashtira: 1, Invoked: 1, Majespecter: 1, 'Fur Hire': 1, 'Tenpai Dragon': 1, Mimighoul: 1, 'Arcana Force': 1, Exodia: 2, 'Blue-Eyes': 2, 'Sky Striker': 2, Witchcrafter: 2, Unchained: 2, 'Phantom Knights': 2, Shaddoll: 2, Lunalight: 2, Rokket: 2, Utopia: 2, Resonators: 2, 'Thunder Dragon': 2, Ghostrick: 2, Speedroid: 2, Salamangreat: 2, Spright: 2, 'Cyber Dragon': 2, Zoodiac: 2, Vendread: 2, Darklord: 2, Predaplant: 2, 'K9': 2, Memento: 2, 'Live☆Twin': 2, 'S-Force': 2, Dinomorphia: 2, Bystial: 2, Railway: 2, 'Pendulum Magician': 3, 'Odd-Eyes': 3, Dracoslayer: 3, Tearlaments: 3, Branded: 3, 'Dragon Link': 3, 'Code Talker': 3, SPYRAL: 3, 'D/D/D': 3, Orcust: 3, 'Phantom Knights Orcust': 3, Blackwings: 3, Synchrons: 3, 'Super Quant': 3, Nekroz: 3, Dragunity: 3, Drytron: 3, 'Mermail Atlantean': 3, 'Galaxy Tachyon': 3, Lightsworn: 2, Dogmatika: 2 };
const cx = decks.map(d => d.complexity).sort((a, b) => a - b);
const t1 = cx[Math.floor(cx.length / 3)], t2 = cx[Math.floor((2 * cx.length) / 3)];

const out = decks.map(d => ({
  n: d.name, t: d.tier, b: d.badge || '',
  img: d.site === 'mdm'
    ? `https://imgserv.duellinksmeta.com/v2/mdm/deck-type/${encodeURIComponent(d.name)}?portrait=true&width=240`
    : `https://imgserv.yugiohmeta.com/v2/ygo/deck-type/${encodeURIComponent((ALIAS[d.name] || [d.name])[0])}?portrait=true&width=240`,
  url: `${d.site === 'mdm' ? MDM : YGO}/tier-list/deck-types/${encodeURIComponent((d.site === 'ygo' && ALIAS[d.name]?.[0]) || d.name)}`,
  lv: Object.fromEntries(Object.entries(d.lv).filter(([, v]) => v)),
  r: d.races, a: d.attr, k: d.key,
  dif: DIF[d.name] || (d.complexity <= t1 ? 1 : d.complexity <= t2 ? 2 : 3),
  src: d.site, lists: d.lists,
}));
writeFileSync(CACHE_FILE, JSON.stringify(cache));
writeFileSync(new URL('../data.js', import.meta.url), `// gerado por scripts/extract.mjs em ${new Date().toISOString().slice(0, 10)}\nwindow.DECKS = ${JSON.stringify(out)};\n`);
if (out.length !== TIERS.length) throw new Error('faltou deck no data.js');
console.log(`\n${out.length}/${TIERS.length} decks, ${ids.length} cartas`);
for (const d of out) console.log(d.t, d.n.padEnd(34), 'dif' + d.dif, JSON.stringify(d.lv), d.r.join('/'), d.a, '|', d.k.join(', '));
