# Qual deck combina com você? (Yu-Gi-Oh!)

Site para quem está começando: a pessoa responde como gosta de duelar e o site mostra o top 5 de decks que combinam com ela, com explicação de como cada um joga, a mesa final em 3D com as cartas de verdade, tags, preço e uma deck list de exemplo, tudo em português.

Há dois jeitos de responder:

- **Simples**: sete toques (invocação, jeito de jogar, como lida com o oponente, tipos de carta, monstros, dificuldade e quanto quer gastar).
- **Detalhado**: 12, 15 ou 20 perguntas com cartas de verdade (escolher entre monstros, efeitos, mesas, mãos iniciais…). São nove tipos de pergunta; as cartas são sorteadas e cada resposta muda a próxima pergunta. Quem para em 12 ou 15 pode continuar até 20 com "Refinar".

- **Tier S** = Tier 1 a 3 do meta + variantes que usam o núcleo deles: proibidos no presencial (escondidos por padrão).
- **A–D** = rogues liberados, do mais forte ao mais fraco.
- **E (casual)** = decks fora dos tops recentes: com listas de torneio nos sites ou com listas casuais do YGOPRODeck de pelo menos dois autores, de 40 a 60 cartas e legais na banlist TCG ou OCG.

Feito para o celular primeiro, com versão de desktop. As cartas 3D (abertura, quiz detalhado, revelação e mesa final de cada deck) usam Three.js; sem WebGL ou com movimento reduzido ligado, o site mostra as mesmas cartas em imagem e pula a revelação.

## Carregamento

Na primeira visita, uma tela ("Baixando as cartas…") baixa tudo o que aparece antes de abrir um deck: capas, cartas do quiz, verso e o motor 3D, cerca de 6 MB. Depois de 4 segundos aparece "Entrar agora" e, com 20, o site abre sozinho e termina de baixar por trás, para ninguém ficar preso em internet lenta. As imagens ficam guardadas no aparelho (`baixar.js` grava, `sw.js` entrega), então nas próximas visitas o site abre direto, sem baixar de novo.

As imagens dos decks somam mais de 280 MB e não cabem na entrada. Em Wi-Fi bom elas são adiantadas por trás enquanto a pessoa navega, até 60 MB por visita, na ordem da tier list; em dados móveis, no iPhone e no Firefox (que não informam o tipo de rede) baixam ao abrir cada deck.

**Refez uma imagem mantendo o nome do arquivo?** Aumente o número de `CACHE` em `baixar.js`; sem isso, quem já visitou continua vendo a antiga. Páginas, scripts e listas não passam por esse cache.

## Imprimir deck

