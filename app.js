// Qual Deck? — perguntas em 7 passos, revelação 3D, resultado e página do deck com lista de exemplo
import { PROXIES, printableRows, buildDeckPdf } from './print.js';
const DECKS = window.DECKS || [];
const UI = window.UI_CARDS || {};
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cardUrl = (id, w = 420) => `https://s3.duellinksmeta.com/cards/${id}_w${w}.webp`;
const artUrl = id => `art/${id}.webp`; // recortes gerados uma vez (pasta art/), sem depender de proxy
const slug = n => n.toLowerCase().replace(/☆/g, '-').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const BY_SLUG = Object.fromEntries(DECKS.map(d => [slug(d.n), d]));

// 3D é opcional: se o CDN ou o WebGL falharem, fica a versão em imagem
let three = null;
const load3d = () => (three ??= import('./stage3d.js').catch(() => null));
const webgl = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();

const RACE_CARDS = window.RACE_CARDS || {};
// todos os tipos de monstro do jogo (nome em inglês nos dados, plural em português na tela)
const RACE_PT = { Dragon: 'Dragões', Spellcaster: 'Magos', Warrior: 'Guerreiros', Fiend: 'Demônios', Fairy: 'Fadas', Machine: 'Máquinas', Zombie: 'Zumbis',
  Beast: 'Bestas', 'Beast-Warrior': 'Bestas-Guerreiras', 'Winged Beast': 'Bestas Aladas', Aqua: 'Aqua', Fish: 'Peixes', 'Sea Serpent': 'Serpentes Marinhas',
  Pyro: 'Piros', Thunder: 'Trovões', Rock: 'Rochas', Plant: 'Plantas', Insect: 'Insetos', Dinosaur: 'Dinossauros', Reptile: 'Répteis', Psychic: 'Psíquicos',
  Wyrm: 'Wyrms', Cyberse: 'Cibersos', Illusion: 'Ilusões', 'Divine-Beast': 'Bestas Divinas', 'Creator God': 'Deus Criador' };
const TIER_RANK = { A: 0, B: 1, C: 2, D: 3, E: 4, S: 5 };
const ATTR = { LIGHT: 'LUZ', DARK: 'TREVAS', FIRE: 'FOGO', WATER: 'ÁGUA', EARTH: 'TERRA', WIND: 'VENTO', DIVINE: 'DIVINO' };

