// Ficha do deck: o que faz, como joga e o campo final em 3D, sempre com as imagens reais das cartas
// repositórios vizinhos no mesmo GitHub Pages: t/ miniatura, c/ campo, h/ arte dos chefes; o zoom fica em dois porque cada site aceita 1 GB
import { mark } from './marca.js';
export const HD = '../ygoproxies-hd-cards/';
const zoomUrl = p => `../ygoproxies-hd-zoom-${p % 2}/z/${p}.webp`;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const enUrl = (id, w = 420) => `https://s3.duellinksmeta.com/cards/${id}_w${w}.webp`;
// imagem pronta que não abre: troca pela carta em inglês do data-en
document.addEventListener('error', e => { const i = e.target; if (i.dataset?.en) { i.src = i.dataset.en; delete i.dataset.en; } }, true);
export const FAZ = window.GUIDES || {}; // deck -> [o que faz, código da carta de capa]

const cache = new Map();
const grab = async slug => { const r = await fetch(`guides/${slug}.json`); if (!r.ok) throw new Error(r.status); return r.json(); };
export function loadGuide(slug) { // a internet da escola oscila: tenta de novo antes de desistir
  if (!cache.has(slug)) cache.set(slug, grab(slug).catch(() => new Promise(r => setTimeout(r, 600)).then(() => grab(slug))).catch(() => { cache.delete(slug); return null; }));
  return cache.get(slug);
}
// texto da ficha: cada [[código]] vira o nome da carta, que abre o zoom
const rich = (g, t) => esc(t).replace(/\[\[(\d+)\]\]/g, (_, p) => `<span class="ref" role="button" tabindex="0" data-ref="${p}">${esc(g.cartas[p][1])}</span>`);

export const fazHTML = g => `<p class="faz">${rich(g, g.faz)}</p>`;
export const comoHTML = g => `
  <ol class="como">${g.como.map(t => `<li>${rich(g, t)}</li>`).join('')}</ol>
  <dl class="vez"><div><dt>No turno do oponente</dt><dd>${rich(g, g.vez)}</dd></div><div><dt>Ponto fraco</dt><dd>${rich(g, g.fraco)}</dd></div></dl>`;

