# Pesca no Rio da Aldeia — jogo interativo da live

Jogo vertical 9:16 para celular, transmitido pelo TikTok em **Mobile gaming**
(compartilhamento de tela). Os presentes da live entram **sozinhos** e disparam
os efeitos no rio. Sem Termux, sem APK: é só abrir o link do jogo no navegador
do celular.

## Como funciona

- O servidor (Node.js) serve o jogo e escuta os eventos da live com a
  biblioteca `tiktok-live-connector` — sem login e sem senha, só o `@` da conta.
- Sistema oficial de presentes (cada um vira um efeito, com o nome de quem
  mandou na tela). **No máximo 3 efeitos ativos ao mesmo tempo** — se chegar
  outro presente, ele aguarda numa **fila visível** e dispara quando abrir vaga.
  **Presente não acaba com a rodada**: efeitos ativos, fila e o medidor do
  Caos do Rio continuam na próxima rodada (o efeito segue contando o tempo
  que falta; presente que chega na tela de fim fica guardado na fila e
  dispara na rodada nova):
  - **Rosa** (1) — **atrapalha**: um **macaco** desce de cipó e **rouba
    2 peixes do cesto**, descontando exatamente os pontos deles. Tocar
    nele (ou apertar B/Círculo no controle) espanta e recupera parte do
    roubo (1 peixe volta pro cesto).
  - **GG** (1) — adiciona um peixe extra direto no cesto, com os pontos dele.
  - **Bengala Doce** (1) — **protege o cesto por 7s** com um escudo:
    o macaco da rosa e os pássaros das mãos coração batem na bolha e
    não roubam nem comem nada enquanto a proteção durar.
  - **Amo você** (1) — os peixes ficam mais **rápidos por 10s**, difícil de pescar.
  - **Heart Me** (1) — uma **lontra** aparece nadando e traz um **peixe
    raro de nome real** direto pro cesto (pirarucu 180, jaú 160, pirarara
    150, surubim 140, tucunaré-açu 130 ou tambaqui 120 pontos), com o
    nome do peixe na tela.
  - **Mãos fazendo coração** (5) — pássaros comem peixes do cesto por 4s,
    descontando exatamente os pontos de cada peixe comido.
  - **Mini Dino** (10) — o dinossauro aparece na margem e **todos os
    peixes fogem de medo por 5s** (inclusive o fisgado, que se solta).
  - **Perfume** (20) — aumenta **5 segundos** no relógio da rodada, com aviso
    na tela.
  - **Capivara** (30) — pula no rio e traz um **peixe lendário** (250 pontos)
    direto pro cesto.
  - **Donut** (30) — o nível da água cai pela metade e aparecem menos
    peixes por 10s.
  - **Chapéu e Bigode** (99) — evento climático: um **FURACÃO** treme a
    tela toda, passa pelo rio e **leva todos os peixes por 20s**; depois
    ele vai embora e os peixes voltam.
  - **Super GG** (100) — ele **larga a vara** e pega o **arco e flecha**
    por 20s: tem que mirar e atirar nos peixes (toque: arrasta pra mirar,
    solta pra atirar; controle Bluetooth: analógico mira, X azul atira).
    Os **braços são animados**: um estica segurando o arco e o outro
    **puxa a corda** até perto do peito, segura mirando e solta ao atirar.
  - **Coqueiro** (199) — a água fica **turva por 30s, com chuva forte e
    lama**: névoa esverdeada e manchas de lama sobre o rio, peixes
    esmaecidos, chuva caindo e respingando e lama nas bordas da tela;
    a isca continua visível por cima da névoa.
  - **Corgi** (299) — sem cutscene: a **NAVE ESPACIAL pilotada pelo
    corgi** só **desce sobre o rio**, acende o feixe e **abduz todos os
    peixes do rio, os peixes do cesto e o pescador** por 20s, tirando
    **5 segundos** do contador da rodada. A nave **vai embora levando
    todos** e depois **volta só com o pescador, sem os peixes do cesto**
    (cesto vazio, com os pontos exatos deles descontados). A nave é a
    arte do corgi pilotando em **PNG recortada** (`public/img/corgi_nave.png`,
    só a nave e o corgi, sem o fundo espacial).
  - **Galáxia** (1.000) — noite escura por 10s, só a isca brilha.
- **Personagem principal**: arte do menino indígena de cocar azul com
  centro vermelho, colares de sementes, pintura no rosto, grafismos e
  saia de palha (`public/img/pescador.png`, fundo recortado), segurando a
  própria vara — a linha do jogo sai da ponta dela até a isca. Ele
  balança, inclina na direção da isca, dá pulinho de festa, treme de
  raiva/pânico (inclusive subindo no feixe da nave) e faz **expressões
  no rosto** desenhadas sobre a arte: as **pupilas seguem o anzol/isca**,
  ele **pisca**, e sobrancelhas/boca mudam conforme o que acontece
  (surpresa, festa, frustração, raiva de dentes cerrados, grito de
  pânico), com efeitos de reforço (exclamação, suor, veia, corações).
  No arco e flecha (Super GG) entra a mesma arte **sem a vara e sem os
  antebraços** (`public/img/pescador_arco.png`) e os braços são
  desenhados e animados por cima: mão da frente na empunhadura do arco
  e mão de trás puxando a corda, com pulseiras de grafismo — nada de
  vara na mão durante o efeito.
