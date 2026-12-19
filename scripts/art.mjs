// Recorta a arte de cada carta (capa dos decks + cartas da interface) e salva em <repo>/art/<id>.webp
// Uso: node scripts/art.mjs .   (precisa do Playwright: npm i playwright, e do Microsoft Edge)
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const repo = process.argv[2];
const ctx = { window: {} };
vm.runInNewContext(readFileSync(`${repo}/data.js`, 'utf8') + readFileSync(`${repo}/cards.js`, 'utf8'), ctx);
const jobs = new Map();
for (const d of ctx.window.DECKS) jobs.set(d.cover, !!d.pend);
for (const [id] of Object.values(ctx.window.UI_CARDS)) if (!jobs.has(id)) jobs.set(id, false);
for (const [id, pend] of Object.values(ctx.window.RACE_CARDS || {})) if (!jobs.has(id)) jobs.set(id, !!pend);
mkdirSync(`${repo}/art`, { recursive: true });
const todo = [...jobs].filter(([id]) => !existsSync(`${repo}/art/${id}.webp`));
console.log(`${jobs.size} artes, ${todo.length} a gerar`);

const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage();
await page.goto('https://s3.duellinksmeta.com/'); // mesma origem das imagens: o canvas não fica bloqueado
for (let i = 0; i < todo.length; i += 8) {
  const out = await page.evaluate(async batch => Promise.all(batch.map(async ([id, pend]) => {
    const bmp = await createImageBitmap(await (await fetch(`/cards/${id}_w420.webp`)).blob());
    const k = bmp.width / 420; // as medidas abaixo valem para a carta com 420 px de largura
    const [x, y, w, h] = pend ? [28, 108, 364, 272] : [50, 115, 320, 320];
    const c = new OffscreenCanvas(Math.round(w * k), Math.round(h * k));
    c.getContext('2d').drawImage(bmp, x * k, y * k, w * k, h * k, 0, 0, c.width, c.height);
    const b = await c.convertToBlob({ type: 'image/webp', quality: 0.88 });
    return [id, b.type, btoa(String.fromCharCode(...new Uint8Array(await b.arrayBuffer())))];
  })), todo.slice(i, i + 8));
  for (const [id, type, b64] of out) {
    if (type !== 'image/webp') throw new Error(`sem WebP para ${id}: ${type}`);
    writeFileSync(`${repo}/art/${id}.webp`, Buffer.from(b64, 'base64'));
  }
  process.stdout.write('.');
}
await browser.close();
console.log('\nok');
