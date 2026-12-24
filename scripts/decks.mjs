// Gera data.js, lists/<deck>.json e cards.js a partir das deck lists de torneio do yugiohmeta.com e do masterduelmeta.com.
// Cada tag sai das cartas das listas mais recentes do deck e só fica se a lista de exemplo mostrada no site tiver
// uma carta que a justifique (essas cartas vão em lists/<deck>.json, campo "why").
// Uso: node scripts/decks.mjs   (primeira vez ≈5 min; respostas ficam em scripts/.cache-api.json)
import { writeFileSync, readFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import assert from 'node:assert';

const H = { 'User-Agent': 'Mozilla/5.0 (qual-deck fan site)', Accept: 'application/json' };
const SITE = { ygo: 'https://www.yugiohmeta.com', mdm: 'https://www.masterduelmeta.com' };
// decks sem lista de torneio nos dois sites: listas TCG/OCG do YGOPRODeck, já conferidas na banlist (2 autores ou mais, ou torneio).
// Também tem a lista TCG de decks que nos torneios só aparecem no Master Duel (ex.: Utopia, que no yugiohmeta se chama Onomat)
const CASUAIS = JSON.parse(readFileSync(new URL('./casuais.json', import.meta.url), 'utf8'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CACHE_FILE = new URL('./.cache-api.json', import.meta.url);
const cache = existsSync(CACHE_FILE) ? JSON.parse(readFileSync(CACHE_FILE, 'utf8')) : {};
cache.dt ??= {}; cache.lists ??= {}; cache.cards ??= {}; cache.names ??= {};
const save = () => writeFileSync(CACHE_FILE, JSON.stringify(cache));

async function fetchJson(url) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: H });
      if (r.ok) return await r.json();
    } catch { /* rede: tenta de novo */ }
    await sleep(1500 * (i + 1));
  }
  return null;
}
async function pool(items, n, fn) { // n requisições por vez, para não pesar nos sites
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); await sleep(80); } }));
}
export const slug = n => n.toLowerCase().replace(/☆/g, '-').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const norm = n => n.toLowerCase().replace(/[^a-z0-9]/g, '');

// Tier list do grupo (19/12/2026). S = Tier 1–3 + variantes (proibidos no presencial); A–D = liberados.
// Decks fora dela que têm listas de torneio entram como E ("casual").
const TIERS = (`S|Elfnote|T1;S|Harpie/Amazoness|T1;S|Angelechy|T1;S|Sacred Beast|T2;S|Branded Chaos Ritual|T2;S|Yummy|T2;S|Artmage|T2;S|Toon|T2;S|Ars Magna Chaos Ritual|T2;S|Unchained|T3;S|Dark Magician Chaos Ritual|T3;S|Chaos Ritual|T3;S|Blitzclique|T3;S|Angelechy Toon|T3;S|Ryzeal Toon|T3;S|Raise Moon|T3;S|Toon Tri-Brigade|T3;S|Mitsurugi Chaos Ritual|T3;S|Rikka|T3;S|Synchrons|T3;S|Dracotail|T3;S|Branded|T3;S|Sacred Beast Chaos Ritual|VAR;S|Chaos Ritual Pile|VAR;S|Elfnote Kewl Tune|VAR;S|Angelechy Blitzclique|VAR;S|Ashtra Angelechy|VAR;S|Ashtra Blitzclique|VAR;S|Harpie/Amazoness Dracotail|VAR;S|Red Dragon Archfiend Chaos Ritual|VAR;S|Mitsurugi Yummy|VAR;S|Angelechy Chaos Ritual|VAR;S|Angelechy White Forest|VAR;S|Clown Crew Chaos Ritual|VAR`
  + `;A|Witchcrafter;A|Sky Striker;A|Maliss;A|Magistus Fairy Tail;A|Power Patron;A|Clown Crew;A|Tearlaments;A|Resonators;A|Blue-Eyes;A|Radiant Typhoon`
  + `;B|Dark Time Wizard;B|Invoked;B|Lunalight;B|Orcust;B|Phantom Knights;B|Ashtra;B|Sun God;B|R.B.;B|Destiny HERO;B|DoomZ;B|Mermail Atlantean;B|Rokket;B|Crystron Trains;B|Magnet Warrior;B|Cyber Dragon;B|Pendulum Magician;B|Regenesis;B|Runick;B|Umi`
  + `;C|Chimera;C|Odion;C|D/D/D;C|HEROs;C|Melffy;C|Memento;C|Stun;C|Tellarknight;C|Tenpai Dragon;C|Trirealm Rift;C|Azamina;C|Earth Machine;C|Gem-Knights;C|Phantom Knights Orcust;C|Pumpking Zombies;C|White Forest Azamina;C|Zenet;C|Banquet FTK;C|Dogmatika;C|Dragon Ruler;C|Exosister;C|Fiendsmith Control;C|K9;C|Kashtira;C|Kewl Tune;C|Marincess;C|Monarchs;C|Railway;C|Shaddoll;C|Snake-Eye;C|Voiceless Voice`
  + `;D|Code Talker;D|Dragon Link;D|Dragunity;D|Drytron;D|Endymion;D|Exodia;D|Galaxy Photon;D|Gimmick Puppet;D|GMX;D|Labrynth;D|Lightsworn;D|Predaplant;D|Purrely;D|Radiant Typhoon Zoodiac;D|Rescue-ACE;D|Ryzeal;D|Ryzeal Mitsurugi;D|Spright;D|Thunder Dragon;D|Vanquish Soul;D|Vanquish Soul K9;D|Warrior Combo;D|Ancient Gear;D|Arcana Force;D|Archfiend;D|Armed Dragon;D|B.E.S.;D|Blackwings;D|Bystial;D|Crystron;D|Cubic;D|Darklord;D|Dinomorphia;D|Dracoslayer;D|Enneacraft;D|Fire King;D|Fur Hire;D|Galaxy Tachyon;D|Ghostrick;D|Ghoti;D|Insect;D|Live☆Twin;D|Lunalight Tri-Brigade;D|Magical Musket;D|Magistus Charmer;D|Majespecter;D|Mekk-Knights;D|Melodious;D|Mikanko;D|Mimighoul;D|Nekroz;D|Odd-Eyes;D|Psychics;D|Reindsurm;D|Ryu-Ge;D|S-Force;D|Salamangreat;D|Speedroid;D|Spellbook;D|Springans;D|SPYRAL;D|Super Quant;D|Toybox White Forest;D|Utopia;D|Vaalmonica;D|Vendread;D|Volcanic;D|Winter Raven`).split(';').map(s => s.split('|'));
