// Cartas novas entram no EDOPro com um código provisório, e com o oficial elas somem do deck sem aviso. Este script
// grava edopro.js (código oficial -> código do EDOPro), usado pelo botão "Copiar para o EDOPro". Depois do lançamento
// o próprio EDOPro converte o provisório no oficial, então uma entrada antiga não atrapalha.
// Uso, sempre que as listas mudarem: node scripts/edopro.mjs [pasta do EDOPro atualizado]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
const at = p => new URL(p, import.meta.url), EDO = process.argv[2] || 'C:/ProjectIgnis';
// sem código provisório no YGOPRODeck e com outro nome no EDOPro
const MANUAL = { 59128241: 101403048 /* King of Beasts, Risen from the Valley of Flames */, 94078362: 101403041 /* Teardrop the Rikka Sacred Queen */ };

const known = new Set(), beta = new Map(); // códigos que o EDOPro tem; nome -> código provisório
for (const dir of ['expansions', 'repositories']) for (const f of readdirSync(join(EDO, dir), { recursive: true })) {
  if (!f.endsWith('.cdb')) continue;
  const db = new DatabaseSync(join(EDO, dir, f), { readOnly: true });
  for (const { id, name } of db.prepare('select d.id, t.name from datas d join texts t on t.id = d.id').all()) {
    known.add(id);
    if (/prerelease-/.test(f)) beta.set(name, id);
  }
  db.close();
}
const need = new Map(), semCodigo = [];
for (const f of readdirSync(at('../lists/'))) {
  const l = JSON.parse(readFileSync(at(`../lists/${f}`), 'utf8'));
  for (const [, name, , code] of [...l.main, ...l.extra, ...l.side]) {
    if (!code) semCodigo.push(`${name} (${f})`);
    else if (!known.has(code)) need.set(code, name);
  }
}
const api = need.size ? (await (await fetch(`https://db.ygoprodeck.com/api/v7/cardinfo.php?misc=yes&id=${[...need.keys()].join(',')}`)).json()).data : [];
const betaId = new Map(api.map(c => [c.id, c.misc_info?.[0]?.beta_id]));
const out = {}, falta = [...semCodigo];
for (const [code, name] of need) {
  const id = [betaId.get(code), beta.get(name), MANUAL[code]].find(x => known.has(x));
  if (id) out[code] = id; else falta.push(`${name} (${code})`);
}
if (falta.length) { console.error('Sem código no EDOPro:\n' + falta.join('\n')); process.exit(1); }
writeFileSync(at('../edopro.js'), `// Gerado por scripts/edopro.mjs: código oficial -> código provisório da carta no EDOPro\nexport default ${JSON.stringify(out)};\n`);
console.log(`${need.size} cartas com código provisório`);
