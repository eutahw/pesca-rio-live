'use strict';
/*
 * Teste de fumaça: sobe o servidor em modo teste (sem conectar no TikTok),
 * confere a página, /health, o WebSocket recebendo demonstração de galáxia,
 * menino, chapéu de bigode e donut, e a troca de @ sem live.
 * Uso: npm test
 */
const { spawn } = require('child_process');
const path = require('path');
const WebSocket = require('ws');

const PORT = 3217;
const BASE = 'http://127.0.0.1:' + PORT;
let failures = 0;

function check(name, ok, extra) {
  console.log((ok ? '  OK  ' : 'FALHOU') + ' ' + name + (extra ? ' — ' + extra : ''));
  if (!ok) failures += 1;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitHealth() {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(BASE + '/health');
      if (res.ok) return res.json();
    } catch (e) { /* servidor ainda subindo */ }
    await sleep(200);
  }
  throw new Error('servidor não respondeu em /health');
}

async function main() {
  const server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), DISABLE_TIKTOK_CONNECT: '1', TIKTOK_USERNAME: 'eutahw' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  server.stdout.on('data', (d) => process.stdout.write('[servidor] ' + d));
  server.stderr.on('data', (d) => process.stderr.write('[servidor] ' + d));

  try {
    const health = await waitHealth();
    check('GET /health responde ok', health.ok === true, JSON.stringify(health.status));
    check('conta inicial é @eutahw', health.username === 'eutahw');

    const page = await fetch(BASE + '/');
    const html = await page.text();
    check('GET / responde 200', page.status === 200);
    check('página é o jogo de pesca', html.includes('Pesca no Rio') && html.includes('Cortes_ptx13'));
    check('página tem botão de demonstração do Menino', html.includes('data-presente="boy"'));

    const js = await fetch(BASE + '/game.js');
    const jsText = await js.text();
    check('GET /game.js responde 200', js.status === 200);
    check('cesto guarda o valor exato de cada peixe pescado',
      jsText.includes('basketFish: []') && jsText.includes('game.basketFish.push(points)'));
    check('macaco do Menino rouba exatamente 2 peixes',
      jsText.includes('Math.min(game.basket, 2)'));
    check('macaco desconta o valor exato dos peixes roubados e mostra na tela',
      jsText.includes('monkey.stolenFish = game.basketFish.splice(-steal)') &&
      jsText.includes('monkey.stolenPoints = monkey.stolenFish.reduce') &&
      jsText.includes('game.score -= monkey.stolenPoints') &&
      jsText.includes("'-' + monkey.stolenPoints + ' pontos!'"));
    check('espantar o macaco devolve os pontos exatos dos peixes recuperados',
      jsText.includes('const recoveredFish = monkey.stolenFish.splice(0, recovered)') &&
      jsText.includes('const pointsBack = recoveredFish.reduce') &&
      jsText.includes('game.basketFish.push(...recoveredFish)') &&
      jsText.includes('game.score += pointsBack') &&
      jsText.includes("'+' + pointsBack + ' pontos!'"));
    check('onça do chapéu de bigode come todos os peixes do cesto',
      jsText.includes('summonJaguar') && jsText.includes('jaguar.ate = game.basket') &&
      jsText.includes('game.basketFish = []') && jsText.includes('game.basket = 0'));
    check('onça desconta exatamente o valor dos peixes comidos e mostra na tela',
      jsText.includes('jaguar.atePoints = game.basketFish.reduce') &&
      jsText.includes('game.score -= jaguar.atePoints') &&
      !jsText.includes('game.score = 0;\n    addFloater') &&
      jsText.includes("'-' + jaguar.atePoints + ' pontos!'"));
    check('donut deixa o rio sem peixes por 8 segundos',
      jsText.includes('DONUT_VANISH_MS = 8000'));
    check('galáxia é sabotagem: noite escura de 10 segundos',
      jsText.includes('GALAXY_NIGHT_MS = 10000') &&
      jsText.includes('game.galaxyUntil = Math.max(game.galaxyUntil, now + GALAXY_NIGHT_MS)') &&
      jsText.includes("galaxy: 'Noite escura por 10s: só a isca brilha!'") &&
      jsText.includes("'Noite da galáxia '"));
    check('galáxia escurece a tela e só a isca brilha com halo',
      jsText.includes('function drawGalaxyDarkness(now)') &&
      jsText.includes('drawGalaxyDarkness(now);') &&
      jsText.includes('halo pulsante: só a isca brilha no escuro') &&
      jsText.includes('céu estrelado de galáxia por cima da escuridão'));
    check('efeito antigo de ajuda da galáxia foi removido',
      !jsText.includes('goldenRodUntil') &&
      !jsText.includes('Vara dourada') &&
      !jsText.includes('Chuva de peixe dourado'));

    check('jogo funciona vertical e horizontal, virando com o celular',
      jsText.includes('function computeLayout(landscape, aspect)') &&
      jsText.includes('function remapEntities(oldW, oldH)') &&
      jsText.includes("window.addEventListener('orientationchange'") &&
      jsText.includes("document.body.classList.toggle('paisagem', landscape)"));
    check('paisagem tem rio largo e mais peixes visíveis',
      jsText.includes('L.ambientFish = 11') &&
      jsText.includes('W = clamp(Math.round(H * aspect), 720, 1500)'));
    const css = await (await fetch(BASE + '/style.css')).text();
    check('palco preenche a tela toda nas duas orientações, sem faixas',
      css.includes('width: 100dvw;') && css.includes('height: 100dvh;') &&
      css.includes('position: fixed;') && !css.includes('calc(100dvh * 9 / 16)'));
    check('retrato adapta a altura do mundo à tela real, sem esticar',
      jsText.includes('H = clamp(Math.round(W / aspect), 700, 1300)'));
    check('PESCAR entra em tela cheia e botão de tela cheia continua',
      jsText.includes('function enterFullscreen()') &&
      jsText.includes('el.requestFullscreen()') &&
      html.includes('id="btn-tela"'));
    check('CSS da paisagem rearranja a interface sem cobrir o rio',
      css.includes('body.paisagem #puxa') && css.includes('body.paisagem #painel-teste'));

    check('controle Bluetooth: página tem mini-guia e dica na tela inicial',
      html.includes('id="controle-guia"') && html.includes('id="controle-dica"') &&
      html.includes('controle Bluetooth'));
    check('controle Bluetooth conecta e mostra nome + guia dos botões',
      jsText.includes("window.addEventListener('gamepadconnected'") &&
      jsText.includes("window.addEventListener('gamepaddisconnected'") &&
      jsText.includes("'🎮 Controle conectado: '") &&
      jsText.includes('function pollGamepad(dt)') && jsText.includes('pollGamepad(dt);'));
    check('controle: analógico/D-pad move a isca, A/X puxa, B espanta o macaco',
      jsText.includes('padAxis(pad.axes[0])') && jsText.includes('mx += dpad(15) - dpad(14)') &&
      jsText.includes('if (padPressed(pad, 0))') && jsText.includes('else if (game.hooked) pull();') &&
      jsText.includes('if (padPressed(pad, 1))') && jsText.includes('scareMonkey();'));
    check('controle: gatilhos ajustam profundidade e LB/RB a velocidade',
      jsText.includes('pad.buttons[6]') && jsText.includes('pad.buttons[7]') &&
      jsText.includes('if (dpad(4)) speed *= 0.42;') && jsText.includes('if (dpad(5)) speed *= 1.85;'));
    check('controle não briga com o toque: arrastar na tela tem prioridade',
      jsText.includes('if (!dragging && (mx !== 0 || my !== 0 || depth !== 0))'));
    check('painel de teste escondido: sem botão visível, gesto secreto do dono',
      !html.includes('id="btn-teste"') && html.includes('id="canto-secreto"') &&
      jsText.includes('GESTO DO DONO: segurar o canto superior esquerdo') &&
      jsText.includes('Select+Start'));
    check('lista discreta de presentes no canto, semi-transparente',
      html.includes('id="presentes-guia"') && css.includes('#presentes-guia {') &&
      css.includes('opacity: .86') && css.includes('body.paisagem #presentes-guia'));
    check('desempenho: cenário estático em cache e DPR limitado',
      jsText.includes('function ensureBackground(now)') &&
      jsText.includes('ctx.drawImage(bgCanvas, 0, 0)') &&
      jsText.includes('Math.sqrt(1350000') && jsText.includes('MAX_PARTICLES'));
    check('mini-guia do controle é discreto nas duas orientações',
      css.includes('#controle-guia {') && css.includes('body.paisagem #controle-guia'));

    const notFound = await fetch(BASE + '/nao-existe.txt');
    check('arquivo inexistente responde 404', notFound.status === 404);
    const traversal = await fetch(BASE + '/../server.js');
    check('não vaza arquivo fora de public/', traversal.status === 404);

    // WebSocket: status inicial, demonstrações e troca de @
    const messages = [];
    const ws = new WebSocket('ws://127.0.0.1:' + PORT);
    ws.on('message', (raw) => messages.push(JSON.parse(raw)));
    await new Promise((resolve, reject) => {
      ws.once('open', resolve);
      ws.once('error', reject);
    });
    await sleep(250);
    check('WebSocket recebe status inicial',
      messages.some((m) => m.type === 'status' && m.username === 'eutahw'));

    ws.send(JSON.stringify({ type: 'demo', gift: 'galaxy', from: 'Yara' }));
    ws.send(JSON.stringify({ type: 'demo', gift: 'boy', from: 'Yara' }));
    ws.send(JSON.stringify({ type: 'demo', gift: 'mustache', from: 'Davi' }));
    ws.send(JSON.stringify({ type: 'demo', gift: 'donut', from: 'Roselane' }));
    await sleep(350);
    const galaxy = messages.find((m) => m.type === 'gift' && m.giftKey === 'galaxy');
    const boy = messages.find((m) => m.type === 'gift' && m.giftKey === 'boy');
    const mustache = messages.find((m) => m.type === 'gift' && m.giftKey === 'mustache');
    const donut = messages.find((m) => m.type === 'gift' && m.giftKey === 'donut');
    check('demonstração de galáxia chega no WebSocket', !!galaxy && galaxy.from === 'Yara',
      galaxy && JSON.stringify(galaxy));
    check('demonstração de menino chega no WebSocket com quem mandou',
      !!boy && boy.from === 'Yara' && boy.giftName === 'Menino',
      boy && JSON.stringify(boy));
    check('demonstração de chapéu de bigode chega no WebSocket', !!mustache && mustache.from === 'Davi',
      mustache && JSON.stringify(mustache));
    check('demonstração de donut chega no WebSocket com quem mandou',
      !!donut && donut.from === 'Roselane' && donut.giftName === 'Donut',
      donut && JSON.stringify(donut));

    ws.send(JSON.stringify({ type: 'setUsername', username: '@Cortes_ptx13' }));
    await sleep(350);
    check('troca de @ para Cortes_ptx13 sem live',
      messages.some((m) => m.type === 'status' && m.username === 'cortes_ptx13'));

    const health2 = await (await fetch(BASE + '/health')).json();
    check('/health reflete a nova conta', health2.username === 'cortes_ptx13');

    // POST /api/demo também dispara presente
    const demo = await fetch(BASE + '/api/demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gift: 'capybara', from: 'Peco' })
    });
    const demoJson = await demo.json();
    await sleep(250);
    check('POST /api/demo dispara capivara',
      demo.ok && demoJson.event.giftKey === 'capybara' &&
      messages.some((m) => m.type === 'gift' && m.giftKey === 'capybara' && m.from === 'Peco'));

    // Nome do presente como o TikTok entrega ("Doughnut") também mapeia
    const demoDonut = await fetch(BASE + '/api/demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gift: 'Doughnut', from: 'Yara' })
    });
    const demoDonutJson = await demoDonut.json();
    await sleep(250);
    check('POST /api/demo mapeia "Doughnut" para donut',
      demoDonut.ok && demoDonutJson.event.giftKey === 'donut' &&
      messages.some((m) => m.type === 'gift' && m.giftKey === 'donut' && m.from === 'Yara'));

    // Nomes prováveis do presente Menino também mapeiam para boy
    for (const giftName of ['Menino', 'Garoto', 'Boy']) {
      const demoBoy = await fetch(BASE + '/api/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gift: giftName, from: 'Davi' })
      });
      const demoBoyJson = await demoBoy.json();
      await sleep(150);
      check('POST /api/demo mapeia "' + giftName + '" para boy',
        demoBoy.ok && demoBoyJson.event.giftKey === 'boy' &&
        demoBoyJson.event.giftName === 'Menino' &&
        messages.some((m) => m.type === 'gift' && m.giftKey === 'boy' && m.from === 'Davi'));
    }

    ws.close();
  } finally {
    server.kill('SIGTERM');
  }

  console.log(failures === 0 ? '\nTodos os testes passaram.' : '\n' + failures + ' teste(s) falharam.');
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('Erro no teste:', err);
  process.exit(1);
});