// nomes alternativos tentados em ordem (o Master Duel Meta e o Yu-Gi-Oh! Meta às vezes chamam o mesmo deck de jeitos diferentes)
const ALIAS = { 'Phantom Knights Orcust': ['Phantom Knight Orcust', 'Phantom Knights Orcust'], 'Fire King': ['Fire King', 'Pure Fire King'],
  'Radiant Typhoon Zoodiac': ['Radiant Typhoon Zoodiac', 'Zoodiac Radiant Typhoon'], 'Magistus Charmer': ['Magistus Charmer', 'Magistus'],
  'Ashtra Blitzclique': ['Ashtra Blitzclique', 'Blitzclique'], 'Toybox White Forest': ['Toybox White Forest', 'White Forest'],
  'Angelechy Blitzclique': ['Angelechy Blitzclique', 'Blitzclique'] }; // os três últimos só tinham listas Genesys
// dificuldade conhecida de arquétipos clássicos; o resto sai do tamanho dos textos
const DIF = { Labrynth: 1, Stun: 1, 'Gem-Knights': 1, Monarchs: 1, 'Ancient Gear': 1, Exosister: 1, Purrely: 1, 'Rescue-ACE': 1, 'Mekk-Knights': 1, Runick: 1, 'Fire King': 1, Melodious: 1, 'Vanquish Soul': 1, Kashtira: 1, Invoked: 1, Majespecter: 1, 'Fur Hire': 1, 'Tenpai Dragon': 1, Mimighoul: 1, 'Arcana Force': 1, Exodia: 2, 'Blue-Eyes': 2, 'Sky Striker': 2, Witchcrafter: 2, Unchained: 2, 'Phantom Knights': 2, Shaddoll: 2, Lunalight: 2, Rokket: 2, Utopia: 2, Resonators: 2, 'Thunder Dragon': 2, Ghostrick: 2, Speedroid: 2, Salamangreat: 2, Spright: 2, 'Cyber Dragon': 2, Zoodiac: 2, Vendread: 2, Darklord: 2, Predaplant: 2, 'K9': 2, Memento: 2, 'Live☆Twin': 2, 'S-Force': 2, Dinomorphia: 2, Bystial: 2, Railway: 2, 'Pendulum Magician': 3, 'Odd-Eyes': 3, Dracoslayer: 3, Tearlaments: 3, Branded: 3, 'Dragon Link': 3, 'Code Talker': 3, SPYRAL: 3, 'D/D/D': 3, Orcust: 3, 'Phantom Knights Orcust': 3, Blackwings: 3, Synchrons: 3, 'Super Quant': 3, Nekroz: 3, Dragunity: 3, Drytron: 3, 'Mermail Atlantean': 3, 'Galaxy Tachyon': 3, Lightsworn: 2, Dogmatika: 2 };

// ---------- 1. tipos de deck dos dois sites ----------
for (const s of ['ygo', 'mdm']) {
  if (cache.dt[s]) continue;
  const j = await fetchJson(`${SITE[s]}/api/v1/deck-types?limit=3000${s === 'mdm' ? '&fields=name,_id,card' : ''}`);
  cache.dt[s] = j.map(x => ({ id: x._id, name: x.name, card: x.card }));
  save();
}
const dtBy = s => new Map(cache.dt[s].map(x => [norm(x.name), x]));
const YGO_DT = dtBy('ygo'), MDM_DT = dtBy('mdm');

// ---------- 2. listas de torneio (as 12 mais novas de cada tipo, já enxutas) ----------
const trim = l => ({
  d: (l.event?.date || l.created || '').slice(0, 10), il: l.illegal ? 1 : 0, inc: l.incomplete ? 1 : 0, ocg: l.ocg ? 1 : 0, gen: l.genesys ? 1 : 0,
  url: l.url, au: typeof l.author === 'string' ? l.author : l.author?.username || '', pl: l.tournamentPlacement ?? null,
  ev: l.event?.name || l.tournamentType?.name || '', pp: l.event?.playerCount || null,
  main: (l.main || []).map(c => [c.card._id, c.amount]), extra: (l.extra || []).map(c => [c.card._id, c.amount]), side: (l.side || []).map(c => [c.card._id, c.amount]),
  names: Object.fromEntries([...(l.main || []), ...(l.extra || []), ...(l.side || [])].map(c => [c.card._id, c.card.name])),
});
async function lists(site, dt) {
  const key = site + ':' + dt.id;
  if (cache.lists[key]?.some(l => l.gen)) delete cache.lists[key]; // cache antigo, de antes de tirar o Genesys
  if (!cache.lists[key]) {
    // cada site ordena de um jeito: yugiohmeta aceita sort[created]=-1, masterduelmeta aceita sort=-created
    // no yugiohmeta só TCG e OCG: listas do formato Genesys ficam de fora
    const j = await fetchJson(`${SITE[site]}/api/v1/top-decks?deckType=${dt.id}&limit=12&${site === 'mdm' ? 'sort=-created' : 'sort[created]=-1&genesys=false'}`);
    if (!j) return [];
    cache.lists[key] = j.filter(l => l.main?.length && !l.genesys).map(trim);
  }
  return cache.lists[key].filter(l => !isGenesys(l));
}
// o yugiohmeta nem sempre marca o Genesys na lista: o nome do torneio e o endereço dizem (ex.: "Genesys YCS Houston 2026")
const isGenesys = l => l.gen || /genesys/i.test(`${l.ev} ${l.url}`);
const cheia = l => l.main.reduce((n, c) => n + c[1], 0) >= 40;
const legalOf = ls => ls.filter(l => !l.il && !l.inc && cheia(l)).sort((a, b) => b.d.localeCompare(a.d));

const decks = [];
const seen = new Set();
// decks da tier list: listas TCG/OCG do Yu-Gi-Oh! Meta; sem nenhuma, as do Master Duel Meta
await pool(TIERS, 4, async ([tier, name, badge], i) => {
  const names = (ALIAS[name] || [name]).map(norm);
  find: for (const site of ['ygo', 'mdm']) for (const n of names) {
    const dt = (site === 'ygo' ? YGO_DT : MDM_DT).get(n);
    if (!dt) continue;
    const ls = await lists(site, dt);
    if (ls.length) { decks[i] = { name, tier, badge: badge || '', site, dt, ls }; break find; }
  }
  if (!decks[i]) console.warn('SEM LISTA:', name);
  names.forEach(n => seen.add(n)); seen.add(norm(name));
});
assert.equal(decks.filter(Boolean).length, TIERS.length, 'todo deck da tier list precisa de lista');
console.log('tier list ok; buscando o resto…');

