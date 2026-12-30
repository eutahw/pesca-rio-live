'use strict';
/*
 * Teste de fumaça: sobe o servidor em modo teste (sem conectar no TikTok),
 * confere a página, /health, o WebSocket recebendo demonstrações do novo
 * sistema de presentes (GG, amo você, heart me, mãos coração, mini dino,
 * perfume, coqueiro/água turva, corgi/nave espacial, super GG/arco, galáxia...)
 * e a troca de @ sem live.
 * Uso: npm test
 */
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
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
    check('health não expõe a conta conectada nem a sala',
      !('username' in health) && !JSON.stringify(health).includes('eutahw') &&
      !JSON.stringify(health).toLowerCase().includes('sala'));

    const page = await fetch(BASE + '/');
    const html = await page.text();
    check('GET / responde 200', page.status === 200);
    check('página é o jogo de pesca', html.includes('Pesca no Rio'));
    check('página tem botões do novo sistema de presentes',
      ['rose','gg','candy_cane','love_you','heart_me','heart_hands','mini_dino','perfume','capybara','donut','mustache','super_gg','coconut_tree','piranhas','galaxy']
        .every((k) => html.includes('data-presente="' + k + '"')));
    check('presentes antigos saíram do painel e da lista',
      !html.includes('data-presente="boy"') && !html.includes('data-presente="palm"') &&
      !html.includes('data-presente="island"') && !html.includes('data-presente="heart"'));

    const js = await fetch(BASE + '/game.js');
    const jsText = await js.text();
    check('GET /game.js responde 200', js.status === 200);
    check('cesto guarda o valor exato de cada peixe pescado',
      jsText.includes('basketFish: []') && jsText.includes('game.basketFish.push(points)'));
    check('sistema oficial: presentes com moedas e durações definidos',
      jsText.includes('const GIFT_DEFS = {') &&
      jsText.includes("heart_hands:     { label: 'MÃOS FAZENDO CORAÇÃO', icon: '🫰', coins: 5, side: 'atrapalha', rank: 25") &&
      jsText.includes("perfume:         { label: 'um PERFUME', icon: '🧴', coins: 20, side: 'ajuda', rank: 20") &&
      jsText.includes("coconut_tree:    { label: 'um COQUEIRO', icon: '🌴', img: 'img/coconut_tree.png', coins: 199, side: 'atrapalha', rank: 70, durationMs: 30000") &&
      jsText.includes("piranhas:        { label: 'um CORGI', icon: '🐶', img: 'img/corgi.png', coins: 299, side: 'atrapalha', rank: 90, durationMs: 20000") &&
      jsText.includes("super_gg:        { label: 'um SUPER GG', icon: '🏹', coins: 100, side: 'atrapalha', rank: 60, durationMs: 20000") &&
      jsText.includes("love_you:        { label: 'um AMO VOCÊ', icon: '💖', coins: 1, side: 'atrapalha', rank: 10, durationMs: 10000") &&
      jsText.includes("heart_me:        { label: 'um HEART ME', icon: '🫶', img: 'img/heart_me.png', coins: 1, side: 'ajuda', rank: 50, durationMs: 7000") &&
      jsText.includes("rose:            { label: 'uma ROSA', icon: '🌹', img: 'img/rose.png', coins: 1, side: 'atrapalha', rank: 10, durationMs: 6000") &&
      jsText.includes("mustache:        { label: 'um CHAPÉU E BIGODE', icon: '🎩', img: 'img/mustache.png', coins: 99, side: 'atrapalha', rank: 50, durationMs: 20000") &&
      jsText.includes("candy_cane:      { label: 'uma BENGALA DOCE', icon: '🍬', coins: 1, side: 'ajuda', rank: 10, durationMs: 7000") &&
      jsText.includes("galaxy:          { label: 'uma GALÁXIA', icon: '🌌', img: 'img/galaxy.png', coins: 1000"));
    check('figuras dos presentes em PNG existem e são usadas',
      ['galaxy', 'mustache', 'mini_dino', 'coconut_tree', 'heart_me', 'rose', 'gg', 'capybara', 'donut', 'corgi'].every((n) =>
        fs.existsSync(path.join(__dirname, '..', 'public', 'img', n + '.png')) &&
        jsText.includes("img: 'img/" + n + ".png'") &&
        html.includes('src="img/' + n + '.png"')) &&
      jsText.includes('function giftIconHTML'));
    check('controle invertido foi removido do sistema',
      !jsText.includes('game_controller') && !jsText.includes('invertUntil') &&
      !jsText.includes('invertPoint') && !html.includes('data-presente="game_controller"'));
    check('limite obrigatório de 3 efeitos simultâneos com fila visível',
      jsText.includes('const MAX_ACTIVE_EFFECTS = 3;') &&
      jsText.includes('function processGiftQueue()') &&
      jsText.includes('while (progressed && activeEffects.length < MAX_ACTIVE_EFFECTS)') &&
      jsText.includes('function updateGiftEffects(now)') &&
      jsText.includes('EFEITOS ATIVOS NA PESCARIA') &&
      jsText.includes("activeEffects.length + '/' + MAX_ACTIVE_EFFECTS + ' efeitos ativos</span>") &&
      jsText.includes('⏳ Na fila: '));
    check('GG adiciona peixe extra ao cesto com pontos exatos',
      jsText.includes('function addFishToBasket(type, floaterText)') &&
      jsText.includes('game.basketFish.push(t.points)') &&
      jsText.includes("addFishToBasket(type, 'GG!')"));
    check('mãos coração: pássaros comem do cesto por 4s descontando exato',
      jsText.includes('durationMs: 4000') && jsText.includes('function summonBirds(from)') &&
      jsText.includes('const eatenFish = game.basketFish.splice(-1)') &&
      jsText.includes('game.score -= eatenPoints'));
    check('mini dino aparece no cenário e TODOS os peixes fogem de medo por 5s',
      jsText.includes('function summonMiniDino(from)') &&
      jsText.includes('function drawMiniDino(now)') &&
      jsText.includes('drawMiniDino(now);') &&
      jsText.includes('game.scareUntil = Math.max(game.scareUntil, now + 5000)') &&
      jsText.includes('fish.fleeUntil = now + 5000') &&
      jsText.includes('TODOS os peixes fugiram de medo por 5s') &&
      jsText.includes('inclusive o que estiver fisgado, que se solta e foge junto'));
    check('presente não acaba com a rodada: efeitos, fila e caos continuam na próxima',
      jsText.includes('PRESENTE NÃO ACABA COM A RODADA') &&
      !jsText.includes('activeEffects = [];\n  giftQueue = [];') &&
      jsText.includes('if (!game.playing) return 0;') &&
      jsText.includes('Guardado! Dispara na próxima rodada, um de cada vez') &&
      jsText.includes('efeitos, fila e Caos do Rio continuam na próxima rodada') &&
      html.includes('não acaba com a rodada'));
    check('capivara traz peixe lendário direto pro cesto',
      jsText.includes("lendario: { name: 'Peixe Lendário', points: 250") &&
      jsText.includes("addFishToBasket('lendario', 'PEIXE LENDÁRIO!')"));
    check('donut: água cai pela metade por 10s e aparecem menos peixes',
      jsText.includes('game.waterDropUntil = Math.max(game.waterDropUntil, now + 10000)') &&
      jsText.includes('function waterDropPx()') &&
      jsText.includes('Math.ceil(L.ambientFish / 2)') &&
      jsText.includes('function drawLowWater(now)'));
    check('chapéu e bigode: FURACÃO treme a tela e leva todos os peixes por 20s',
      jsText.includes('function summonHurricane(from)') &&
      jsText.includes('game.hurricaneUntil = Math.max(game.hurricaneUntil, now + 20000)') &&
      jsText.includes('fishes = []; // levou TODOS os peixes do rio') &&
      jsText.includes('function drawHurricane(now)') &&
      jsText.includes('const shake = hurricaneActive() ? 1 : 0;') &&
      jsText.includes('O FURACÃO LEVOU OS PEIXES') &&
      jsText.includes('Os peixes voltaram pro rio') &&
      !jsText.includes('strongUntil') &&
      html.includes('FURACÃO leva os peixes 20s'));
    check('super GG: arco e flecha 20s; arrasta pra mirar, solta pra atirar; X azul atira',
      jsText.includes('function shootArrow()') && jsText.includes('function updateArrows(dt)') &&
      jsText.includes('if (bowActive()) shootArrow(); // …e solta pra atirar a flecha') &&
      jsText.includes('else if (bowActive()) shootArrow(); // X azul atira a flecha') &&
      jsText.includes('game.bowUntil = Math.max(game.bowUntil, now + def.durationMs)') &&
      jsText.includes('function drawBowAndArrows(now, hand, bowPose)'));
    check('super GG sem vara: arte sem vara e braços animados puxando a corda',
      fs.existsSync(path.join(__dirname, '..', 'public', 'img', 'pescador_arco.png')) &&
      jsText.includes("pescadorArcoImg.src = 'img/pescador_arco.png'") &&
      jsText.includes('const arte = bowActive() && lift <= 0.04 && pescadorArcoImg.complete') &&
      jsText.includes('ctx.drawImage(arte,') &&
      jsText.includes('function bowPullState(now)') &&
      jsText.includes("phase: t < 1 ? 'puxando' : 'mirando'") && jsText.includes("phase: 'soltou'") &&
      jsText.includes('game.bowDrawAt = now + 120; // larga a vara, pega o arco e já puxa a corda') &&
      jsText.includes('game.bowShotAt = now;              // soltou a corda!') &&
      jsText.includes('function drawBowArm(from, joint, to, s, braceletAt)') &&
      jsText.includes('function drawBowFist(x, y, s, angle)') &&
      jsText.includes('drawBowArm(elbowBack, drawJoint, nock, s, true);') &&
      jsText.includes('drawBowArm(elbowFront, frontJoint, grip, s, true);') &&
      jsText.includes('elbowBack: point(-0.120, 0.441)') &&
      jsText.includes('elbowFront: point(0.096, 0.471)') &&
      html.includes('<link rel="preload" as="image" href="img/pescador_arco.png">'));
    check('amo você: peixes mais rápidos por 10s, difícil de pescar',
      jsText.includes('game.fastUntil = Math.max(game.fastUntil, now + def.durationMs)') &&
      jsText.includes('const fastFish = now < game.fastUntil;') &&
      jsText.includes('fastFish ? 2.3 : 1') &&
      html.includes('data-presente="love_you"'));
    check('heart me: lontra traz peixe raro de nome real pro cesto',
      jsText.includes('function summonOtter(from)') &&
      jsText.includes('function drawOtter(now)') &&
      jsText.includes("const OTTER_RARE_FISH = ['tambaqui', 'tucunare_acu', 'surubim', 'pirarara', 'jau', 'pirarucu'];") &&
      jsText.includes("pirarucu:     { name: 'Pirarucu',     points: 180") &&
      jsText.includes("jau:          { name: 'Jaú',          points: 160") &&
      jsText.includes('A lontra trouxe um ') &&
      !jsText.includes('peixe_boi') && !jsText.includes('summonManatee') &&
      html.includes('data-presente="heart_me"') &&
      html.includes('lontra traz peixe raro pro cesto'));
    check('corgi: SEM cutscene — nave desce sobre o rio, abduz tudo, vai embora e volta só com o pescador sem o cesto',
      jsText.includes('function summonCorgiUfo(from)') &&
      jsText.includes('function updateCorgiUfo(dt)') &&
      jsText.includes('function drawCorgiUfo(now)') &&
      !jsText.includes('function drawCorgiDarkness') &&
      !jsText.includes('ufoDarkness') &&
      !jsText.includes('UFO_CUTSCENE_SECONDS') &&
      !jsText.includes("phase: 'cruza'") &&
      jsText.includes('drawCorgiUfo(now); // nave do corgi sobre o rio, por cima de tudo') &&
      jsText.includes('const UFO_TIME_PENALTY = 5;') &&
      jsText.includes('const UFO_SECONDS = 20;') &&
      jsText.includes('descendEnd: 2.5, beamStart: 2.5, abductEnd: 7.5') &&
      jsText.includes('departEnd: 11, returnStart: 14, returnEnd: 16.5') &&
      jsText.includes("phase: 'desce'") && jsText.includes("phase: 'foge'") &&
      jsText.includes("phase: 'devolve'") &&
      jsText.includes('game.timeLeft = Math.max(0, game.timeLeft - UFO_TIME_PENALTY)') &&
      jsText.includes('game.ufoUntil = Math.max(game.ufoUntil, now + UFO_SECONDS * 1000)') &&
      jsText.includes('captured: fishes.map') &&
      jsText.includes('capturedBasket: game.basketFish.map') &&
      jsText.includes('function settleCorgiBasket()') &&
      jsText.includes('game.score -= points;') &&
      jsText.includes('A nave devolveu só o pescador!') &&
      jsText.includes('cesto vazio!') &&
      jsText.includes('function ufoFisherPose()') &&
      !jsText.includes('summonPiranhas') && !jsText.includes('piranhaPenalty') &&
      !jsText.includes('devolveu todo mundo') &&
      html.includes('nave desce, abduz tudo por 20s e devolve só o pescador, sem o cesto!') &&
      !html.includes('CUTSCENE'));
    check('nave é PNG recortada: só nave + corgi, sem fundo espacial',
      fs.existsSync(path.join(__dirname, '..', 'public', 'img', 'corgi_nave.png')) &&
      jsText.includes("corgiNaveImg.src = 'img/corgi_nave.png'") &&
      !jsText.includes('corgi_nave.jpg') && !jsText.includes('corgiNaveCanvas') &&
      jsText.includes('ctx.drawImage(corgiNaveImg,') &&
      html.includes('<link rel="preload" as="image" href="img/corgi_nave.png">'));
    check('personagem principal é a arte nova do pescador (fundo recortado)',
      fs.existsSync(path.join(__dirname, '..', 'public', 'img', 'pescador.png')) &&
      jsText.includes("pescadorImg.src = 'img/pescador.png'") &&
      jsText.includes('function drawFishermanArte(now)') &&
      jsText.includes('ctx.drawImage(arte,') &&
      jsText.includes('function drawFisherExpressionFx(now, react, head, flip, height)') &&
      jsText.includes('const { hand, rodTip, bowPose } = drawFisherman(now);') &&
      jsText.includes('drawRodAndLure(now, hand, rodTip, bowPose)') &&
      html.includes('<link rel="preload" as="image" href="img/pescador.png">'));
    check('pescador acompanha a isca com os olhos e faz expressões',
      jsText.includes('let fisherLook = { x: 0, y: 0 };') &&
      jsText.includes('const lookTarget = lift > 0.04 ? ufoShipPos() : game.lure;') &&
      jsText.includes('fisherLook.x += (lookGoalX - fisherLook.x) * 0.18;') &&
      jsText.includes('ellipse(s * 9 + fisherLook.x,') &&
      jsText.includes('function setFisherExpression(kind, durationMs)') &&
      jsText.includes("setFisherExpression('surpresa', 1700); // fisgou!") &&
      jsText.includes("setFisherExpression(fish.golden || points >= 100 ? 'festa' : 'feliz', 1900)") &&
      jsText.includes("setFisherExpression('frustrado', 1900); // escapou") &&
      jsText.includes("setFisherExpression('raiva', 2800); // roubou os peixes!") &&
      jsText.includes("setFisherExpression('raiva', 2400); // comeram um peixe!") &&
      jsText.includes("setFisherExpression(def.side === 'ajuda' ? 'feliz' : 'susto', 2000)") &&
      jsText.includes("setFisherExpression('panico', UFO_SECONDS * 1000)") &&
      jsText.includes("const react = lift > 0.04 ? 'panico'") &&
      jsText.includes("setFisherExpression(isRecord || game.score >= 300 ? 'festa'") &&
      jsText.includes("react === 'raiva'") && jsText.includes("react === 'panico'") &&
      jsText.includes("react === 'surpresa'") && jsText.includes("react === 'aliviado'"));
    check('rosto da arte nova: pupilas seguem o anzol, pisca e boca/sobrancelha por expressão',
      jsText.includes('const PESCADOR_ROSTO = {') &&
      jsText.includes('function drawPescadorFace(now, react, width, height)') &&
      jsText.includes('drawPescadorFace(now, react, width, height); // olhos/boca/sobrancelhas sobre a arte') &&
      jsText.includes('const olharX = clamp(fisherLook.x, -2.7, 2.7) / 2.7;') &&
      jsText.includes('const px = cx + olharX * rx * 0.34, py = cy + olharY * ry * 0.30;') &&
      jsText.includes('const cicloPiscada = now % 3400;') &&
      jsText.includes("if (react === 'panico') bocaAberta(0.016, 0.026, true); // grito de pânico") &&
      jsText.includes("else if (react === 'surpresa') bocaAberta(0.010, 0.014, false); // boca em O") &&
      jsText.includes('// dentes cerrados') &&
      jsText.includes('const pontaDentro = react === \'raiva\' ? 0.010'));
    check('banner da rosa desce pra não tampar o macaco',
      jsText.includes('awayFromMonkey: item.key === \'rose\'') &&
      jsText.includes('awayFromMonkey: key === \'rose\'') &&
      jsText.includes("classList.toggle('banner-longe-macaco'"));
    check('perfume: +5 segundos no relógio da rodada, com aviso na tela',
      jsText.includes('const PERFUME_TIME_BONUS = 5;') &&
      jsText.includes('const bonus = PERFUME_TIME_BONUS;') &&
      jsText.includes('game.timeLeft += bonus;') &&
      jsText.includes("'🧴 PERFUME! +' + bonus + 's'") &&
      html.includes('data-presente="perfume"') &&
      html.includes('<b>Perfume</b> 20 · +5s no relógio'));
    check('bengala doce: escudo protege o cesto por 7s do macaco e dos pássaros',
      jsText.includes('basketShieldUntil: 0') &&
      jsText.includes('function basketProtected(now)') &&
      jsText.includes('game.basketShieldUntil = Math.max(game.basketShieldUntil, now + def.durationMs)') &&
      jsText.includes("shieldBlockFloater('🍬 Escudo! O macaco não roubou nada!')") &&
      jsText.includes("shieldBlockFloater('🍬 Escudo! Os pássaros não comeram nada!')") &&
      jsText.includes('function drawBasketShield(now)') &&
      jsText.includes('drawBasketShield(now); // escudo da bengala doce') &&
      html.includes('data-presente="candy_cane"') &&
      html.includes('<b>Bengala Doce</b> 1 · cesto protegido 7s'));
    check('coqueiro: água turva 30s, peixes esmaecidos e isca visível',
      jsText.includes('game.murkyUntil = Math.max(game.murkyUntil, now + def.durationMs)') &&
      jsText.includes('const murkyTarget = now < game.murkyUntil ? 1 : 0;') &&
      jsText.includes('const murkAlpha = 1 - game.murkiness * 0.38;') &&
      jsText.includes('function drawMurkyWater(now)') &&
      jsText.includes('drawMurkyWater(now); // coqueiro: névoa turva sobre os peixes (isca vem depois)') &&
      html.includes('data-presente="coconut_tree"') &&
      html.includes('<b>Coqueiro</b> 199 · água turva, chuva e lama 30s') &&
      jsText.includes('function drawRainAndMud(now)') &&
      jsText.includes('drawRainAndMud(now); // coqueiro: chuva forte + lama nas bordas (30s)') &&
      jsText.includes('manchas de LAMA marrom') && jsText.includes('MUD_SPLATS'));
    check('corgi é a nave espacial de 299 moedas (sem piranhas nem tubarão)',
      html.includes('data-presente="piranhas"><img class="gift-img" src="img/corgi.png"') &&
      html.includes('<b>Corgi</b> 299 · nave desce, abduz tudo por 20s e devolve só o pescador, sem o cesto!') &&
      html.includes('Corgi/Nave Espacial · 299') &&
      !html.includes('Tubarão') && !jsText.includes('TUBARÃO') &&
      !html.includes('piranhas no rio'));
    check('caos do rio variado: jacarés, onças e jiboias em bando, 10s, contador zerando',
      html.includes('id="caos"') && html.includes('id="caos-preenchimento"') &&
      jsText.includes('const CHAOS_INVASION_MS = 10000;') &&
      jsText.includes('function addChaos(amount)') &&
      jsText.includes('if (game.chaos >= 100) startChaosInvasion();') &&
      jsText.includes("{ key: 'jacare', icon: '🐊', plural: 'JACARÉS'") &&
      jsText.includes("{ key: 'onca',   icon: '🐆', plural: 'ONÇAS PINTADAS'") &&
      jsText.includes("{ key: 'jiboia', icon: '🐍', plural: 'JIBOIAS'") &&
      jsText.includes('game.chaosBeast = nextChaosBeast();') &&
      jsText.includes('game.chaosCount += 1;') &&
      jsText.includes('game.chaos = 0; // terminou a invasão, o contador volta a zero') &&
      jsText.includes('function drawChaosAnimals(now)') &&
      jsText.includes('function drawJaguar(g, now)') &&
      jsText.includes('function drawBoa(g, now)'));
    check('qualquer pessoa joga com o próprio @ do TikTok',
      html.includes('Qualquer pessoa pode jogar! Coloque seu @ do TikTok') &&
      html.includes('placeholder="seuusuario"') &&
      jsText.includes("els.contaInput.addEventListener('keydown'"));
    check('segurança: tela não mostra @ conectado nem sala, só AO VIVO',
      !html.includes('value="eutahw"') &&
      html.includes('>Conta principal</button>') && html.includes('>Conta de teste</button>') &&
      !html.includes('>@eutahw') && !html.includes('>@Cortes_ptx13') &&
      jsText.includes("els.contaInput.value = '';") &&
      jsText.includes("if (state === 'online') return 'AO VIVO';") &&
      jsText.includes('function safeStatusMessage(state, message)') &&
      !jsText.includes('live do @') && !jsText.includes('sala '));
    check('caos sobe de 3% em 3% por presente, cada um do combo conta o seu',
      jsText.includes('const CHAOS_PER_GIFT = 3;') &&
      jsText.includes('addChaos(CHAOS_PER_GIFT);') &&
      !jsText.includes('chaos: 35') && !jsText.includes('def.chaos'));
    check('combo conta separado: cada contagem começa depois que a outra acabar',
      jsText.includes('CORREÇÃO DE COMBO') &&
      jsText.includes('for (let i = 0; i < count; i++) giftQueue.push({ ...base });') &&
      jsText.includes('function processGiftQueue()') &&
      jsText.includes('if (activeEffects.some((e) => e.key === giftQueue[i].key)) continue;') &&
      jsText.includes('aguardam na fila e disparam um depois do outro') &&
      !jsText.includes('item.repeat > 1'));
    check('rosa atrapalha: macaco rouba 2 peixes, tocar espanta e recupera parte',
      jsText.includes('function summonMonkey(from)') &&
      jsText.includes('function scareMonkey(m)') &&
      jsText.includes('const take = Math.min(2, game.basket);') &&
      jsText.includes('m.stolen = game.basketFish.splice(-take);') &&
      jsText.includes('game.score -= stolenPoints;') &&
      jsText.includes('Recuperou 1 peixe') &&
      jsText.includes('function drawMonkeys(now)') &&
      html.includes('macaco rouba 2 peixes do cesto'));
    check('efeitos antigos removidos (coco caindo, menino, ilha, escudo, onça, peixe forte)',
      !jsText.includes('summonJaguar') &&
      !jsText.includes('islandWave') && !jsText.includes('shieldUntil') &&
      !jsText.includes('coconuts'));
    check('galáxia é sabotagem: noite escura de 10 segundos',
      jsText.includes('GALAXY_NIGHT_MS = 10000') &&
      jsText.includes('game.galaxyUntil = Math.max(game.galaxyUntil, now + GALAXY_NIGHT_MS)') &&
      jsText.includes("sub: 'Noite escura por 10s: só a isca brilha!'"));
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
    check('CSS do banner longe do macaco existe nas duas orientações',
      css.includes('#banner.banner-longe-macaco') &&
      css.includes('body.paisagem #banner.banner-longe-macaco'));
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
      css.includes('body.paisagem #painel-teste') && css.includes('body.paisagem #presentes-guia'));
    check('sem botão PUXA na tela: fisgou, toque em qualquer lugar puxa',
      !html.includes('id="puxa"') && !html.includes('PUXA!') &&
      !css.includes('#puxa') && !jsText.includes('els.puxa') && !jsText.includes('PUXA!') &&
      jsText.includes('if (game.playing && game.hooked && !bowActive()) { pull(); return; }') &&
      html.includes('toque na tela</strong> pra puxar'));
    check('sinal claro de fisgada sem botão: peixe debatendo, linha tremendo, exclamação e som',
      jsText.includes('const hooked = game.hooked === fish;') &&
      jsText.includes('hooked ? 5.2 : 2.2') && jsText.includes('hooked ? 0.42 : 0.16') &&
      jsText.includes("addFloater(game.lure.x, game.lure.y - 58, 'FISGOU! Toque na tela'") &&
      jsText.includes("setFisherExpression('surpresa', 1700)") && jsText.includes('sfx.bite();') &&
      jsText.includes('const tensionShake = game.hooked ?') &&
      jsText.includes("'FISGOU! Toque na tela') +") &&
      jsText.includes('game.pullsDone + \'/\' + game.pullsNeeded'));

    check('sem guia/aviso de controle na tela (suporte continua)',
      !html.includes('id="controle-guia"') && !html.includes('id="controle-dica"') &&
      !css.includes('#controle-guia') && !css.includes('#controle-dica') &&
      !jsText.includes('PAD_GUIDE') && !jsText.includes('padShowGuide') &&
      !jsText.includes('Controle conectado:'));
    check('controle Bluetooth continua funcionando sem texto na tela',
      jsText.includes("window.addEventListener('gamepadconnected'") &&
      jsText.includes("window.addEventListener('gamepaddisconnected'") &&
      jsText.includes('function pollGamepad(dt)') && jsText.includes('pollGamepad(dt);'));
    check('controle: analógico/D-pad move a isca, A/X puxa, B fecha o teste',
      jsText.includes('padAxis(pad.axes[0])') && jsText.includes('mx += dpad(15) - dpad(14)') &&
      jsText.includes('if (padPressed(pad, 0))') && jsText.includes('else if (game.hooked) pull();') &&
      jsText.includes('if (padPressed(pad, 1))'));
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
    check('pescador pro lado, longe das letras nas duas orientações',
      jsText.includes('L.fisherman = { x: 424, feetY: 512 * k') &&
      jsText.includes('flip: -1') &&
      jsText.includes('L.fisherman = { x: clamp(W * 0.42, 340, 430), feetY: 306') &&
      jsText.includes('ctx.scale(L.fisherman.scale * flip * poseScale, L.fisherman.scale * poseScale)'));
    check('peixe valioso pede umas 5 puxadas rápidas, barato umas 3',
      jsText.includes('function fishDifficulty(fish)') &&
      jsText.includes('const level = clamp((points - 10) / 240, 0, 1)') &&
      jsText.includes('pulls: points >= 100 ? 5 : points >= 40 ? 4 : 3') &&
      jsText.includes('game.tension += diff.tensionPerPull') &&
      jsText.includes('dt * diff.tensionDecay') &&
      jsText.includes('diff.escapeWindowMs') &&
      jsText.includes("lendario: { name: 'Peixe Lendário', points: 250, size: 1.32, pulls: 5") &&
      jsText.includes("lambari:  { name: 'Lambari',  points: 10,  size: 0.62, pulls: 3"));
    check('lista de presentes menor: 4 por vez rolando em loop pra cima',
      html.includes('class="guia-viewport"') && html.includes('class="guia-trilho"') &&
      html.includes('aria-hidden="true"') &&
      css.includes('height: calc(var(--guia-item) * 4)') &&
      css.includes('animation: guia-sobe 38s linear infinite') &&
      css.includes('translateY(calc(var(--guia-item) * -16))'));
    check('desempenho: cenário estático em cache e DPR limitado',
      jsText.includes('function ensureBackground(now)') &&
      jsText.includes('ctx.drawImage(bgCanvas, shakeX * scaleX - 10, shakeY * scaleY - 10,') &&
      jsText.includes('Math.sqrt(1350000') && jsText.includes('MAX_PARTICLES'));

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
    check('WebSocket recebe status inicial sem expor conta/sala',
      messages.some((m) => m.type === 'status' && !('username' in m) &&
        !String(m.message || '').includes('@') &&
        !String(m.message || '').toLowerCase().includes('sala')));

    for (const gift of ['rose', 'gg', 'candy_cane', 'love_you', 'heart_me', 'heart_hands', 'mini_dino', 'perfume', 'capybara', 'donut', 'mustache', 'super_gg', 'coconut_tree', 'piranhas', 'galaxy']) {
      ws.send(JSON.stringify({ type: 'demo', gift, from: 'Yara' }));
    }
    await sleep(400);
    for (const gift of ['rose', 'gg', 'candy_cane', 'love_you', 'heart_me', 'heart_hands', 'mini_dino', 'perfume', 'capybara', 'donut', 'mustache', 'super_gg', 'coconut_tree', 'piranhas', 'galaxy']) {
      const m = messages.find((x) => x.type === 'gift' && x.giftKey === gift && x.from === 'Yara');
      check('demonstração de ' + gift + ' chega no WebSocket', !!m, m && JSON.stringify(m));
    }
    const galaxyMsg = messages.find((m) => m.type === 'gift' && m.giftKey === 'galaxy');
    check('galáxia de demonstração vale 1000 moedas', !!galaxyMsg && galaxyMsg.diamonds === 1000);
    const superGgMsg = messages.find((m) => m.type === 'gift' && m.giftKey === 'super_gg');
    check('super GG de demonstração vale 100 moedas', !!superGgMsg && superGgMsg.diamonds === 100);
    const candyMsg = messages.find((m) => m.type === 'gift' && m.giftKey === 'candy_cane');
    check('bengala doce de demonstração vale 1 moeda', !!candyMsg && candyMsg.diamonds === 1);
    const perfumeMsg = messages.find((m) => m.type === 'gift' && m.giftKey === 'perfume');
    check('perfume de demonstração vale 20 moedas', !!perfumeMsg && perfumeMsg.diamonds === 20);
    const coconutMsg = messages.find((m) => m.type === 'gift' && m.giftKey === 'coconut_tree');
    check('coqueiro de demonstração vale 199 moedas', !!coconutMsg && coconutMsg.diamonds === 199);
    const corgiMsg = messages.find((m) => m.type === 'gift' && m.giftKey === 'piranhas');
    check('corgi/nave de demonstração vale 299 moedas', !!corgiMsg && corgiMsg.diamonds === 299);

    const beforeSwitch = messages.length;
    ws.send(JSON.stringify({ type: 'setUsername', username: '@Cortes_ptx13' }));
    await sleep(350);
    const switchStatuses = messages.slice(beforeSwitch).filter((m) => m.type === 'status');
    check('troca de @ funciona sem expor a nova conta/sala no status',
      switchStatuses.length > 0 && switchStatuses.every((m) =>
        !('username' in m) && !String(m.message || '').includes('@') &&
        !String(m.message || '').toLowerCase().includes('cortes_ptx13') &&
        !String(m.message || '').toLowerCase().includes('sala')));

    const health2 = await (await fetch(BASE + '/health')).json();
    check('/health continua sem expor conta/sala depois da troca',
      !('username' in health2) && !JSON.stringify(health2).toLowerCase().includes('cortes_ptx13') &&
      !JSON.stringify(health2).toLowerCase().includes('sala'));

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

    // Nomes como o TikTok entrega (inglês e português) mapeiam certo
    const nameCases = [
      ['Rose', 'rose'], ['Rosa', 'rose'], ['GG', 'gg'],
      ['Heart Hands', 'heart_hands'], ['Mãos fazendo coração', 'heart_hands'],
      ['Mini Dino', 'mini_dino'], ['Mini Dinosaur', 'mini_dino'],
      ['Capybara', 'capybara'], ['Capivara', 'capybara'],
      ['Mustache Hat', 'mustache'], ['Hat and Mustache', 'mustache'],
      ['Chapéu e Bigode', 'mustache'],
      ['Game Controller', 'other'], ['Controle de Videogame', 'other'],
      ['Super GG', 'super_gg'], ['Arco e Flecha', 'super_gg'],
      ['Cupid', 'super_gg'], ['Lion', 'other'], ['Leão', 'other'],
      ['I Love You', 'love_you'], ['Love You', 'love_you'], ['Amo você', 'love_you'],
      ['Heart Me', 'heart_me'], ['Perfume', 'perfume'],
      ['Candy Cane', 'candy_cane'], ['Bengala Doce', 'candy_cane'],
      ['Corgi', 'piranhas'], ['Corgiu', 'piranhas'], ['Piranha', 'piranhas'],
      ['Shark', 'other'], ['Tubarão', 'other'],
      ['Palm Tree', 'coconut_tree'], ['Coconut Tree', 'coconut_tree'],
      ['Coqueiro', 'coconut_tree'],
      ['Galaxy', 'galaxy'], ['Galáxia', 'galaxy'],
      ['Heart', 'other'], ['Island', 'other']
    ];
    for (const [giftName, expected] of nameCases) {
      const res = await fetch(BASE + '/api/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gift: giftName, from: 'Davi' })
      });
      const json = await res.json();
      check('POST /api/demo mapeia "' + giftName + '" para ' + expected,
        res.ok && json.event.giftKey === expected,
        JSON.stringify(json.event));
      await sleep(60);
    }


    // Herói x vilão: servidor repassa fotinha (avatar) e @ de quem mandou
    const demoAvatar = await fetch(BASE + '/api/demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gift: 'galaxy', from: 'Peco', avatar: 'https://exemplo.com/foto.jpg' })
    });
    const demoAvatarJson = await demoAvatar.json();
    await sleep(250);
    check('presente carrega a fotinha (avatar https) de quem mandou',
      demoAvatar.ok && demoAvatarJson.event.avatar === 'https://exemplo.com/foto.jpg' &&
      messages.some((m) => m.type === 'gift' && m.from === 'Peco' && m.avatar === 'https://exemplo.com/foto.jpg'));
    const demoBadAvatar = await fetch(BASE + '/api/demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gift: 'rose', from: 'Yara', avatar: 'javascript:alert(1)' })
    });
    const demoBadAvatarJson = await demoBadAvatar.json();
    check('avatar que não é https é descartado (vira inicial do nome)',
      demoBadAvatar.ok && demoBadAvatarJson.event.avatar === null);
    const serverText = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
    check('servidor lê profilePictureUrl do evento do TikTok e repassa no WebSocket',
      serverText.includes('function avatarOf(data)') &&
      serverText.includes('data.profilePictureUrl') &&
      serverText.includes('avatar: avatarOf(data)') &&
      serverText.includes('uniqueId: uniqueIdOf(data)'));
    check('fim de rodada: herói x vilão com fotinha em círculo e mini ranking com linha no meio',
      html.includes('id="fim-ranking"') &&
      jsText.includes('function renderEndRanking()') &&
      jsText.includes('HERÓI da rodada') && jsText.includes('VILÃO da rodada') &&
      jsText.includes('Quem mais ajudou') && jsText.includes('Quem mais atrapalhou') &&
      jsText.includes('rank-linha') &&
      jsText.includes("side: 'ajuda', rank: 60") && jsText.includes("side: 'atrapalha', rank: 100") &&
      jsText.includes('rankGift(item)') &&
      jsText.includes('roundRanking = new Map()') &&
      jsText.includes('function avatarHTML(person, cls)'));
    check('sons WebAudio em tudo: destrava no gesto, um som por presente e ambientes em loop',
      jsText.includes('function ensureAudio()') &&
      jsText.includes('createDynamicsCompressor') &&
      jsText.includes("window.addEventListener(ev, () => ensureAudio()") &&
      jsText.includes('function giftSound(key)') &&
      ['rose','gg','candy_cane','love_you','heart_me','heart_hands','mini_dino','perfume',
       'capybara','donut','mustache','super_gg','coconut_tree','piranhas','galaxy']
        .every((k) => jsText.includes("key === '" + k + "'")) &&
      jsText.includes('giftSound(item.key)') &&
      jsText.includes('sfx.bite()') && jsText.includes('sfx.pull(game.pullsDone, game.pullsNeeded)') &&
      jsText.includes('sfx.catch(points)') && jsText.includes('sfx.escape()') &&
      jsText.includes('sfx.gator(beast.key)') && jsText.includes('sfx.tick(after === 0)') &&
      jsText.includes('sfx.endRound(isRecord)') && jsText.includes('sfx.click()') &&
      jsText.includes('function updateAmbient(now)') &&
      jsText.includes("localStorage.getItem('pescaRioSom')"));
    const cssText = fs.readFileSync(path.join(__dirname, '..', 'public', 'style.css'), 'utf8');
    check('fotinha redonda (border-radius 50%) no herói/vilão e no ranking',
      cssText.includes('.avatar-redondo') && cssText.includes('border-radius: 50%') &&
      cssText.includes('.hv-avatar') && cssText.includes('.rank-avatar') &&
      cssText.includes('.rank-linha'));
    check('foto de perfil em círculo na hora do presente: banner, fila e painel de efeitos',
      jsText.includes("avatarHTML(opts.person, 'banner-avatar')") &&
      jsText.includes('banner-gift-badge') &&
      jsText.includes('person: { name: item.from, avatar: item.avatar }') &&
      jsText.includes('person: { name: base.from, avatar: base.avatar }') &&
      jsText.includes("avatarHTML({ name: e.from, avatar: e.avatar }, 'efeito-avatar')") &&
      jsText.includes("avatarHTML({ name: g.from, avatar: g.avatar }, 'efeito-avatar')") &&
      cssText.includes('.banner-quem') && cssText.includes('.banner-avatar') &&
      cssText.includes('.efeito-avatar'));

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
