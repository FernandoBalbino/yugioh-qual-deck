// Recorta a arte de cada carta (capa dos decks + cartas da interface) e salva em <repo>/art/<id>.webp (320 px) e <repo>/art/m/<id>.webp (192 px)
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
// miniatura de 192 px (art/m/) para a tier list, as linhas do resultado e as opções: 1/4 do peso
mkdirSync(`${repo}/art/m`, { recursive: true });
const minis = [...jobs.keys()].filter(id => existsSync(`${repo}/art/${id}.webp`) && !existsSync(`${repo}/art/m/${id}.webp`));
for (let i = 0; i < minis.length; i += 40) {
  const out = await page.evaluate(async batch => Promise.all(batch.map(async ([id, src]) => {
    const bmp = await createImageBitmap(await (await fetch('data:image/webp;base64,' + src)).blob()), c = new OffscreenCanvas(192, Math.round(192 * bmp.height / bmp.width)), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, c.width, c.height);
    const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: 0.78 })).arrayBuffer());
    return [id, btoa(b.reduce((t, v) => t + String.fromCharCode(v), ''))];
  })), minis.slice(i, i + 40).map(id => [id, readFileSync(`${repo}/art/${id}.webp`).toString('base64')]));
  for (const [id, b64] of out) writeFileSync(`${repo}/art/m/${id}.webp`, Buffer.from(b64, 'base64'));
}
console.log(`${minis.length} miniaturas`);
await browser.close();
console.log('\nok');