// todo o resto que tenha lista TCG/OCG legal ou recente (desde 2025) entra como casual
const SKIP = /^(other|others|unknown|misc|rogue|test|untitled|deck|n\/a)$/i;
const extra = [];
for (const site of ['ygo']) {
  for (const dt of cache.dt[site]) {
    const n = norm(dt.name);
    if (!n || seen.has(n) || SKIP.test(dt.name.trim())) continue;
    seen.add(n); extra.push({ site, dt });
  }
}
let done = 0;
await pool(extra, 4, async ({ site, dt }) => {
  const ls = await lists(site, dt);
  if (++done % 50 === 0) { process.stdout.write(`${done}/${extra.length} `); save(); }
  if (legalOf(ls).length || ls.some(l => l.d >= '2025-01-01')) decks.push({ name: dt.name.trim(), tier: 'E', badge: '', site, dt, ls });
});
// casuais: traduz o código de cada carta para o id do yugiohmeta e entra com as mesmas regras de tag dos outros
cache.pass ??= {};
const pass = [...new Set(CASUAIS.flatMap(d => d.lists.flatMap(l => [...l.main, ...l.extra, ...l.side].map(c => c[0]))))].filter(p => !cache.pass[p]);
const pb = []; for (let i = 0; i < pass.length; i += 40) pb.push(pass.slice(i, i + 40));
await pool(pb, 3, async b => { for (const c of (await fetchJson(`${SITE.ygo}/api/v1/cards?limit=200&konamiID[$in]=${b.map(p => `${p},${String(p).padStart(8, '0')}`).join(',')}`)) || []) if (!c.alternateArt || !cache.pass[+c.konamiID]) cache.pass[+c.konamiID] = c._id; });
const NAME = new Map(CASUAIS.flatMap(d => d.lists.flatMap(l => [...l.main, ...l.extra, ...l.side].map(c => [c[0], c[1]]))));
for (const p of pass.filter(p => !cache.pass[p])) cache.pass[p] = ((await fetchJson(`${SITE.ygo}/api/v1/cards?name=${encodeURIComponent(NAME.get(p))}`)) || []).filter(c => c.name.toLowerCase() === NAME.get(p).toLowerCase())[0]?._id || null;
console.log('cartas dos casuais sem par no yugiohmeta:', [...NAME.keys()].filter(p => !cache.pass[p]).map(p => NAME.get(p)).join(', ') || 'nenhuma');
for (const c of CASUAIS) {
  const rows = a => a.map(([p, n, q]) => [cache.pass[p] || 'p' + p, q]);
  const ls = c.lists.map(l => ({ d: l.date, il: l.il || 0, inc: 0, ocg: l.fmt === 'OCG' ? 1 : 0, gen: 0, url: l.url, au: l.user, pl: l.pl ?? null, ev: l.ev, pp: null, cas: l.tour ? 0 : 1,
    main: rows(l.main), extra: rows(l.extra), side: rows(l.side), names: Object.fromEntries([...l.main, ...l.extra, ...l.side].map(r => [cache.pass[r[0]] || 'p' + r[0], r[1]])) }));
  const old = decks.find(d => norm(d.name) === norm(c.n));
  if (old && old.site !== 'mdm') { console.log('já tem lista de torneio:', c.n); continue; }
  if (old) Object.assign(old, { ls: ls.length > 1 ? ls : [...ls, ...old.ls], cas: 1 }); // só tinha lista do Master Duel: a TCG vira o exemplo; com uma lista só, as do Master Duel ajudam nas tags
  else decks.push({ name: c.n, tier: 'E', badge: '', site: 'ygp', dt: { id: norm(c.n), name: c.n }, ls, cas: 1 });
}
save();
console.log(`\n${decks.length} decks no total`);

// ---------- 3. listas usadas na análise e lista de exemplo ----------
for (const d of decks) {
  const legal = legalOf(d.ls);
  const byDate = [...d.ls].sort((a, b) => b.d.localeCompare(a.d));
  // exemplo: a legal mais nova, de preferência TCG avançado (dá pra montar no presencial); sem legal, a mais nova
  d.ex = (d.cas && d.ls[0]) || legal.find(l => !l.ocg && !l.gen) || legal.find(l => !l.gen) || legal[0]
    || (cheia(byDate[0]) ? byDate[0] : byDate.find(l => cheia(l) && !l.ocg) || byDate.find(cheia)); // às vezes o site registra a lista faltando carta
  d.use = legal.length ? legal.slice(0, 8) : byDate.slice(0, 3);
  if (!d.use.includes(d.ex)) d.use = [d.ex, ...d.use.slice(0, 7)];
  const y = new Date(); y.setMonth(y.getMonth() - 6);
  d.recent = legal.filter(l => l.cas === undefined && l.d >= y.toISOString().slice(0, 10)).length;
}

// ---------- 4. detalhes das cartas ----------
const ids = [...new Set(decks.flatMap(d => d.use.concat(d.ex).flatMap(l => [...l.main, ...l.extra, ...l.side].map(c => c[0]))))].filter(id => /^[0-9a-f]{24}$/.test(id) && (!cache.cards[id] || !('p' in cache.cards[id]))); // carta nova ainda sem id no site: um id inválido faz a API recusar o lote todo
const keep = c => ({ n: c.name, t: c.type, mt: c.monsterType || [], r: c.race || '', a: c.attribute || '', atk: c.atk ?? null, lv: c.level ?? null,
  x: (c.description || '') + ' ' + (c.pendulumEffect || ''), ht: c.handtrap ? 1 : 0, fg: c.floodgate ? 1 : 0,
  p: c.usdPrice ?? null, tcg: c.tcgRelease ? 1 : 0 }); // p = preço do TCGplayer (US$) na versão mais barata
const batches = []; for (let i = 0; i < ids.length; i += 40) batches.push(ids.slice(i, i + 40));
await pool(batches, 3, async b => { for (const c of (await fetchJson(`${SITE.ygo}/api/v1/cards?_id[$in]=${b.join(',')}`)) || []) cache.cards[c._id] = keep(c); });
const miss = ids.filter(id => !cache.cards[id]); const mb = []; for (let i = 0; i < miss.length; i += 40) mb.push(miss.slice(i, i + 40));
await pool(mb, 3, async b => { for (const c of (await fetchJson(`${SITE.mdm}/api/v1/cards?_id[$in]=${b.join(',')}`)) || []) cache.cards[c._id] = keep(c); });
save();
const CARD = cache.cards;
console.log(`${Object.keys(CARD).length} cartas`);