// cada passo: chave, título, apoio, tipo de layout, opções [chave, rótulo, explicação]
const STEPS = [
  { id: 'mech', mode: 'any', kind: 'cards', title: 'Como você gosta de invocar?', sub: 'Toque em quantas quiser. Cada carta é um exemplo daquele tipo.', opts: [
    ['Fusion', 'Fusão', 'Junta dois ou mais monstros com uma magia como Polimerização e invoca um monstro mais forte do Extra Deck.'],
    ['Synchro', 'Sincro', 'Um monstro Regulador mais outros monstros: some os níveis e invoque um Sincro daquele nível.'],
    ['Xyz', 'Xyz', 'Dois ou mais monstros do mesmo nível viram matéria embaixo de um Xyz, que gasta essas matérias para usar efeitos.'],
    ['Link', 'Link', 'Os monstros viram pontos de Link, e as setas da carta decidem onde você pode invocar depois.'],
    ['Ritual', 'Ritual', 'Uma magia de Ritual mais oferendas com níveis suficientes trazem o chefão direto da mão.'],
    ['Pendulum', 'Pêndulo', 'Monstros que também viram magias nas pontas do campo e deixam invocar vários de uma vez, todo turno.'],
    ['Main', 'Só Main Deck', 'Decks que quase não usam o Extra Deck: tudo sai da mão e do deck principal.'],
    ['Tribute', 'Tributo', 'Monstros fortes de nível 5 ou mais, invocados oferecendo monstros do seu campo.'],
    ['Flip', 'Virar (Flip)', 'Monstros que entram virados para baixo e ativam o efeito quando são revelados.'],
    ['Gemini', 'Gêmeos', 'Monstros que precisam ser invocados uma segunda vez para ganhar o efeito.'],
    ['Spirit', 'Espírito', 'Monstros que voltam para a sua mão no fim do turno e podem ser usados de novo.'],
    ['Union', 'União', 'Monstros que se equipam em outros como peças de armadura e se juntam em máquinas maiores.'],
    ['Toon', 'Toon', 'Monstros de desenho animado do Mundo Toon, que costumam atacar direto.'],
    ['Normal', 'Monstros Normais', 'Monstros sem efeito (os de texto amarelo), como o Dragão Negro de Olhos Vermelhos.'],
  ] },
  { id: 'style', mode: 'all', kind: 'pills', title: 'Qual é o seu jeito de jogar?', sub: 'Pense no que mais te diverte num duelo.', opts: [
    ['combo', 'Combo', 'Invocar muita coisa num turno só e montar um campo forte.'],
    ['controle', 'Controle', 'Deixar o oponente jogar e responder no turno dele.'],
    ['traps', 'Armadilhas', 'Cartas viradas para baixo esperando a hora certa.'],
    ['stun', 'Travar', 'Cartas que impedem o oponente de usar efeitos ou de invocar.'],
    ['otk', 'Bater forte', 'Monstros com ATK alto e ataques que acabam o duelo rápido.'],
    ['burn', 'Dano direto', 'Tirar Pontos de Vida com efeitos, sem precisar atacar.'],
    ['cemiterio', 'Cemitério', 'Reaproveitar as cartas que já foram para o Cemitério.'],
    ['segundo', 'Jogar segundo', 'Começar depois e quebrar o campo montado do oponente com cartas como Dark Ruler No More.'],
    ['direto', 'Atacar direto', 'Monstros que passam pelos monstros do oponente e batem direto nos Pontos de Vida.'],
    ['gigantes', 'Chefões gigantes', 'Monstros com 3000 de ATK ou mais.'],
    ['tokens', 'Fichas', 'Criar monstros-ficha (Tokens) para defender, oferecer ou usar de matéria.'],
    ['sorte', 'Sorte', 'Cartas de moeda e dado: dá para ganhar ou perder tudo no cara ou coroa.'],
    ['banidos', 'Usar os banidos', 'Cartas que voltam ou ganham efeito depois de banidas.'],
  ] },
  { id: 'inter', mode: 'all', kind: 'pills', title: 'E contra as cartas do oponente?', sub: 'Como você prefere lidar com o que ele joga.', opts: [
    ['negar', 'Negar', 'Cancelar efeitos e invocações do oponente.'],
    ['destruir', 'Destruir', 'Mandar as cartas dele para o Cemitério.'],
    ['banir', 'Banir', 'Tirar cartas do jogo de vez, sem volta pelo Cemitério.'],
    ['devolver', 'Devolver', 'Mandar as cartas de volta para a mão ou para o deck.'],
    ['roubar', 'Roubar', 'Pegar os monstros do oponente para você.'],
    ['virar', 'Virar pra baixo', 'Virar os monstros do oponente para baixo, desligando os efeitos deles.'],
    ['enfraquecer', 'Tirar ATK', 'Diminuir o ATK dos monstros do oponente.'],
    ['posicao', 'Mudar posição', 'Colocar os monstros dele em defesa ou em ataque quando for bom para você.'],
    ['mao', 'Atacar a mão', 'Fazer o oponente descartar ou mostrar as cartas da mão.'],
    ['moinho', 'Moer o deck', 'Mandar as cartas do deck dele direto para o Cemitério.'],
    ['gyhate', 'Travar o Cemitério', 'Impedir o oponente de usar o Cemitério dele.'],
    ['bloquear', 'Parar ataques', 'Negar ataques ou encerrar a Fase de Batalha do oponente.'],
  ] },
  { id: 'cards', mode: 'all', kind: 'pills', title: 'Que cartas você curte?', sub: 'Detalhes que deixam o duelo do seu jeito.', opts: [
    ['equip', 'Equipar', 'Magias e monstros que se equipam para deixar outro monstro mais forte.'],
    ['campo', 'Magia de Campo', 'Uma carta que muda o campo inteiro e dá bônus durante o duelo.'],
    ['continuas', 'Cartas contínuas', 'Magias e Armadilhas que ficam no campo e funcionam o duelo todo.'],
    ['contra', 'Armadilhas de Resposta', 'Armadilhas rápidas que respondem na hora a qualquer coisa.'],
    ['inafetado', 'Monstro inafetado', 'Monstros que ignoram os efeitos das outras cartas.'],
    ['protecao', 'Difíceis de tirar', 'Monstros que não podem ser destruídos ou escolhidos como alvo.'],
    ['vida', 'Ganhar PV', 'Recuperar Pontos de Vida e usar isso a seu favor.'],
    ['pagar', 'Pagar PV', 'Gastar Pontos de Vida em troca de efeitos fortes.'],
    ['contadores', 'Marcadores', 'Colocar marcadores nas cartas e gastá-los para usar efeitos.'],
    ['descarte', 'Descartar', 'Descartar cartas da mão para ativar efeitos.'],
  ] },
  { id: 'race', mode: 'any', kind: 'tiles', title: 'Que monstros você curte?', sub: 'Só o visual. Pode marcar vários; o número é quantos decks usam aquele tipo.', opts: [] },
  { id: 'dif', mode: 'one', kind: 'rows', title: 'Quanto você quer estudar o deck?', sub: 'Escolha um.', opts: [
    ['1', 'Fácil', 'Dá para jogar bem sem decorar combo.'],
    ['2', 'Médio', 'Algumas linhas para aprender, nada de outro mundo.'],
    ['3', 'Difícil', 'Combos longos e muita decisão a cada turno.'],
  ] },
  { id: 'budget', mode: 'one', kind: 'rows', title: 'Quanto quer gastar?', sub: 'No físico você compra as cartas; no digital, não.', opts: [
    ['fisico', 'Vou montar no físico', 'Escolha abaixo o máximo que quer gastar.'],
    ['digital', 'Vou jogar no digital', 'Master Duel ou simulador: o preço das cartas não conta.'],
  ] },
];
// opção que nenhum deck tem (ex.: Gêmeos sem lista TCG recente) não aparece
for (const s of STEPS) if (s.kind === 'cards' || s.kind === 'pills') s.opts = s.opts.filter(o => DECKS.some(d => d.lv[o[0]]));
const NSTEPS = STEPS.length;

// preço: soma da lista de exemplo no TCGplayer (US$), convertida com a cotação gravada em data.js
const FX = window.FX || { brl: 5.5, date: '' };
const BUDGETS = [50, 100, 150, 200, 300, 400, 500, 600, 800, 1000, 1500, 2000, 3000, Infinity];
let budgetI = 4, noGeneric = false; // R$ 300 de partida
const money = v => 'R$ ' + Math.round(v).toLocaleString('pt-BR');
const priceOf = d => d.nl ? null : (noGeneric ? d.uo : d.usd) * FX.brl;
const budgetOn = () => sel.budget.has('fisico') && BUDGETS[budgetI] !== Infinity;
const fits = d => !budgetOn() || (priceOf(d) != null && priceOf(d) <= BUDGETS[budgetI]);
const priceTxt = d => d.nl ? 'Sem lista TCG' : `≈ ${money(priceOf(d))}${noGeneric ? ' sem genéricas' : ''}`;
// tipos de monstro: imagem e contagem vêm de cards.js (gerado junto com os dados)
STEPS.find(s => s.id === 'race').opts = Object.keys(RACE_PT).filter(r => RACE_CARDS[r]).map(r => [r, RACE_PT[r], '', RACE_CARDS[r]]);
const LABEL = Object.fromEntries(STEPS.flatMap(s => s.opts.map(o => [o[0], o[1]])));
const DIF = ['', 'Fácil', 'Médio', 'Difícil'];