Na página do deck, o botão **Imprimir deck** baixa um PDF A4 com o Main e o Extra Deck da lista de exemplo (sem o Side), com as cartas a 102,5% do tamanho oficial (60,5 × 88,2 mm em vez de 59 × 86 mm, para sobrar margem no corte à mão) e com marcas de corte. Quem gera as cartas é o motor do [YGO Proxies](https://ygoproxies.vercel.app): carta HD em português quando existe, senão a carta gerada em português e, sem tradução, em inglês, todas na qualidade de impressão (cartas geradas a ~700 dpi). O botão **Imprimir em 4K** gera todas as cartas pelo motor em 2788 × 4064 (~1.200 dpi), sem as cartas do Emula (que têm só 813 px): o PDF fica cerca de 2× maior. As cartas geradas usam molduras HD e, para as cartas destas listas (menos as dos decks Tier S), artes ampliadas 4× com Real-ESRGAN, dos repositórios [ygoproxies-hd-art](https://github.com/FernandoBalbino/ygoproxies-hd-art) e [ygoproxies-hd-art-2](https://github.com/FernandoBalbino/ygoproxies-hd-art-2). O PDF é montado no próprio navegador (`print.js`, com pdf-lib), com a tela "Baixando deck…" mostrando o progresso e pedindo para não sair da página (o navegador também pergunta antes de fechar); a primeira vez que uma carta é gerada leva alguns segundos e depois ela fica em cache.

Para isso cada linha de `lists/<deck>.json` tem o código oficial da carta como 4º campo: `[id, nome, cópias, código, nome em PT, 1 se a tradução é nossa]`. O `scripts/decks.mjs` já grava; para completar listas existentes sem refazer tudo: `node scripts/passcodes.mjs`.

## Copiar para o EDOPro

No fim da lista de exemplo, **Copiar para o EDOPro** põe na área de transferência um link `ydke://` com Main, Extra e Side Deck: é o que o editor de decks do EDOPro aceita colar (Ctrl + V, ou YDKE → Import no celular); o texto de um arquivo `.ydk` colado ali não faz nada. Cartas muito novas têm código provisório no EDOPro, e com o código oficial sumiriam do deck sem aviso: `edopro.js` troca um pelo outro. **Sempre que as listas mudarem**, com o EDOPro atualizado, rode `node scripts/edopro.mjs C:/ProjectIgnis` (o script para com erro se alguma carta não existir lá).

## Vídeo de abertura

Depois do carregamento abre um modal com `assets/tutorial.mp4` (25 s, 1080 × 1920): página inicial → Tier list → um deck → Imprimir deck → tela "Baixando deck…". Ele só fecha no X. O vídeo é feito com capturas reais do site, sem gravação de tela:

```bash
python3 -m http.server 8080                      # na raiz do repositório
python3 scripts/video/capture.py http://localhost:8080/   # capturas em scripts/video/.cap
python3 scripts/video/compose.py                 # monta scripts/video/.out/tutorial.mp4 (cursor, cliques, legendas)
```

Depois copie `scripts/video/.out/tutorial.mp4` para `assets/`. Para mudar só um trecho: `python3 scripts/video/compose.py C` (cenas A a D) e junte de novo com `python3 scripts/video/compose.py`.

## Rotas

`#/` abertura · `#/modo` simples ou detalhado · `#/passo/1`…`7` perguntas do simples · `#/tamanho` e `#/detalhado/<n>` perguntas do detalhado · `#/revelar` revelação 3D · `#/resultado` · `#/deck/<nome>` · `#/tier-list`. O botão voltar do celular funciona em todas, e o link de um deck pode ser compartilhado.

## Dados

As listas vêm das APIs públicas do [yugiohmeta.com](https://www.yugiohmeta.com), do [masterduelmeta.com](https://www.masterduelmeta.com) e, nos casuais, do [YGOPRODeck](https://ygoprodeck.com):

```bash
node scripts/decks.mjs     # data.js, lists/<deck>.json (com o código de cada carta) e cards.js (cache em scripts/.cache-api.json; apague para buscar de novo)
node scripts/fichas.mjs    # guides/<deck>.json e guides.js: fichas de scripts/fichas/*.txt com nomes e textos em PT. Rode SEMPRE depois do decks.mjs (ele também põe os nomes em PT em lists/)
node scripts/pt-nossa.mjs ../ygoproxies/src/data   # manda as traduções para o YGO Proxies
node scripts/teste-afinidade.mjs                   # simula pessoas respondendo ao quiz detalhado
node scripts/teste-marca.mjs                       # confere o destaque das palavras-chave dos efeitos
node scripts/art.mjs .     # art/<id>.webp, art/g/ e art/m/ (versões leves): recorte da arte das capas e das opções (precisa do Playwright e do Edge)
```

- Para cada deck, o script lê as listas de torneio mais recentes (até 8 legais), tira as cartas genéricas (hand traps e cartas usadas por muitos decks) e marca as tags pelo tipo e pelo texto das cartas que sobram.
- **Uma tag só fica se a lista de exemplo mostrada no site tiver uma carta que a justifique.** Essas cartas vão em `lists/<deck>.json` (campo `why`) e aparecem na página do deck em "Por que essas tags"; o script confere isso no fim e para com erro se alguma tag ficar sem carta.
- **Fichas** (`scripts/fichas/*.txt`): o que o deck faz, três passos, o turno do oponente, o ponto fraco e a mesa final. Foram escritas por nós a partir das listas e do texto das cartas; o script para se uma carta citada não existir na lista.
- **Mesas** (`scripts/mesas.txt`): o que o campo final faz com o oponente, uma frase por carta, com as travas (floodgates) marcadas com `!`. O `fichas.mjs` para se a carta não estiver no campo ou se a trava não existir no texto oficial.
- **Destaque dos efeitos** (`marca.js`): amarelo é o que a carta faz, vermelho é o que trava o oponente.
- **Afinidade** (`afinidade.js`): cada resposta aumenta ou diminui a chance de cada deck, e a próxima pergunta é a que mais separa os que ainda estão no páreo. Hand traps e cartas genéricas não contam.
- **Português**: texto oficial do YGOPRODeck; o que falta lá vem do banco de dados da Konami (`scripts/pt-oficial.mjs` → `scripts/pt-oficial.json`); cartas que a Konami nunca publicou em português usam a nossa tradução (`scripts/pt-nossa.txt`), e o site avisa no zoom da carta. O texto oficial sempre ganha.
- **Imagens das cartas em PT**: [ygoproxies-hd-cards](https://github.com/FernandoBalbino/ygoproxies-hd-cards) (240, 480 e 720 px) e [ygoproxies-hd-zoom-0](https://github.com/FernandoBalbino/ygoproxies-hd-zoom-0) / [ygoproxies-hd-zoom-1](https://github.com/FernandoBalbino/ygoproxies-hd-zoom-1) (1080 px para o zoom, separadas por código par ou ímpar porque o GitHub Pages aceita até 1 GB por site). Sem a imagem em PT, o site mostra a carta em inglês.
- A tier list do grupo fica na constante `TIERS`; a dificuldade de arquétipos clássicos, em `DIF`. Decks fora da tier list que usam o núcleo de um deck S também viram S.
- **Todo deck mostra uma lista completa**, nunca do Genesys (a API do yugiohmeta é consultada com `genesys=false` e, como ela nem sempre marca o Genesys, listas de torneio com "Genesys" no nome ou no endereço também ficam de fora). Lista de exemplo: a legal mais recente, de preferência TCG; sem TCG legal, a OCG legal. Sem lista de torneio legal, usa a mais nova que esteja completa e o site avisa que é antiga.
- Deck da tier list que o yugiohmeta não tem: a lista TCG entra à mão em `scripts/casuais.json` (ex.: Utopia, que nos torneios TCG se chama Onomat); sem nenhuma TCG, vale a do Master Duel e o site avisa. O script para com erro se algum deck ficar sem lista ou com menos de 40 cartas.
- **Preço**: soma do Main e do Extra da lista de exemplo com o `usdPrice` de cada carta (versão mais barata no TCGplayer, segundo o yugiohmeta), convertido para real pela cotação do dia ([Frankfurter](https://frankfurter.dev), Banco Central Europeu). O site mostra também o preço sem as cartas genéricas.

## Publicação

GitHub Pages servindo a branch `main` na raiz. Não tem build.
