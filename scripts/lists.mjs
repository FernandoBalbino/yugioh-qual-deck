// Gera lists/<slug>.json (uma deck list de torneio de exemplo por deck) e cards.js (cartas usadas na interface).
// Uso: node scripts/lists.mjs   (depois de extract.mjs; reaproveita scripts/.cache.json)
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import vm from 'node:vm';

const H = { 'User-Agent': 'Mozilla/5.0 (qual-deck fan site)', Accept: 'application/json' };
const SITE = { ygo: 'https://www.yugiohmeta.com', mdm: 'https://www.masterduelmeta.com' };
const CACHE_FILE = new URL('./.cache.json', import.meta.url);
const cache = existsSync(CACHE_FILE) ? JSON.parse(readFileSync(CACHE_FILE, 'utf8')) : {};
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url) {
  if (cache[url]) return cache[url];
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: H });
    if (r.ok) { await sleep(120); return (cache[url] = await r.json()); }
    console.warn(`\n${r.status} em ${url}`);
    await sleep(3000 * (i + 1));
  }
  return null; // falhou: o deck fica sem lista e o script segue
}

const ctx = { window: {} };
vm.runInNewContext(readFileSync(new URL('../data.js', import.meta.url), 'utf8'), ctx);
const DECKS = ctx.window.DECKS;
export const slug = n => n.toLowerCase().replace(/☆/g, '-').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

mkdirSync(new URL('../lists/', import.meta.url), { recursive: true });
let ok = 0;
for (const d of DECKS) {
  const base = SITE[d.src || 'ygo'];
  if (ok % 20 === 0) writeFileSync(CACHE_FILE, JSON.stringify(cache));
  // cada site ordena de um jeito: yugiohmeta aceita sort[created]=-1, masterduelmeta aceita sort=-created
  const lists = (await get(`${base}/api/v1/top-decks?deckType=${d.id}&limit=30&${d.src === 'mdm' ? 'sort=-created' : 'sort[created]=-1'}`)) || [];
  const date = l => l.event?.date || l.created;
  const legal = lists.filter(l => !l.illegal && !l.incomplete && l.main?.length).sort((a, b) => date(b).localeCompare(date(a)));
  // prioridade: TCG avançado (é o que dá pra montar no presencial) > OCG > qualquer uma
  const any = lists.filter(l => l.main?.length).sort((a, b) => date(b).localeCompare(date(a)));
  const pick = legal.find(l => !l.ocg && !l.genesys) || legal.find(l => !l.genesys) || legal[0] || any[0]; // sem lista legal: a mais nova, marcada como antiga
  if (!pick) { console.warn('sem lista:', d.n); continue; }
  const row = c => [c.card._id, c.card.name, c.amount];
  const out = {
    deck: d.n,
    player: typeof pick.author === 'string' ? pick.author : pick.author?.username || '',
    event: pick.event?.name || pick.tournamentType?.name || '',
    format: pick.genesys ? 'Genesys' : pick.ocg ? 'OCG' : d.src === 'mdm' ? 'Master Duel' : 'TCG',
    place: pick.tournamentPlacement || null,
    players: pick.event?.playerCount || null,
    date: (date(pick) || '').slice(0, 10),
    old: pick.illegal ? 1 : 0,
    url: base + '/top-decks' + pick.url,
    main: pick.main.map(row), extra: (pick.extra || []).map(row), side: (pick.side || []).map(row),
  };
  writeFileSync(new URL(`../lists/${slug(d.n)}.json`, import.meta.url), JSON.stringify(out));
  ok++;
  process.stdout.write('.');
}

// cartas fixas da interface: [chave, nome exato]
const UI = [
  ['Fusion', 'Blue-Eyes Ultimate Dragon'], ['Synchro', 'Stardust Dragon'], ['Xyz', 'Number 39: Utopia'], ['Link', 'Decode Talker'],
  ['Ritual', 'Black Luster Soldier'], ['Pendulum', 'Odd-Eyes Pendulum Dragon'], ['Main', 'Dark Magician'],
  ['combo', 'One for One'], ['controle', 'Solemn Judgment'], ['traps', 'Mirror Force'], ['stun', 'Skill Drain'],
  ['otk', 'Limiter Removal'], ['burn', 'Ookazi'], ['cemiterio', 'Monster Reborn'],
  ['negar', 'Ash Blossom & Joyous Spring'], ['destruir', 'Raigeki'], ['banir', 'Macro Cosmos'],
  ['devolver', 'Compulsory Evacuation Device'], ['roubar', 'Change of Heart'],
  ['dif1', 'Kuriboh'], ['dif2', 'Dark Magician Girl'], ['dif3', 'Exodia the Forbidden One'], ['hero', 'Blue-Eyes White Dragon'],
];
const ids = {};
for (const [k, name] of UI) {
  const res = await get(`${SITE.ygo}/api/v1/cards?name=${encodeURIComponent(name)}`);
  const c = res.find(x => x.name === name && !x.alternateArt) || res.find(x => x.name === name);
  if (!c) throw new Error('carta não encontrada: ' + name);
  ids[k] = [c._id, name];
}
writeFileSync(new URL('../cards.js', import.meta.url), `// gerado por scripts/lists.mjs\nwindow.UI_CARDS = ${JSON.stringify(ids)};\n`);
writeFileSync(CACHE_FILE, JSON.stringify(cache));
if (ok !== DECKS.length) console.warn(`\n${DECKS.length - ok} decks sem lista`);
console.log(`\n${ok}/${DECKS.length} listas, ${Object.keys(ids).length} cartas de interface`);