const sel = Object.fromEntries(STEPS.map(s => [s.id, new Set()]));
let showBanned = false, limit = 12, lastRank = [], explain = {};

/* ---------- pontuação ---------- */
function stepScore(d, s) {
  const chosen = sel[s.id];
  if (!chosen.size) return null;
  const v = [...chosen].map(k => s.id === 'race' ? [1, 0.75, 0.5][d.r.indexOf(k)] || 0
    : s.id === 'dif' ? [1, 0.4, 0][Math.abs(d.dif - Number(k))] : (d.lv[k] || 0) / 2);
  return s.mode === 'all' ? v.reduce((a, b) => a + b, 0) / v.length : Math.max(...v);
}
function rank() {
  const active = STEPS.filter(s => s.id !== 'budget' && sel[s.id].size); // orçamento é filtro, não entra na %
  const pool = DECKS.filter(d => (showBanned || d.t !== 'S') && fits(d));
  if (!active.length) return pool.map(d => ({ d, pct: null })).sort((a, b) => TIER_RANK[a.d.t] - TIER_RANK[b.d.t] || b.d.lists - a.d.lists);
  return pool.map(d => ({ d, pct: Math.round(active.reduce((a, s) => a + stepScore(d, s), 0) / active.length * 100) }))
    .filter(x => x.pct > 5)
    .sort((a, b) => b.pct - a.pct || TIER_RANK[a.d.t] - TIER_RANK[b.d.t] || b.d.lists - a.d.lists);
}

/* ---------- pedaços de interface ---------- */
const tierName = t => t === 'S' ? 'S · proibido' : t === 'E' ? 'Casual' : 'Tier ' + t;
const tierBadge = d => `<span class="tier t${d.t}">${tierName(d.t)}</span>`;
const stars = n => `<span class="stars" aria-label="${DIF[n]}">${'★'.repeat(n)}<i>${'★'.repeat(3 - n)}</i></span>`;
const MECH = STEPS[0].opts.map(o => o[0]);
const STYLE = STEPS.filter(s => s.kind === 'pills').flatMap(s => s.opts.map(o => o[0]));
function tags(d, max = 99) {
  const picked = new Set(Object.values(sel).flatMap(s => [...s]));
  const keys = [...MECH, ...STYLE].filter(k => d.lv[k]).sort((a, b) => picked.has(b) - picked.has(a) || d.lv[b] - d.lv[a]);
  return keys.slice(0, max).map(k => `<li class="${picked.has(k) ? 'hit' : ''}">${esc(LABEL[k])}</li>`).join('');
}
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a.at(-1);
function describe(d) {
  const mech = MECH.filter(m => m !== 'Main' && d.lv[m]).sort((a, b) => d.lv[b] - d.lv[a]).slice(0, 4).map(m => LABEL[m]);
  const out = [d.lv.Main ? 'Joga quase só com o Main Deck.' : mech.length ? `Invoca principalmente por ${list(mech)}.` : 'Usa um Extra Deck genérico.'];
  if (d.r.length) out.push(`Os monstros são ${list(d.r.map(r => (RACE_PT[r] || r).toLowerCase()))}${d.a ? ` de ${ATTR[d.a] || d.a}` : ''}.`);
  const strong = STYLE.filter(k => d.lv[k] === 2).map(k => LABEL[k].toLowerCase());
  if (strong.length) out.push(`É forte em ${list(strong.slice(0, 4))}.`);
  return out.join(' ');
}
const art = (d, cls = '') => `<img class="${cls}" src="${artUrl(d.cover)}" alt="" loading="lazy" decoding="async">`;

/* ---------- abertura ---------- */
let heroStage = null;
function railCard(d) {
  return `<a class="mini" href="#/deck/${slug(d.n)}">${art(d)}<span class="mini-name">${esc(d.n)}</span>${tierBadge(d)}</a>`;
}
function renderIntro() {
  const byStrength = (a, b) => b.lists - a.lists;
  $('#railTop').innerHTML = DECKS.filter(d => d.t === 'A').sort(byStrength).map(railCard).join('');
  $('#railBan').innerHTML = DECKS.filter(d => d.t === 'S' && d.b !== 'VAR').map(railCard).join('');
  $('#railCasual').innerHTML = DECKS.filter(d => d.t === 'E' && !d.old).sort(byStrength).slice(0, 24).map(railCard).join('');
  $('#casualCount').textContent = `${DECKS.filter(d => d.t === 'E').length} decks`;
  if (UI.hero) $('#ctaArt').style.backgroundImage = `url("${artUrl(UI.hero[0])}")`;
  const heroIds = ['Ritual', 'Fusion', 'Synchro', 'Main', 'Xyz', 'Link', 'Pendulum'].map(k => UI[k]?.[0]).filter(Boolean);
  fallbackFan($('#heroStage .fallback-fan'), heroIds.slice(1, 6));
  return heroIds;
}
function fallbackFan(el, ids) {
  el.innerHTML = ids.map((id, i) => `<img src="${cardUrl(id)}" alt="" style="--i:${i - (ids.length - 1) / 2}">`).join('');
}
async function startHero(ids) {
  if (heroStage || !webgl) return;
  const m = await load3d();
  if (!m || heroStage || $('#intro').hidden) return;
  heroStage = m.hero($('#heroStage canvas'), ids);
  heroStage.ready.then(ok => ok && $('#heroStage').classList.add('live'));
}
function stopHero() { heroStage?.dispose(); heroStage = null; $('#heroStage').classList.remove('live'); }

