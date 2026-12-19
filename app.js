// Qual deck combina com você? — filtros rápidos + ranking por afinidade
const DECKS = window.DECKS || [];

// mode: 'any' = basta um (melhor nota do grupo), 'all' = média das escolhas
const GROUPS = [
  { id: 'mech', title: 'Como você quer invocar?', mode: 'any', opts: [
    ['Fusion', 'Fusão', 'junta monstros num mais forte', 'fusion'],
    ['Synchro', 'Sincro', 'soma níveis com um Regulador', 'synchro'],
    ['Xyz', 'Xyz', 'empilha monstros do mesmo nível', 'xyz'],
    ['Link', 'Link', 'transforma monstros em setas', 'link'],
    ['Ritual', 'Ritual', 'magia + oferenda chamam o chefão', 'ritual'],
    ['Pendulum', 'Pêndulo', 'monstros que viram magia e voltam', 'pendulum'],
    ['Main', 'Só Main Deck', 'quase não usa o Extra Deck', 'main'],
  ] },
  { id: 'style', title: 'Seu jeito de jogar', mode: 'all', opts: [
    ['combo', 'Combo', 'invoca muita coisa num turno só'],
    ['controle', 'Controle', 'responde no turno do oponente'],
    ['traps', 'Armadilhas', 'cartas viradas esperando a hora'],
    ['stun', 'Travar o oponente', 'impede o outro de jogar'],
    ['otk', 'Bater forte', 'ATK alto e ataques pesados'],
    ['burn', 'Dano direto', 'tira LP sem precisar atacar'],
    ['cemiterio', 'Usar o Cemitério', 'reaproveita o que já foi usado'],
  ] },
  { id: 'inter', title: 'O que fazer com as cartas do oponente', mode: 'all', opts: [
    ['negar', 'Negar', 'cancela efeitos e invocações'],
    ['destruir', 'Destruir', 'manda as cartas dele pro Cemitério'],
    ['banir', 'Banir', 'tira as cartas do jogo de vez'],
    ['devolver', 'Devolver', 'manda de volta pra mão ou deck'],
    ['roubar', 'Roubar', 'usa os monstros do oponente'],
  ] },
  { id: 'race', title: 'Visual dos monstros', mode: 'any', opts: [] },
  { id: 'dif', title: 'Dificuldade', mode: 'one', opts: [
    ['1', 'Fácil', 'dá pra jogar sem decorar combo'],
    ['2', 'Médio', 'algumas linhas pra aprender'],
    ['3', 'Difícil', 'combos longos, muita decisão'],
  ] },
];
const RACE_ORDER = ['Dragões', 'Guerreiros', 'Magos', 'Fadas e anjos', 'Demônios', 'Máquinas', 'Bestas', 'Zumbis', 'Criaturas do mar', 'Insetos e plantas', 'Dinossauros', 'Psíquicos', 'Elementais', 'Deuses', 'Outros'];
const races = new Set(DECKS.flatMap(d => d.r));
GROUPS[3].opts = RACE_ORDER.filter(r => races.has(r)).map(r => [r, r, '']);

const LABEL = Object.fromEntries(GROUPS.flatMap(g => g.opts.map(([k, l]) => [k, l])));
const MECH_CLASS = Object.fromEntries(GROUPS[0].opts.map(o => [o[0], o[3]]));
const ATTR = { LIGHT: 'LUZ', DARK: 'TREVAS', FIRE: 'FOGO', WATER: 'ÁGUA', EARTH: 'TERRA', WIND: 'VENTO', DIVINE: 'DIVINO' };
const TIER_RANK = { A: 0, B: 1, C: 2, D: 3, S: 4 };
const DIF = ['', 'Fácil', 'Médio', 'Difícil'];
const PAGE = 24;

const sel = Object.fromEntries(GROUPS.map(g => [g.id, new Set()]));
let showBanned = false, limit = PAGE;

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function renderGroups() {
  $('#groups').innerHTML = GROUPS.map((g, gi) => `
    <fieldset class="group" style="--i:${gi}">
      <legend>${g.title}${g.mode === 'any' ? '<small>pode marcar vários</small>' : ''}</legend>
      <div class="chips ${g.id === 'race' ? 'compact' : ''}">
        ${g.opts.map(([k, l, hint, cls]) => `
          <button type="button" class="chip" data-g="${g.id}" data-k="${esc(k)}" aria-pressed="false">
            ${cls ? `<i class="dot ${cls}" aria-hidden="true"></i>` : ''}
            <span class="chip-t">${esc(l)}</span>${hint ? `<span class="chip-h">${esc(hint)}</span>` : ''}
          </button>`).join('')}
      </div>
    </fieldset>`).join('');
}

// nota 0..1 de um deck para um grupo
function groupScore(d, g) {
  const s = sel[g.id];
  if (!s.size) return null;
  const vals = [...s].map(k => {
    if (g.id === 'race') return d.r[0] === k ? 1 : d.r.includes(k) ? 0.75 : 0;
    if (g.id === 'dif') return [1, 0.4, 0][Math.abs(d.dif - Number(k))];
    return (d.lv[k] || 0) / 2;
  });
  return g.mode === 'all' ? vals.reduce((a, b) => a + b, 0) / vals.length : Math.max(...vals);
}

function rank() {
  const active = GROUPS.filter(g => sel[g.id].size);
  const pool = DECKS.filter(d => showBanned || d.t !== 'S');
  if (!active.length) return pool.map(d => ({ d, score: null })).sort((a, b) => TIER_RANK[a.d.t] - TIER_RANK[b.d.t]);
  return pool
    .map(d => ({ d, score: active.reduce((a, g) => a + groupScore(d, g), 0) / active.length }))
    .filter(x => x.score > 0.05)
    .sort((a, b) => b.score - a.score || TIER_RANK[a.d.t] - TIER_RANK[b.d.t] || b.d.lists - a.d.lists);
}