// cartas para quebrar campo que qualquer deck usa: não dizem nada sobre o arquétipo
const BREAKERS = new Set(['Dark Ruler No More', 'Evenly Matched', 'Lightning Storm', 'Forbidden Droplet', "Harpie's Feather Duster", 'Raigeki', 'Triple Tactics Talent',
  'Book of Eclipse', 'Cosmic Cyclone', 'Twin Twisters', 'Interrupted Kaiju Slumber', 'Super Polymerization', 'Lava Golem', 'Heavy Storm', 'Dark Hole', 'Torrential Tribute',
  'Mind Control', 'Pot of Prosperity', 'Ice Dragon\'s Prison', 'Nibiru, the Primal Being', 'Forbidden Crown', 'Triple Tactics Thrust', 'Change of Heart', 'Kurikara Divincarnate', 'Typhoon', 'Transaction Rollback', 'Called by the Grave', 'Crossout Designator']);
// decks cujo nome não aparece (ou aparece pouco) nas cartas: [nome do deck, trechos do nome ou do texto das cartas]; '*' = toda carta não genérica
const SERIES = [
  [/Chaos Ritual/, ['black chaos', 'light and darkness', 'archfiend of chaos', 'griffoh', 'ragged records of rites', 'mind shuffle', 'spell shattering sword', 'dark chaos']],
  [/^(Stun|Good Stuff)$/, ['*']],
  [/Railway|Train|Earth Machine/, ['machine', 'machina', 'rail', 'train', 'switchyard', 'convex knight', 'recycler']],
  [/Pumpking|Zombies/, ['pumpking', 'zenet', 'zombie', 'snake hair', 'officiat', 'drudge', 'ectoplasmic', 'vortex of time']],
  [/White Forest|Winter Raven/, ['white forest', 'winter raven', 'azamina', 'sinful spoils', 'diabell']],
  [/Snake-Eye/, ['sinful spoils', 'diabell']],
  [/^Utopia$/, ['utopi', 'onomat', 'gagaga', 'gogogo', 'dodod', 'zubab']],
  [/Sun God/, ['winged dragon of ra', 'egyptian god']],
  [/Odion/, ['temple of the kings', 'apophis', 'serket', 'embodiment']],
  [/Plants/, ['plant', 'rikka', 'sunseed', 'sunavalon', 'aroma']],
  [/Warrior Combo/, ['warrior']], [/^Insect$/, ['insect']], [/Psychics/, ['psychic', 'p.u.n.k']], [/^GMX$/, ['dinosaur', 'evolzar']],
  [/^Rokket$/, ['borrel', 'varrel']], [/Dragon Link/, ['rokket', 'borrel', 'dragon', 'bystial']], [/Code Talker/, ['cyberse', 'cynet', 'firewall']], [/Mathmech/, ['cynet']],
  [/Galaxy/, ['galaxy', 'photon', 'tachyon']], [/Resonators/, ['red dragon archfiend', 'red-dragon']], [/Magnet/, ['magnet']], [/HERO/, ['hero', 'mask change']],
  [/^Fluffal$/, ['frightfur', 'edge imp', 'toy vendor']], [/^Nordic$/, ['aesir', 'odin', 'thor', 'loki', 'gullveig']], [/^Crystal Beast$/, ['rainbow dragon', 'rainbow bridge', 'advanced dark']],
  [/^Roid$/, ['vehicroid', 'megaroid']], [/^Gaia/, ['gaia', 'galloping']], [/^Black Luster/, ['black luster', 'envoy', 'chaos form', 'gaia']], [/^The Agent$/, ['hyperion', 'sanctuary in the sky', 'kristya']],
  [/^Ice Barrier$/, ['trishula', 'brionac', 'gungnir']], [/^True Draco$/, ['true king', 'dragonic d']], [/^Vendread$/, ['revendread']], [/^Super Quant$/, ['super quantum', 'magnus']],
  [/^Geargia$/, ['gear']], [/^Machina$/, ['commander covington']], [/^Evolsaur$/, ['evoltile', 'evolzar', 'evo-']],
  [/D\/D\/D/, ['d/d', 'dark contract']], [/Branded|Dracotail/, ['albaz', 'ecclesia', 'branded']], [/Toybox/, ['toy box', 'toy soldier', 'toy tank']], [/Umi/, ['umi', 'legendary ocean']],
  [/^Yummy|Yummy$/, ['yummy']], [/Exodia/, ['exodia', 'forbidden one', 'millennium']],
];

// ---------- 5. núcleo de cada deck e cartas genéricas ----------
for (const d of decks) {
  const n = d.use.length, acc = new Map();
  for (const l of d.use) for (const [zone, rows] of [['m', l.main], ['e', l.extra]]) for (const [id, amt] of rows) {
    const k = id + zone, o = acc.get(k) || { id, zone, sum: 0, in: 0 };
    o.sum += amt; o.in += 1; acc.set(k, o);
  }
  // w = cópias esperadas por lista; núcleo = está em pelo menos 40% das listas
  d.core = [...acc.values()].filter(o => o.in / n >= 0.4 && CARD[o.id]).map(o => ({ ...o, w: o.sum / n, c: CARD[o.id] }));
}
const deckCount = new Map();
for (const d of decks) for (const id of new Set(d.core.map(o => o.id))) deckCount.set(id, (deckCount.get(id) || 0) + 1);
const STAPLE_MIN = Math.max(10, Math.round(decks.length * 0.04));
// Só carta do arquétipo (ou do motor que o arquétipo cita) entra em tag, afinidade e carta-chave. Hand trap, quebra-campo e Extra Deck
// genérico ficam de fora: o que a pessoa escolhe tem que vir do deck, não das cartas que todo mundo usa.
const GENERIC_WORDS = new Set(('dragon dragons knight knights warrior combo control pure machine zombies light dark magic magician king fire time master turbo beast monster normal '
  + 'the of world force white black blue eyes star stun ritual chaos soul code lord train trains earth tribal burn good stuff link fusion synchro armed ancient gear phantom winter forest god warriors war rock ice barrier gold pride true mirror flower').split(' '));