/* ---------- perguntas ---------- */
function optionHTML(s, [k, label, hint, race]) {
  const on = sel[s.id].has(k);
  const attrs = `type="button" class="opt" data-s="${s.id}" data-k="${esc(k)}" aria-pressed="${on}"`;
  if (s.kind === 'cards') {
    return `<button ${attrs}><span class="opt-card"><img src="${cardUrl(UI[k][0])}" alt="${esc(UI[k][1])}" loading="lazy" decoding="async"><i class="foil" aria-hidden="true"></i></span><span class="opt-label">${esc(label)}</span></button>`;
  }
  if (s.kind === 'tiles') {
    return `<button ${attrs} aria-label="${esc(label)}, ${race[2]} decks"><span class="opt-tile"><img src="${artUrl(race[0])}" alt="" loading="lazy" decoding="async"><i class="count" aria-hidden="true">${race[2]}</i><i class="foil" aria-hidden="true"></i></span><span class="opt-label">${esc(label)}</span></button>`;
  }
  if (s.kind === 'rows') {
    const c = UI['dif' + k] || UI[k];
    return `<button ${attrs}><span class="opt-dot" style="background-image:url('${artUrl(c[0])}')"></span><span class="row-text"><b>${esc(label)}${s.id === 'dif' ? ' ' + stars(Number(k)) : ''}</b><small>${esc(hint)}</small></span></button>`;
  }
  return `<button ${attrs}><span class="opt-dot" style="background-image:url('${artUrl(UI[k][0])}')"></span><span class="opt-label">${esc(label)}</span></button>`;
}
function renderSteps() {
  $('#steps').innerHTML = STEPS.map((s, i) => `
    <div class="step" data-step="${i + 1}" aria-hidden="true">
      <h1 class="step-title">${s.title}</h1>
      <p class="step-sub">${s.sub}</p>
      <div class="opts ${s.kind}">${s.opts.map(o => optionHTML(s, o)).join('')}</div>
      ${s.kind === 'cards' || s.kind === 'pills' ? `<p class="explain" data-for="${s.id}" aria-live="polite"></p>` : ''}
      ${s.id === 'budget' ? budgetHTML() : ''}
    </div>`).join('');
  STEPS.forEach(s => paintExplain(s.id));
  paintBudget();
}
function budgetHTML() {
  return `<div class="budget" id="budgetBox" hidden>
    <label class="b-head" for="budgetRange"><span>Até quanto?</span><output id="budgetOut"></output></label>
    <input type="range" id="budgetRange" min="0" max="${BUDGETS.length - 1}" step="1" value="${budgetI}">
    <span class="b-scale" aria-hidden="true"><i>Deck barato</i><i>Sem limite</i></span>
    <label class="b-check"><input type="checkbox" id="budgetGeneric"><span><b>Sem contar as cartas genéricas</b><small>Hand traps e cartas que servem em qualquer deck. São as mais caras e dá para trocar por opções baratas.</small></span></label>
    <p class="b-live" id="budgetLive" aria-live="polite"></p>
    <p class="b-note">Soma do Main e do Extra Deck da lista de exemplo, cada carta na versão mais barata do TCGplayer, a ${FX.brl.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} por dólar${FX.date ? ` (cotação de ${new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(new Date(FX.date))})` : ''}. Em lojas brasileiras, como a Liga, o preço muda.</p>
  </div>`;
}
function paintBudget() {
  const box = $('#budgetBox');
  if (!box) return;
  box.hidden = !sel.budget.has('fisico');
  const max = BUDGETS[budgetI];
  $('#budgetOut').textContent = max === Infinity ? 'Sem limite' : money(max);
  $('#budgetRange').setAttribute('aria-valuetext', max === Infinity ? 'sem limite' : `até ${money(max)}`);
  const pool = DECKS.filter(d => (showBanned || d.t !== 'S') && fits(d));
  const cheap = pool.filter(d => !d.nl).sort((a, b) => priceOf(a) - priceOf(b))[0];
  $('#budgetLive').innerHTML = pool.length
    ? `<b>${pool.length} decks</b> cabem${max === Infinity ? '' : ` em ${money(max)}`}.${cheap ? ` O mais barato é ${esc(cheap.n)}, ${money(priceOf(cheap))}.` : ''}`
    : `Nenhum deck cabe em ${money(max)}. Aumente o valor ou não conte as genéricas.`;
}
document.addEventListener('input', e => {
  if (e.target.id === 'budgetRange') { budgetI = Number(e.target.value); paintBudget(); }
  if (e.target.id === 'budgetGeneric') { noGeneric = e.target.checked; paintBudget(); }
});
function paintExplain(id) {
  const el = document.querySelector(`.explain[data-for="${id}"]`);
  if (!el) return;
  const s = STEPS.find(x => x.id === id), o = s.opts.find(x => x[0] === explain[id]);
  el.innerHTML = o ? `<b>${esc(o[1])}</b>${esc(o[2])}<span>Na imagem: ${esc(UI[o[0]][1])}</span>` : `Toque numa opção para ver o que ela significa.`;
  el.classList.toggle('idle', !o);
}
let current = 1;
function showStep(n) {
  $('#steps').dataset.dir = n >= current ? 'fwd' : 'back';
  current = n;
  document.querySelectorAll('.step').forEach(el => {
    const k = Number(el.dataset.step);
    el.classList.toggle('on', k === n);
    el.setAttribute('aria-hidden', String(k !== n));
    el.inert = k !== n;
  });
  const p = $('#progress');
  p.style.setProperty('--p', n / NSTEPS);
  p.setAttribute('aria-valuenow', n);
  p.querySelector('span').textContent = `${n} de ${NSTEPS}`;
  $('#qBack').href = n === 1 ? '#/' : `#/passo/${n - 1}`;
  updateNext();
  scrollTo(0, 0);
}
function updateNext() {
  const btn = $('#qNext'), has = sel[STEPS[current - 1].id].size > 0;
  btn.href = current === NSTEPS ? '#/revelar' : `#/passo/${current + 1}`;
  btn.textContent = current === NSTEPS ? 'Revelar meus decks' : has ? 'Continuar' : 'Pular';
  btn.classList.toggle('ghost', !has && current < NSTEPS);
}
document.addEventListener('click', e => {
  const b = e.target.closest('.opt');
  if (!b) return;
  const s = STEPS.find(x => x.id === b.dataset.s), set = sel[s.id], k = b.dataset.k;
  if (s.mode === 'one' && !set.has(k)) { set.clear(); document.querySelectorAll(`.opt[data-s="${s.id}"]`).forEach(x => x.setAttribute('aria-pressed', 'false')); }
  set.has(k) ? set.delete(k) : set.add(k);
  b.setAttribute('aria-pressed', String(set.has(k)));
  explain[s.id] = k; paintExplain(s.id);
  if (s.id === 'budget') paintBudget();
  updateNext();
});

