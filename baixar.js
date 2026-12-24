// Tela de carregamento: baixa e guarda no aparelho as imagens que aparecem antes de abrir um deck. Depois, no Wi-Fi, adianta as dos decks.
import { HD, loadGuide } from './ficha.js';
// Refez uma imagem com o mesmo nome? Aumente o número: todo mundo baixa de novo.
const CACHE = 'qualdeck-1', PRONTO = 'qd-baixado', ADIANTADO = 'qd-adiantado';
const LIMITE = 45e3, POR_VISITA = 60e6;
const root = document.documentElement, el = document.getElementById('loader'), $ = s => el.querySelector(s);
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const memo = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento: só não lembra */ } } };
const espera = ms => new Promise(r => setTimeout(r, ms));
let cache = null, tem = new Set();

navigator.serviceWorker?.register('sw.js?c=' + CACHE).catch(() => {});

// baixa e guarda; devolve quantos bytes vieram da rede
async function baixa(url, opt) {
  const u = new URL(url, location.href).href;
  if (tem.has(u)) return 0;
  const r = await fetch(u, { signal: AbortSignal.timeout(20e3), ...opt });
  if (!r.ok) throw new Error(`${r.status} ${u}`);
  const copia = cache && !navigator.serviceWorker?.controller && cache.put(u, r.clone()).catch(() => {}); // com o sw.js no ar, é ele quem guarda
  const n = (await r.arrayBuffer()).byteLength;
  await copia; tem.add(u);
  return n;
}
async function fila(itens, n, fn) { const q = [...itens]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await fn(q.shift()); })); }

/* ---------- cartas virando no monte: cada uma acabou de chegar ---------- */
function mostraCartas() {
  const carta = $('.l-card'), img = carta.querySelector('img'), chegou = [];
  let vivo = true;
  (async () => {
    while (vivo) {
      const src = chegou.pop();
      if (!src || REDUCED) { await espera(120); continue; }
      img.src = src;
      try { await img.decode(); } catch { continue; }
      const ease = 'cubic-bezier(.2, .7, .2, 1)', P = 'perspective(900px) ';
      await carta.animate([{ transform: P + 'translateY(0) rotateY(0)' }, { transform: P + 'translateY(-14px) rotateY(180deg)' }], { duration: 480, easing: ease, fill: 'forwards' }).finished;
      await espera(260);
      img.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-in', fill: 'forwards' }); // na imagem: opacidade na carta achata o 3D e mostra o verso espelhado
      await carta.animate([{ transform: P + 'translateY(-14px) rotateY(180deg)' }, { transform: P + 'translate(-150%, -4px) rotateZ(-14deg) rotateY(180deg)' }], { duration: 320, easing: 'ease-in', fill: 'forwards' }).finished;
      carta.getAnimations({ subtree: true }).forEach(a => a.cancel());
    }
  })();
  return { chega: src => chegou.push(src), para: () => { vivo = false; } };
}

// `urls`: imagens; `cartas`: as que também viram na tela; `extras`: promessas (3D, fonte). Termina quando o site pode ser usado.
export async function carregar(urls, cartas, extras) {
  if (globalThis.caches) try { cache = await caches.open(CACHE); tem = new Set((await cache.keys()).map(r => r.url)); } catch { cache = null; }
  const falta = [...new Set([...cartas, ...urls].map(u => new URL(u, location.href).href))].filter(u => !tem.has(u));
  let feitos = 0, falhas = 0, chega = () => {}, conta = () => {};
  const total = falta.length + extras.length, passo = () => { feitos++; conta(); };
  const tudo = Promise.all([
    ...extras.map(p => Promise.resolve(p).catch(() => {}).then(passo)),
    fila(falta, 24, async u => { try { await baixa(u); chega(u); } catch { falhas++; } passo(); }),
  ]).then(() => { if (!falhas) memo.set(PRONTO, CACHE); });
  if (memo.get(PRONTO) === CACHE || !falta.length) { esconde(); return; } // já baixou numa visita anterior: entra direto

  root.classList.remove('pronto');
  const outros = [...document.body.children].filter(x => x !== el && !x.inert);
  outros.forEach(x => { x.inert = true; });
  const monte = mostraCartas(), virar = new Set(cartas.map(u => new URL(u, location.href).href)), bar = $('.l-bar'), t0 = performance.now();
  chega = u => virar.has(u) && monte.chega(u);
  conta = () => {
    const k = feitos / total, pct = Math.floor(k * 100);
    bar.style.setProperty('--p', k); bar.setAttribute('aria-valuenow', pct);
    $('.l-pct').textContent = pct + '%';
    $('.l-count').textContent = `${feitos} de ${total} arquivos`;
  };
  conta();
  const pulou = new Promise(r => $('.l-skip').addEventListener('click', () => r('pulou'), { once: true }));
  const fim = await Promise.race([tudo, pulou, espera(LIMITE).then(() => 'pulou')]); // o que faltar continua baixando por trás
  if (fim !== 'pulou') { $('.l-title').textContent = 'Tudo pronto!'; el.classList.add('fim'); await espera(Math.max(350, 900 - (performance.now() - t0))); }
  conta = chega = () => {}; monte.para();
  outros.forEach(x => { x.inert = false; });
  if (!REDUCED) { el.classList.add('sai'); await espera(320); }
  esconde();
}
function esconde() { el.hidden = true; root.classList.add('pronto'); }

// Só em rede boa e sem franquia (o navegador precisa dizer): iPhone e dados móveis ficam de fora e baixam cada deck ao abrir.
// Vai na ordem do site, até 60 MB por visita; a próxima continua de onde parou.
export async function adiantar(slugs) {
  const c = navigator.connection;
  if (!cache || !c || c.saveData || c.type === 'cellular' || c.effectiveType !== '4g') return;
  const [quem, ate] = (memo.get(ADIANTADO) || '').split(':');
  let i = quem === CACHE ? Number(ate) || 0 : 0, bytes = 0;
  const pega = async u => { bytes += await baixa(u, { priority: 'low' }); };
  for (; i < slugs.length && bytes < POR_VISITA; i++) {
    while (document.hidden) await new Promise(r => document.addEventListener('visibilitychange', r, { once: true }));
    const [g, l] = await Promise.all([loadGuide(slugs[i]), fetch(`lists/${slugs[i]}.json`).then(r => r.json()).catch(() => null)]);
    if (!g || !l) return; // rede caiu
    const cartas = new Set([...g.campo.map(x => x.p), ...g.mao]), lista = [...l.main, ...l.extra].map(r => r[3]).filter(Boolean);
    await fila([...[...cartas].map(p => `${HD}c/${p}.webp`), ...lista.map(p => `${HD}t/${p}.webp`)], 4, u => pega(u).catch(() => {}));
    // holograma do chefe: recorte e profundidade ou, sem recorte, a arte inteira
    await fila(g.campo.filter(x => x.b).map(x => x.p), 2, p => pega(`${HD}r/${p}.webp`).then(() => pega(`${HD}d/${p}.webp`), () => pega(`${HD}h/${p}.webp`)).catch(() => {}));
    memo.set(ADIANTADO, `${CACHE}:${i + 1}`);
  }
}