function describe(d) {
  const mech = ['Fusion', 'Synchro', 'Xyz', 'Link', 'Ritual', 'Pendulum'].filter(m => d.lv[m]).sort((a, b) => d.lv[b] - d.lv[a]).map(m => LABEL[m]);
  const parts = [];
  parts.push(d.lv.Main ? 'Joga quase só com o Main Deck.' : mech.length ? `Invoca principalmente por ${list(mech)}.` : 'Usa Extra Deck genérico.');
  if (d.r.length) parts.push(`Monstros: ${list(d.r.map(r => r.toLowerCase()))}${d.a ? ` de ${ATTR[d.a] || d.a}` : ''}.`);
  const strong = ['negar', 'destruir', 'banir', 'devolver', 'roubar', 'cemiterio', 'traps', 'stun', 'burn', 'otk', 'combo', 'controle'].filter(k => d.lv[k] === 2).map(k => LABEL[k].toLowerCase());
  if (strong.length) parts.push(`Forte em: ${list(strong.slice(0, 4))}.`);
  return parts.join(' ');
}
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a.at(-1);

function tags(d) {
  const picked = new Set(Object.values(sel).flatMap(s => [...s]));
  const keys = ['Fusion', 'Synchro', 'Xyz', 'Link', 'Ritual', 'Pendulum', 'Main', 'combo', 'controle', 'traps', 'stun', 'otk', 'burn', 'cemiterio', 'negar', 'destruir', 'banir', 'devolver', 'roubar'].filter(k => d.lv[k]);
  return keys.map(k => `<li class="tag ${MECH_CLASS[k] ? 'm ' + MECH_CLASS[k] : ''} ${picked.has(k) ? 'hit' : ''} ${d.lv[k] === 2 ? 'strong' : ''}">${esc(LABEL[k])}</li>`).join('');
}

function card({ d, score }, i) {
  const pct = score === null ? '' : `<span class="match" style="--p:${Math.round(score * 100)}">${Math.round(score * 100)}%</span>`;
  const badge = d.t === 'S' ? `<span class="tier S">S · proibido${d.b ? ` · ${d.b}` : ''}</span>` : `<span class="tier ${d.t}">Tier ${d.t}</span>`;
  return `
  <article class="deck ${d.t === 'S' ? 'banned' : ''}" style="--d:${Math.min(i, 12) * 35}ms">
    <div class="art">
      <img src="${esc(d.img.replace('width=240', 'width=420'))}" alt="" loading="lazy" decoding="async" onerror="this.closest('.art').classList.add('noimg')">
      ${badge}${pct}
    </div>
    <div class="body">
      <h3>${esc(d.n)}</h3>
      <ul class="tags">${tags(d)}</ul>
      <p class="desc">${esc(describe(d))}</p>
      ${d.k.length ? `<p class="key"><span>Cartas-chave</span>${d.k.map(esc).join(' · ')}</p>` : ''}
      <div class="meta">
        <span class="dif" title="Dificuldade estimada"><i class="bars l${d.dif}" aria-hidden="true"><b></b><b></b><b></b></i>${DIF[d.dif]}</span>
        <a href="${esc(d.url)}" target="_blank" rel="noopener">Ver listas <span aria-hidden="true">↗</span></a>
      </div>
    </div>
  </article>`;
}

function render() {
  const ranked = rank();
  const any = GROUPS.some(g => sel[g.id].size);
  $('#resultsTitle').textContent = any ? 'Decks que combinam com você' : showBanned ? 'Todos os decks' : 'Mais fortes liberados';
  $('#resultsInfo').textContent = any
    ? `${ranked.length} deck${ranked.length === 1 ? '' : 's'} com afinidade, do mais parecido pro menos`
    : 'Marque o que você curte ao lado e a lista se ajusta';
  $('#grid').innerHTML = ranked.length
    ? ranked.slice(0, limit).map(card).join('')
    : '<p class="empty">Nenhum deck bate com tudo isso. Tire uma opção ou duas.</p>';
  $('#more').hidden = ranked.length <= limit;
  const jump = $('#jump');
  jump.hidden = !any || resultsInView;
  jump.textContent = `Ver ${ranked.length} deck${ranked.length === 1 ? '' : 's'} ↓`;
}

document.addEventListener('click', e => {
  const chip = e.target.closest('.chip');
  if (chip) {
    const g = GROUPS.find(x => x.id === chip.dataset.g), s = sel[g.id], k = chip.dataset.k;
    if (g.mode === 'one' && !s.has(k)) {
      s.clear();
      document.querySelectorAll(`.chip[data-g="${g.id}"]`).forEach(c => c.setAttribute('aria-pressed', 'false'));
    }
    s.has(k) ? s.delete(k) : s.add(k);
    chip.setAttribute('aria-pressed', String(s.has(k)));
    limit = PAGE;
    render();
  }
});
$('#showBanned').addEventListener('change', e => { showBanned = e.target.checked; limit = PAGE; render(); });
$('#clear').addEventListener('click', () => {
  Object.values(sel).forEach(s => s.clear());
  document.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', 'false'));
  limit = PAGE;
  render();
});
$('#more').addEventListener('click', () => { limit += PAGE; render(); });

// no celular, o atalho "Ver N decks" some quando os resultados já estão na tela
let resultsInView = false;
new IntersectionObserver(([e]) => {
  resultsInView = e.isIntersecting || e.boundingClientRect.top < 0;
  $('#jump').hidden = resultsInView || !GROUPS.some(g => sel[g.id].size);
}).observe($('.results'));

renderGroups();
render();