/* ---------- revelação ---------- */
let revealStage = null;
async function runReveal() {
  closeReveal();
  const top = lastRank.slice(0, 3); // o mesmo ranking da tela de resultado (mesma % nos dois lugares)
  const m = !REDUCED && webgl && top.length ? await load3d() : null;
  if (location.hash !== '#/revelar') return; // a pessoa saiu enquanto carregava
  if (!m) { location.replace('#/resultado'); return; }
  const box = $('#reveal');
  box.hidden = false; box.classList.remove('done');
  document.body.classList.add('lock');
  $('#revealSkip').focus();
  $('#revealTitle').textContent = 'Comprando suas cartas…';
  await document.fonts?.ready;
  if (location.hash !== '#/revelar' || revealStage) return;
  revealStage = m.reveal(box.querySelector('canvas'), top, {
    onDone: () => { box.classList.add('done'); $('#revealTitle').textContent = 'Seus 3 decks mais parecidos com você'; $('#revealGo').focus({ preventScroll: true }); },
    onPick: i => { closeReveal(); history.replaceState(null, '', '#/resultado'); location.hash = `#/deck/${slug(top[i].d.n)}`; },
  });
}
function closeReveal() {
  revealStage?.dispose(); revealStage = null;
  $('#reveal').hidden = true; document.body.classList.remove('lock');
}
$('#revealGo').addEventListener('click', () => { closeReveal(); location.replace('#/resultado'); });
$('#revealSkip').addEventListener('click', () => { closeReveal(); location.replace('#/resultado'); });

/* ---------- resultado ---------- */
function renderResults() {
  lastRank = rank();
  const any = STEPS.some(s => sel[s.id].size);
  $('#resTitle').textContent = any ? 'Esses combinam com você' : 'Os mais fortes liberados';
  const chipLabel = k => k !== 'fisico' ? LABEL[k] : budgetOn() ? `Até ${money(BUDGETS[budgetI])}${noGeneric ? ' sem genéricas' : ''}` : 'Físico, sem limite';
  const chips = STEPS.flatMap((s, i) => [...sel[s.id]].map(k => `<a href="#/passo/${i + 1}">${esc(chipLabel(k))}</a>`));
  $('#picked').innerHTML = chips.length ? chips.join('') : '<a href="#/passo/1">Responder as perguntas</a>';
  const [best, ...rest] = lastRank;
  $('#best').innerHTML = best ? `
    <a class="best-card" href="#/deck/${slug(best.d.n)}">
      <span class="best-art">${art(best.d)}<i class="foil" aria-hidden="true"></i></span>
      <span class="best-info">
        <span class="best-top">${tierBadge(best.d)}${best.pct != null ? `<span class="match"><b>${best.pct}%</b> de afinidade</span>` : ''}</span>
        <span class="best-name">${esc(best.d.n)}</span>
        <ul class="tags">${tags(best.d, 6)}</ul>
        <span class="best-desc">${esc(describe(best.d))}</span>
        <span class="price">${priceTxt(best.d)}</span>
        <span class="best-go">Ver deck e lista</span>
      </span>
    </a>` : budgetOn() ? `<p class="empty">Nenhum deck cabe em ${money(BUDGETS[budgetI])}. <a href="#/passo/${NSTEPS}">Aumente o valor</a> ou não conte as cartas genéricas.</p>`
    : '<p class="empty">Nenhum deck bate com tudo isso. Volte e tire uma ou duas opções.</p>';
  $('#moreTitle').hidden = !rest.length;
  $('#deckList').innerHTML = rest.slice(0, limit).map(({ d, pct }, i) => `
    <li style="--d:${Math.min(i, 10) * 40}ms"><a class="row" href="#/deck/${slug(d.n)}">
      ${art(d, 'row-art')}
      <span class="row-main"><b>${esc(d.n)}</b><ul class="tags">${tags(d, 3)}</ul><span class="price">${priceTxt(d)}</span></span>
      <span class="row-side">${pct != null ? `<b>${pct}%</b>` : ''}${tierBadge(d)}</span>
    </a></li>`).join('');
  $('#more').hidden = rest.length <= limit;
}
$('#showBanned').addEventListener('change', e => { showBanned = e.target.checked; limit = 12; renderResults(); });
$('#more').addEventListener('click', () => { limit += 12; renderResults(); });

