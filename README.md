# Qual deck combina com você? (Yu-Gi-Oh!)

Site para quem está começando: cinco toques sobre como a pessoa gosta de duelar (invocação, estilo, como lida com o oponente, visual dos monstros e dificuldade) e o site mostra os decks da nossa tier list que combinam com ela, com arte, tags, cartas-chave e uma deck list de exemplo de torneio.

- **Tier S** = Tier 1 a 3 do meta + variantes: proibidos no presencial (escondidos por padrão).
- **A–D** = rogues liberados, do mais forte ao mais fraco.

Feito para o celular primeiro, com versão de desktop. As cartas 3D (abertura, revelação dos 3 decks e leque de cartas-chave) usam Three.js; sem WebGL ou com movimento reduzido ligado, o site mostra as mesmas cartas em imagem e pula a revelação.

## Rotas

`#/` abertura · `#/passo/1`…`5` perguntas · `#/revelar` revelação 3D · `#/resultado` · `#/deck/<nome>` · `#/tier-list`. O botão voltar do celular funciona em todas, e o link de um deck pode ser compartilhado.

## Dados

Tudo vem das APIs públicas do [yugiohmeta.com](https://www.yugiohmeta.com) (TCG, depois OCG) e do [masterduelmeta.com](https://www.masterduelmeta.com):

```bash
node scripts/extract.mjs   # data.js: tags e dificuldade de cada deck (cache em scripts/.cache.json; apague para buscar de novo)
node scripts/lists.mjs     # lists/<deck>.json: a deck list legal mais recente de cada deck (prefere TCG) + cards.js
node scripts/art.mjs .     # art/<id>.webp: recorte da arte das capas (precisa do Playwright e do Edge)
```

- `extract.mjs` tira as cartas genéricas (hand traps e staples usadas por 15+ decks) e marca mecânicas e estilo pelo tipo e texto das cartas restantes. Para mudar a tier list, edite `TIERS` e rode de novo. A dificuldade de arquétipos clássicos é definida à mão (`DIF`).
- `lists.mjs`: quando um deck não tem lista legal recente, usa a mais nova e o site avisa que é antiga.

## Publicação

GitHub Pages servindo a branch `main` na raiz. Não tem build.
