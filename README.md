# Qual deck combina com você? (Yu-Gi-Oh!)

Site para quem está começando: seis toques sobre como a pessoa gosta de duelar (invocação, jeito de jogar, como lida com o oponente, tipos de carta, monstros e dificuldade) e o site mostra os decks que combinam com ela, com arte, tags, cartas-chave e uma deck list de exemplo de torneio.

- **Tier S** = Tier 1 a 3 do meta + variantes que usam o núcleo deles: proibidos no presencial (escondidos por padrão).
- **A–D** = rogues liberados, do mais forte ao mais fraco.
- **E (casual)** = decks fora dos tops recentes que têm listas de torneio nos sites.

Feito para o celular primeiro, com versão de desktop. As cartas 3D (abertura, revelação dos 3 decks e leque de cartas-chave) usam Three.js; sem WebGL ou com movimento reduzido ligado, o site mostra as mesmas cartas em imagem e pula a revelação.

## Rotas

`#/` abertura · `#/passo/1`…`5` perguntas · `#/revelar` revelação 3D · `#/resultado` · `#/deck/<nome>` · `#/tier-list`. O botão voltar do celular funciona em todas, e o link de um deck pode ser compartilhado.

## Dados

Tudo vem das APIs públicas do [yugiohmeta.com](https://www.yugiohmeta.com) e do [masterduelmeta.com](https://www.masterduelmeta.com):

```bash
node scripts/decks.mjs     # data.js, lists/<deck>.json e cards.js (cache em scripts/.cache-api.json; apague para buscar de novo)
node scripts/art.mjs .     # art/<id>.webp: recorte da arte das capas e das opções (precisa do Playwright e do Edge)
```

- Para cada deck, o script lê as listas de torneio mais recentes (até 8 legais), tira as cartas genéricas (hand traps e cartas usadas por muitos decks) e marca as tags pelo tipo e pelo texto das cartas que sobram.
- **Uma tag só fica se a lista de exemplo mostrada no site tiver uma carta que a justifique.** Essas cartas vão em `lists/<deck>.json` (campo `why`) e aparecem na página do deck em "Por que essas tags"; o script confere isso no fim e para com erro se alguma tag ficar sem carta.
- A tier list do grupo fica na constante `TIERS`; a dificuldade de arquétipos clássicos, em `DIF`. Decks fora da tier list que usam o núcleo de um deck S também viram S.
- Lista de exemplo: a legal mais recente, de preferência TCG. Sem lista legal, usa a mais nova e o site avisa que é antiga.

## Publicação

GitHub Pages servindo a branch `main` na raiz. Não tem build.
