# Qual deck combina com você? (Yu-Gi-Oh!)

Site estático para quem está começando: a pessoa toca nos estilos que curte (Fusão, Xyz, negar, destruir, armadilhas, visual, dificuldade…) e vê os decks da nossa tier list que combinam com o perfil, com imagem, tags, cartas-chave e link para as listas de torneio.

- **Tier S** = Tier 1 a 3 do meta + variantes: proibidos no presencial (escondidos por padrão).
- **A–D** = rogues liberados, do mais forte ao mais fraco.

## Como funciona

`scripts/extract.mjs` lê a composição média de cada deck nas APIs públicas do [yugiohmeta.com](https://www.yugiohmeta.com) (TCG, depois OCG) e do [masterduelmeta.com](https://www.masterduelmeta.com), tira as cartas genéricas (hand traps e staples usadas por 15+ decks) e marca mecânicas e estilo pelo tipo e texto das cartas restantes. O resultado vai para `data.js`.

```bash
node scripts/extract.mjs   # atualiza data.js (respostas ficam em scripts/.cache.json; apague para buscar de novo)
```

Para mudar a tier list, edite a constante `TIERS` no script e rode de novo.

As tags são estimativas automáticas; a dificuldade de arquétipos clássicos foi definida à mão (`DIF` no script).

## Publicação

GitHub Pages servindo a branch `main` na raiz. Não tem build: `index.html`, `styles.css`, `app.js` e `data.js`.
