// Nome e texto oficiais em português das cartas que o YGOPRODeck ainda não tem traduzidas, direto do banco de cartas da Konami.
// Uso: node scripts/pt-oficial.mjs [todas]   (com "todas", depois dos decks consulta o resto das cartas do jogo; retoma de onde parou; grava em scripts/pt-oficial.json: passcode -> [nome, texto, texto de Pêndulo?] ou 0 se não existe em português)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const at = p => new URL(p, import.meta.url), OUT = at('./pt-oficial.json');
const api = async q => (await (await fetch('https://db.ygoprodeck.com/api/v7/cardinfo.php?' + q)).json()).data;
const [en, pt] = await Promise.all([api('misc=yes'), api('language=pt')]);
// em quase todo Pêndulo o YGOPRODeck só traduz o efeito de monstro e deixa o de Pêndulo em inglês: esses também vêm da Konami
const enPend = new Map(en.map(c => [c.name, c.pend_desc])), ptId = new Map(pt.map(c => [c.name_en, c.id]));
const done = new Set(pt.filter(c => c.name !== c.name_en && !(c.pend_desc && c.pend_desc === enPend.get(c.name_en))).map(c => c.name_en)), has = { has: id => done.has(card.get(id)?.name) };
const card = new Map(en.flatMap(c => c.card_images.map(i => [i.id, c]))); // artes alternativas têm passcode próprio
const rank = { A: 0, B: 1, C: 2, D: 3, E: 4, S: 5 }, slug = n => n.toLowerCase().replace(/☆/g, '-').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
globalThis.window = {}; new Function('window', readFileSync(at('../data.js'), 'utf8'))(window);
const need = new Map();
for (const d of [...window.DECKS].sort((a, b) => rank[a.t] - rank[b.t])) {
  const l = JSON.parse(readFileSync(at(`../lists/${slug(d.n)}.json`), 'utf8'));
  for (const r of [...(l.pool || [...l.main, ...l.extra]), ...(l.side || [])]) { const c = card.get(r[3]) || en.find(c => c.name === r[1]); if (c && !has.has(c.id)) need.set(c.id, c); }
}
if (process.argv[2] === 'todas') for (const c of en) if (!has.has(c.id) && c.misc_info?.[0]?.konami_id) need.set(c.id, c);
const out = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
const plain = h => h.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?(?:div|span|a|b|i|p|img|font)\b[^>]*>/g, '').replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m).replace(/[ \t]+/g, ' ').trim();
const ENT = { quot: '"', amp: '&', lt: '<', gt: '>', nbsp: ' ', aacute: 'á', agrave: 'à', acirc: 'â', atilde: 'ã', eacute: 'é', ecirc: 'ê', iacute: 'í', oacute: 'ó', ocirc: 'ô', otilde: 'õ', uacute: 'ú', uuml: 'ü', ccedil: 'ç',
  Aacute: 'Á', Agrave: 'À', Acirc: 'Â', Atilde: 'Ã', Eacute: 'É', Ecirc: 'Ê', Iacute: 'Í', Oacute: 'Ó', Ocirc: 'Ô', Otilde: 'Õ', Uacute: 'Ú', Ccedil: 'Ç', ordm: 'º', ordf: 'ª', times: '×', middot: '·', hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', deg: '°', eacute: 'é', egrave: 'è', iuml: 'ï', ouml: 'ö', auml: 'ä', ntilde: 'ñ', szlig: 'ß', oslash: 'ø', Oslash: 'Ø', aelig: 'æ', AElig: 'Æ', star: '☆', starf: '★', bull: '●' };
const todo = [...need.values()].filter(c => !(c.id in out) && c.misc_info?.[0]?.konami_id);
console.log(`faltam ${todo.length} de ${need.size} (sem número da Konami: ${[...need.values()].filter(c => !c.misc_info?.[0]?.konami_id).length})`);
let i = 0, bad = 0;
const worker = async () => { for (let c; (c = todo.shift()) && bad <= 5;) {
  try {
    const r = await fetch(`https://www.db.yugioh-card.com/yugiohdb/card_search.action?ope=2&cid=${c.misc_info[0].konami_id}&request_locale=pt`, { headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'pt-BR' } });
    if (!r.ok) throw new Error(r.status);
    const h = await r.text(), name = plain(h.match(/<title>\s*([\s\S]*?)\s*\|/)?.[1] || '');
    const box = re => plain(plain(h.match(re)?.[1] || ''));
    const text = box(/<div class="text_title">\s*Texto do Card[\s\S]*?<div class="text_linebreak">([\s\S]*?)<\/div>/), pend = box(/pen_effect">[\s\S]*?<div class="text_linebreak">([\s\S]*?)<\/div>/);
    if (h.includes('class="no_data"')) { out[c.id] = 0; bad = 0; } // carta nova, ainda sem página em português
    else {
    if (!text) throw new Error('página sem texto: ' + c.name + ' ' + c.misc_info[0].konami_id);
    // sem tradução, a página volta em inglês; o nome sozinho não decide, porque alguns são iguais nas duas línguas (Raigeki)
    out[c.id] = name.toLowerCase() !== c.name.toLowerCase() || /[ãçõ]|você/i.test(text) || !/\b(the|you|your|this|all)\b/i.test(text) ? [name, text, ...(pend ? [pend] : [])] : 0;
    }
    bad = 0;
  } catch (e) { console.log(e.message); if (++bad > 5) console.error('parei: o site da Konami não está respondendo', String(e)); await new Promise(r => setTimeout(r, 5000)); }
  if (++i % 25 === 0) { writeFileSync(OUT, JSON.stringify(out)); console.log(`${i} feitas, faltam ${todo.length}`); }
  await new Promise(r => setTimeout(r, 450));
} };
await Promise.all([worker(), worker(), worker()]);
for (const c of en) { const p = ptId.get(c.name); if (p && p !== c.id && out[c.id]) out[p] = out[c.id]; } // o catálogo em português às vezes usa outro código para a mesma carta
writeFileSync(OUT, JSON.stringify(out));
console.log('com português:', Object.values(out).filter(Boolean).length, 'sem:', Object.values(out).filter(v => !v).length);
