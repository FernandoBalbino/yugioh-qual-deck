// Marca no texto oficial em português o que a carta faz, para dar para ler de relance: ação em destaque e, com mais força, o que trava o oponente (floodgate).
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const END = '[^.;:,\\n●(]';
const LOCK = [
  // quem não pode: o oponente, os monstros dele ou os dois jogadores
  `nenhum (?:dos )?(?:duelistas?|jogador(?:es)?) pode ${END}{0,75}`, `qualquer card [^.;:\\n●]{0,95}, em vez disso, é banid[oa]`, `deve descartar ${END}{0,20} ou o efeito é negado`,
  `(?:seu oponente|(?:os |todos os )?(?:outros )?monstros (?:d[oe] seu oponente|que seu oponente controla)|cada (?:duelista|jogador)|(?:os|ambos os) (?:duelistas|jogadores))${END}{0,60}?(?<!que) (?:não pode[m]?|só pode[m]?)(?! ser destru)${END}{0,75}`,
  `(?:monstros|cards|cartas|efeitos)${END}{0,60}(?<!que) não podem ser (?:ativad|adicionad|Invocad|enviad)[oa]s${END}{0,50}`, `monstros${END}{0,40}(?<!que você controla) não podem (?:atacar|ativar|mudar)${END}{0,40}`, `monstros${END}{0,45} são colocados em Posição de Defesa`, `nem Invocar por Invocação-Especial${END}{0,40}`, `efeito de monstro ativado pelo seu oponente se torna`,
  `não é possível ${END}{0,70}`, `(?:é|são) banid[oa]s? em vez disso`, `(?<!você )não podem? ativar (?:efeitos|cards|Magias|Armadilhas|os efeitos)${END}{0,60}`, `(?<!você )não podem? Invocar monstros${END}{0,45}`,
  `(?:zona|zonas)${END}{0,40}não pode(?:m)? ser usadas?`, `pul[ea][rm]? ${END}{0,30}oponente`,
];
const DO = 'negue|destrua|bana|devolva|embaralhe|tome o controle|compre|cause|envie|equipe|anexe|descarte|reduza|inflija|roube';
const DOING = 'negar|destruir|banir|devolver|embaralhar|tomar o controle|comprar|causar|enviar|equipar|anexar|adicionar|Invocar';
const KEY = [
  `(?:${DO})(?:-[a-z]+)?(?: ${END}{0,58})?`, `Invoque(?:-[a-z]+)?${END}{0,60}?por Invocação-[A-Za-zÀ-ú]+`, `Invoque(?:-[a-z]+)? por Invocação-[A-Za-zÀ-ú]+`, `adicione(?:-[a-z]+)? ${END}{0,70}?à sua mão`,
  `(?:ganha|perde|perdem|ganham) [\\d.]+ de (?:ATK|DEF)(?:\\/DEF| e DEF)?`, `ATK${END}{0,30} se torna[m]? 0`, `não pode(?:m)? ser (?:destruíd|escolhid|banid|alvo|Tributad)${END}{0,55}`, `atacar (?:seu oponente )?diretamente|atacar todos os monstros${END}{0,30}`,
  `(?:mude|muda|mudar)(?:-[a-z]+)? ${END}{0,45}?(?:face para baixo|Posição de (?:Defesa|Batalha|Ataque))`, `pode(?:m)? realizar ${END}{0,40}`, `você vence o Duelo`,
];
const all = list => new RegExp(list.map(x => `(?<![A-Za-zÀ-ú"])(?:${x})`).join('|'), 'gi');
const RE = { lock: all(LOCK), key: all(KEY), may: new RegExp(`você (?:também )?pode ((?:${DOING})\\b${END}{0,58})`, 'gi') };
const trim = (s, cut) => (cut ? s.replace(/\s+\S*$/, '') : s.trimEnd()).replace(/(?:\s+(?:e|ou|de|do|da|dos|das|que|com|por|no|na|em|a|o|os|as|um|uma|para|se|seu|sua|seus|suas|até|ao|à|cujo|durante))+$/i, ''); // não termina no meio da frase

export function spans(text) {
  const out = [], put = (a, s, cls) => { s = trim(s, /[A-Za-zÀ-ú0-9"&-]/.test(text[a + s.length] || '')); if (s.length > 4 && !out.some(o => a < o[1] && a + s.length > o[0])) out.push([a, a + s.length, cls]); };
  for (const m of text.matchAll(RE.lock)) put(m.index, m[0], /alvos? de efeitos/i.test(m[0] + text.slice(m.index + m[0].length, m.index + m[0].length + 40).split(/[.;,]/)[0]) ? 'key' : 'lock'); // proteger contra alvo não trava o jogo
  for (const m of text.matchAll(RE.may)) { // "você pode banir 2 cards; ..." é o custo, não o efeito: só marca quando a frase acaba ali
    const a = m.index + m[0].length - m[1].length, next = text.slice(a).match(/[.;:]/)?.[0];
    if (next !== ';') put(a, m[1], 'key');
  }
  for (const m of text.matchAll(RE.key)) {
    const before = text.slice(0, m.index).split(/[.\n●]/).pop(); // "Negue ..." sem ativação antes (nem ":" nem ";") é efeito contínuo: trava
    put(m.index, m[0], /^negue/i.test(m[0]) && !/[:;]/.test(before) && !/^\s*(quando|se|escolha|ofereça|ative|selecione|revele)\b/i.test(before) && /monstros|qualquer|todos/i.test(m[0]) ? 'lock' : 'key');
  }
  return out.sort((a, b) => a[0] - b[0]);
}
export function mark(text) {
  let at = 0, html = '';
  for (const [a, b, cls] of spans(text)) { html += esc(text.slice(at, a)) + `<mark class="${cls}">${esc(text.slice(a, b))}</mark>`; at = b; }
  return html + esc(text.slice(at));
}
