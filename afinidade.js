// Motor do quiz detalhado, sem tela: cada resposta recalcula a chance de cada deck e a próxima pergunta é a que mais tira dúvida.
// Resposta: { type, opts, pick } — opts são nomes de deck ou chaves de tag; pick é o índice escolhido.
export const MECH = ['Fusion', 'Synchro', 'Xyz', 'Link', 'Ritual', 'Pendulum', 'Main', 'Tribute', 'Flip', 'Spirit', 'Union', 'Toon', 'Normal'];
const PLAY = ['combo', 'controle', 'traps', 'stun', 'otk', 'burn', 'cemiterio', 'segundo', 'direto', 'gigantes', 'tokens', 'sorte', 'banidos'];
const ANSWER = ['negar', 'destruir', 'banir', 'devolver', 'roubar', 'virar', 'enfraquecer', 'posicao', 'mao', 'moinho', 'gyhate', 'bloquear'];
const CARDS = ['equip', 'campo', 'continuas', 'contra', 'inafetado', 'protecao', 'vida', 'pagar', 'contadores', 'descarte'];
const ALL = [...MECH, ...PLAY, ...ANSWER, ...CARDS];
export const NOW = ['negar', 'destruir', 'banir', 'devolver', 'roubar', 'virar', 'enfraquecer', 'posicao', 'bloquear'];
export const WIN = ['otk', 'burn', 'controle', 'gigantes', 'direto', 'stun', 'moinho', 'sorte'];
export const HATE = ['Fusion', 'Synchro', 'Xyz', 'Link', 'Ritual', 'Pendulum', 'combo', 'controle', 'stun', 'burn', 'cemiterio', 'traps', 'descarte', 'segundo', 'pagar', 'sorte'];
export const TYPES = ['monstros', 'efeitos', 'mesas', 'maos', 'invocacao', 'odeia', 'agora', 'turno', 'vencer'];
const BY_DECK = ['monstros', 'efeitos', 'mesas', 'maos'];
export const SIZES = [12, 15, 20];

// semelhança entre dois decks num grupo de tags; o vetor de cada deck é guardado, senão a primeira pergunta demora no Chromebook
const cos = keys => {
  const unit = new WeakMap(), vec = d => {
    let v = unit.get(d);
    if (!v) { v = Float64Array.from(keys, k => d.lv[k] || 0); const n = Math.hypot(...v) || 1; unit.set(d, v = v.map(x => x / n)); }
    return v;
  };
  return (a, b) => { const x = vec(a), y = vec(b); let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * y[i]; return s; };
};
const mech = cos(MECH), play = cos(PLAY), reply = cos([...ANSWER, ...CARDS]), all = cos(ALL);
const race = (a, b) => Math.max(0, ...a.r.map((r, i) => { const j = b.r.indexOf(r); return j < 0 ? 0 : [1, 0.75, 0.5][i] * [1, 0.75, 0.5][j]; }));
export const turnSize = d => (d.lv.combo || 0) / 2 * 0.6 + (d.dif - 1) / 2 * 0.4;

// quanto a opção `o` agrada quem combina com o deck `d` (0 a 1)
const FIT = {
  monstros: (d, o) => race(d, o) * 0.6 + (d.a && d.a === o.a ? 0.2 : 0) + mech(d, o) * 0.2,
  efeitos: (d, o) => reply(d, o) * 0.7 + play(d, o) * 0.3,
  mesas: (d, o) => all(d, o) * 0.5 + mech(d, o) * 0.5,
  maos: (d, o) => play(d, o) * 0.5 + race(d, o) * 0.3 + mech(d, o) * 0.2,
  odeia: (d, k) => 1 - (d.lv[k] || 0) / 2,
  turno: (d, k) => 1 - Math.abs(turnSize(d) - k),
};
const tagFit = (d, k) => (d.lv[k] || 0) / 2;
const SHARP = { monstros: 4.5, efeitos: 4.5, mesas: 5, maos: 4.5, turno: 4, odeia: 2.6 };

// peso de cada opção para todos os decks de uma vez, guardado: a conta só é feita na primeira vez que a opção aparece
const stores = new WeakMap();
function column(decks, type, o) {
  let st = stores.get(decks);
  if (!st) stores.set(decks, st = { name: new Map(decks.map(d => [d.n, d])), col: new Map() });
  const key = type + '|' + o;
  if (!st.col.has(key)) {
    const fit = FIT[type] || tagFit, b = SHARP[type] || 3.2, to = BY_DECK.includes(type) ? st.name.get(o) : o;
    st.col.set(key, Float64Array.from(decks, d => Math.exp(b * fit(d, to))));
  }
  return st.col.get(key);
}
// chance de cada opção ser a escolhida, para cada deck
function odds(decks, q) {
  const cols = q.opts.map(o => column(decks, q.type, o)), out = cols.map(() => new Float64Array(decks.length));
  for (let i = 0; i < decks.length; i++) { let sum = 0; for (const c of cols) sum += c[i]; cols.forEach((c, j) => { out[j][i] = c[i] / sum; }); }
  return out;
}