const seriesOf = name => {
  const low = name.toLowerCase(), parts = low.split(/[\s/]+/), out = new Set([low.replace(/s$/, '')]);
  parts.forEach((p, i) => { if (parts[i + 1]) out.add((p + ' ' + parts[i + 1]).replace(/s$/, '')); if (p.length >= 3 && !GENERIC_WORDS.has(p)) out.add(p.length > 4 ? p.replace(/s$/, '') : p); });
  return [...out, ...SERIES.filter(([re]) => re.test(name)).flatMap(([, w]) => w)].map(x => x.toLowerCase());
};
for (const d of decks) {
  const series = seriesOf(d.name), hit = t => series.some(w => t.toLowerCase().includes(w)), all = series.includes('*');
  const staple = o => o.c.ht || BREAKERS.has(o.c.n) || deckCount.get(o.id) >= STAPLE_MIN;
  const usable = o => !o.c.ht && !BREAKERS.has(o.c.n);
  // para saber se o deck vive sem Extra Deck, contam também os motores emprestados
  d.wide = d.core.filter(o => usable(o) && (deckCount.get(o.id) < STAPLE_MIN || hit(o.c.n)));
  const direct = d.core.filter(o => usable(o) && (hit(o.c.n) || hit(o.c.x) || (all && !staple(o))));
  // um passo além: cartas que o arquétipo cita entre aspas (ex.: Invoked cita "Aleister the Invoker")
  const cited = new Set(direct.filter(o => hit(o.c.n)).flatMap(o => [...o.c.x.matchAll(/"([^"]{4,60})"/g)].map(m => m[1].toLowerCase())));
  const linked = o => [...cited].some(q => o.c.n.toLowerCase().includes(q));
  d.own = d.core.filter(o => direct.includes(o) || (usable(o) && (linked(o) || deckCount.get(o.id) <= 2)) || (o.c.ht && hit(o.c.n) && !BREAKERS.has(o.c.n) && deckCount.get(o.id) < STAPLE_MIN)); // hand trap do próprio arquétipo fica
  d.generic = c => staple({ id: c.id, c }) && !(hit(c.n) && !BREAKERS.has(c.n));
  const w = a => a.filter(o => !o.c.ht && !BREAKERS.has(o.c.n)).reduce((n, o) => n + o.w, 0);
  d.cover_ = w(d.own) / (w(d.core) || 1);
}
if (process.env.DUMP) writeFileSync(process.env.DUMP, JSON.stringify(decks.map(d => ({ n: d.name, t: d.tier, cov: +d.cover_.toFixed(2),
  own: d.own.map(o => [o.id, o.zone, +o.w.toFixed(1)]), rest: d.core.filter(o => !d.own.includes(o)).map(o => [o.id, o.zone, +o.w.toFixed(1)]), ex: [...d.ex.main, ...d.ex.extra] }))));
console.log('genéricas mais comuns:', [...deckCount].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([id, k]) => `${CARD[id].n} (${k})`).join(', '));

// ---------- 6. tags ----------
const EXTRA_T = /Fusion|Synchro|Xyz|Link/;
const isExtra = o => o.zone === 'e';
const mon = o => o.c.t === 'Monster';
const txt = o => o.c.x;
const mt = (o, k) => o.c.mt.includes(k);
// [chave, função que diz se a carta conta, nível 1, nível 2]  — valores em cópias por lista
const RULES = {
  // invocação
  Fusion: [o => (isExtra(o) && mt(o, 'Fusion')) || (!isExtra(o) && /Fusion Summon|Fusion Material/i.test(txt(o))), 2.5, 6],
  Synchro: [o => (isExtra(o) && mt(o, 'Synchro')) || (!isExtra(o) && (/Synchro Summon|Synchro Material/i.test(txt(o)) || mt(o, 'Tuner'))), 3, 7],
  Xyz: [o => (isExtra(o) && mt(o, 'Xyz')) || (!isExtra(o) && /Xyz Summon|Xyz Material|\battach/i.test(txt(o))), 3, 7],
  Link: [o => (isExtra(o) && mt(o, 'Link')) || (!isExtra(o) && /Link Summon|Link Material/i.test(txt(o))), 3, 7],
  Ritual: [o => mt(o, 'Ritual') || (o.c.t === 'Spell' && o.c.r === 'Ritual') || /Ritual Summon/i.test(txt(o)), 2, 5],
  Pendulum: [o => mon(o) && mt(o, 'Pendulum'), 4, 8],
  // só conta quem gira em torno de Tributo (Monarcas etc.); "sem Tributo" e Invocação-Especial não contam
  Tribute: [o => mon(o) && !isExtra(o) && /Tribute Summon|Tributing|\d+ Tributes?\b|Tribute \d+/i.test(txt(o)) && !/without Tributing/i.test(txt(o)), 3, 6],
  Flip: [o => mon(o) && mt(o, 'Flip'), 1, 5],
  Gemini: [o => mon(o) && mt(o, 'Gemini'), 1, 4],
  Spirit: [o => mon(o) && mt(o, 'Spirit'), 1, 4],
  Union: [o => mon(o) && mt(o, 'Union'), 1, 4],
  Toon: [o => (mon(o) && mt(o, 'Toon')) || /^Toon /.test(o.c.n), 1, 4],
  Normal: [o => mon(o) && mt(o, 'Normal'), 1.5, 5],
  // jeito de jogar
  combo: [o => mon(o) && !isExtra(o) && /Special Summon/i.test(txt(o)), 'p'],
  controle: [o => (/Quick Effect/i.test(txt(o)) && /negate|destroy|banish|return/i.test(txt(o))) || o.c.t === 'Trap', 'p'],
  traps: [o => o.c.t === 'Trap', 4, 8],
  stun: [o => o.c.fg || /(your opponent|neither player)[^.]*(cannot|can't) (activate|Special Summon|Normal Summon|add|attack|declare)/i.test(txt(o)), 'p'],
  otk: [o => mon(o) && /(gains?|increase)[^.]*ATK|attack (twice|all)|piercing|ATK becomes|double/i.test(txt(o)), 'p'],
  burn: [o => /inflict[^.]*damage to your opponent|inflict \d+ damage/i.test(txt(o)), 2, 5],
  cemiterio: [o => /\b(from|in) your GY\b|send[^.]*from your Deck to the GY/i.test(txt(o)), 'p'],
  // cartas do próprio deck que entram de graça ou limpam a mesa quando o oponente já montou o campo
  segundo: [o => /(if|while) (only )?your opponent controls|opponent controls (more|a monster|\d)[^.]*(you can )?Special Summon|destroy all (cards|monsters|Spells)[^.]*opponent|using monsters? (on|from) (either field|your opponent)/i.test(txt(o)), 1.5, 4],
  direto: [o => /attack (your opponent )?directly/i.test(txt(o)), 2, 4],
  gigantes: [o => mon(o) && !isExtra(o) && (o.c.atk || 0) >= 3000, 2.5, 5], // chefões no Main Deck (quase todo Extra tem um 3000+)
  tokens: [o => /\bTokens?\b/.test(txt(o)), 2, 5],
  sorte: [o => /toss a coin|tosses? (a )?coins?|roll a (six-sided )?die|coin toss/i.test(txt(o)), 1, 4],
  banidos: [o => /\byour banished\b|face-up banished|banished (cards?|monsters?) (you|of yours)|from your banishment/i.test(txt(o)), 3, 6],
  // contra o oponente
  negar: [o => /\bnegate\b/i.test(txt(o)), 'p'],
  destruir: [o => /\bdestroy\b/i.test(txt(o)), 'p'],
  banir: [o => /banish[^.]*(opponent|on the field|that (card|monster)|target)/i.test(txt(o)), 'p'],
  devolver: [o => /(return|shuffle)[^.]*(opponent|on the field|target)[^.]*(hand|Deck)|(return|shuffle)[^.]*(to the hand|into the (Main )?Deck)[^.]*opponent/i.test(txt(o)), 'p'],
  roubar: [o => /(take|gain) control|Special Summon[^.]*from your opponent's|from your opponent's (GY|hand|Deck)[^.]*to your/i.test(txt(o)), 1.5, 4],
  virar: [o => /(change|Set)[^.]*face-down/i.test(txt(o)), 2, 4],
  enfraquecer: [o => /(loses?|lose) [^.]*ATK|ATK becomes 0|halve[^.]*ATK|ATK\/DEF become 0/i.test(txt(o)), 2, 5],
  posicao: [o => /change[^.]*battle position|change[^.]*to (face-up )?Defense Position/i.test(txt(o)), 2, 4],
  mao: [o => /your opponent discards|opponent's hand|random card from your opponent/i.test(txt(o)), 1.5, 4],
  moinho: [o => /cards? (from the top )?of (your opponent's|their) Deck|from your opponent's Deck to the GY|your opponent sends? the top/i.test(txt(o)), 1.5, 4],
  gyhate: [o => /(in|from) your opponent's GY|sent to the GY[^.]*banish it instead|banished instead/i.test(txt(o)), 2, 5],
  bloquear: [o => /negate (the|that|an) attack|end the Battle Phase|(your opponent|monsters your opponent controls)[^.]*cannot (declare an )?attack/i.test(txt(o)), 1.5, 4],
  // cartas que a pessoa curte
  equip: [o => (o.c.t === 'Spell' && o.c.r === 'Equip') || (mon(o) && /equip (this card|it|that monster|1 )[^.]*to/i.test(txt(o))), 2, 5],
  campo: [o => o.c.t === 'Spell' && o.c.r === 'Field', 2, 4],
  continuas: [o => (o.c.t === 'Spell' || o.c.t === 'Trap') && o.c.r === 'Continuous', 4, 7],
  contra: [o => o.c.t === 'Trap' && o.c.r === 'Counter', 1, 4],
  inafetado: [o => /unaffected by/i.test(txt(o)), 1.5, 4],
  protecao: [o => /cannot be destroyed|cannot be targeted/i.test(txt(o)), 'p'],
  vida: [o => /gain[^.]*LP|gains? \d+ LP/i.test(txt(o)), 2, 4],
  pagar: [o => /pay (\d+|half your) LP|paying \d+ LP/i.test(txt(o)), 2, 4],
  contadores: [o => /Counters?\b/.test(txt(o)) && /place|put/i.test(txt(o)), 2, 4],
  descarte: [o => /discard (this card|\d+ cards?|1 card|a card)|by discarding/i.test(txt(o)), 'p'],
};
for (const d of decks) {
  d.raw = {}; d.sup = {};
  for (const [k, rule] of Object.entries(RULES)) {
    if (!rule) continue;
    const hits = d.own.filter(o => rule[0](o));
    d.raw[k] = hits.reduce((s, o) => s + o.w, 0);
    d.sup[k] = hits.sort((a, b) => b.w - a.w);
  }
  d.ownExtra = d.wide.filter(isExtra).reduce((s, o) => s + o.w, 0);
}
for (const d of decks) d.lv = {};
for (const [k, rule] of Object.entries(RULES)) {
  let a = rule[1], b = rule[2];
  if (a === 'p') { // tags comuns: níveis por percentil entre os decks que têm a tag (evita todo deck ter tudo)
    const vals = decks.map(d => d.raw[k]).filter(v => v > 0).sort((x, y) => x - y);
    const q = p => vals[Math.floor(p * (vals.length - 1))] || Infinity;
    a = Math.max(q(0.5), 1.5); b = Math.max(q(0.78), 3);
  }
  for (const d of decks) d.lv[k] = d.raw[k] >= b ? 2 : d.raw[k] >= a ? 1 : 0;
}
const MECH = ['Fusion', 'Synchro', 'Xyz', 'Link', 'Ritual', 'Pendulum'];
for (const d of decks) {
  const top = Math.max(...MECH.map(m => d.wide.filter(RULES[m][0]).reduce((s, o) => s + o.w, 0)));
  d.lv.Main = d.ownExtra <= 2 && top < 2.5 ? 2 : d.ownExtra <= 4 && top < 4 ? 1 : 0;
  // a tag só fica se a lista de exemplo tiver carta que a justifique
  const inEx = new Set([...d.ex.main, ...d.ex.extra].map(c => c[0]));
  d.why = {};
  for (const k of Object.keys(d.lv)) {
    if (!d.lv[k]) continue;
    if (k === 'Main') { d.why.Main = []; continue; }
    const names = [...new Set((d.sup[k] || []).filter(o => inEx.has(o.id)).map(o => o.c.n))].slice(0, 3);
    if (names.length) d.why[k] = names; else d.lv[k] = 0;
  }
}

// ---------- 7. tipos de monstro, atributo, cartas-chave, dificuldade ----------
for (const d of decks) {
  const races = {}, attrs = {};
  for (const o of d.own.filter(mon)) { races[o.c.r] = (races[o.c.r] || 0) + o.w; if (o.c.a) attrs[o.c.a] = (attrs[o.c.a] || 0) + o.w; }
  const tot = Object.values(races).reduce((s, v) => s + v, 0) || 1;
  d.races = Object.entries(races).sort((a, b) => b[1] - a[1]).filter(([, v], i) => i === 0 || v / tot >= 0.2).slice(0, 3).map(([k]) => k);
  // tipos raros (os Deuses) contam mesmo sendo minoria no deck: quem escolhe "Bestas Divinas" quer o deck do Ra
  for (const r of ['Divine-Beast', 'Creator God']) if (races[r] >= 1 && !d.races.includes(r)) d.races.push(r);
  d.attr = Object.entries(attrs).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  const inEx = new Set([...d.ex.main, ...d.ex.extra].map(c => c[0]));
  const ownMon = d.own.filter(o => mon(o) && inEx.has(o.id)).sort((a, b) => b.w - a.w || (b.c.atk || 0) - (a.c.atk || 0));
  d.key = [...new Set([...ownMon.filter(o => !isExtra(o)).slice(0, 3), ...ownMon.filter(isExtra).slice(0, 1)].map(o => o.c.n))];
  d.complexity = d.own.reduce((s, o) => s + o.c.x.length / 400, 0) + d.ownExtra * 0.4;
  d.cover = d.dt.card && (CARD[d.dt.card] || d.site === 'ygo') ? d.dt.card : ownMon[0]?.id || d.ex.main[0][0];
}
const cx = decks.map(d => d.complexity).sort((a, b) => a - b);
const t1 = cx[Math.floor(cx.length / 3)], t2 = cx[Math.floor((2 * cx.length) / 3)];

// ---------- preço: Main + Extra da lista de exemplo, cada carta na versão mais barata do TCGplayer ----------
for (const d of decks) {
  // genérica = hand trap, quebra-campo ou carta do núcleo de muitos decks (a mesma regra do passo 5); dá pra trocar por opções baratas
  let usd = 0, own = 0, np = 0; const each = [];
  for (const [id, amt] of [...d.ex.main, ...d.ex.extra]) {
    const c = CARD[id];
    if (c?.p != null && c.tcg) { usd += c.p * amt; const g = d.generic({ ...c, id }); if (!g) own += c.p * amt; each.push([c.n, c.p, amt, g ? 1 : 0]); } else np += amt; // np = cartas sem preço (ex.: só saíram no OCG)
  }
  d.usd = Math.round(usd); d.uo = Math.round(own); d.np = np;
  d.top = each.sort((a, b) => b[1] * b[2] - a[1] * a[2]).slice(0, 3);
}
const fx = await fetchJson('https://api.frankfurter.dev/v1/latest?base=USD&symbols=BRL'); // cotação do Banco Central Europeu
assert(fx?.rates?.BRL > 0, 'sem cotação do dólar');

// variantes de deck proibido (usam o núcleo de um S) também são proibidas, como na tier list do grupo
const S_CORE = /\b(Elfnote|Harpie|Amazoness|Angelechy|Sacred Beasts?|Branded|Yummy|Artmage|Toon|Chaos Ritual|Unchained|Blitzclique|Raise Moon|Rikka|Synchrons?|Dracotail)\b/i;
const promoted = decks.filter(d => d.tier === 'E' && S_CORE.test(d.name));
for (const d of promoted) { d.tier = 'S'; d.badge = 'VAR'; }
console.log('variantes de S que viraram S:', promoted.map(d => d.name).join(', '));

// ---------- 8. saída ----------
const LISTS = new URL('../lists/', import.meta.url);
mkdirSync(LISTS, { recursive: true });
const TIER_RANK = { A: 0, B: 1, C: 2, D: 3, E: 4, S: 5 };
decks.sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier] || b.recent - a.recent || a.name.localeCompare(b.name));
const slugs = new Set();
const out = [];
for (const d of decks) {
  const s = slug(d.name);
  assert(!slugs.has(s), 'nome repetido: ' + d.name); slugs.add(s);
  const e = d.ex, name = id => CARD[id]?.n || e.names[id] || id;
  const row = ([id, amt]) => [id, name(id), amt];
  writeFileSync(new URL(s + '.json', LISTS), JSON.stringify({
    deck: d.name, player: e.au, event: e.ev, place: e.pl, players: e.pp, date: e.d, old: e.il ? 1 : 0, price: { usd: d.usd, own: d.uo, np: d.np, top: d.top },
    format: e.gen ? 'Genesys' : e.ocg ? 'OCG' : d.site === 'mdm' && !d.cas ? 'Master Duel' : 'TCG',
    url: d.cas ? e.url : SITE[d.site] + '/top-decks' + e.url, analysed: d.use.length, ...(d.cas ? { cas: e.cas ? 1 : 2 } : {}), // cas: 1 = lista casual, 2 = de torneio, as duas de casuais.json
    main: e.main.map(row), extra: e.extra.map(row), side: e.side.map(row), why: d.why,
  }));
  out.push({
    n: d.name, t: d.tier, b: d.badge, id: d.dt.id, src: d.site, cover: d.cover,
    pend: CARD[d.cover]?.mt.includes('Pendulum') ? 1 : 0,
    url: d.site === 'ygp' ? d.ex.url : `${SITE[d.site]}/tier-list/deck-types/${encodeURIComponent(d.dt.name)}`,
    lv: Object.fromEntries(Object.entries(d.lv).filter(([, v]) => v)),
    r: d.races, a: d.attr, k: d.key,
    dif: DIF[d.name] || (d.complexity <= t1 ? 1 : d.complexity <= t2 ? 2 : 3),
    lists: d.recent, old: legalOf(d.ls).length ? 0 : 1,
    usd: d.usd, uo: d.uo, np: d.np,
  });
}

// cartas das opções: as clássicas escolhidas à mão; se não achar, a carta mais jogada que justifica a tag
const UI = {
  Fusion: 'Blue-Eyes Ultimate Dragon', Synchro: 'Stardust Dragon', Xyz: 'Number 39: Utopia', Link: 'Decode Talker', Ritual: 'Black Luster Soldier',
  Pendulum: 'Odd-Eyes Pendulum Dragon', Main: 'Dark Magician', Tribute: 'Summoned Skull', Flip: 'Man-Eater Bug', Gemini: 'Phoenix Gearfried',
  Spirit: 'Yata-Garasu', Union: 'Y-Dragon Head', Toon: 'Toon Dark Magician Girl', Normal: 'Red-Eyes Black Dragon',
  combo: 'One for One', controle: 'Solemn Judgment', traps: 'Mirror Force', stun: 'Skill Drain', otk: 'Limiter Removal', burn: 'Ookazi',
  cemiterio: 'Monster Reborn', segundo: 'Dark Ruler No More', direto: null, gigantes: 'Obelisk the Tormentor', tokens: 'Scapegoat', sorte: 'Time Wizard', banidos: null,
  negar: 'Ash Blossom & Joyous Spring', destruir: 'Raigeki', banir: 'Macro Cosmos', devolver: 'Compulsory Evacuation Device', roubar: 'Change of Heart',
  virar: 'Book of Moon', enfraquecer: 'Shrink', posicao: 'Enemy Controller', mao: 'Delinquent Duo', moinho: 'Needle Worm', gyhate: 'D.D. Crow', bloquear: 'Negate Attack',
  equip: 'Axe of Despair', campo: 'Yami', continuas: 'Messenger of Peace', contra: 'Seven Tools of the Bandit', inafetado: null, protecao: null,
  vida: 'Dian Keto the Cure Master', pagar: 'Premature Burial', contadores: 'Royal Magical Library', descarte: 'Graceful Charity',
  fisico: 'Pot of Greed', digital: 'Firewall Dragon',
  dif1: 'Kuriboh', dif2: 'Dark Magician Girl', dif3: 'Exodia the Forbidden One', hero: 'Blue-Eyes White Dragon',
};
async function byName(n) {
  cache.names[n] ??= ((await fetchJson(`${SITE.ygo}/api/v1/cards?name=${encodeURIComponent(n)}`)) || []).filter(c => c.name === n).sort((a, b) => !!a.alternateArt - !!b.alternateArt).map(c => c._id)[0] || null;
  return cache.names[n];
}
const ui = {};
for (const [k, n] of Object.entries(UI)) {
  const id = n && await byName(n);
  if (id) { ui[k] = [id, n]; continue; }
  if (n) console.warn('carta não achada, usando a mais jogada:', n);
  const cnt = new Map(); for (const d of decks) for (const o of (d.sup[k] || []).filter(o => d.why[k])) cnt.set(o.id, (cnt.get(o.id) || 0) + 1);
  const best = [...cnt].sort((a, b) => b[1] - a[1])[0];
  assert(best, 'sem carta para a opção ' + k);
  ui[k] = [best[0], CARD[best[0]].n];
}
// tipos de monstro: todos os do jogo; imagem = capa do deck liberado mais forte daquele tipo ou, sem deck, uma carta do tipo
const RACES = ['Dragon', 'Spellcaster', 'Warrior', 'Fiend', 'Fairy', 'Machine', 'Zombie', 'Beast', 'Beast-Warrior', 'Winged Beast', 'Aqua', 'Fish', 'Sea Serpent',
  'Pyro', 'Thunder', 'Rock', 'Plant', 'Insect', 'Dinosaur', 'Reptile', 'Psychic', 'Wyrm', 'Cyberse', 'Illusion', 'Divine-Beast', 'Creator God'];
const RACE_FALLBACK = { 'Divine-Beast': 'Slifer the Sky Dragon', 'Creator God': 'Holactie the Creator of Light' };
const race = {};
for (const r of RACES) {
  const ds = out.filter(d => d.r.includes(r));
  const main = out.filter(d => d.r[0] === r && d.t !== 'S');
  let card = main[0] ? [main[0].cover, main[0].pend] : null;
  if (!card) {
    const cnt = new Map(); for (const d of decks) for (const o of d.own) if (o.c.r === r && mon(o)) cnt.set(o.id, (cnt.get(o.id) || 0) + o.w);
    const best = [...cnt].sort((a, b) => b[1] - a[1])[0]?.[0] || (RACE_FALLBACK[r] && await byName(RACE_FALLBACK[r]));
    card = best ? [best, CARD[best]?.mt.includes('Pendulum') ? 1 : 0] : null;
  }
  if (card) race[r] = [card[0], card[1], ds.length];
}

writeFileSync(new URL('../data.js', import.meta.url), `// gerado por scripts/decks.mjs em ${new Date().toISOString().slice(0, 10)}\nwindow.DECKS = ${JSON.stringify(out)};\nwindow.FX = ${JSON.stringify({ brl: fx.rates.BRL, date: fx.date })};\n`);
writeFileSync(new URL('../cards.js', import.meta.url), `// gerado por scripts/decks.mjs\nwindow.UI_CARDS = ${JSON.stringify(ui)};\nwindow.RACE_CARDS = ${JSON.stringify(race)};\n`);
save();
await import('./passcodes.mjs'); // código oficial de cada carta nas listas (usado pelo botão "Imprimir deck")

// ---------- 9. conferências ----------
for (const d of out) {
  const l = JSON.parse(readFileSync(new URL(slug(d.n) + '.json', LISTS), 'utf8'));
  for (const k of Object.keys(d.lv)) if (k !== 'Main') assert(l.why[k]?.length, `${d.n}: tag ${k} sem carta na lista`);
  assert(['TCG', 'OCG', 'Master Duel'].includes(l.format), `${d.n}: lista ${l.format}`);
  assert(l.main.reduce((n, r) => n + r[2], 0) >= 40, `${d.n}: sem lista completa`); // todo deck mostra uma lista
  assert(!/genesys/i.test(`${l.event} ${l.url}`), `${d.n}: lista do Genesys`);
  if (d.lv.Ritual) assert([...l.main, ...l.extra].some(([id]) => CARD[id] && (CARD[id].mt.includes('Ritual') || CARD[id].r === 'Ritual' || /Ritual Summon/i.test(CARD[id].x))), d.n + ': Ritual sem carta de Ritual');
}
const sobra = readdirSync(LISTS).filter(f => !slugs.has(f.replace('.json', '')));
if (sobra.length) console.warn('em lists/ sem deck no site:', sobra.join(', '));
const count = k => out.filter(d => d.lv[k]).length;
console.log(`${out.length} decks (${out.filter(d => d.t === 'E').length} casuais), ${Object.keys(ui).length} cartas de opção, ${Object.keys(race).length} tipos de monstro`);
console.log(Object.keys(RULES).concat('Main').map(k => `${k}:${count(k)}`).join(' '));
for (const n of ['Dogmatika', 'Blue-Eyes', 'Nekroz', 'Exodia', 'Monarchs']) { const d = out.find(x => x.n === n); if (d) console.log(n, JSON.stringify(d.lv), d.r.join('/'), '|', d.k.join(', ')); }
const brl = d => Math.round(d.usd * fx.rates.BRL);
const liberados = out.filter(d => d.t !== 'S');
console.log(`dólar R$ ${fx.rates.BRL} (${fx.date}); com lista do Master Duel: ${decks.filter(d => d.site === 'mdm' && !d.cas).map(d => d.tier + ':' + d.name).join(', ')}`);
console.log('liberados por preço (R$):', [150, 300, 600, 1000, 2000].map(v => `até ${v}: ${liberados.filter(d => brl(d) <= v).length}`).join(' · '), `· total ${liberados.length}`);
console.log('mais baratos:', [...liberados].sort((a, b) => a.usd - b.usd).slice(0, 12).map(d => `${d.n} R$${brl(d)}${d.np ? `(+${d.np} sem preço)` : ''}`).join(', '));
console.log('sem as genéricas:', [150, 300, 600].map(v => `até ${v}: ${liberados.filter(d => d.uo * fx.rates.BRL <= v).length}`).join(' · '));
for (const n of ['Sky Striker', 'Mitsurugi', 'X-Saber', 'Branded', 'Runick', 'Vanquish Soul', 'Centur-Ion', 'Tenpai Dragon', 'Purrely', 'Dark World', 'Fire King', 'Labrynth']) {
  const d = out.find(x => x.n === n);
  console.log(n, d ? `${d.t} lista R$${brl(d)} · sem genéricas R$${Math.round(d.uo * fx.rates.BRL)}` : '—');
}
