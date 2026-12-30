# Pesca no Rio da Aldeia — jogo interativo da live

Jogo vertical 9:16 para celular, transmitido pelo TikTok em **Mobile gaming**
(compartilhamento de tela). Os presentes da live entram **sozinhos** e disparam
os efeitos no rio. Sem Termux, sem APK: é só abrir o link do jogo no navegador
do celular.

## Como funciona

- O servidor (Node.js) serve o jogo e escuta os eventos da live com a
  biblioteca `tiktok-live-connector` — sem login e sem senha, só o `@` da conta.
- Cada presente vira um efeito, com o nome de quem mandou na tela:
  - **Rosa** — chama um Dourado de 100 pontos nadando rumo à isca.
  - **Coqueiro** — sabotagem: coco cai perto da isca e espanta os peixes de perto por ~3s.
  - **Ilha** — sabotagem cara: a maré varre o rio e **todos os peixes
    somem por 8 segundos**, voltando aos poucos.
  - **Galáxia** — sabotagem: cai uma **noite escura** de céu estrelado
    por **10 segundos** e **só a isca brilha** (halo de luz), dificultando
    enxergar os peixes.
  - **Coração** — protege o cesto por 30 segundos.
  - **Capivara** — pula no rio, assusta os peixes e depois atrai um peixão.
  - **Donut** — ajuda: um donut gigante cai no rio com splash e chama o
    cardume faminto pra isca (todos os peixes vêm + reforço de cardume).
  - **Menino** — o macaco desce da árvore e rouba **2 peixes** do cesto
    (ou os que tiver, se forem menos), descontando da pontuação o valor
    exato deles (mostrado na tela, ex.: "-60 pontos!"); toque nele para
    espantar e recuperar parte dos peixes e dos pontos.
  - **Chapéu de Bigode** — uma onça-pintada entra correndo, come **todos os
    peixes do cesto**, desconta da pontuação o valor exato deles (mostrado
    na tela, ex.: "-350 pontos!") e sai correndo.
- Pescaria: arraste o dedo para mover a isca, quando fisgar toque em **PUXA!**
  Rodadas de 2 minutos, recorde salvo no celular (`localStorage`).
  A pesca é um pouquinho desafiadora: peixe rápido, janela de fisgada curta e
  **tensão da linha** — puxar sem parar arrebenta a linha; puxe, espere a
  tensão baixar e puxe de novo.
- Conta acompanhada: padrão **@eutahw**, com troca fácil na tela inicial
  (botão rápido para testar na **@Cortes_ptx13** e voltar).
- Botões de demonstração dos presentes ficam no botão **Teste** (reserva, caso
  a conexão com a live falhe numa noite).

## Rodar no computador (teste local)

```bash
npm install
npm start
# abrir http://localhost:3000
```

Teste automático (sobe o servidor em modo teste, confere a página, o
WebSocket com galáxia, menino, chapéu de bigode e donut e a troca de `@`):

```bash
npm test
```

## Publicar de graça no Render

1. Suba esta pasta para um repositório no GitHub.
2. No [Render](https://render.com), crie a conta gratuita (sem cartão para o
   plano free) e escolha **New → Blueprint**, conectando o repositório.
   O arquivo `render.yaml` já configura tudo (web service free,
   `npm install`, `npm start`, health check em `/health`).
   - Alternativa manual: **New → Web Service**, runtime **Node**,
     build `npm install`, start `npm start`, plano **Free**.
3. Quando o deploy terminar, o Render mostra o link do jogo
   (algo como `https://pesca-no-rio-da-aldeia.onrender.com`).

Variáveis de ambiente (opcionais):

| Variável | Para quê |
| --- | --- |
| `TIKTOK_USERNAME` | Conta inicial da live (padrão `eutahw`). |
| `SIGN_API_KEY` | Chave gratuita da Euler Stream, só se a conexão um dia pedir assinatura. |
| `DISABLE_TIKTOK_CONNECT=1` | Desliga a conexão real (usado nos testes). |

## Usar na live (celular)

1. **Acorde o servidor** uns 2–3 minutos antes: abra o link do jogo (ou
   `link/health`) e espere carregar. No plano gratuito o Render dorme quando
   fica parado e demora um pouco para acordar na primeira abertura.
2. No jogo, confira a conta: **@Cortes_ptx13** para testar,
   **@eutahw** para a live principal.
3. Ligue o **Não Perturbe** (a tela inteira aparece na live, inclusive
   notificações).
4. No TikTok: **+ → LIVE → Mobile gaming**, entre ao vivo, aceite
   compartilhar a tela e volte para o jogo em **tela cheia**.
5. Toque em **PESCAR!** e jogue com o dedo. Quem assiste vê o rio, os
   presentes caindo, o macaco roubando 2 peixes e a onça limpando o cesto.

## Limitações reais

- A conexão com os presentes usa uma biblioteca **não-oficial** que lê os
  eventos públicos da live. Ela funciona bem no dia a dia, mas o TikTok pode
  mudar algo e quebrar a conexão sem aviso — por isso os botões de
  demonstração ficam de reserva.
- A confirmação de verdade só acontece **ao vivo**: fora da live o jogo fica
  tentando conectar a cada 30 segundos e mostra o status no topo da tela.
- No plano gratuito do Render o servidor dorme após ficar parado; acordar
  antes da live (passo 1 acima) resolve.
- Presentes em combo disparam uma vez, no fim do combo, com a contagem total.