/* ---------- zoom da carta com o efeito em português ---------- */
const zoom = document.getElementById('zoom');
export function openCard(id, { p, name, text, ours } = {}) {
  const img = zoom.querySelector('img'), box = zoom.querySelector('.zoom-text');
  img.onerror = () => { img.onerror = null; img.src = enUrl(id); }; // sem a versão pronta em português, mostra a carta em inglês
  img.src = p ? zoomUrl(p) : enUrl(id);
  img.alt = name || '';
  if (ours) text = `${text ? text + '\n\n' : ''}Tradução nossa: a Konami não publicou esta carta em português.`;
  box.hidden = !text;
  if (text) { box.querySelector('b').textContent = name; box.querySelector('p').innerHTML = mark(text); box.scrollTop = 0; }
  zoom.showModal();
}
zoom.addEventListener('click', e => { if (!e.target.closest('.zoom-text')) zoom.close(); });
// liga os nomes de carta de um bloco ao zoom
export function bindRefs(el, g) {
  const open = e => {
    const r = e.target.closest('.ref');
    if (!r || !el.contains(r) || (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault(); show(g, r.dataset.ref);
  };
  el.addEventListener('click', open); el.addEventListener('keydown', open);
}
const show = (g, p) => { const [id, name, text, ours] = g.cartas[p]; openCard(id, { p, name, text, ours }); };

/* ---------- campo final ---------- */
let live = null; // um campo 3D por vez: cada um é um contexto WebGL
export function closeField() { live?.stage?.dispose(); live?.box.replaceChildren(); live = null; }
export function mountField(box, g, load3d) {
  closeField();
  const n = g.campo.length, name = c => g.cartas[c.p][1];
  const role = c => c.b ? 'chefe do deck' : c.s ? 'carta baixada' : c.d ? 'em defesa' : c.z === 'f' ? 'Zona do Campo' : c.z[0] === 's' ? 'Zona de Magias e Armadilhas' : c.z[0] === 'e' ? 'Zona de Monstro Extra' : 'Zona de Monstros';
  box.innerHTML = `
    <div class="f-view"><canvas aria-hidden="true"></canvas></div>
    <div class="f-bar"><button type="button" class="circle" data-f="-1" aria-label="Carta anterior"><span aria-hidden="true">←</span></button>
      <p aria-live="polite"><b></b><span></span></p>
      <button type="button" class="circle" data-f="1" aria-label="Próxima carta"><span aria-hidden="true">→</span></button></div>
    <ol class="f-strip">${g.campo.map((c, i) => `<li><button type="button" data-i="${i}" aria-label="${esc(name(c))}"><img src="${HD}c/${c.p}.webp" data-en="${enUrl(g.cartas[c.p][0], 200)}" alt="" loading="lazy" decoding="async"></button></li>`).join('')}</ol>
    <p class="f-hint">Arraste para girar o campo. Toque numa carta para ler o efeito.</p>`;
  const me = live = { box, stage: null }, strip = box.querySelector('.f-strip');
  let at = 0;
  const paint = i => {
    at = i; const c = g.campo[i], li = strip.children[i];
    box.querySelector('.f-bar b').textContent = name(c);
    box.querySelector('.f-bar p span').textContent = `${i + 1} de ${n} · ${role(c)}`;
    [...strip.children].forEach((el, k) => { el.classList.toggle('on', k === i); el.classList.toggle('in', k <= i); });
    strip.scrollTo({ left: li.offsetLeft - strip.clientWidth / 2 + li.clientWidth / 2, behavior: REDUCED ? 'auto' : 'smooth' });
    box.querySelector('[data-f="-1"]').disabled = i === 0; box.querySelector('[data-f="1"]').disabled = i === n - 1;
  };
  const go = i => me.stage ? me.stage.go(i) : paint(Math.max(0, Math.min(n - 1, i)));
  box.onclick = e => {
    const f = e.target.closest('[data-f]'), t = e.target.closest('[data-i]');
    if (f) go(at + Number(f.dataset.f));
    else if (t) { const i = Number(t.dataset.i); if (i === at) show(g, g.campo[i].p); go(i); }
  };
  paint(0);
  const flat = () => { if (live === me) { box.classList.add('flat'); box.querySelector('.f-hint').textContent = 'Toque numa carta para ler o efeito.'; paint(n - 1); } }; // sem WebGL: ficam as cartas na ordem do combo
  if (!load3d) { flat(); return; }
  load3d().then(m => {
    if (live !== me) return;
    if (!m) { flat(); return; }
    try {
      me.stage = m.field(box.querySelector('canvas'), g.campo, {
        src: p => `${HD}c/${p}.webp`, alt: p => enUrl(g.cartas[p][0]), holo: p => `${HD}h/${p}.webp`, onStep: paint, onPick: i => show(g, g.campo[i].p),
      });
      me.stage.ready.then(ok => ok && box.classList.add('live'));
    } catch { flat(); }
  });
}

export const hdArt = p => `${HD}h/${p}.webp`;

// matiz da arte do deck, para o fundo de cada cartão
export function tint(el, src) {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = c.height = 24;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 24, 24);
    const px = x.getImageData(0, 0, 24, 24).data; let sx = 0, sy = 0;
    for (let i = 0; i < px.length; i += 4) {
      const [r, g, b] = [px[i] / 255, px[i + 1] / 255, px[i + 2] / 255], hi = Math.max(r, g, b), d = hi - Math.min(r, g, b);
      if (d < 0.08) continue;
      const h = (hi === r ? (g - b) / d + 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) * Math.PI / 3;
      sx += Math.cos(h) * d; sy += Math.sin(h) * d;
    }
    el.style.setProperty('--h', Math.round((Math.atan2(sy, sx) * 180 / Math.PI + 360) % 360));
  };
  img.src = src;
}