// afinidade: média (geométrica) de quanto cada resposta combina com o deck, comparada ao deck que mais combina com ela.
// Responder mais perguntas não sobe a nota sozinho: só deixa a ordem mais certa.
export function affinity(decks, answers) {
  const sum = new Float64Array(decks.length);
  for (const q of answers) {
    const p = odds(decks, q)[q.pick], top = Math.max(...p);
    p.forEach((x, i) => { sum[i] += Math.log(x / top); });
  }
  const best = Math.max(...sum), w = Array.from(sum, x => Math.exp(x - best)), tot = w.reduce((a, x) => a + x, 0);
  return decks.map((d, i) => ({ d, p: w[i] / tot, pct: answers.length ? Math.round(Math.exp(sum[i] / answers.length * 0.6) * 100) : null }));
}
// quantos decks ainda estão no páreo (tamanho efetivo da lista de candidatos)
export const inGame = list => Math.max(5, Math.round(Math.exp(-list.reduce((a, x) => a + (x.p > 0 ? x.p * Math.log(x.p) : 0), 0))));

function gain(decks, now, q) { // quanta dúvida a pergunta tira, em média
  let out = 0;
  for (const col of odds(decks, q)) {
    let tot = 0;
    for (let i = 0; i < col.length; i++) { const p = now[i].p; if (p < 1e-5) continue; tot += p * col[i]; out += p * col[i] * Math.log(col[i]); }
    if (tot) out -= tot * Math.log(tot);
  }
  return out;
}
const sample = (arr, n, rnd) => { const a = [...arr]; for (let i = 0; i < n && i < a.length; i++) { const j = i + Math.floor(rnd() * (a.length - i)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
function draw(pool, n, rnd) { // sorteia decks com mais peso para os que estão na frente
  const left = pool.map(x => ({ n: x.d.n, w: Math.pow(x.p, 0.6) })), out = [];
  while (out.length < n && left.length) {
    let r = rnd() * left.reduce((a, x) => a + x.w, 0), i = 0;
    while (i < left.length - 1 && (r -= left[i].w) > 0) i++;
    out.push(left.splice(i, 1)[0].n);
  }
  return out;
}

// tudo que dá para escolher nas perguntas de lista fechada (só o que algum deck usa)
const LISTS = { invocacao: MECH, odeia: HATE, agora: NOW, vencer: WIN };
export const options = (decks, type) => (LISTS[type] || []).filter(t => decks.some(d => d.lv[t]));

// próxima pergunta. `can(d)` diz quais decks podem aparecer na tela (têm ficha e não são proibidos)
// `type` força o tipo, `not` evita um tipo e `avoid` evita decks que já estão na tela (janela "Outras opções")
export function nextQuestion(decks, answers, { can = () => true, rnd = Math.random, type: only, not, avoid = [] } = {}) {
  const now = affinity(decks, answers), k = answers.length, last = answers.at(-1)?.type;
  const uses = Object.fromEntries(TYPES.map(t => [t, answers.filter(q => q.type === t).length]));
  const seen = new Set(answers.filter(q => BY_DECK.includes(q.type)).flatMap(q => q.opts)), duel = k >= 15;
  let pool = now.filter(x => can(x.d)).sort((a, b) => b.p - a.p);
  if (duel) pool = pool.slice(0, 12); // duelo final: só entre os finalistas
  const fresh = pool.filter(x => !seen.has(x.d.n)); let decksFrom = duel || fresh.length < 12 ? pool : fresh;
  const missing = TYPES.filter(t => !uses[t]);
  let types = duel ? BY_DECK : k < 12 && missing.length >= 12 - k ? missing : TYPES; // nas 12 primeiras, todo tipo aparece
  if (types.length > 1) types = types.filter(t => t !== last);
  if (only) types = [only];
  else if (not) types = types.some(t => t !== not) ? types.filter(t => t !== not) : (duel ? BY_DECK : TYPES).filter(t => t !== not && t !== last);
  if (avoid.length) { const other = decksFrom.filter(x => !avoid.includes(x.d.n)); if (other.length >= 6) decksFrom = other; }
  const sets = { turno: () => [0, 0.5, 1] };
  for (const t in LISTS) { const every = options(decks, t); sets[t] = () => sample(every, t === 'invocacao' || t === 'odeia' ? 4 : 3, rnd); }
  let best = null;
  for (const type of types) {
    const old = answers.filter(q => q.type === type).map(q => [...q.opts].sort().join());
    if (type === 'turno' && old.length) continue; // é sempre a mesma pergunta: só uma vez
    for (let i = 0; i < (type === 'turno' ? 1 : 24); i++) {
      const opts = sets[type] ? sets[type]() : draw(decksFrom, 3, rnd);
      if (opts.length < 3 || old.includes([...opts].sort().join())) continue;
      const g = gain(decks, now, { type, opts }) / (1 + 0.45 * uses[type]);
      if (!best || g > best.g) best = { type, opts, g };
    }
  }
  return best && { type: best.type, opts: best.opts, duel };
}

// respostas que mais aproximam o deck da pessoa, da mais forte para a mais fraca (para o "combina com você")
export function reasons(decks, answers, d) {
  const i = decks.indexOf(d);
  return answers.map(q => ({ q, k: odds(decks, q)[q.pick][i] * q.opts.length })).filter(x => x.k > 1.25).sort((a, b) => b.k - a.k).map(x => x.q);
}