- **Fim de rodada — Herói x Vilão**: a tela de fim mostra quem mais
  **ajudou** (herói) e quem mais **atrapalhou** (vilão) na rodada, com nome
  e **fotinha redonda** do TikTok, mais um mini ranking (top 5 de cada lado,
  com uma linha no meio separando). Cada presente vale um peso pelo efeito
  (ajuda: GG 10, bengala doce 10, perfume 20, Heart Me 50, capivara 60; atrapalha: rosa 10,
  amo você 10, mini dino 20, mãos coração 25, donut 30, chapéu 50, Super
  GG 60, coqueiro 70, corgi/nave 90, galáxia 100), com **cada presente do combo
  contando separado**, um de cada vez, quando o efeito dispara na rodada. A fotinha vem do
  `profilePictureUrl` do evento, repassado pelo servidor; sem foto (teste),
  aparece a inicial do nome num círculo colorido. A mesma **fotinha em
  círculo aparece na hora do presente**, no banner (foto grande de quem
  mandou, com a figura do presente como selo no canto, nome e efeito),
  também no banner de presente na fila e de novo seguidor, e em
  circulozinho no painel de efeitos ativos/fila.
- **Caos do Rio**: **todo presente enche o medidor de 3% em 3%** (+3% por
  presente, sem valor diferente por tipo; cada presente do combo enche o
  seu +3% quando dispara), pra não encher tão rápido. A **100%** vem uma **INVASÃO EM BANDO**
  por 10s — peixes fogem e a pescaria fica bem mais difícil; quando
  termina, o contador volta a zero. Cada invasão traz um
  bicho diferente, nesta ordem: **1ª jacarés 🐊, 2ª onças pintadas 🐆,
  3ª jiboias 🐍**, depois alterna de novo.
- Pescaria: arraste o dedo para mover a isca; quando fisgar (peixe se
  debatendo, linha tremendo, exclamação no pescador e som), **toque em
  qualquer lugar da tela** para puxar — sem botão na tela — ou aperte o
  **X azul** do controle.
  Peixe de menos pontos pede umas **3 puxadas**; peixe de mais pontos pede
  umas **5 puxadas rápidas**. Rodadas de 2 minutos, recorde salvo no
  celular (`localStorage`).
  A pesca é um pouquinho desafiadora: peixe rápido, janela de fisgada curta e
  **tensão da linha** — puxar sem parar arrebenta a linha; puxe, espere a
  tensão baixar e puxe de novo.
- **Qualquer pessoa com o link pode jogar**: na tela inicial é só colocar
  o próprio `@` do TikTok (vale qualquer conta, o jogo normaliza pra
  minúsculas) pra os presentes daquela live entrarem no jogo. Por
  segurança na transmissão, o campo limpa depois de aplicar, os botões
  rápidos não mostram os `@` e o status conectado mostra só **AO VIVO**
  (sem conta nem sala).
- Botões de demonstração ficam no painel de teste **escondido** (segurar o
  canto superior esquerdo por 1,2s, quadrado rosa ou Select+Start no controle).

## Rodar no computador (teste local)

```bash
npm install
npm start
# abrir http://localhost:3000
```

Teste automático (sobe o servidor em modo teste, confere a página, o
WebSocket com o novo sistema de presentes e a troca de `@`):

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
2. No jogo, escolha **Conta de teste** para testar ou **Conta principal**
   para a live principal (ou digite outro `@` e toque em **Usar**; o campo
   limpa em seguida e o status mostra só **AO VIVO** quando conectar).
3. Ligue o **Não Perturbe** (a tela inteira aparece na live, inclusive
   notificações).
4. No TikTok: **+ → LIVE → Mobile gaming**, entre ao vivo, aceite
   compartilhar a tela e volte para o jogo em **tela cheia**.
5. Toque em **PESCAR!** e jogue com o dedo. O primeiro toque também
   destrava o som: fisgada, puxadas, peixe no cesto, um som próprio pra
   cada presente, chuva/vento/nave em loop, contagem final e fanfarra do
   herói x vilão — tudo gerado no navegador, sem arquivo de áudio. O botão
   **Som: sim/não** liga e desliga (a escolha fica salva). Quem assiste vê o rio, os
   presentes caindo, macaco no cesto, lontra, furacão, a nave do corgi abduzindo tudo, arco e flecha e as
   invasões em bando do Caos do Rio.

## Limitações reais

- A conexão com os presentes usa uma biblioteca **não-oficial** que lê os
  eventos públicos da live. Ela funciona bem no dia a dia, mas o TikTok pode
  mudar algo e quebrar a conexão sem aviso — por isso os botões de
  demonstração ficam de reserva.
- A confirmação de verdade só acontece **ao vivo**: fora da live o jogo fica
  tentando conectar a cada 30 segundos e mostra o status no topo da tela.
- No plano gratuito do Render o servidor dorme após ficar parado; acordar
  antes da live (passo 1 acima) resolve.
- Presentes em combo **não contam como um só**: o servidor entrega a
  contagem total no fim do combo e o jogo enfileira cada presente
  separado — as contagens disparam **uma depois da outra**, cada uma só
  começando quando a anterior acabar (presente do mesmo tipo nunca roda
  junto consigo), respeitando o limite de 3 efeitos ativos.
