// Quiz detalhado: cada pergunta mostra cartas de verdade em 3D; o motor (afinidade.js) escolhe a próxima pela dúvida que sobrou.
import { affinity, nextQuestion, inGame, reasons, SIZES } from './afinidade.js';
import { FAZ, HD, enUrl, hdArt, esc, loadGuide, openCard, closeField } from './ficha.js';

const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = s => document.querySelector(s);
const DECKS = window.DECKS || [], FREE = DECKS.filter(d => d.t !== 'S'); // os proibidos não aparecem nas perguntas
const can = d => !!FAZ[d.n];
const SEAL = { 12: 'boa', 15: 'alta', 20: 'máxima' };
export const SIZE_INFO = [[12, 'Precisão boa', 'cerca de 3 min', 'Passa por todos os tipos de pergunta.'], [15, 'Precisão alta', 'cerca de 4 min', 'Mais 3 perguntas sobre o que ainda estiver em dúvida.'], [20, 'Precisão máxima', 'cerca de 5 min', 'Mais 5 de duelo final, só entre os finalistas.']];
let env = {}; // { slug, load3d, webgl, tag(k) -> [rótulo, explicação] }
export const init = e => { env = e; };

/* ---------- estado: fica guardado na aba, para não perder as respostas se a página recarregar ---------- */
const KEY = 'qualdeck-detalhado';
let st = null;
try { st = JSON.parse(sessionStorage.getItem(KEY)); } catch { /* sem armazenamento: vale só enquanto a página estiver aberta */ }
if (st && !st.answers?.every(a => a.opts.every(o => typeof o !== 'string' || !a.cards || FREE.some(d => d.n === o)))) st = null; // a lista de decks mudou
const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(st)); } catch { /* idem */ } };
export const start = size => { st = { size, answers: [], q: null }; save(); };
export const done = () => !!st && st.answers.length >= st.size;
export const progress = () => st && st.answers.length && !done() ? { at: st.answers.length + 1, size: st.size } : null;
export const size = () => st?.size;
export const seal = () => `Precisão ${SEAL[st.size]}`;
export const canRefine = () => st.size < 20 ? 20 - st.size : 0;
export const refine = () => { st.size = 20; st.q = null; save(); return '#/detalhado/' + (st.answers.length + 1); };
export const rank = () => affinity(DECKS, st.answers).sort((a, b) => b.p - a.p);

const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a.at(-1);
const TURN = { 0: 'turnos curtos', 0.5: 'turnos médios', 1: 'turnos longos' };
// o porquê do resultado, nas palavras do que a pessoa escolheu
export function why(d) {
  const said = new Set(), out = [];
  for (const q of reasons(DECKS, st.answers, d)) {
    if (said.has(q.type) || out.length === 3) continue;
    said.add(q.type);
    const o = q.opts[q.pick], c = q.names?.[q.pick], t = typeof o === 'string' && !c ? env.tag(o)[0].toLowerCase() : '';
    out.push({ monstros: `gostou de ${c}`, efeitos: `escolheu o efeito de ${c}`, mesas: `gostou da mesa com ${c}`, maos: `gostou da mão com ${c}`, invocacao: `prefere ${t}`, odeia: `não gosta de ${t}`, agora: `prefere ${t}`, turno: `curte ${TURN[o]}`, vencer: `quer ganhar com ${t}` }[q.type]);
  }
  return out.length ? `Combina porque você ${list(out)}.` : '';
}

