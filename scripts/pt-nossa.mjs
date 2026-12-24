// Tradução nossa das cartas sem texto oficial (scripts/pt-nossa.txt). O texto oficial sempre vale mais: quem usa junta os dois com o oficial por cima.
// Uso: node scripts/pt-nossa.mjs <pasta src/data do ygoproxies>   grava lá pt-oficial.json e pt-nossa.json (passcode -> [nome, texto, texto de Pêndulo?])
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const at = p => new URL(p, import.meta.url);

export function nossa() {
  return Object.fromEntries(readFileSync(at('./pt-nossa.txt'), 'utf8').replace(/\r/g, '').split(/\n(?=#\d)/).slice(1).map(b => {
    const [, id, name, body] = b.trim().match(/^#(\d+) (.+)\n([\s\S]+)$/);
    const p = body.match(/^P: ([\s\S]*?)\nM: ([\s\S]*)$/);
    return [id, p ? [name, p[2], p[1]] : [name, body]];
  }));
}

if (process.argv[2] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const oficial = Object.fromEntries(Object.entries(JSON.parse(readFileSync(at('./pt-oficial.json'), 'utf8'))).filter(([, v]) => v));
  const minha = Object.fromEntries(Object.entries(nossa()).filter(([id]) => !oficial[id]));
  for (const [f, o] of [['pt-oficial.json', oficial], ['pt-nossa.json', minha]]) writeFileSync(`${process.argv[2]}/${f}`, JSON.stringify(o));
  console.log('oficial', Object.keys(oficial).length, 'nossa', Object.keys(minha).length);
}