/* ---------- página do deck ---------- */
let fanStage = null, backTo = '#/', shownList = null;
async function renderDetail(s) {
  const d = BY_SLUG[s];
  if (!d) { location.replace('#/'); return; }
  const r = lastRank.find(x => x.d === d) || rank().find(x => x.d === d);
  $('#dBar').textContent = d.n;
  $('#dBack').href = backTo;
  $('#dBody').innerHTML = `
    <h1 id="dName">${esc(d.n)}</h1>
    <div class="d-meta">${tierBadge(d)}${r?.pct != null ? `<span class="match"><b>${r.pct}%</b> de afinidade</span>` : ''}</div>
    <ul class="tags big">${tags(d)}</ul>
    <p class="d-desc">${esc(describe(d))}</p>
    <dl class="facts">
      <div><dt>Dificuldade</dt><dd>${stars(d.dif)} ${DIF[d.dif]}</dd></div>
      <div><dt>Monstros</dt><dd>${esc(d.r.map(r => RACE_PT[r] || r).join(', ') || '—')}</dd></div>
      <div><dt>Atributo</dt><dd>${esc(ATTR[d.a] || '—')}</dd></div>
      <div><dt>Preço da lista</dt><dd>${d.nl ? 'Sem lista TCG' : `≈ ${money(d.usd * FX.brl)}`}</dd></div>
    </dl>
    ${d.k.length ? `<h2>Cartas-chave</h2><p class="keys">${d.k.map(esc).join(' · ')}</p>` : ''}
    <div id="dList"><p class="loading">Carregando lista de exemplo…</p></div>`;
  const list = await fetch(`lists/${s}.json`).then(r => r.ok ? r.json() : null).catch(() => null);
  if (!document.getElementById('dList') || $('#dName')?.textContent !== d.n) return;
  shownList = list;
  const keyIds = keyCards(d, list);
  fallbackFan($('#fanStage .fallback-fan'), keyIds);
  if (webgl) load3d().then(m => { if (m && !$('#detail').hidden && $('#dName')?.textContent === d.n) { fanStage?.dispose(); fanStage = m.fan($('#fanStage canvas'), keyIds); fanStage.ready.then(ok => ok && $('#fanStage').classList.add('live')); } });
  $('#dList').innerHTML = !list ? '<p class="loading">Não achamos uma lista de exemplo deste deck.</p>'
    : list.nolist ? whyHTML(d, list) + '<h2>Lista de exemplo</h2><p class="warn">Este deck ainda não tem lista de torneio TCG ou OCG nos sites. Ele só aparece nos torneios do Master Duel, então não dá para mostrar uma lista nem calcular o preço.</p>'
    : whyHTML(d, list) + priceHTML(list.price) + listHTML(list);
}
function priceHTML(p) {
  if (!p) return '';
  const top = p.top.map(([n, usd, amt, g]) => `<li><span>${esc(n)}${amt > 1 ? ` ×${amt}` : ''}${g ? ' <i>genérica</i>' : ''}</span><b>${money(usd * amt * FX.brl)}</b></li>`).join('');
  return `<h2>Quanto custa</h2>
    <div class="cost">
      <p class="cost-big"><b>≈ ${money(p.usd * FX.brl)}</b><span>a lista inteira</span></p>
      <p class="cost-big"><b>≈ ${money(p.own * FX.brl)}</b><span>sem as cartas genéricas</span></p>
    </div>
    ${top ? `<h3>O que mais pesa</h3><ul class="cost-top">${top}</ul>` : ''}
    ${p.np ? `<p class="warn">${p.np} carta${p.np > 1 ? 's' : ''} desta lista ${p.np > 1 ? 'não saíram' : 'não saiu'} no TCG ou ${p.np > 1 ? 'estão' : 'está'} sem preço, então não ${p.np > 1 ? 'entram' : 'entra'} na conta.</p>` : ''}
    <p class="src">Main e Extra Deck da lista abaixo, cada carta na versão mais barata do TCGplayer, a ${FX.brl.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} por dólar. Em lojas brasileiras, como a Liga, o preço muda.</p>`;
}
// cada tag com as cartas da lista de exemplo que a justificam
function whyHTML(d, l) {
  const picked = new Set(Object.values(sel).flatMap(x => [...x]));
  const keys = [...MECH, ...STYLE].filter(k => d.lv[k] && l.why?.[k]).sort((a, b) => picked.has(b) - picked.has(a) || d.lv[b] - d.lv[a]);
  if (!keys.length) return '';
  return `<h2>Por que essas tags</h2>
    <p class="src">${l.nolist ? `Calculadas com ${l.analysed > 1 ? `as ${l.analysed} listas` : 'a lista'} de torneio mais recentes do Master Duel.`
      : `Calculadas com ${l.analysed > 1 ? `as ${l.analysed} listas de torneio TCG/OCG mais recentes` : 'a lista de torneio TCG/OCG mais recente'} do deck. As cartas citadas estão na lista de exemplo abaixo.`}</p>
    <ul class="why">${keys.map(k => `<li class="${picked.has(k) ? 'hit' : ''}"><b>${esc(LABEL[k])}</b><span>${k === 'Main' ? 'Extra Deck só com cartas genéricas ou quase vazio' : l.why[k].map(esc).join(' · ')}</span></li>`).join('')}</ul>`;
}
function keyCards(d, list) {
  if (!list?.main) return [d.cover];
  const all = [...list.main, ...list.extra];
  const ids = d.k.map(n => all.find(c => c[1] === n)?.[0]).filter(Boolean);
  for (const c of list.main) if (ids.length < 5 && !ids.includes(c[0])) ids.push(c[0]);
  return ids.slice(0, 5);
}
function listHTML(l) {
  const count = a => a.reduce((n, c) => n + c[2], 0);
  const picked = Object.values(sel).flatMap(x => [...x]);
  const hit = new Set(picked.flatMap(k => l.why?.[k] || [])); // cartas que justificam o que a pessoa escolheu
  const grid = a => `<div class="cards">${a.map(([id, name, n]) => `<button type="button" class="c${hit.has(name) ? ' hit' : ''}" data-id="${id}" aria-label="${esc(name)}, ${n} cópia${n > 1 ? 's' : ''}"><img src="${cardUrl(id, 200)}" alt="" loading="lazy" decoding="async">${n > 1 ? `<i>×${n}</i>` : ''}</button>`).join('')}</div>`;
  // a API guarda empates como média (3.5 = 3º-4º) e cortes como o tamanho do corte (8, 16, 32)
  const place = l.place === 1 ? 'Campeão' : l.place === 2 ? '2º lugar' : l.place ? `Top ${Math.ceil(l.place)}` : 'Top';
  const date = l.date ? new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(new Date(l.date)) : '';
  return `
    <h2>Lista de exemplo</h2>
    <p class="src">${esc(place)}${l.players ? ` entre ${l.players}` : ''} · ${esc(l.event)} · ${esc(date)} · ${esc(l.format)}${l.player ? ` · por ${esc(l.player)}` : ''}</p>
    ${l.old ? '<p class="warn">Lista antiga: tem cartas que mudaram de status na banlist atual.</p>' : ''}
    ${printHTML(l)}
    <h3>Main Deck <span>${count(l.main)}</span></h3>${grid(l.main)}
    ${l.extra.length ? `<h3>Extra Deck <span>${count(l.extra)}</span></h3>${grid(l.extra)}` : ''}
    ${l.side.length ? `<details><summary>Side Deck <span>${count(l.side)}</span></summary>${grid(l.side)}</details>` : ''}
    <a class="cta outline" href="${esc(l.url)}" target="_blank" rel="noopener">Ver esta lista no site <span aria-hidden="true">↗</span></a>`;
}
/* ---------- imprimir deck: PDF Full HD montado com o motor do YGO Proxies ---------- */
const PRINTER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V3h12v6"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v7H6z"/></svg>';
function printHTML(l) {
  const n = printableRows(l).reduce((t, r) => t + r.n, 0);
  if (!n) return '';
  return `<div class="print-btns"><button type="button" class="cta print-btn" id="printDeck" data-print="hd">${PRINTER}Imprimir deck</button>
    <button type="button" class="cta outline print-btn" data-print="4k">${PRINTER}Imprimir em 4K</button></div>
    <p class="src print-note">PDF A4 com o Main e o Extra Deck (${n} cartas), a 102,5% do tamanho oficial para sobrar margem no corte. Cartas em português quando existem; as outras, em inglês. <b>Imprimir deck</b> sai em Full HD. <b>Imprimir em 4K</b> gera todas as cartas a ~1.200 dpi: o PDF fica cerca de 2× maior e demora mais. Feito pelo <a href="${PROXIES}" target="_blank" rel="noopener">YGO Proxies</a>.</p>`;
}
const printing = $('#printing');
let printJob = null, pdfUrl = null, printQuality = 'hd';
// sair da página no meio joga o PDF fora: o navegador pergunta antes de fechar
addEventListener('beforeunload', e => { if (printJob) { e.preventDefault(); e.returnValue = ''; } });
function printView(state, title, label, note, actions) {
  printing.classList.toggle('done', state === 'done');
  printing.classList.toggle('fail', state === 'fail');
  $('#pTitle').textContent = title;
  $('#pLabel').textContent = label;
  $('#pNote').innerHTML = note;
  $('#pActions').innerHTML = actions;
}
function savePdf(url, file) {
  const a = document.createElement('a');
  a.href = url; a.download = file;
  document.body.appendChild(a); a.click(); a.remove();
}
const printButtons = on => document.querySelectorAll('[data-print]').forEach(b => { b.disabled = !on; });
async function printDeck(quality = printQuality) {
  const list = shownList;
  if (!list || printJob) return;
  printQuality = quality;
  const job = printJob = new AbortController();
  printButtons(false);
  if (pdfUrl) { URL.revokeObjectURL(pdfUrl); pdfUrl = null; }
  printing.style.setProperty('--p', 0);
  printView('load', quality === '4k' ? 'Baixando deck em 4K…' : 'Baixando deck…', 'Buscando as cartas no YGO Proxies…',
    `<b class="p-stay">Não saia nem feche esta página até o PDF baixar.</b> A primeira vez que uma carta é gerada leva alguns segundos${quality === '4k' ? ' (no 4K, um pouco mais)' : ''}; depois ela sai na hora.`,
    '<button type="button" class="cta ghost" data-p="cancel">Cancelar</button>');
  if (!printing.open) printing.showModal();
  try {
    const res = await buildDeckPdf(list, { signal: job.signal, quality, onProgress: p => {
      if (job.signal.aborted) return;
      $('#pLabel').textContent = p.label;
      printing.style.setProperty('--p', p.done / Math.max(1, p.total));
    } });
    if (job.signal.aborted) return;
    const file = `${slug(list.deck)}-proxies${quality === '4k' ? '-4k' : ''}.pdf`;
    pdfUrl = URL.createObjectURL(new Blob([res.bytes], { type: 'application/pdf' }));
    savePdf(pdfUrl, file);
    const left = res.skipped.length ? `<p class="warn">Ficaram de fora porque o YGO Proxies não conseguiu gerar: ${res.skipped.map(esc).join(', ')}.</p>` : '';
    printView('done', 'PDF pronto!', `${res.cards} cartas em ${res.pages} ${res.pages === 1 ? 'folha' : 'folhas'} A4`,
      `${left}O download começou sozinho. Se não apareceu, toque em Baixar PDF. Na impressora, use tamanho real (100%), sem “ajustar à página”.`,
      `<a class="cta" href="${pdfUrl}" download="${esc(file)}">Baixar PDF</a><button type="button" class="cta ghost" data-p="close">Fechar</button>`);
  } catch (e) {
    if (job.signal.aborted) return;
    const msg = e instanceof TypeError ? 'Não consegui falar com o YGO Proxies. Confira a internet e tente de novo.' : e.message || 'Falha ao montar o PDF.';
    printView('fail', 'Não deu para baixar', msg, '',
      '<button type="button" class="cta" data-p="retry">Tentar de novo</button><button type="button" class="cta ghost" data-p="close">Fechar</button>');
  } finally {
    if (printJob === job) printJob = null;
    printButtons(true);
  }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-print]'); if (b) printDeck(b.dataset.print); });