/* ---------- montagem da pergunta ---------- */
const any = a => a[Math.floor(Math.random() * a.length)];
const VERB = /negu|negar|destru|bani|bana|devolv|compr|adicion|Invoqu|envi|tom(e|ar) o controle|ganh|cause|causar|equip|mude|coloqu|ofere|descart|reduz|dobr|atac/i;
const RULE = /^(Você só pode|Só pode|Não pode ser|Este card não pode|Deve |Precisa |\(|Você não pode|Este efeito|Esse efeito|Se fizer)/i;
// o trecho mais marcante do efeito, com os nomes de carta escondidos
export function effect(text) {
  const parts = text.replace(/\[Efeito[^\]]*\]/g, '\n').split(/\n|●|(?<=\.)\s+(?=[A-ZÀ-Ú])/).map(x => x.trim().replace(/"[^"]+"/g, '“???”')).filter(x => x.length >= 45 && VERB.test(x) && !RULE.test(x));
  const score = x => (/negu|destru|bani|bana|devolv|controle/i.test(x) ? 2 : 0) + (/\(Efeito Rápido\)/i.test(x) ? 1.5 : 0) - Math.max(0, x.length - 230) / 40 - (x.match(/\?\?\?/g) || []).length * 0.4;
  return parts.sort((a, b) => score(b) - score(a))[0];
}
const bosses = g => g.campo.filter(c => c.b).map(c => c.p);
function choose(type, g) {
  if (type === 'efeitos') {
    const ok = a => a.filter(p => effect(g.cartas[p][2])), p = any(ok(bosses(g))) ?? any(ok(g.campo.map(c => c.p))) ?? bosses(g)[0];
    return { p, text: effect(g.cartas[p][2]) || g.cartas[p][2].slice(0, 240) || 'Um monstro sem efeito, que vence na força.' };
  }
  return { p: type === 'maos' ? g.mao[0] : any(bosses(g)) };
}
async function make() {
  const demo = await loadGuide('_demo'), q = nextQuestion(FREE, st.answers, { can });
  if (!demo || !q) return null;
  if (['monstros', 'efeitos', 'mesas', 'maos'].includes(q.type)) {
    const gs = await Promise.all(q.opts.map(n => loadGuide(env.slug(n))));
    if (gs.includes(null)) return null;
    const got = gs.map(g => choose(q.type, g));
    q.cards = got.map(x => x.p); q.names = gs.map((g, i) => g.cartas[got[i].p][1]);
    if (q.type === 'efeitos') q.texts = got.map(x => x.text);
  }
  if (q.type === 'agora') { const g = await loadGuide(env.slug(any(FREE.filter(d => can(d) && 'ABC'.includes(d.t))).n)); if (!g) return null; q.rival = { p: any(bosses(g)) }; [q.rival.id, q.rival.name, q.rival.text, q.rival.ours] = g.cartas[q.rival.p]; }
  return q;
}

/* ---------- desenho ---------- */
const COPY = {
  monstros: ['Qual monstro tem a sua cara?', 'Toque numa carta e o monstro sai dela.', 'É esse'],
  efeitos: ['Qual efeito você queria ter?', 'Só o texto. A carta vira depois que você escolher.', 'Quero esse efeito'],
  mesas: ['Qual mesa você queria ter?', 'São campos finais de verdade. Arraste para girar e toque numa carta para ler.', 'Quero essa mesa'],
  maos: ['Qual mão você queria comprar?', 'Cinco cartas de três decks de verdade. Toque numa carta para ler.', 'Quero essa mão'],
  invocacao: ['Qual invocação você prefere?', 'Toque para ver como cada uma funciona.', 'Prefiro essa'],
  odeia: ['O que você mais odeia num duelo?', 'Arraste para o Cemitério. Deck que faz isso perde pontos, mas não some.', 'Mandar para o Cemitério'],
  agora: ['O oponente invocou um chefe. E agora?', '', 'É isso que eu faço'],
  turno: ['Que tamanho de turno você curte?', 'Pense em quantas jogadas você quer fazer antes de passar a vez.', 'Esse tamanho'],
  vencer: ['Como você quer ganhar?', 'Toque para ver os pontos do oponente caindo.', 'Quero ganhar assim'],
};
const TURNS = [[2, 'Curto', '2 jogadas: invoca, baixa uma carta e passa.'], [6, 'Médio', '6 jogadas: uma linha de combo que dá para decorar.'], [12, 'Longo', '12 jogadas: um monstro puxa o outro até encher o campo.']];
// pontos de vida (ou deck) do oponente em cada jeito de ganhar
const FALL = { otk: [8000, 0], burn: [8000, 7200, 6400, 5600, 4800, 4000, 3200, 2400, 1600, 800, 0], controle: [8000, 8000, 6400, 6400, 4200, 4200, 1900, 0], gigantes: [8000, 5000, 1500, 0], direto: [8000, 6200, 4400, 2600, 800, 0], stun: [8000, 8000, 7000, 5500, 4000, 2000, 0], moinho: [40, 34, 27, 19, 12, 5, 0], sorte: [8000, 8000, 3000, 3000, 0] };
const card = p => `${HD}c/${p}.webp`;
const pic = (p, id, cls = '') => `<img class="${cls}" src="${card(p)}" data-en="${id ? enUrl(id) : ''}" alt="" decoding="async">`;
const opt = (i, cls, inner) => `<button type="button" class="q-opt ${cls}" data-i="${i}" aria-pressed="false">${inner}</button>`;
let demo = null, guides = [], scene = null, pick = null, timer = 0, busy = false;

function body(q) {
  const tag = k => env.tag(k), tagPic = k => pic(demo.tags[k] ?? demo.mechs[k][1], demo.cartas[demo.tags[k] ?? demo.mechs[k][1]][0]);
  const rows = q.opts.map((k, i) => typeof k === 'string' && !q.cards ? opt(i, 'row', `${tagPic(k)}<span class="row-text"><b>${esc(tag(k)[0])}</b><small>${esc(tag(k)[1])}</small></span>`) : '');
  switch (q.type) {
    case 'monstros': return ['trio', q.names.map((n, i) => opt(i, 'tab', `<b>${esc(n)}</b>`)).join('')];
    case 'mesas': return ['tabs', q.cards.map((p, i) => opt(i, 'tab thumb', `<span class="q-thumb"><img src="${hdArt(p)}" alt="" decoding="async"></span><b>Mesa ${i + 1}</b><small>${esc(q.names[i])}</small>`)).join('')];
    case 'maos': return ['tabs', guides.map((g, i) => opt(i, 'tab', `<span class="q-fan">${g.mao.map((p, j) => `<img style="--i:${j - 2}" src="${card(p)}" data-en="${enUrl(g.cartas[p][0])}" alt="" decoding="async">`).join('')}</span><b>Mão ${i + 1}</b>`)).join('')];
    case 'invocacao': return ['tabs four', q.opts.map((k, i) => opt(i, 'tab', `${tagPic(k)}<b>${esc(tag(k)[0])}</b>`)).join('')];
    case 'odeia': return ['tabs four hate', q.opts.map((k, i) => opt(i, 'tab', `${tagPic(k)}<b>${esc(tag(k)[0])}</b>`)).join('')];
    case 'efeitos': return ['texts', q.texts.map((t, i) => opt(i, 'fx', `<span class="q-back" aria-hidden="true"></span><span class="q-fxt">${esc(t)}</span>`)).join('')];
    case 'turno': { const ps = Object.keys(demo.cartas).slice(0, 12); return ['texts', TURNS.map(([n, a, b], i) => opt(i, 'fx seq', `<span class="row-text"><b>${a}</b><small>${b}</small></span><span class="q-seq" style="--n:${n}">${ps.slice(0, n).map((p, j) => `<img style="--j:${j}" src="${card(p)}" alt="" decoding="async">`).join('')}</span>`)).join('')]; }
    default: return ['rows', rows.join('')];
  }
}
const STAGE = { monstros: 1, mesas: 1, maos: 1, invocacao: 1, agora: 1 };
function render() {
  const { q } = st, n = st.answers.length + 1, [title, sub, go] = COPY[q.type], [layout, opts] = body(q);
  const stage = STAGE[q.type] ? '<div class="q-stage"><canvas aria-hidden="true"></canvas><div class="q-flat"></div><button type="button" class="circle q-zoom" aria-label="Ler a carta"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="m15.5 15.5 5 5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button></div>'
    : q.type === 'odeia' ? '<div class="q-stage gy" id="qGy"><span class="gy-slot" aria-hidden="true"></span><b>Cemitério</b></div>'
    : q.type === 'vencer' ? '<div class="q-stage lp"><span class="lp-who">Pontos de Vida do oponente</span><b class="lp-n">8000</b><i class="lp-bar"><i></i></i></div>' : '';
  $('#detBody').innerHTML = `<div class="q ${q.type} ${stage ? 'staged' : ''}">
    <div class="q-head"><h1 class="step-title" tabindex="-1">${title}</h1><p class="step-sub">${q.duel ? '<b>Duelo final:</b> só os decks que ainda estão na briga.' : q.type === 'agora' ? `${esc(q.rival.name)} está do outro lado da mesa. Escolha a sua resposta.` : sub}</p></div>
    ${stage}<div class="q-side"><div class="q-opts ${layout}">${opts}</div><p class="explain q-explain" aria-live="polite" hidden></p></div></div>`;
  const p = $('#detProgress'); p.style.setProperty('--p', n / st.size); p.setAttribute('aria-valuemax', st.size); p.setAttribute('aria-valuenow', n); p.querySelector('span').textContent = `${n} de ${st.size}`;
  $('#detBack').href = n === 1 ? '#/tamanho' : '#/detalhado/' + (n - 1);
  $('#detPick').textContent = go; $('#detPick').disabled = true; $('#detSwap').hidden = q.type === 'turno';
  paintBox(st.answers.length, inGame(affinity(FREE, st.answers)));
  if (q.type === 'monstros') $('.q-zoom').hidden = true; // só depois de escolher qual carta ler
  pick = null; scrollTo(0, 0);
  mount(q);
  $('#detBody h1').focus({ preventScroll: true });
}
function paintBox(cards, left) {
  $('#detBox').style.setProperty('--n', cards); $('#detBox b').textContent = cards;
  const out = $('#detLeft'), from = Number(out.dataset.n) || FREE.length, t0 = performance.now(); out.dataset.n = left;
  const tick = now => { const k = REDUCED ? 1 : Math.min(1, (now - t0) / 700); out.textContent = Math.round(from + (left - from) * (1 - (1 - k) ** 3)); if (k < 1 && Number(out.dataset.n) === left) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}

/* ---------- cena 3D de cada pergunta ---------- */
function unmount() { scene?.dispose(); scene = null; clearInterval(timer); }
export function close() { unmount(); }
const side = (g, p) => ({ src: card(p), alt: enUrl(g.cartas[p][0]), holo: hdArt(p) });
const read = (g, p) => { const [id, name, text, ours] = g.cartas[p]; openCard(id, { p, name, text, ours }); };
function flat(q, i = 0) { // enquanto o 3D carrega, ou sem WebGL: as mesmas cartas, em imagem
  const ps = q.type === 'monstros' ? guides.map((g, k) => [g, q.cards[k]]) : q.type === 'mesas' ? guides[i].campo.slice(0, 6).map(c => [guides[i], c.p]) : q.type === 'maos' ? guides[i].mao.map(p => [guides[i], p]) : q.type === 'invocacao' ? [...demo.mechs[q.opts[i]][0], demo.mechs[q.opts[i]][1]].map(p => [demo, p]) : [[{ cartas: { [q.rival.p]: [q.rival.id] } }, q.rival.p]];
  $('.q-flat').innerHTML = ps.map(([g, p]) => `<img src="${card(p)}" alt="" onerror="this.onerror=null;this.src='${enUrl(g.cartas[p][0])}'">`).join('');
}
async function mount(q) {
  unmount();
  if (q.type === 'vencer') { fall(q.opts[0]); return; }
  if (!STAGE[q.type]) return;
  flat(q);
  const m = env.webgl && await env.load3d(), box = $('.q-stage');
  if (st?.q !== q || !m || !box?.isConnected) return;
  const cv = () => box.querySelector('canvas'), live = s => { scene = s; s.ready.then(ok => ok && scene === s && box.classList.add('live')); };
  try {
    if (q.type === 'monstros') live(m.trio(cv(), q.cards.map((p, i) => side(guides[i], p)), { onPick: select }));
    if (q.type === 'maos') live(m.hands(cv(), guides.map(g => g.mao.map(p => side(g, p))), { onPick: ([g, j]) => read(guides[g], guides[g].mao[j]) }));
    if (q.type === 'invocacao') live(m.summon(cv(), q.opts.map(k => ({ k, mat: demo.mechs[k][0].map(p => side(demo, p)), res: side(demo, demo.mechs[k][1]) }))));
    if (q.type === 'agora') live(m.rival(cv(), { src: card(q.rival.p), alt: enUrl(q.rival.id), holo: hdArt(q.rival.p) }));
    if (q.type === 'mesas') board(m, cv, live, 0);
  } catch { box.classList.remove('live'); } // sem 3D: ficam as imagens
}
let table = null;
function board(m, cv, live, i) {
  const g = guides[i];
  table = k => { scene?.dispose(); $('.q-stage').classList.remove('live'); flat(st.q, k); board(m, cv, live, k); };
  live(m.field(cv(), g.campo, { src: card, alt: p => enUrl(g.cartas[p][0]), holo: hdArt, quick: true, onPick: j => read(g, g.campo[j].p) }));
}
function fall(k) { // contador de pontos do oponente
  clearInterval(timer);
  const seq = FALL[k], n = $('.lp-n'), bar = $('.lp-bar i'); let j = 0;
  $('.lp-who').textContent = k === 'moinho' ? 'Cartas no deck do oponente' : 'Pontos de Vida do oponente';
  const put = () => { n.textContent = seq[j]; bar.style.transform = `scaleX(${seq[j] / seq[0]})`; if (j && seq[j] !== seq[j - 1] && !REDUCED) n.animate([{ transform: 'translateX(-5px) scale(1.06)', color: '#ff7a6b' }, { transform: 'translateX(4px)' }, { transform: 'none' }], 260); };
  put(); if (REDUCED) { j = seq.length - 1; put(); return; }
  timer = setInterval(() => { j = (j + 1) % (seq.length + 2); if (j < seq.length) put(); if (j === seq.length + 1) { j = 0; put(); } }, k === 'otk' ? 900 : 480);
}

/* ---------- escolher ---------- */
function select(i) {
  if (busy) return;
  const { q } = st, before = pick; pick = i;
  $('#detBody').querySelectorAll('.q-opt').forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
  $('#detPick').disabled = false; if (q.type === 'monstros') $('.q-zoom').hidden = false;
  if (['monstros', 'maos', 'invocacao'].includes(q.type)) { scene?.select(i); if (q.type !== 'monstros' && !scene) flat(q, i); }
  if (q.type === 'mesas' && i !== (before ?? 0)) table ? table(i) : flat(q, i);
  if (q.type === 'vencer') fall(q.opts[i]);
  const ex = $('.q-explain');
  if (q.type === 'invocacao' || q.type === 'odeia') { const [a, b] = env.tag(q.opts[i]); ex.hidden = false; ex.innerHTML = `<b>${esc(a)}</b>${esc(b)}`; if (!$('#detBody .drag')) ex.scrollIntoView({ block: 'nearest', behavior: REDUCED ? 'auto' : 'smooth' }); } // rolar no meio do arraste tiraria o Cemitério de baixo do dedo
}
const wait = ms => new Promise(r => setTimeout(r, REDUCED ? 0 : ms));
// a carta escolhida voa até o deck box
async function fly(from, src) {
  if (REDUCED || !from || !src) return;
  const a = from.getBoundingClientRect(), b = $('#detBox').getBoundingClientRect(), w = Math.min(120, a.width), h = w * 1.458, el = Object.assign(new Image(), { src, className: 'q-fly' });
  Object.assign(el.style, { width: w + 'px', height: h + 'px', left: a.left + a.width / 2 - w / 2 + 'px', top: a.top + a.height / 2 - h / 2 + 'px' });
  document.body.append(el);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top - (a.top + a.height / 2);
  await el.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx * 0.4}px, ${dy * 0.55 - 40}px) rotate(-8deg) scale(1.05)`, offset: 0.45 }, { transform: `translate(${dx}px, ${dy}px) rotate(6deg) scale(.22)`, opacity: 0.9 }], { duration: 520, easing: 'cubic-bezier(.5,.1,.3,1)', fill: 'forwards' }).finished.catch(() => {});
  el.remove();
  $('#detBox').animate([{ transform: 'none' }, { transform: 'translateY(5px) scale(1.12, .9)' }, { transform: 'none' }], 260);
}
async function confirm() {
  if (pick == null || busy) return;
  busy = true; $('#detPick').disabled = true;
  const { q } = st, i = pick, btn = $('#detBody').querySelectorAll('.q-opt')[i], k = q.opts[i];
  const src = q.cards ? card(q.cards[i]) : typeof k === 'string' ? card(demo.tags[k] ?? demo.mechs[k][1]) : 'assets/back.webp';
  st.answers.push({ type: q.type, opts: q.opts, pick: i, ...(q.cards && { cards: q.cards, names: q.names }), ...(q.texts && { texts: q.texts }), ...(q.rival && { rival: q.rival }), ...(q.duel && { duel: true }) });
  st.q = null; save();
  const next = done() ? null : make(); // a próxima já vai carregando durante a animação
  if (q.type === 'efeitos') await flip(guides[i], q.cards[i]);
  if (q.type === 'agora') await scene?.react(k);
  if (q.type === 'odeia') await bury(btn);
  else await fly(STAGE[q.type] ? $('.q-stage') : btn, src);
  if (next) { st.q = await next; save(); }
  busy = false;
  location.hash = done() ? '#/passo/7' : '#/detalhado/' + (st.answers.length + 1);
}
// efeito às cegas: a carta escolhida vira e mostra de quem é
async function flip(g, p) {
  const el = document.createElement('div'); el.className = 'q-reveal';
  el.innerHTML = `<div class="q-flip"><span></span>${pic(p, g.cartas[p][0])}</div><p>${esc(g.cartas[p][1])}</p>`;
  el.setAttribute('role', 'status'); document.body.append(el);
  await wait(REDUCED ? 0 : 1700);
  if (REDUCED) await new Promise(r => setTimeout(r, 900));
  el.remove();
}
async function bury(btn) {
  const img = btn.querySelector('img'), gy = $('#qGy .gy-slot').getBoundingClientRect(), a = img.getBoundingClientRect();
  $('#qGy').classList.add('full');
  if (!REDUCED) await img.animate([{ transform: 'none', filter: 'none' }, { transform: `translate(${gy.left + gy.width / 2 - a.left - a.width / 2}px, ${gy.top + gy.height / 2 - a.top - a.height / 2}px) rotate(12deg) scale(.7)`, filter: 'grayscale(1) brightness(.6)' }], { duration: 420, easing: 'cubic-bezier(.5,0,.4,1)', fill: 'forwards' }).finished.catch(() => {});
  await wait(260);
}

/* ---------- tela ---------- */
export async function open(at) {
  if (!st) { location.replace('#/tamanho'); return; }
  const next = st.answers.length + 1, n = Number(at) || 0;
  if (n < 1 || n > next || n > st.size) { location.replace('#/detalhado/' + Math.min(next, st.size)); return; }
  if (n < next) { const a = st.answers[n - 1]; st.answers.length = n - 1; delete a.pick; st.q = a; save(); } // voltar desfaz a resposta e mostra a mesma pergunta
  $('#detPick').disabled = true;
  const mine = location.hash, q = st.q || await make();
  if (location.hash !== mine) return;
  if (!q) { fail(); return; }
  st.q = q; save();
  demo = await loadGuide('_demo');
  guides = q.cards ? await Promise.all(q.opts.map(o => loadGuide(env.slug(o)))) : [];
  if (location.hash !== mine) return;
  if (!demo || guides.includes(null)) { fail(); return; }
  closeField(); table = null; render();
}
const fail = () => { unmount(); $('#detBody').innerHTML = '<p class="empty">As cartas desta pergunta não carregaram. Confira a internet e <a href="" onclick="location.reload();return false">tente de novo</a>. Suas respostas estão guardadas.</p>'; };

$('#detPick').addEventListener('click', confirm);
$('#detSwap').addEventListener('click', async () => {
  if (busy) return;
  const mine = location.hash, q = await make();
  if (location.hash !== mine) return;
  if (!q) { fail(); return; }
  st.q = q; save(); open(st.answers.length + 1);
});
$('#detBody').addEventListener('click', e => {
  const b = e.target.closest('.q-opt'), { q } = st || {};
  if (b && !b.dataset.dragged) select(Number(b.dataset.i));
  if (e.target.closest('.q-zoom')) {
    const i = pick ?? 0;
    if (q.type === 'agora') openCard(q.rival.id, q.rival);
    else if (q.type === 'invocacao') read(demo, demo.mechs[q.opts[i]][1]);
    else read(guides[i], q.cards[i]);
  }
});
// "o que você mais odeia": arrastar a carta até o Cemitério
$('#detBody').addEventListener('pointerdown', e => {
  const b = e.target.closest('.hate .q-opt');
  if (!b || busy) return;
  const x = e.clientX, y = e.clientY, gy = $('#qGy'), inside = v => { const r = gy.getBoundingClientRect(); return v.clientX > r.left && v.clientX < r.right && v.clientY > r.top && v.clientY < r.bottom; };
  let on = false;
  const move = v => {
    const dx = v.clientX - x, dy = v.clientY - y;
    if (!on && Math.hypot(dx, dy) < 8) return;
    if (!on) { on = true; b.classList.add('drag'); select(Number(b.dataset.i)); b.setPointerCapture(e.pointerId); }
    b.style.transform = `translate(${dx}px, ${dy}px) rotate(${Math.max(-10, Math.min(10, dx / 12))}deg)`; gy.classList.toggle('over', inside(v));
  };
  const end = v => {
    b.removeEventListener('pointermove', move); b.removeEventListener('pointerup', end); b.removeEventListener('pointercancel', end);
    if (!on) return;
    b.dataset.dragged = 1; setTimeout(() => delete b.dataset.dragged, 60); // o clique que vem depois de soltar não conta
    b.classList.remove('drag'); gy.classList.remove('over');
    if (v.type === 'pointerup' && inside(v)) confirm(); else b.style.transform = '';
  };
  b.addEventListener('pointermove', move); b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
});
export { SIZES };
