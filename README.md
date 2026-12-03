# 🔎 Caso Fechado

Jogo de lógica para navegador (desktop) que mistura **posicionamento estilo sudoku** com **mistério de assassinato**.
Inspirado no gênero de puzzles de dedução em grade — todos os personagens, cenários, histórias e fases são originais.

## Como jogar

Abra `index.html` no navegador (funciona direto do disco, sem servidor e sem build).

Em cada caso você recebe o **mapa da cena do crime**, os **suspeitos**, a **vítima** e um conjunto de **pistas**:

1. Há exatamente **uma pessoa por linha e por coluna** (mapa N×N → N pessoas: N‑1 suspeitos + a vítima).
2. Dá para ficar **sobre** cadeiras, sofás, camas e tapetes; **ninguém** fica sobre mesas, plantas, estantes, estátuas, caixotes ou pianos.
3. Os cômodos são as áreas coloridas cercadas por paredes grossas.
4. Todas as pistas são verdadeiras e levam a **uma única solução**, alcançável só por dedução (sem chute).
5. Com todos no lugar, o **culpado** é a única pessoa que estava no mesmo cômodo da vítima. Acuse!

### Controles
| Ação | Como |
|---|---|
| Selecionar pessoa | clique no cartão do dossiê ou teclas `1`–`8` |
| Posicionar | clique numa casa do mapa (ou arraste o avatar) |
| Marcar ✕ | botão direito numa casa vazia, `Shift`+clique, ou modo anotação (`N`) |
| Remover pessoa | botão direito sobre ela, ou arraste de volta ao dossiê |
| Desfazer | `Ctrl`+`Z` |
| Ver uma pista no mapa | passe o mouse sobre ela (cômodos/objetos/linhas ficam destacados) |
| Riscar uma pista já usada | clique nela |

As pistas mostram **✓** quando cumpridas e **✗** quando quebradas. A **Dica** custa uma estrela.

## Progressão (25 casos, 5 capítulos)

| Capítulo | Mapa | Novidades |
|---|---|---|
| 1 · A Casa de Campo dos Valente | 4×4 | cômodo, objeto, linha/coluna, "não estava em" |
| 2 · Expresso Noturno Aurora | 5×5 | "ao lado de", chão livre, pares de linhas |
| 3 · Grande Hotel Miramar | 6×6 | "sozinho no cômodo", "mesmo cômodo" |
| 4 · Museu Nacional de Curiosidades | 7×7 | "acima de", "à esquerda de" |
| 5 · Cruzeiro Estrela do Sul | 8×8 | tudo junto, menos pistas, dedução avançada |

Cada nova pista é apresentada com um cartão explicativo. Há também o **Caso aleatório** (Fácil, Médio, Difícil e Mestre), que gera um mistério inédito na hora.

## Estrutura

```
index.html            telas e layout
css/style.css         visual noir + mapa "de papel"
js/engine.js          gerador de mapas, pistas e resolvedor lógico
js/content.js         capítulos, personagens, histórias, explicação das pistas
js/cases.js           monta um caso (puzzle + nomes + cômodos)
js/levels.js          25 fases pré-geradas (gerado por script)
js/audio.js           efeitos sonoros sintetizados (WebAudio)
js/game.js            interface, interação, progresso (localStorage)
tools/build-levels.js gera e valida js/levels.js
```

### Como as fases são geradas
1. Os cômodos saem de cortes retangulares, alguns fundidos para criar salas em "L".
2. Os objetos são espalhados pelo mapa (mesas sempre com cadeiras ao redor).
3. Uma solução aleatória é sorteada, com a vítima num cômodo onde há exatamente mais uma pessoa (o culpado).
4. São adicionadas pistas verdadeiras até que o **resolvedor lógico** consiga fechar o caso. Depois, as pistas redundantes são removidas.
5. O resolvedor usa três níveis de técnica, que definem a dificuldade (🔍 a 🔍🔍🔍):
   - **1:** eliminação direta, linha/coluna única e relações entre pessoas;
   - **2:** pares de linhas/colunas;
   - **3:** teste de hipótese de um passo.
6. Cada fase é verificada por força bruta: **solução única**.

Para regenerar as fases após mudar `content.js` ou o motor:

```bash
node tools/build-levels.js
```

## Próximos passos sugeridos
- Ilustrações próprias para personagens, objetos e plantas baixas (hoje são emojis e CSS).
- Animações de cena (portas, luzes, chuva) e trilha sonora.
- Regras especiais por cenário nos capítulos avançados (ex.: portas trancadas, espelhos).
- Ranking de tempo e desafio diário.