$('#pActions').addEventListener('click', e => {
  const act = e.target.closest('[data-p]')?.dataset.p;
  if (act === 'cancel' || act === 'close') printing.close();
  else if (act === 'retry') printDeck();
});
printing.addEventListener('close', () => { printJob?.abort(); printJob = null; printButtons(true); });

// carta ampliada
const zoom = $('#zoom');
document.addEventListener('click', e => {
  const c = e.target.closest('.cards .c');
  if (c) { zoom.querySelector('img').src = cardUrl(c.dataset.id); zoom.querySelector('img').alt = c.getAttribute('aria-label'); zoom.showModal(); }
});
zoom.addEventListener('click', () => zoom.close());
$('#share').addEventListener('click', async () => {
  const data = { title: document.title, text: `Olha esse deck: ${$('#dBar').textContent}`, url: location.href };
  if (navigator.share) { try { await navigator.share(data); } catch { /* cancelado */ } return; }
  await navigator.clipboard?.writeText(location.href);
  $('#share').classList.add('copied'); setTimeout(() => $('#share').classList.remove('copied'), 1600);
});

/* ---------- tier list ---------- */
function renderTiers() {
  if ($('#tierRows').childElementCount) return;
  $('#tierRows').innerHTML = ['S', 'A', 'B', 'C', 'D', 'E'].map(t => `
    <section class="tier-row"><h2 class="tier-tag t${t}">${t}<small>${t === 'S' ? 'proibido' : t === 'E' ? 'casual' : 'liberado'}</small></h2>
      <div class="tier-decks">${DECKS.filter(d => d.t === t).map(d => `<a href="#/deck/${slug(d.n)}" title="${esc(d.n)}">${art(d)}<span>${esc(d.n)}</span></a>`).join('')}</div>
    </section>`).join('');
}

