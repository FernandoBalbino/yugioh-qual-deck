// Grava o código oficial (passcode da Konami) de cada carta em lists/<deck>.json, como 4º campo de cada linha:
// [id do yugiohmeta, nome, cópias, passcode]. O botão "Imprimir deck" usa esse código para buscar a carta no YGO Proxies.
// O scripts/decks.mjs já grava o código; este script completa as listas que já existem sem refazer tudo.
// Uso: node scripts/passcodes.mjs
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const H = { 'User-Agent': 'Mozilla/5.0 (qual-deck fan site)', Accept: 'application/json' };
const SITES = ['https://www.yugiohmeta.com', 'https://www.masterduelmeta.com'];
const LISTS = new URL('../lists/', import.meta.url);
const sleep = ms => new Promise(r => setTimeout(r, ms));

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

const files = readdirSync(LISTS).filter(f => f.endsWith('.json'));
const lists = files.map(f => [f, JSON.parse(readFileSync(new URL(f, LISTS), 'utf8'))]);
const zones = l => [l.main || [], l.extra || [], l.side || []];
const ids = [...new Set(lists.flatMap(([, l]) => zones(l).flat().map(row => row[0])))];

const code = {};
for (const site of SITES) {
  const missing = ids.filter(id => !code[id]);
  for (let i = 0; i < missing.length; i += 40) {
    const batch = missing.slice(i, i + 40);
    for (const c of (await fetchJson(`${site}/api/v1/cards?_id[$in]=${batch.join(',')}`)) || []) {
      const k = Number(c.konamiID);
      if (Number.isInteger(k) && k > 0) code[c._id] = k;
    }
    await sleep(120);
  }
}

// cartas novas (só OCG) às vezes ainda não têm código no yugiohmeta: busca pelo nome exato no YGOPRODeck
const nameOf = Object.fromEntries(lists.flatMap(([, l]) => zones(l).flat().map(row => [row[0], row[1]])));
const noCode = ids.filter(id => !code[id] && nameOf[id]);
for (let i = 0; i < noCode.length; i += 20) {
  const batch = noCode.slice(i, i + 20);
  const j = await fetchJson(`https://db.ygoprodeck.com/api/v7/cardinfo.php?name=${encodeURIComponent(batch.map(id => nameOf[id]).join('|'))}`);
  const byName = new Map((j?.data || []).map(c => [c.name.toLowerCase(), c.id]));
  for (const id of batch) if (byName.has(nameOf[id].toLowerCase())) code[id] = byName.get(nameOf[id].toLowerCase());
  await sleep(120);
}

let rows = 0, without = new Set();
for (const [f, l] of lists) {
  if (l.nolist) continue;
  for (const zone of zones(l)) for (const row of zone) {
    row.length = 3;
    if (code[row[0]]) { row.push(code[row[0]]); rows++; } else without.add(row[1]);
  }
  writeFileSync(new URL(f, LISTS), JSON.stringify(l));
}
console.log(`${rows} linhas com código, ${Object.keys(code).length} cartas`);
if (without.size) console.log('sem código (ficam fora do PDF):', [...without].join(', '));
