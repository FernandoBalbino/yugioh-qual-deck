// Botões "Imprimir deck" e "Imprimir em 4K": montam o PDF da lista de exemplo com o motor do YGO Proxies
// (ygoproxies.vercel.app). Só Main + Extra Deck. Full HD: cada carta vem em HD em português (Emula Animes, 813 px)
// quando existe; senão, gerada pelo YGO Proxies (1626 px) em português e, sem tradução, em inglês. 4K: todas as
// cartas geradas pelo YGO Proxies em 2788 × 4064 (~1.200 dpi), com molduras e artes ampliadas. As imagens entram
// no PDF sem recompressão. Grade e marcas de corte iguais ao "Baixar PDF Full HD" do YGO Proxies, com as cartas a 102,5%.
export const PROXIES = window.YGO_PROXIES || 'https://ygoproxies.vercel.app';
const PDF_LIB = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.esm.min.js';

const MM = 72 / 25.4; // mm -> pontos do PDF
const SHEET = { width: 210, height: 297 }; // A4
// 102,5% do tamanho oficial (59 × 86 mm): sobra margem para o corte à mão, que costuma comer um pouco da borda
const SCALE = 1.025;
const CARD = { width: 59 * SCALE, height: 86 * SCALE };
const MARGIN = 5, GAP = 1;
const PARALLEL = { hd: 6, '4k': 3 }; // no 4K cada carta nova leva alguns segundos no servidor

/** Cartas do Main e do Extra Deck, na ordem da lista: [{ code, name, n }]. */
export function printableRows(list) {
  return [...(list.main || []), ...(list.extra || [])].map(([, name, n, code]) => ({ code, name, n })).filter(r => r.code);
}

// versão de cada carta: HD em português > arte da própria lista (arte alternativa) > a primeira que o YGO Proxies oferece.
// No 4K a carta HD em português fica para o fim: ela tem só 813 px de largura.
const artOf = (card, code) => card.variants.find(v => v.key === `art:${code}`) || card.variants.find(v => v.kind === 'art');
function pickVariant(card, code, quality) {
  const hd = card.variants.find(v => v.kind === 'hd');
  return (quality === '4k' ? artOf(card, code) || hd : hd || artOf(card, code)) || card.variants[0];
}
// o YGO Proxies devolve o endereço da miniatura; o de impressão é o mesmo com q=hd ou q=4k (mantém a versão do gerador)
const printUrl = (thumb, quality) => PROXIES + thumb.replace(/([?&])q=preview\b/, `$1q=${quality}`);

async function getJson(url, signal) {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error || 'O YGO Proxies não respondeu. Tente de novo em instantes.');
  return r.json();
}
async function getImage(url, signal) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { signal });
      if (!r.ok) throw new Error(await r.text().catch(() => '') || 'imagem');
      const type = r.headers.get('Content-Type') || '';
      return { bytes: await r.arrayBuffer(), png: type.includes('png') };
    } catch (e) {
      if (signal.aborted || i >= 1) throw e;
      await new Promise(ok => setTimeout(ok, 800)); // uma segunda tentativa: a primeira geração de uma carta às vezes estoura o tempo
    }
  }
}

function cropMarks(page, x, y, w, h, rgb) {
  const len = 3 * MM, off = 0.8 * MM, color = rgb(0.35, 0.35, 0.35), thickness = 0.35;
  for (const [cx, cy, dx, dy] of [[x, y, -1, -1], [x + w, y, 1, -1], [x, y + h, -1, 1], [x + w, y + h, 1, 1]]) {
    page.drawLine({ start: { x: cx + dx * off, y: cy }, end: { x: cx + dx * (off + len), y: cy }, thickness, color });
    page.drawLine({ start: { x: cx, y: cy + dy * off }, end: { x: cx, y: cy + dy * (off + len) }, thickness, color });
  }
}

/**
 * Monta o PDF. onProgress({ done, total, label }) a cada carta.
 * Devolve { bytes, cards, pages, skipped: [nomes que ficaram de fora] }.
 */
export async function buildDeckPdf(list, { signal, onProgress, quality = 'hd' } = {}) {
  const rows = printableRows(list);
  if (!rows.length) throw new Error('Esta lista não tem cartas para imprimir.');
  const libReady = import(PDF_LIB);

  onProgress?.({ done: 0, total: 1, label: 'Buscando as cartas no YGO Proxies…' });
  const codes = [...new Set(rows.map(r => r.code))];
  const data = await getJson(`${PROXIES}/api/cards?ids=${codes.join(',')}&language=pt`, signal);
  const byId = new Map((data.cards || []).map(c => [c.id, c]));

  const skipped = [];
  const copies = []; // uma entrada por cópia impressa: endereço da imagem
  const nameOf = new Map();
  for (const r of rows) {
    const card = byId.get(data.lookup?.[r.code] ?? r.code);
    const v = card?.isSupported && card.variants.length ? pickVariant(card, r.code, quality) : null;
    if (!v) { skipped.push(r.name); continue; }
    const url = printUrl(v.thumbUrl, quality);
    nameOf.set(url, r.name);
    for (let i = 0; i < r.n; i++) copies.push(url);
  }
  if (!copies.length) throw new Error('Nenhuma carta desta lista pôde ser gerada.');

  const { PDFDocument, rgb } = await libReady;
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${list.deck} - YGO Proxies`);
  pdf.setCreator('Qual deck combina com você? + YGO Proxies');

  const unique = [...new Set(copies)];
  const images = new Map();
  let done = 0, next = 0;
  onProgress?.({ done, total: unique.length, label: `Carta 0 de ${unique.length}` });
  await Promise.all(Array.from({ length: Math.min(PARALLEL[quality] || 6, unique.length) }, async () => {
    while (next < unique.length) {
      const url = unique[next++];
      try {
        const { bytes, png } = await getImage(url, signal);
        images.set(url, png ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes));
      } catch (e) {
        if (signal?.aborted) throw e;
        skipped.push(nameOf.get(url));
      }
      done++;
      onProgress?.({ done, total: unique.length, label: `Carta ${done} de ${unique.length}` });
    }
  }));

  const printed = copies.filter(url => images.has(url));
  if (!printed.length) throw new Error('O YGO Proxies não conseguiu gerar as cartas agora. Tente de novo em instantes.');
  onProgress?.({ done: unique.length, total: unique.length, label: 'Montando o PDF…' });

  const cols = Math.floor((SHEET.width - 2 * MARGIN + GAP) / (CARD.width + GAP));
  const lines = Math.floor((SHEET.height - 2 * MARGIN + GAP) / (CARD.height + GAP));
  const perPage = cols * lines;
  const W = SHEET.width * MM, H = SHEET.height * MM, cw = CARD.width * MM, ch = CARD.height * MM, gap = GAP * MM;
  const left = (W - (cols * cw + (cols - 1) * gap)) / 2;
  const top = (H - (lines * ch + (lines - 1) * gap)) / 2;
  for (let start = 0; start < printed.length; start += perPage) {
    const page = pdf.addPage([W, H]);
    printed.slice(start, start + perPage).forEach((url, i) => {
      const col = i % cols, line = Math.floor(i / cols);
      const x = left + col * (cw + gap), y = H - top - (line + 1) * ch - line * gap; // origem do PDF embaixo à esquerda
      page.drawImage(images.get(url), { x, y, width: cw, height: ch });
      cropMarks(page, x, y, cw, ch, rgb);
    });
  }
  const bytes = await pdf.save({ useObjectStreams: true });
  return { bytes, cards: printed.length, pages: Math.ceil(printed.length / perPage), skipped: [...new Set(skipped)] };
}