/* ---------- rotas ---------- */
const screens = ['intro', 'quiz', 'results', 'detail', 'tiers'];
function show(id) {
  screens.forEach(s => {
    const el = document.getElementById(s), on = s === id;
    if (el.hidden !== on) return;
    el.hidden = !on;
    if (on) { el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); }
  });
}
function route() {
  const h = location.hash || '#/';
  const [, a, b] = h.match(/^#\/([^/]*)\/?(.*)$/) || [];
  if (a !== 'revelar') closeReveal();
  if (a !== 'deck') { fanStage?.dispose(); fanStage = null; $('#fanStage').classList.remove('live'); }
  if (a === 'passo') { stopHero(); show('quiz'); showStep(Math.min(NSTEPS, Math.max(1, Number(b) || 1))); }
  else if (a === 'revelar') { stopHero(); show('results'); renderResults(); runReveal(); }
  else if (a === 'resultado') { stopHero(); show('results'); renderResults(); backTo = '#/resultado'; }
  else if (a === 'deck') { stopHero(); show('detail'); renderDetail(b); scrollTo(0, 0); }
  else if (a === 'tier-list') { stopHero(); show('tiers'); renderTiers(); backTo = '#/tier-list'; scrollTo(0, 0); }
  else { show('intro'); backTo = '#/'; startHero(heroIds); }
  if (a !== 'deck' && a !== 'passo') scrollTo(0, 0);
}
addEventListener('hashchange', route);

renderSteps();
const heroIds = renderIntro();
route();

/* ---------- vídeo de abertura: mostra como baixar um deck pela tier list ---------- */
// abre sempre que alguém entra no site; só fecha no X (Esc e toque fora não fecham)
const introDlg = $('#introVideo'), introVid = $('#ivVideo');
introDlg.addEventListener('cancel', e => e.preventDefault());
$('#ivClose').addEventListener('click', () => introDlg.close());
introDlg.addEventListener('close', () => { introVid.pause(); document.body.classList.remove('video-lock'); });
introDlg.showModal();
document.body.classList.add('video-lock');
introVid.play().catch(() => { introVid.controls = true; }); // autoplay bloqueado (modo economia): mostra o play
