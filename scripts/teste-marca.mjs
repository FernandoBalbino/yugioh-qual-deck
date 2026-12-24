// Confere o destaque dos efeitos: o que trava o oponente sai como trava, o custo não é marcado e o texto não muda.
// Uso: node scripts/teste-marca.mjs
import assert from 'node:assert/strict';
import { mark, spans } from '../marca.js';
const has = (t, cls, part) => assert.ok(spans(t).some(([a, b, c]) => c === cls && t.slice(a, b).includes(part)), `${cls}: ${part}\n${JSON.stringify(spans(t).map(([a, b, c]) => [c, t.slice(a, b)]))}`);
has('Nenhum duelista pode Invocar monstros por Invocação-Especial.', 'lock', 'Nenhum duelista pode Invocar monstros');
has('Qualquer card enviado para o Cemitério, em vez disso, é banido.', 'lock', 'é banido');
has('Negue os efeitos dos monstros com a face para cima no campo que foram Invocados por Invocação-Especial do Deck Adicional.', 'lock', 'Negue os efeitos');
has('Seu oponente não pode ativar cards ou efeitos durante a Fase de Batalha.', 'lock', 'não pode ativar');
has('Quando seu oponente ativar um card ou efeito (Efeito Rápido): você pode negar a ativação e, se isso acontecer, destrua o card.', 'key', 'negar a ativação');
has('Você pode banir até 2 monstros do seu Cemitério e, depois, escolha esse número de Magias/Armadilhas que seu oponente controla; destrua-as.', 'key', 'destrua-as');
const custo = 'Você pode banir 2 cards do seu Cemitério; compre 1 card.';
assert.ok(!spans(custo).some(([a]) => a < 40), 'o custo não pode ser marcado'); has(custo, 'key', 'compre 1 card');
assert.ok(!spans('Você não pode Invocar monstros por Invocação-Especial pelo resto deste turno.').some(s => s[2] === 'lock'), 'restrição sua não é trava no oponente');
const t = 'Destrua "A & B" <x>.'; assert.equal(mark(t).replace(/<\/?mark[^>]*>/g, ''), 'Destrua &quot;A &amp; B&quot; &lt;x&gt;.');
console.log('ok');
