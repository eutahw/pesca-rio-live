'use strict';
/* Pesca no Rio da Aldeia — jogo da live.
   Vertical (retrato): mundo virtual 540x960 (9:16), como sempre.
   Horizontal (paisagem): mundo virtual largo de verdade — altura 540 e
   largura conforme a proporção da tela — rio mais largo, mais peixes
   visíveis e pescador/cesto reposicionados. Virar o celular no meio da
   pescaria remapeia as posições, sem perder peixe, presente nem rodada. */
let W = 540, H = 960;
const canvas = document.getElementById('game');
let ctx = canvas.getContext('2d'); // trocado temporariamente ao pintar o cenário em cache
const $ = (id) => document.getElementById(id);
const els = {
  pontos: $('pontos'), cesto: $('cesto'), tempo: $('tempo'), recorde: $('recorde'),
  statusPonto: $('status-ponto'), statusTexto: $('status-texto'),
  banner: $('banner'), efeitos: $('efeitos-ativos'), puxa: $('puxa'),
  inicio: $('inicio'), fim: $('fim'), fimTitulo: $('fim-titulo'), fimResumo: $('fim-resumo'),
  inicioStatus: $('inicio-status'), contaInput: $('conta-input'),
  painelTeste: $('painel-teste'), nomeTeste: $('nome-teste'), btnSom: $('btn-som'),
  controleGuia: $('controle-guia'), controleDica: $('controle-dica'), cantoSecreto: $('canto-secreto')
};

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

// Âncoras da cena por orientação. No retrato são exatamente os valores
// históricos do jogo; na paisagem a cena se espalha pela tela larga.
const L = {};
function computeLayout(landscape, aspect) {
  L.land = landscape;
  if (!landscape) {
    // Retrato preenchendo a tela toda: largura fixa 540 e altura conforme
    // a proporção real do celular (9:16 = 960; celular alto ganha rio
    // mais fundo, sem faixa preta e sem esticar a imagem).
    W = 540;
    H = clamp(Math.round(W / aspect), 700, 1300);
    const k = H / 960;                   // escala vertical da cena
    L.skyH = 480 * k;                    // fim do céu / começo da mata
    L.sun = { x: 408, y: 128 * k };
    L.forest = [
      { y: 318 * k, r: 74, seed: 11 }, { y: 362 * k, r: 88, seed: 23 }, { y: 408 * k, r: 96, seed: 37 }
    ];
    L.bankTop = 428 * k; L.bankBottom = 548 * k; // faixa de terra da margem
    L.waterTop = 532 * k;                // linha da água
    L.fishMinY = 555 * k; L.fishMaxY = H - 115;  // faixa onde os peixes nascem
    L.fishClampMinY = 540 * k; L.fishClampMaxY = H - 102;
    L.lureBounds = { x1: 84, x2: 428, y1: L.waterTop - 4, y2: H - 198 };
    L.fisherman = { x: 118, feetY: 494 * k, scale: 1.17 * clamp(k, 0.82, 1.05) };
    L.basket = L.basket || {}; L.basket.x = 196; L.basket.y = 468 * k;
    L.ocas = [[300, 462 * k, 0.92], [438, 470 * k, 0.68], [176, 468 * k, 0.58]];
    L.palms = [[492, 486 * k, 0.92, -1], [38, 478 * k, 0.72, 1]];
    L.ambientFish = 7;                   // peixes ambientes no rio
    L.capybaraY = 612 * k;
    L.monkeyStart = { x: 66, y: 150 * k };
    L.monkeyFlee = { x: 40, y: 120 * k };
    L.jaguarY = 438 * k; L.jaguarStopX = 92;
    L.rodLen = 212;
    L.rightMargin = 96;                  // direita livre p/ botões do TikTok
  } else {
    H = 540;
    W = clamp(Math.round(H * aspect), 720, 1500);
    L.skyH = 262;
    L.sun = { x: W - 148, y: 82 };
    L.forest = [
      { y: 148, r: 54, seed: 11 }, { y: 186, r: 64, seed: 23 }, { y: 222, r: 70, seed: 37 }
    ];
    L.bankTop = 212; L.bankBottom = 322;
    L.waterTop = 304;
    L.fishMinY = 330; L.fishMaxY = 500;
    L.fishClampMinY = 318; L.fishClampMaxY = 512;
    L.lureBounds = { x1: 170, x2: W - 110, y1: 312, y2: 462 };
    L.fisherman = { x: 148, feetY: 306, scale: 0.86 };
    L.basket = L.basket || {}; L.basket.x = 240; L.basket.y = 284;
    L.ocas = [[W * 0.44, 272, 0.72], [W * 0.64, 278, 0.54], [W * 0.84, 274, 0.62]];
    L.palms = [[W - 52, 288, 0.72, -1], [42, 284, 0.58, 1]];
    L.ambientFish = 11;                  // rio largo: mais peixe visível
    L.capybaraY = 372;
    L.monkeyStart = { x: 72, y: 84 };
    L.monkeyFlee = { x: 44, y: 66 };
    L.jaguarY = 254; L.jaguarStopX = 136;
    L.rodLen = 246;
    L.rightMargin = 24;
  }
}
computeLayout(false, 9 / 16);

// ------------------------------------------------------------------ estado
const ROUND_SECONDS = 120;
const GALAXY_NIGHT_MS = 10000; // galáxia: 10s de noite escura, só a isca brilha
const game = {
  playing: false,
  score: 0,
  basket: 0,
  basketFish: [],        // pontos exatos de cada peixe no cesto, na ordem pescada
  timeLeft: ROUND_SECONDS,
  record: loadRecord(),
  lure: { x: 270, y: 640, tx: 270, ty: 640 },
  hooked: null,          // peixe fisgado
  pullsNeeded: 1,
  pullsDone: 0,
  escapeAt: 0,
  tension: 0,            // tensão da linha 0..100; estoura se passar
  struggleAt: 0,         // próximo tranco do peixe fisgado
  castAt: 0,             // início da animação de arremesso
  react: null,           // reação do personagem {kind, until}
  biteCooldownUntil: 0,
  shieldUntil: 0,
  islandUntil: 0,
  islandSpot: { x: 300, y: 660 },
  galaxyUntil: 0,
  scareUntil: 0,
  fishVanishUntil: 0,    // donut: rio sem peixe até aqui
  fishReturnNextAt: 0,   // donut: próximo peixe a voltar
  fishReturnRemaining: 0,// donut: quantos ainda faltam voltar
  night: 0,              // 0 dia .. 1 noite da galáxia
  rodBend: 0,
  lastCatchAt: 0
};
function loadRecord() {
  try { return JSON.parse(localStorage.getItem('pescaRioRecorde') || '{"score":0,"fish":0}'); }
  catch (e) { return { score: 0, fish: 0 }; }
}
function saveRecord() {
  if (game.score > game.record.score) {
    game.record = { score: game.score, fish: game.basket };
    try { localStorage.setItem('pescaRioRecorde', JSON.stringify(game.record)); } catch (e) {}
  }
}

let fishes = [];
let particles = [];
let floaters = [];   // textos flutuantes (+40)
let petals = [];
let coconuts = [];
let flyingFish = []; // peixe voando pro cesto
let monkey = null;
let jaguar = null; // onça-pintada do chapéu de bigode
let capybara = null;
let donutAnim = null; // donut gigante caindo / boiando no rio
let ripples = [];

const FISH_TYPES = {
  lambari:  { name: 'Lambari',  points: 10,  size: 0.62, pulls: 1, body: '#b8d4d8', belly: '#eef6f2', fin: '#7fb3b0', stripe: '#5e8f96' },
  piau:     { name: 'Piau',     points: 20,  size: 0.85, pulls: 1, body: '#9db8a4', belly: '#e8eed2', fin: '#6d8f6a', stripe: '#49684e' },
  tucunare: { name: 'Tucunaré', points: 40,  size: 1.15, pulls: 2, body: '#7fae56', belly: '#e9e3a8', fin: '#c96a2e', stripe: '#33512e' },
  dourado:  { name: 'Dourado',  points: 100, size: 1.05, pulls: 3, body: '#f2b63c', belly: '#ffe9a8', fin: '#d97c1e', stripe: '#b35c12' },
  raro:     { name: 'Peixe Raro', points: 60, size: 1.0, pulls: 2, body: '#37b8a6', belly: '#c9f2e4', fin: '#f2c879', stripe: '#14665a' }
};

function spawnFish(type, opts) {
  opts = opts || {};
  // Donut no rio: nenhum peixe novo entra enquanto eles estão sumidos
  // (só os que voltam aos poucos, marcados com allowReturn).
  if (!opts.allowReturn && performance.now() < game.fishVanishUntil) return null;
  const t = FISH_TYPES[type] || FISH_TYPES.lambari;
  const fromLeft = opts.fromLeft !== undefined ? opts.fromLeft : Math.random() < 0.5;
  const fish = {
    type, ...t,
    x: opts.x !== undefined ? opts.x : (fromLeft ? -50 : W + 50),
    y: opts.y !== undefined ? opts.y : rand(L.fishMinY, L.fishMaxY),
    dir: fromLeft ? 1 : -1,
    speed: opts.speed || rand(36, 68) * (type === 'lambari' ? 1.3 : 1),
    phase: rand(0, Math.PI * 2),
    attracted: opts.attracted || 0, // segundos nadando rumo à isca
    golden: type === 'dourado'
  };
  fishes.push(fish);
  return fish;
}
function spawnSchool(type, count, attracted) {
  for (let i = 0; i < count; i++) {
    spawnFish(type, {
      x: clamp(game.lure.x + rand(-260, 260), 30, W - 30),
      y: clamp(game.lure.y + rand(-90, 110), L.fishClampMinY + 5, L.fishClampMaxY - 8),
      attracted: attracted || 6
    });
  }
}
for (let i = 0; i < 7; i++) {
  const f = spawnFish(['lambari', 'lambari', 'piau', 'piau', 'tucunare'][i % 5]);
  f.x = rand(40, W - 40);
}

// ------------------------------------------------------------------ orientação
// Detecta retrato/paisagem pelo tamanho real do palco, ajusta o canvas
// (resolução) e o mundo virtual (W/H + âncoras), e remapeia tudo que está
// em cena pra nova geometria — virar o celular não perde a pescaria.
function remapEntities(oldW, oldH) {
  const sx = W / oldW, sy = H / oldH;
  const move = (o, xKey, yKey) => {
    if (!o) return;
    o[xKey || 'x'] *= sx;
    o[yKey || 'y'] *= sy;
  };
  for (const f of fishes) {
    move(f);
    f.y = clamp(f.y, L.fishClampMinY, L.fishClampMaxY);
  }
  move(game.lure); move(game.lure, 'tx', 'ty');
  game.lure.tx = clamp(game.lure.tx, L.lureBounds.x1, L.lureBounds.x2);
  game.lure.ty = clamp(game.lure.ty, L.lureBounds.y1, L.lureBounds.y2);
  game.lure.x = clamp(game.lure.x, L.lureBounds.x1, L.lureBounds.x2);
  game.lure.y = clamp(game.lure.y, L.lureBounds.y1, L.lureBounds.y2);
  move(game.islandSpot);
  for (const list of [particles, floaters, petals, ripples, flyingFish]) {
    for (const o of list) move(o);
  }
  for (const c of coconuts) { move(c); move(c, 'tx', 'ty'); }
  if (monkey) move(monkey);
  if (jaguar) { jaguar.x *= sx; jaguar.y = L.jaguarY; }
  if (capybara) { capybara.x *= sx; capybara.y = L.capybaraY; }
  if (donutAnim) { move(donutAnim); donutAnim.ty *= sy; }
}
function fitCanvas() {
  const r = canvas.getBoundingClientRect();
  if (!r.width || !r.height) return;
  // DPR limitado: no máximo 1,6 e com orçamento de ~1,35 milhão de pixels.
  // Em celular o desenho pintado continua bonito e o frame fica bem mais leve.
  const dpr = Math.max(1, Math.min(1.6, window.devicePixelRatio || 1,
    Math.sqrt(1350000 / Math.max(1, r.width * r.height))));
  canvas.width = Math.round(r.width * dpr);
  canvas.height = Math.round(r.height * dpr);
  const aspect = r.width / r.height;
  const landscape = aspect >= 1;
  const oldW = W, oldH = H, wasLand = L.land;
  computeLayout(landscape, aspect);
  document.body.classList.toggle('paisagem', landscape);
  if (W !== oldW || H !== oldH) remapEntities(oldW, oldH);
  if (landscape && !wasLand) {
    // rio largo pede mais peixe na água (sem ressuscitar peixe do donut)
    const ambient = fishes.filter((f) => !f.golden && f.type !== 'raro').length;
    if (performance.now() >= game.fishVanishUntil && game.fishReturnRemaining === 0) {
      for (let i = ambient; i < L.ambientFish; i++) {
        const f = spawnFish(['lambari', 'lambari', 'piau', 'piau', 'tucunare'][i % 5]);
        if (f) f.x = rand(40, W - 40);
      }
    }
  }
}
window.addEventListener('resize', fitCanvas);
window.addEventListener('orientationchange', () => setTimeout(fitCanvas, 60));
if (window.visualViewport) window.visualViewport.addEventListener('resize', fitCanvas);
fitCanvas();

// ------------------------------------------------------------------ som
let audioCtx = null;
let soundOn = true;
function beep(freq, dur, type, gain, slideTo) {
  if (!soundOn) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, audioCtx.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, audioCtx.currentTime + dur);
    g.gain.setValueAtTime(gain || 0.08, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch (e) { /* sem som, sem problema */ }
}
const sfx = {
  bite: () => { beep(880, 0.12, 'square', 0.05, 1320); setTimeout(() => beep(1320, 0.14, 'square', 0.05), 110); },
  catch: () => { beep(523, 0.14, 'triangle', 0.09); setTimeout(() => beep(784, 0.2, 'triangle', 0.09), 110); },
  splash: () => beep(300, 0.25, 'sine', 0.06, 90),
  gift: () => { beep(659, 0.16, 'triangle', 0.08); setTimeout(() => beep(988, 0.22, 'triangle', 0.08), 130); },
  monkey: () => beep(700, 0.3, 'sawtooth', 0.045, 380),
  jaguar: () => { beep(180, 0.42, 'sawtooth', 0.07, 82); setTimeout(() => beep(130, 0.34, 'sawtooth', 0.06, 70), 150); },
  jaguarEat: () => { beep(240, 0.16, 'square', 0.05, 120); setTimeout(() => beep(190, 0.18, 'square', 0.05, 95), 150); },
  donutFall: () => beep(1200, 0.75, 'sine', 0.055, 180),
  donutSplash: () => { beep(220, 0.45, 'sine', 0.1, 60); setTimeout(() => beep(520, 0.22, 'triangle', 0.07, 240), 90); },
  galaxy: () => { beep(880, 0.55, 'sine', 0.055, 220); setTimeout(() => beep(1320, 0.7, 'triangle', 0.04, 330), 160); },
  escape: () => beep(500, 0.3, 'sine', 0.06, 220)
};

// ------------------------------------------------------------------ banner
let bannerTimer = null;
function showBanner(title, sub, ms) {
  els.banner.innerHTML = '';
  els.banner.appendChild(document.createTextNode(title));
  if (sub) {
    const small = document.createElement('small');
    small.textContent = sub;
    els.banner.appendChild(small);
  }
  els.banner.classList.remove('escondido', 'saindo');
  els.banner.style.animation = 'none';
  void els.banner.offsetWidth;
  els.banner.style.animation = '';
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => {
    els.banner.classList.add('saindo');
    setTimeout(() => els.banner.classList.add('escondido'), 400);
  }, ms || 3400);
}
function addFloater(x, y, text, color) {
  floaters.push({ x, y, text, color: color || '#ffe9bd', born: performance.now() });
}
const MAX_PARTICLES = 220; // teto pra presente em rajada não travar o jogo
function splash(x, y, n, color) {
  if (ripples.length < 30) ripples.push({ x, y, r: 6, alpha: 0.75 });
  const total = Math.min(n || 14, Math.max(0, MAX_PARTICLES - particles.length));
  for (let i = 0; i < total; i++) {
    particles.push({
      x, y, vx: rand(-70, 70), vy: rand(-170, -40),
      g: 420, life: rand(0.35, 0.7), born: performance.now(),
      r: rand(1.6, 3.6), color: color || '#c9f2ff'
    });
  }
}
function sparkle(x, y, n, color) {
  const total = Math.min(n || 18, Math.max(0, MAX_PARTICLES - particles.length));
  for (let i = 0; i < total; i++) {
    particles.push({
      x: x + rand(-30, 30), y: y + rand(-24, 24),
      vx: rand(-26, 26), vy: rand(-60, -12),
      g: -30, life: rand(0.5, 1.1), born: performance.now(),
      r: rand(1.4, 3.2), color: color || '#ffd98a', star: true
    });
  }
}

// ------------------------------------------------------------------ rodada
function startRound() {
  game.playing = true;
  game.score = 0;
  game.basket = 0;
  game.basketFish = [];
  game.timeLeft = ROUND_SECONDS;
  game.hooked = null;
  game.shieldUntil = 0;
  game.islandUntil = 0;
  game.galaxyUntil = 0;
  game.night = 0;
  game.scareUntil = 0;
  game.fishVanishUntil = 0;
  game.fishReturnRemaining = 0;
  monkey = null;
  jaguar = null;
  capybara = null;
  donutAnim = null;
  els.inicio.classList.add('escondido');
  els.fim.classList.add('escondido');
  els.painelTeste.classList.add('fechado');
  game.castAt = performance.now();
  showBanner('Valendo! Encha o cesto!', padIndex !== null
    ? 'Analógico move a isca, A/X puxa. Puxa com calma: linha esticada arrebenta!'
    : 'Arraste o dedo pra mover a isca. Puxa com calma: linha esticada arrebenta!', 3000);
  updateHud();
}
function endRound() {
  game.playing = false;
  game.hooked = null;
  els.puxa.classList.add('escondido');
  const isRecord = game.score > game.record.score;
  saveRecord();
  els.fimTitulo.textContent = isRecord ? 'Recorde novo, pescador!' : 'Fim da pescaria!';
  els.fimResumo.textContent =
    'Você pescou ' + game.basket + (game.basket === 1 ? ' peixe' : ' peixes') +
    ' e fez ' + game.score + ' pontos.' +
    (isRecord ? ' Melhor pescaria até agora!' : ' Recorde: ' + game.record.score + ' pontos.');
  els.fim.classList.remove('escondido');
  updateHud();
}
function fmtTime(s) {
  s = Math.max(0, Math.ceil(s));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
function updateHud() {
  els.pontos.textContent = game.score;
  els.cesto.textContent = game.basket;
  els.tempo.textContent = fmtTime(game.timeLeft);
  els.recorde.textContent = Math.max(game.record.score, game.score);
  const now = performance.now();
  const chips = [];
  if (now < game.galaxyUntil) chips.push('Noite da galáxia ' + Math.ceil((game.galaxyUntil - now) / 1000) + 's');
  if (now < game.shieldUntil) chips.push('Cesto protegido ' + Math.ceil((game.shieldUntil - now) / 1000) + 's');
  if (now < game.islandUntil) chips.push('Ponto dourado ×5 ' + Math.ceil((game.islandUntil - now) / 1000) + 's');
  if (now < game.fishVanishUntil) chips.push('Peixes sumiram! ' + Math.ceil((game.fishVanishUntil - now) / 1000) + 's');
  else if (game.fishReturnRemaining > 0) chips.push('Peixes voltando...');
  const chipsHtml = chips.map((c) => '<span class="efeito-chip">' + c + '</span>').join('');
  if (chipsHtml !== updateHud._chips) { updateHud._chips = chipsHtml; els.efeitos.innerHTML = chipsHtml; }
}

// ------------------------------------------------------------------ pesca
function bite(fish) {
  game.hooked = fish;
  game.pullsNeeded = fish.pulls;
  game.pullsDone = 0;
  game.tension = 18;
  game.struggleAt = performance.now() + rand(700, 1300);
  // Janela curta: peixe grande não espera. Demorou, escapou.
  game.escapeAt = performance.now() + (fish.pulls >= 3 ? 3600 : fish.pulls === 2 ? 3200 : 2800);
  els.puxa.classList.remove('escondido');
  els.puxa.textContent = 'PUXA!';
  splash(game.lure.x, game.lure.y, 18);
  sfx.bite();
  if (navigator.vibrate) navigator.vibrate(60);
  padRumble(0.7, 0.4, 160); // controle vibra na fisgada
}
function pull() {
  if (!game.playing || !game.hooked) return;
  const fish = game.hooked;
  // Puxar com força demais estica a linha: se a tensão estourar, arrebenta.
  // O truque é puxar, esperar a tensão baixar um pouco e puxar de novo.
  game.tension += 24 + fish.size * 10;
  game.rodBend = 1;
  splash(game.lure.x, game.lure.y, 10);
  beep(420 + game.pullsDone * 160, 0.12, 'triangle', 0.08, 700);
  if (game.tension >= 100) {
    addFloater(game.lure.x, game.lure.y - 52, 'A linha arrebentou!', '#ff9a7a');
    escapeFish(true);
    return;
  }
  game.pullsDone += 1;
  if (game.pullsDone < game.pullsNeeded) {
    els.puxa.textContent = game.tension > 68 ? 'CALMA... PUXA!' : 'PUXA DE NOVO!';
    game.escapeAt = Math.max(game.escapeAt, performance.now() + 2100);
    return;
  }
  catchFish(fish);
}
function catchFish(fish) {
  const now = performance.now();
  const inIsland = now < game.islandUntil &&
    dist(fish.x, fish.y, game.islandSpot.x, game.islandSpot.y) < 95;
  const points = fish.points * (inIsland ? 5 : 1);
  game.score += points;
  game.basket += 1;
  game.basketFish.push(points);
  game.lastCatchAt = now;
  flyingFish.push({ fish, x: fish.x, y: fish.y, t: 0 });
  fishes = fishes.filter((f) => f !== fish);
  game.hooked = null;
  game.tension = 0;
  game.castAt = now + 350; // arremessa de novo depois de guardar o peixe
  game.react = { kind: fish.golden ? 'festa' : 'feliz', until: now + 1500 };
  game.biteCooldownUntil = now + 700;
  els.puxa.classList.add('escondido');
  addFloater(game.lure.x, game.lure.y - 46,
    '+' + points + (inIsland ? ' ×5!' : '') + ' ' + fish.name,
    fish.golden || inIsland ? '#ffd98a' : '#eafff2');
  sparkle(game.lure.x, game.lure.y - 10, fish.golden ? 30 : 14);
  sfx.catch();
  if (navigator.vibrate) navigator.vibrate([40, 40, 80]);
  padRumble(0.5, 0.8, 220); // e comemora na captura
  updateHud();
}
function escapeFish(snapped) {
  if (!game.hooked) return;
  if (!snapped) addFloater(game.lure.x, game.lure.y - 40, 'Escapou!', '#ffb59a');
  game.tension = 0;
  game.react = { kind: 'triste', until: performance.now() + 1400 };
  game.hooked.attracted = 0;
  game.hooked.speed *= 2.2;
  game.hooked = null;
  game.biteCooldownUntil = performance.now() + 1200;
  els.puxa.classList.add('escondido');
  sfx.escape();
}
els.puxa.addEventListener('pointerdown', (e) => { e.preventDefault(); pull(); });

// ------------------------------------------------------------------ presentes
const GIFT_LABEL = {
  rose: 'uma ROSA', palm: 'um COQUEIRO', island: 'uma ILHA', galaxy: 'uma GALÁXIA',
  heart: 'um CORAÇÃO', capybara: 'uma CAPIVARA', donut: 'um DONUT', boy: 'um MENINO',
  mustache: 'um CHAPÉU DE BIGODE', other: 'um presente'
};
const GIFT_ICON = {
  rose: '🌹', palm: '🌴', island: '🏝️', heart: '❤️', capybara: '🦫',
  boy: '👦', mustache: '🎩', donut: '🍩', galaxy: '🌌', other: '🎁'
};
function applyGift(ev) {
  const now = performance.now();
  const key = ev.giftKey || 'other';
  const from = ev.from || 'Alguém';
  const repeat = Math.max(1, ev.repeatCount || 1);
  showBanner((GIFT_ICON[key] || '🎁') + ' ' + from + ' mandou ' + (GIFT_LABEL[key] || 'um presente') + (repeat > 1 ? ' ×' + repeat : '') + '!',
    giftSubtitle(key));
  sfx.gift();

  if (key === 'rose') {
    for (let i = 0; i < 24; i++) {
      petals.push({ x: rand(20, W - 60), y: rand(-160, -10), vy: rand(38, 78), sway: rand(0, 6.28), r: rand(5, 9) });
    }
    // Rosa: chama um Dourado (100 pontos) nadando rumo à isca.
    const golden = spawnFish('dourado', { attracted: 14, allowReturn: true });
    if (golden) {
      golden.x = clamp(game.lure.x + (Math.random() < 0.5 ? -260 : 260), 30, W - 30);
      golden.y = clamp(game.lure.y + rand(-40, 60), L.fishClampMinY + 5, L.fishClampMaxY - 8);
      golden.dir = golden.x < game.lure.x ? 1 : -1;
      sparkle(golden.x, golden.y, 26, '#ffd98a');
    }
  } else if (key === 'palm') {
    // Coqueiro é sabotagem: o coco cai perto da isca e, no splash,
    // espanta só os peixes que estiverem perto dela.
    coconuts.push({ x: L.palms[0][0] - 24, y: L.palms[0][1] - 150 * L.palms[0][2], tx: clamp(game.lure.x + rand(-50, 50), L.lureBounds.x1, L.lureBounds.x2), ty: clamp(game.lure.y + rand(-20, 40), L.fishMinY, L.fishMaxY), t: 0, scare: true });
  } else if (key === 'island') {
    // Ilha é presente caro: sabotagem grande — a maré varre o rio e
    // todos os peixes somem por 8s, voltando aos poucos.
    islandWave(from);
  } else if (key === 'galaxy') {
    // Sabotagem: cai uma noite escura de galáxia por 10s e só a isca
    // brilha (halo de luz), dificultando enxergar os peixes.
    game.galaxyUntil = Math.max(game.galaxyUntil, now + GALAXY_NIGHT_MS);
    sparkle(W / 2 - 40, H * 0.24, 28, '#cfc4ff');
    game.react = { kind: 'macaco', until: now + 2400 }; // cara de susto
    sfx.galaxy();
  } else if (key === 'heart') {
    game.shieldUntil = now + 30000;
    sparkle(BASKET_POS.x, BASKET_POS.y - 16, 26, '#ff9db0');
  } else if (key === 'capybara') {
    if (!capybara) capybara = { x: -90, y: L.capybaraY, phase: 'swim', t: 0 };
    game.scareUntil = Math.max(game.scareUntil, now + 3000);
  } else if (key === 'donut') {
    summonDonut(from, repeat);
  } else if (key === 'boy') {
    summonMonkey(from);
  } else if (key === 'mustache') {
    summonJaguar(from);
  } else {
    spawnSchool('lambari', 3, 7);
    sparkle(game.lure.x, game.lure.y, 20);
  }
  updateHud();
}
function giftSubtitle(key) {
  return {
    rose: 'A rosa chamou um DOURADO de 100 pontos!',
    palm: 'Coco caiu perto da isca: os peixes fugiram!',
    island: 'A maré da ilha varreu o rio: os peixes sumiram por 8s!',
    galaxy: 'Noite escura por 10s: só a isca brilha!',
    heart: 'Cesto protegido por 30s!',
    capybara: 'Ela pula no rio... e atrai peixão!',
    donut: 'Donut gigante no rio: cardume faminto vindo pra isca!',
    boy: 'O macaco desceu da árvore pra roubar 2 peixes!',
    mustache: 'A onça-pintada vem comer TODOS os peixes do cesto!',
    other: 'O rio agradece: peixes chegando!'
  }[key] || '';
}

// ------------------------------------------------------------------ macaco
const BASKET_POS = L.basket; // posição do cesto conforme a orientação
function summonMonkey(from) {
  if (monkey) return; // um ladrão por vez
  monkey = {
    x: L.monkeyStart.x, y: L.monkeyStart.y, phase: 'swing', t: 0,
    stolen: 0, stolenPoints: 0, stolenFish: [], from: from || '', scared: false
  };
  game.react = { kind: 'macaco', until: performance.now() + 3200 };
  sfx.monkey();
}
function scareMonkey() {
  if (!monkey || monkey.phase === 'flee') return;
  monkey.scared = true;
  if (monkey.stolen > 0) {
    const recovered = Math.ceil(monkey.stolen / 2);
    // Devolve os peixes recuperados com o valor exato de cada um.
    const recoveredFish = monkey.stolenFish.splice(0, recovered);
    const pointsBack = recoveredFish.reduce((sum, p) => sum + p, 0);
    game.basketFish.push(...recoveredFish);
    game.basket += recovered;
    game.score += pointsBack;
    addFloater(BASKET_POS.x, BASKET_POS.y - 92, '+' + pointsBack + ' pontos!', '#a8f0c0');
    showBanner('Você espantou o macaco!',
      'Recuperou ' + recovered + (recovered === 1 ? ' peixe' : ' peixes') +
      ' do cesto: +' + pointsBack + ' pontos!', 2800);
    monkey.stolen -= recovered;
    monkey.stolenPoints -= pointsBack;
  } else {
    showBanner('Você espantou o macaco!', 'Ele fugiu sem pegar nada!', 2600);
  }
  monkey.phase = 'flee';
  monkey.t = 0;
  sfx.monkey();
  updateHud();
}
function updateMonkey(dt) {
  if (!monkey) return;
  monkey.t += dt;
  const now = performance.now();
  if (monkey.phase === 'swing') {
    const k = Math.min(1, monkey.t / 1.5);
    const ease = 1 - Math.pow(1 - k, 2);
    monkey.x = L.monkeyStart.x + (BASKET_POS.x - L.monkeyStart.x) * ease;
    monkey.y = L.monkeyStart.y + (BASKET_POS.y - 66 - L.monkeyStart.y) * ease + Math.sin(k * Math.PI) * -36;
    if (k >= 1) {
      if (now < game.shieldUntil) {
        showBanner('O coração protegeu o cesto!', 'O macaco bateu no escudo e fugiu!', 3000);
        sparkle(BASKET_POS.x, BASKET_POS.y - 30, 30, '#ff9db0');
        monkey.phase = 'flee'; monkey.t = 0;
      } else {
        monkey.phase = 'grab'; monkey.t = 0;
      }
    }
  } else if (monkey.phase === 'grab') {
    monkey.y = BASKET_POS.y - 66 + Math.sin(monkey.t * 22) * 3;
    if (monkey.t > 0.85) {
      const steal = Math.min(game.basket, 2);
      if (steal > 0 && game.playing) {
        // Rouba os peixes do topo do cesto (os últimos pescados) e desconta
        // exatamente o valor deles da pontuação principal.
        monkey.stolenFish = game.basketFish.splice(-steal);
        monkey.stolen = steal;
        monkey.stolenPoints = monkey.stolenFish.reduce((sum, p) => sum + p, 0);
        game.basket -= steal;
        game.score -= monkey.stolenPoints;
        addFloater(BASKET_POS.x, BASKET_POS.y - 92,
          '-' + monkey.stolenPoints + ' pontos!', '#ffb59a');
        showBanner('O macaco roubou ' + steal + (steal === 1 ? ' peixe' : ' peixes') + '!',
          '-' + monkey.stolenPoints + ' pontos! Toque nele pra espantar e recuperar!', 3200);
      } else {
        showBanner('O macaco não achou peixe!', 'Cesto vazio, ele foi embora de mãos abanando.', 2800);
      }
      monkey.phase = 'flee'; monkey.t = 0;
      updateHud();
    }
  } else if (monkey.phase === 'flee') {
    const k = Math.min(1, monkey.t / 1.3);
    monkey.x = monkey.x + (L.monkeyFlee.x - monkey.x) * dt * 3.2;
    monkey.y = monkey.y + (L.monkeyFlee.y - monkey.y) * dt * 3.2;
    if (k >= 1 || monkey.y < L.monkeyFlee.y + 10) monkey = null;
  }
}

// ------------------------------------------------------------------ onça
// Chapéu de Bigode: uma onça-pintada entra correndo pela margem, come
// TODOS os peixes do cesto e sai correndo. O coração ainda protege o cesto.
function summonJaguar(from) {
  if (jaguar) {
    jaguar.queue.push(from || '');
    return;
  }
  jaguar = {
    x: -125, y: L.jaguarY, phase: 'approach', t: 0,
    from: from || '', queue: [], ate: 0, atePoints: 0, decided: false
  };
  game.react = { kind: 'macaco', until: performance.now() + 3600 }; // cara de susto
  sfx.jaguar();
}
function jaguarEatBasket() {
  if (!jaguar || jaguar.decided) return;
  jaguar.decided = true;
  const now = performance.now();
  if (now < game.shieldUntil) {
    showBanner('O coração protegeu o cesto!', 'A onça bateu no escudo e saiu correndo!', 3200);
    sparkle(BASKET_POS.x, BASKET_POS.y - 34, 34, '#ff9db0');
    sfx.jaguar();
  } else if (game.playing && game.basket > 0) {
    jaguar.ate = game.basket;
    // Desconta da pontuação principal exatamente o valor dos peixes comidos.
    jaguar.atePoints = game.basketFish.reduce((sum, p) => sum + p, 0);
    game.basketFish = [];
    game.basket = 0;
    game.score -= jaguar.atePoints;
    addFloater(BASKET_POS.x, BASKET_POS.y - 92,
      '-' + jaguar.atePoints + ' pontos!', '#ffb59a');
    showBanner('A onça comeu TODOS os peixes!',
      (jaguar.from ? jaguar.from + ' chamou a onça. ' : '') +
      '-' + jaguar.atePoints + ' pontos! Ela limpou o cesto e saiu correndo!', 3600);
    sfx.jaguarEat();
    if (navigator.vibrate) navigator.vibrate([80, 40, 120]);
  } else {
    showBanner('A onça não achou peixe!', 'Cesto vazio: ela farejou e saiu correndo.', 3000);
    sfx.jaguar();
  }
  updateHud();
}
function updateJaguar(dt) {
  if (!jaguar) return;
  jaguar.t += dt;
  if (jaguar.phase === 'approach') {
    jaguar.x += 345 * dt;
    if (Math.random() < dt * 18) {
      particles.push({
        x: jaguar.x - 58 + rand(-12, 18), y: jaguar.y + 64,
        vx: rand(-75, -28), vy: rand(-42, -8), g: 95,
        life: rand(0.35, 0.65), born: performance.now(),
        r: rand(2.2, 4.6), color: '#d9bd8a'
      });
    }
    if (jaguar.x >= L.jaguarStopX) {
      jaguar.x = L.jaguarStopX;
      jaguar.phase = 'eat';
      jaguar.t = 0;
    }
  } else if (jaguar.phase === 'eat') {
    if (jaguar.t >= 0.38) jaguarEatBasket();
    if (jaguar.t >= 1.0) {
      jaguar.phase = 'flee';
      jaguar.t = 0;
    }
  } else if (jaguar.phase === 'flee') {
    jaguar.x += 455 * dt;
    if (Math.random() < dt * 20) {
      particles.push({
        x: jaguar.x - 62 + rand(-12, 18), y: jaguar.y + 64,
        vx: rand(-90, -35), vy: rand(-46, -8), g: 95,
        life: rand(0.35, 0.65), born: performance.now(),
        r: rand(2.2, 4.6), color: '#d9bd8a'
      });
    }
    if (jaguar.x > W + 145) {
      const nextFrom = jaguar.queue.shift();
      jaguar = null;
      if (nextFrom !== undefined) summonJaguar(nextFrom);
    }
  }
}

// ------------------------------------------------------------------ capivara
function updateCapybara(dt) {
  if (!capybara) return;
  capybara.t += dt;
  capybara.x += 105 * dt;
  if (Math.random() < dt * 7) splash(capybara.x - 34, capybara.y + 16, 4);
  if (capybara.x > W + 110) {
    capybara = null;
    const big = spawnFish(Math.random() < 0.45 ? 'dourado' : 'tucunare', { attracted: 12 });
    if (big) { big.x = rand(L.lureBounds.x1, L.lureBounds.x2); big.y = rand(L.fishMinY + 30, L.fishMaxY - 40); }
    showBanner('A capivara atraiu um peixão!', 'Fica de olho na isca...', 2600);
  }
}

// ------------------------------------------------------------------ donut
// Sabotagem: um donut gigante cai no rio, os peixes se assustam, fogem e
// SOMEM todos por alguns segundos. Depois voltam aos poucos, um a um.
const DONUT_VANISH_MS = 8000;
function summonDonut(from, repeat) {
  const now = performance.now();
  donutAnim = {
    x: clamp(game.lure.x + rand(-40, 40), 130, W - 130),
    y: -120,
    ty: clamp(game.lure.y + rand(-20, 40), L.fishMinY + 30, L.fishMaxY - 60),
    t: 0,
    phase: 'fall',
    rot: rand(-0.4, 0.4),
    from: from || '',
    vanishMs: DONUT_VANISH_MS
  };
  // Donut é ajuda: os peixes percebem o cheiro e já vêm curiosos.
  game.react = { kind: 'feliz', until: now + 2600 };
  sfx.donutFall();
}
function donutSplash() {
  const now = performance.now();
  const d = donutAnim;
  splash(d.x, d.ty, 38, '#e8fbff');
  splash(d.x, d.ty, 18, '#ff9ec4');
  for (let i = 0; i < 5; i++) {
    ripples.push({ x: d.x, y: d.ty, r: 18 + i * 26, alpha: 0.9 - i * 0.14 });
  }
  // Cardume faminto: todo peixe do rio nada rumo à isca e vem reforço.
  for (const fish of fishes) {
    if (game.hooked !== fish) fish.attracted = Math.max(fish.attracted, 8);
  }
  spawnSchool('piau', 4, 8);
  spawnSchool('lambari', 4, 8);
  showBanner('SPLASH! Cardume faminto!',
    (d.from ? d.from + ' jogou um donut gigante. ' : '') + 'Os peixes vêm todos pra isca!', 3400);
  sfx.donutSplash();
  if (navigator.vibrate) navigator.vibrate([70, 50, 120]);
  updateHud();
}
function islandWave(from) {
  const now = performance.now();
  for (let i = 0; i < 7; i++) {
    const x = 60 + i * (W - 120) / 6;
    splash(x, rand(L.fishMinY, L.fishMaxY), 34, '#e8fbff');
    ripples.push({ x, y: rand(L.fishMinY, L.fishMaxY), r: 24, alpha: 0.85 });
  }
  for (const fish of fishes.slice(0, 8)) {
    addFloater(clamp(fish.x, 60, W - 110), fish.y - 34, '!', '#ffe27a');
  }
  if (game.hooked) {
    addFloater(game.lure.x, game.lure.y - 54, 'A maré levou o peixe!', '#ff9a7a');
    game.hooked = null;
    game.tension = 0;
    els.puxa.classList.add('escondido');
    game.biteCooldownUntil = now + DONUT_VANISH_MS;
  }
  fishes = [];
  game.fishVanishUntil = now + DONUT_VANISH_MS;
  game.fishReturnRemaining = L.ambientFish;
  game.fishReturnNextAt = game.fishVanishUntil + 350;
  game.scareUntil = Math.max(game.scareUntil, game.fishVanishUntil);
  game.react = { kind: 'macaco', until: now + 2600 }; // cara de susto
  showBanner('MARÉ DA ILHA! Os peixes sumiram todos!',
    (from ? from + ' varreu o rio inteiro. ' : '') + 'Eles voltam aos poucos...', 3400);
  sfx.donutSplash();
  if (navigator.vibrate) navigator.vibrate([70, 50, 120]);
  updateHud();
}
function updateDonut(dt) {
  if (!donutAnim) return;
  const d = donutAnim;
  d.t += dt;
  if (d.phase === 'fall') {
    const k = Math.min(1, d.t / 0.85);
    d.y = -120 + (d.ty + 120) * k * k; // acelera caindo
    d.rot += dt * 5.2;
    if (k >= 1) {
      d.phase = 'float';
      d.t = 0;
      d.y = d.ty;
      donutSplash();
    }
  } else {
    // Boia girando devagar, afundando e sumindo enquanto os peixes voltam.
    d.rot += dt * 0.55;
    if (d.t > 7.8) {
      donutAnim = null;
    }
  }
}
function updateFishReturn(now) {
  if (game.fishReturnRemaining <= 0 || now < game.fishReturnNextAt) return;
  const types = ['lambari', 'lambari', 'piau', 'piau', 'tucunare'];
  const fish = spawnFish(types[Math.floor(Math.random() * types.length)], { allowReturn: true });
  if (fish) {
    fish.attracted = 3; // volta curioso, nadando rumo à isca
    splash(fish.x < W / 2 ? 26 : W - 26, fish.y, 8);
  }
  game.fishReturnRemaining -= 1;
  game.fishReturnNextAt = now + rand(750, 1150);
  if (game.fishReturnRemaining === 0) {
    showBanner('Os peixes voltaram!', 'Pode pescar de novo, pescador!', 2400);
  }
  updateHud();
}

// ------------------------------------------------------------------ entrada
function pointerToGame(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) / r.width * W,
    y: (e.clientY - r.top) / r.height * H
  };
}
let dragging = false;
canvas.addEventListener('pointerdown', (e) => {
  const p = pointerToGame(e);
  // Toque no macaco espanta o ladrão (prioridade sobre arrastar a isca).
  if (monkey && monkey.phase !== 'flee' && dist(p.x, p.y, monkey.x, monkey.y) < 78) {
    scareMonkey();
    return;
  }
  dragging = true;
  moveLure(p);
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => { if (dragging) moveLure(pointerToGame(e)); });
canvas.addEventListener('pointerup', () => { dragging = false; });
canvas.addEventListener('pointercancel', () => { dragging = false; });
function moveLure(p) {
  // Isca longe da direita (botões do TikTok) e de baixo (chat da live);
  // na paisagem ela passeia pelo rio largo inteiro.
  game.lure.tx = clamp(p.x, L.lureBounds.x1, L.lureBounds.x2);
  game.lure.ty = clamp(p.y, L.lureBounds.y1, L.lureBounds.y2);
}

// ------------------------------------------------------------------ controle Bluetooth (gamepad)
// Dá pra pescar sem tocar na tela, junto com o toque/mouse:
//   analógico esquerdo ou D-pad  -> move a isca pelo rio
//   A / X (botão 0)              -> PUXA! / confirmar / iniciar rodada
//   B (botão 1)                  -> espanta o macaco (ou fecha o painel de teste)
//   LT / RT (gatilhos 6/7)       -> isca desce / sobe (profundidade)
//   LB / RB (botões 4/5)         -> isca devagar (precisão) / rápida
//   Start (botão 9)              -> iniciar rodada
//   Select+Start (8+9)           -> painel de teste (escondido do público)
let padIndex = null;
let padPrevButtons = [];
const PAD_DEADZONE = 0.18;
const PAD_GUIDE = '🎮 <strong>Analógico/D-pad</strong> move a isca · <strong>A/X</strong> puxa · ' +
  '<strong>B</strong> espanta o macaco · <strong>LT/RT</strong> profundidade · <strong>LB/RB</strong> velocidade';

function padCleanName(id) {
  // O navegador entrega algo como "Xbox Wireless Controller (Vendor: 045e Product: 02fd)".
  const name = String(id || 'Controle').replace(/\s*\([^)]*\)\s*$/, '').trim();
  return name.length > 42 ? name.slice(0, 42) + '…' : (name || 'Controle');
}
function padShowGuide(name) {
  if (!els.controleGuia) return;
  els.controleGuia.innerHTML = '🎮 Controle conectado: <strong>' + name + '</strong><br>' + PAD_GUIDE.slice(3);
  els.controleGuia.classList.remove('escondido');
  if (els.controleDica) {
    els.controleDica.innerHTML = '🎮 Controle conectado: <strong>' + name + '</strong> — aperte <strong>A/X</strong> pra pescar!';
  }
}
function padHideGuide() {
  if (els.controleGuia) els.controleGuia.classList.add('escondido');
}
function padRumble(strong, weak, ms) {
  const pad = padIndex !== null && navigator.getGamepads ? navigator.getGamepads()[padIndex] : null;
  if (pad && pad.vibrationActuator && pad.vibrationActuator.playEffect) {
    pad.vibrationActuator.playEffect('dual-rumble', {
      duration: ms || 120, strongMagnitude: strong || 0.5, weakMagnitude: weak || 0.3
    }).catch(() => {});
  }
}
window.addEventListener('gamepadconnected', (e) => {
  padIndex = e.gamepad.index;
  padPrevButtons = [];
  padShowGuide(padCleanName(e.gamepad.id));
  showBanner('🎮 Controle conectado: ' + padCleanName(e.gamepad.id),
    'Analógico move a isca, A/X puxa, B espanta o macaco!', 3600);
  padRumble(0.4, 0.2, 140);
});
window.addEventListener('gamepaddisconnected', (e) => {
  if (e.gamepad.index !== padIndex) return;
  padIndex = null;
  padPrevButtons = [];
  padHideGuide();
  showBanner('🎮 Controle desconectou', 'O toque na tela continua funcionando.', 2800);
});

function padAxis(v) {
  if (!v || Math.abs(v) < PAD_DEADZONE) return 0;
  // Reescala depois da zona morta: movimento fino no começo, cheio no fim.
  return Math.sign(v) * (Math.abs(v) - PAD_DEADZONE) / (1 - PAD_DEADZONE);
}
function padPressed(pad, i) {
  const now = !!(pad.buttons[i] && pad.buttons[i].pressed);
  const was = !!padPrevButtons[i];
  padPrevButtons[i] = now;
  return now && !was; // só no instante em que aperta (sem repetir segurando)
}
let padScanTick = 0;
function pollGamepad(dt) {
  if (!navigator.getGamepads) return;
  // Sem controle conhecido, procura um novo só 2x por segundo.
  if (padIndex === null && (++padScanTick % 30) !== 0) return;
  const pads = navigator.getGamepads();
  let pad = padIndex !== null ? pads[padIndex] : null;
  if (!pad || !pad.connected) {
    // Reserva: alguns navegadores só expõem o controle depois de apertar
    // um botão, sem disparar o evento — procura qualquer um conectado.
    pad = null;
    for (const p of pads) { if (p && p.connected) { pad = p; break; } }
    if (!pad) { if (padIndex !== null) { padIndex = null; padHideGuide(); } return; }
    if (pad.index !== padIndex) {
      padIndex = pad.index;
      padPrevButtons = [];
      padShowGuide(padCleanName(pad.id));
    }
  }

  // --- movimento da isca (analógico esquerdo + D-pad) ---
  let mx = padAxis(pad.axes[0]);
  let my = padAxis(pad.axes[1]);
  const dpad = (i) => (pad.buttons[i] && pad.buttons[i].pressed ? 1 : 0);
  mx += dpad(15) - dpad(14); // direita - esquerda
  my += dpad(13) - dpad(12); // baixo - cima
  const len = Math.hypot(mx, my);
  if (len > 1) { mx /= len; my /= len; }

  // LB devagar pra mirar, RB rápido pra atravessar o rio.
  let speed = 470;
  if (dpad(4)) speed *= 0.42;
  if (dpad(5)) speed *= 1.85;

  // Gatilhos analógicos: LT afunda a isca, RT levanta.
  const lt = pad.buttons[6] ? pad.buttons[6].value : 0;
  const rt = pad.buttons[7] ? pad.buttons[7].value : 0;
  const depth = (lt > 0.12 ? lt : 0) - (rt > 0.12 ? rt : 0);

  if (!dragging && (mx !== 0 || my !== 0 || depth !== 0)) {
    moveLure({
      x: game.lure.tx + mx * speed * dt,
      y: game.lure.ty + (my * speed + depth * speed * 0.85) * dt
    });
  }

  // --- botões (só no aperto, sem repetir) ---
  if (padPressed(pad, 0)) {           // A / X: confirmar
    if (!game.playing) { enterFullscreen(); startRound(); }
    else if (game.hooked) pull();
    else splash(game.lure.x, game.lure.y, 8); // mexe a isca pra chamar atenção
  }
  if (padPressed(pad, 1)) {           // B: espantar macaco / cancelar
    if (monkey && monkey.phase !== 'flee') scareMonkey();
    else els.painelTeste.classList.add('fechado');
  }
  // Combo discreto do dono: Select+Start abre/fecha o painel de teste.
  const comboTeste = dpad(8) && dpad(9);
  if (comboTeste && !pollGamepad._combo) els.painelTeste.classList.toggle('fechado');
  pollGamepad._combo = !!comboTeste;
  if (padPressed(pad, 9) && !dpad(8) && !game.playing) { // Start sozinho: iniciar rodada
    enterFullscreen();
    startRound();
  }
  // Mantém o estado dos demais botões em dia pra não disparar atrasado.
  for (let i = 0; i < pad.buttons.length; i++) {
    if (i !== 0 && i !== 1 && i !== 9) padPrevButtons[i] = pad.buttons[i].pressed;
  }
}

// ------------------------------------------------------------------ atualização
let lastFrame = performance.now();
let hudTick = 0;
function update(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  pollGamepad(dt); // controle Bluetooth, junto com toque/mouse

  if (game.playing) {
    game.timeLeft -= dt;
    if (game.timeLeft <= 0) { game.timeLeft = 0; endRound(); }
  }

  // isca segue o dedo com leve atraso (sensação de água)
  game.lure.x += (game.lure.tx - game.lure.x) * Math.min(1, dt * 9);
  game.lure.y += (game.lure.ty - game.lure.y) * Math.min(1, dt * 9);
  game.rodBend = Math.max(0, game.rodBend - dt * 2.4);

  // noite da galáxia entra e sai suave
  const nightTarget = now < game.galaxyUntil ? 1 : 0;
  game.night += (nightTarget - game.night) * Math.min(1, dt * 1.6);

  // peixes
  const scared = now < game.scareUntil;
  for (const fish of fishes) {
    fish.phase += dt * 6;
    if (game.hooked === fish) {
      fish.x += (game.lure.x - fish.x) * Math.min(1, dt * 7) + Math.sin(now / 60) * 1.6;
      fish.y += (game.lure.y + 14 - fish.y) * Math.min(1, dt * 7);
      fish.dir = fish.x < game.lure.x ? 1 : -1;
      continue;
    }
    if (fish.attracted > 0) {
      fish.attracted -= dt;
      const dx = game.lure.x - fish.x, dy = (game.lure.y + 26) - fish.y;
      const d = Math.hypot(dx, dy) || 1;
      const sp = fish.speed * 1.7;
      if (d > 34) { fish.x += dx / d * sp * dt; fish.y += dy / d * sp * dt; }
      else { fish.x += Math.sin(now / 420 + fish.phase) * 22 * dt; }
      fish.dir = dx >= 0 ? 1 : -1;
    } else {
      const sp = fish.speed * (scared || now < (fish.fleeUntil || 0) ? 2.6 : 1);
      fish.x += fish.dir * sp * dt;
      fish.y += Math.sin(fish.phase * 0.7) * 9 * dt;
      if (scared && donutAnim) fish.dir = fish.x < donutAnim.x ? -1 : 1;
      else if (scared && capybara) fish.dir = fish.x < capybara.x ? -1 : 1;
    }
    fish.y = clamp(fish.y, L.fishClampMinY, L.fishClampMaxY);
    if (fish.x < -90) { fish.x = W + 80; fish.y = rand(L.fishMinY, L.fishMaxY); }
    if (fish.x > W + 90) { fish.x = -80; fish.y = rand(L.fishMinY, L.fishMaxY); }
  }
  // mantém o rio povoado (mas não durante o sumiço do donut nem na
  // volta aos poucos — senão o rio enche de uma vez e perde a graça)
  let ambient = 0;
  for (const f of fishes) if (!f.golden && f.type !== 'raro') ambient++;
  if (ambient < L.ambientFish && now >= game.fishVanishUntil && game.fishReturnRemaining === 0 &&
      Math.random() < dt * 0.8) {
    spawnFish(['lambari', 'lambari', 'piau', 'piau', 'tucunare'][Math.floor(Math.random() * 5)]);
  }

  // fisgada
  if (game.playing && !game.hooked && now > game.biteCooldownUntil && !scared) {
    for (const fish of fishes) {
      const d = dist(fish.x, fish.y, game.lure.x, game.lure.y + 16);
      if (d < 50) {
        const chance = dt * 0.52 * (fish.attracted > 0 ? 1.45 : 1);
        if (Math.random() < chance) { bite(fish); break; }
      }
    }
  }
  if (game.hooked) {
    // A tensão baixa aos poucos; o peixe dá trancos que esticam a linha.
    game.tension = Math.max(0, game.tension - dt * 26);
    if (now > game.struggleAt) {
      game.struggleAt = now + rand(650, 1250);
      game.tension += rand(10, 20) * game.hooked.size;
      splash(game.lure.x, game.lure.y, 8);
      if (game.tension >= 100) {
        addFloater(game.lure.x, game.lure.y - 52, 'A linha arrebentou!', '#ff9a7a');
        escapeFish(true);
      }
    }
    if (game.hooked && now > game.escapeAt) escapeFish();
  }

  // cocos caindo
  for (const c of coconuts) {
    c.t += dt / 0.85;
    if (c.t >= 1 && !c.splashed) {
      c.splashed = true;
      splash(c.tx, c.ty, 26);
      sfx.splash();
      if (c.scare) {
        // Só quem está perto da isca se assusta e foge por ~3s.
        for (const fish of fishes) {
          if (game.hooked === fish) continue;
          if (dist(fish.x, fish.y, c.tx, c.ty) < 200) {
            fish.attracted = 0;
            fish.fleeUntil = now + 3000;
            fish.dir = fish.x < c.tx ? -1 : 1;
            addFloater(clamp(fish.x, 60, W - 110), fish.y - 34, '!', '#ffe27a');
          }
        }
      }
    }
  }
  for (let i = coconuts.length - 1; i >= 0; i--) if (coconuts[i].t >= 1.15) coconuts.splice(i, 1);

  // pétalas
  for (const p of petals) {
    p.y += p.vy * dt;
    p.x += Math.sin(now / 500 + p.sway) * 26 * dt;
    if (p.y > L.waterTop - 12 && Math.random() < dt * 2) ripples.push({ x: p.x, y: p.y, r: 4, alpha: 0.5 });
  }
  for (let i = petals.length - 1; i >= 0; i--) if (petals[i].y >= H - 40) petals.splice(i, 1);

  // partículas, ondinhas, textos, peixe voando
  for (let i = particles.length - 1; i >= 0; i--) {
    if (now - particles[i].born >= particles[i].life * 1000) particles.splice(i, 1);
  }
  for (const p of particles) {
    const s = dt;
    p.vy += (p.g || 0) * s;
    p.x += p.vx * s; p.y += p.vy * s;
  }
  for (const r of ripples) { r.r += 46 * dt; r.alpha -= dt * 0.9; }
  for (let i = ripples.length - 1; i >= 0; i--) if (ripples[i].alpha <= 0) ripples.splice(i, 1);
  for (let i = floaters.length - 1; i >= 0; i--) if (now - floaters[i].born >= 1900) floaters.splice(i, 1);
  for (const f of flyingFish) f.t += dt / 0.65;
  for (let i = flyingFish.length - 1; i >= 0; i--) if (flyingFish[i].t >= 1) flyingFish.splice(i, 1);

  updateMonkey(dt);
  updateJaguar(dt);
  updateCapybara(dt);
  updateDonut(dt);
  updateFishReturn(now);

  hudTick += dt;
  if (hudTick > 0.25) { hudTick = 0; updateHud(); }
}

// ------------------------------------------------------------------ websocket
let ws = null;
let wsRetry = null;
let currentUsername = localStorage.getItem('pescaRioConta') || 'eutahw';
els.contaInput.value = currentUsername;

function setStatusUi(state, message) {
  els.statusPonto.className = 'ponto ' + (state || 'aguardando');
  els.statusTexto.textContent = message;
  els.inicioStatus.textContent = message;
}
function connectWs() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(proto + '//' + location.host);
  ws.addEventListener('open', () => {
    setStatusUi('conectando', 'Servidor do jogo conectado. Procurando a live do @' + currentUsername + '...');
    ws.send(JSON.stringify({ type: 'setUsername', username: currentUsername }));
  });
  ws.addEventListener('message', (e) => {
    let data;
    try { data = JSON.parse(e.data); } catch (err) { return; }
    if (data.type === 'status') {
      if (data.username) currentUsername = data.username;
      setStatusUi(data.state, data.message || '');
    } else if (data.type === 'gift') {
      applyGift(data);
    } else if (data.type === 'follow') {
      showBanner((data.from || 'Alguém') + ' seguiu a live!', 'Bem-vindo à aldeia! Cardume de boas-vindas!', 2800);
      spawnSchool('lambari', 4, 7);
    } else if (data.type === 'like') {
      if (Math.random() < 0.35) sparkle(game.lure.x + rand(-70, 70), game.lure.y - rand(10, 60), 5, '#ff9db0');
    } else if (data.type === 'chat') {
      const text = String(data.comment || '').toLowerCase();
      if (text.includes('peixe') || text.includes('pesca')) spawnSchool('lambari', 2, 6);
    }
  });
  ws.addEventListener('close', () => {
    setStatusUi('offline', 'Servidor do jogo desconectou. Tentando de novo...');
    clearTimeout(wsRetry);
    wsRetry = setTimeout(connectWs, 3000);
  });
  ws.addEventListener('error', () => { try { ws.close(); } catch (e) {} });
}
connectWs();

function sendWs(obj) {
  if (ws && ws.readyState === 1) { ws.send(JSON.stringify(obj)); return true; }
  return false;
}
function switchAccount(username) {
  const clean = String(username || '').trim().replace(/^@/, '').toLowerCase();
  if (!/^[A-Za-z0-9._]{2,24}$/.test(clean)) {
    setStatusUi('offline', 'Nome de conta inválido. Confira o @ e tente de novo.');
    return;
  }
  currentUsername = clean;
  els.contaInput.value = clean;
  try { localStorage.setItem('pescaRioConta', clean); } catch (e) {}
  setStatusUi('conectando', 'Trocando para a live do @' + clean + '...');
  sendWs({ type: 'setUsername', username: clean });
}

// ------------------------------------------------------------------ botões
function enterFullscreen() {
  // Tela cheia de verdade: some barra do navegador e o jogo enche o celular.
  // Se o aparelho/navegador não deixar, o jogo segue normal na viewport toda.
  const el = document.getElementById('stage');
  if (!document.fullscreenElement && el.requestFullscreen) {
    el.requestFullscreen().catch(() => {});
  }
  window.scrollTo(0, 1); // truque antigo pra esconder a barra de endereço
}
$('btn-pescar').addEventListener('click', () => { enterFullscreen(); startRound(); });
$('btn-de-novo').addEventListener('click', () => { enterFullscreen(); startRound(); });
$('conta-aplicar').addEventListener('click', () => switchAccount(els.contaInput.value));
document.querySelectorAll('[data-conta]').forEach((btn) => {
  btn.addEventListener('click', () => switchAccount(btn.dataset.conta));
});
// Painel de teste escondido do público (sem botão visível na tela).
// GESTO DO DONO: segurar o canto superior esquerdo da tela por 1,2s
// abre/fecha o painel. No controle: Select+Start juntos.
// O público da live não vê botão nenhum; só o Tahw sabe o gesto.
(function gestoSecretoTeste() {
  const zona = els.cantoSecreto;
  if (!zona) return;
  let timer = null;
  const cancela = () => { clearTimeout(timer); timer = null; };
  zona.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    cancela();
    timer = setTimeout(() => {
      els.painelTeste.classList.toggle('fechado');
      if (navigator.vibrate) navigator.vibrate(35);
    }, 1200);
  });
  zona.addEventListener('pointerup', cancela);
  zona.addEventListener('pointercancel', cancela);
  zona.addEventListener('pointerleave', cancela);
})();
$('fechar-teste').addEventListener('click', () => els.painelTeste.classList.add('fechado'));
document.querySelectorAll('[data-presente]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const gift = btn.dataset.presente;
    const from = els.nomeTeste.value.trim() || 'Teste';
    // Passa pelo servidor (mesmo caminho do presente real); se o
    // WebSocket caiu, aplica direto aqui como reserva.
    if (!sendWs({ type: 'demo', gift, from })) {
      applyGift({ giftKey: gift, from, repeatCount: 1, demo: true });
    }
  });
});
els.btnSom.addEventListener('click', () => {
  soundOn = !soundOn;
  els.btnSom.textContent = 'Som: ' + (soundOn ? 'sim' : 'não');
});
$('btn-tela').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else enterFullscreen();
});
document.addEventListener('fullscreenchange', fitCanvas);

updateHud();

// ------------------------------------------------------------------ desenho
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function ellipse(x, y, rx, ry, rot) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
}
function lerpColor(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.substr(i, 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.substr(i, 2), 16));
  return 'rgb(' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(',') + ')';
}

function drawSky(now, mode) {
  const n = game.night;
  if (mode === 'dynamic') {
    // só o brilho piscando das estrelas + nuvens (fundo vem do cache)
    if (n > 0.04) {
      const rnd = seeded(777);
      for (let i = 0; i < 130; i++) {
        const x = rnd() * W, y = rnd() * (L.skyH - 50); rnd();
        if (i % 17 !== 0) continue;
        const tw = 0.55 + 0.45 * Math.sin(now / 380 + i * 1.7);
        ctx.strokeStyle = 'rgba(255,233,168,' + (n * tw).toFixed(3) + ')';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x - 7, y); ctx.lineTo(x + 7, y);
        ctx.moveTo(x, y - 7); ctx.lineTo(x, y + 7);
        ctx.stroke();
      }
    }
  } else {
  const g = ctx.createLinearGradient(0, 0, 0, L.skyH - 10);
  g.addColorStop(0, lerpColor('#2e7fb8', '#0b1030', n));
  g.addColorStop(0.55, lerpColor('#7fc4d8', '#1c2450', n));
  g.addColorStop(1, lerpColor('#f7cf8e', '#3a2c58', n));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, L.skyH);

  // sol de fim de tarde / lua da galáxia
  const sunX = L.sun.x, sunY = L.sun.y;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 150);
  glow.addColorStop(0, 'rgba(255,224,150,' + (0.85 * (1 - n) + 0.25) + ')');
  glow.addColorStop(1, 'rgba(255,224,150,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
  ctx.fillStyle = lerpColor('#ffe9a8', '#f4f1de', n);
  ellipse(sunX, sunY, 34, 34); ctx.fill();
  if (n > 0.3) {
    ctx.fillStyle = 'rgba(180,185,205,.55)';
    ellipse(sunX - 11, sunY - 7, 7, 7); ctx.fill();
    ellipse(sunX + 13, sunY + 11, 5, 5); ctx.fill();
  }

  // estrelas (galáxia)
  if (n > 0.04) {
    const rnd = seeded(777);
    for (let i = 0; i < 130; i++) {
      const x = rnd() * W, y = rnd() * (L.skyH - 50), r = rnd() * 1.9 + 0.5;
      const tw = 0.55 + 0.45 * Math.sin(now / 380 + i * 1.7);
      ctx.fillStyle = 'rgba(255,246,214,' + (n * tw).toFixed(3) + ')';
      ellipse(x, y, r, r); ctx.fill();
      if (i % 17 === 0) {
        ctx.strokeStyle = 'rgba(255,233,168,' + (n * 0.8).toFixed(3) + ')';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x - 7, y); ctx.lineTo(x + 7, y);
        ctx.moveTo(x, y - 7); ctx.lineTo(x, y + 7);
        ctx.stroke();
      }
    }
    // faixa da galáxia
    ctx.save();
    ctx.translate(W / 2, H * 0.156); ctx.rotate(-0.42);
    const band = ctx.createLinearGradient(0, -46, 0, 46);
    band.addColorStop(0, 'rgba(190,170,255,0)');
    band.addColorStop(0.5, 'rgba(210,190,255,' + (0.34 * n) + ')');
    band.addColorStop(1, 'rgba(190,170,255,0)');
    ctx.fillStyle = band;
    ctx.fillRect(-Math.max(360, W * 0.55), -46, Math.max(720, W * 1.1), 92);
    ctx.restore();
  }

  } // fim do fundo do céu (cache)
  if (mode === 'static') return; // nuvens entram na camada dinâmica
  // nuvens quentes à deriva
  ctx.fillStyle = 'rgba(255,244,224,' + (0.75 - n * 0.55) + ')';
  for (const [cx, cy, s] of [[W * 0.17, 86, 1], [W * 0.56, 58, 0.7], [W * 0.87, 210, 0.8], [W * 0.36, 150, 0.55]]) {
    const cyy = cy * (L.land ? 0.6 : 1);
    const drift = Math.sin(now / 9000 + cx) * 9;
    for (const [ox, oy, r] of [[0, 0, 26], [24, 5, 20], [-25, 6, 18], [6, -11, 19]]) {
      ellipse(cx + drift + ox * s, cyy + oy * s, r * s, r * 0.55 * s); ctx.fill();
    }
  }
}

// Atmosfera pintada: raios de luz, névoa sobre o rio e pólen dourado
// flutuando (some na noite da galáxia, quando viram vagalumes).
let _glowSprite = null;
function glowSprite() {
  if (_glowSprite) return _glowSprite;
  _glowSprite = document.createElement('canvas');
  _glowSprite.width = _glowSprite.height = 64;
  const g = _glowSprite.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,232,160,.75)');
  grad.addColorStop(1, 'rgba(255,232,160,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return _glowSprite;
}
function drawAtmosphere(now, front) {
  const n = game.night;
  if (!front) {
    // raios de sol atravessando a mata
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < (L.land ? 6 : 4); i++) {
      const x = W * (0.14 + i * (L.land ? 0.16 : 0.22)) + Math.sin(now / 5200 + i * 2) * 10;
      const grad = ctx.createLinearGradient(x, 60, x - 90, L.bankBottom);
      grad.addColorStop(0, 'rgba(255,226,160,' + (0.13 * (1 - n)).toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(255,226,160,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x, 40); ctx.lineTo(x + 44, 40);
      ctx.lineTo(x - 46, L.waterTop); ctx.lineTo(x - 118, L.waterTop);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // névoa em faixas suaves sobre a margem e o rio
    for (let i = 0; i < 5; i++) {
      const y = L.waterTop - 64 + i * (L.land ? 44 : 52);
      const drift = Math.sin(now / (7000 + i * 1300) + i * 1.9) * 46;
      const mist = ctx.createRadialGradient(W / 2 + drift, y, 10, W / 2 + drift, y, W * 0.62);
      mist.addColorStop(0, 'rgba(240,252,246,' + ((0.16 - i * 0.018) * (1 - n * 0.45)).toFixed(3) + ')');
      mist.addColorStop(1, 'rgba(240,252,246,0)');
      ctx.fillStyle = mist;
      ctx.save();
      ctx.translate(W / 2 + drift, y); ctx.scale(1, 0.16); ctx.translate(-W / 2 - drift, -y);
      ctx.beginPath(); ctx.arc(W / 2 + drift, y, W * 0.62, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }
  // pólen dourado / vagalumes
  const rnd = seeded(front ? 31337 : 2718);
  const count = (front ? 18 : 30) + (L.land ? 12 : 0);
  for (let i = 0; i < count; i++) {
    const bx = rnd() * W, by = 60 + rnd() * (H - 140);
    const x = bx + Math.sin(now / (1600 + rnd() * 1400) + i * 2.4) * 16;
    const y = by + Math.cos(now / (2100 + rnd() * 1200) + i * 1.7) * 11;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(now / 900 + i * 2.9));
    const r = (front ? 1.9 : 1.4) + rnd() * 1.6;
    ctx.globalAlpha = tw * (front ? 0.9 : 0.65);
    const gs = r * 8.4;
    ctx.drawImage(glowSprite(), x - gs / 2, y - gs / 2, gs, gs);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,248,214,' + (0.9 * tw).toFixed(3) + ')';
    ellipse(x, y, r * 0.55, r * 0.55); ctx.fill();
  }
}

function drawForest(now, mode) {
  const n = game.night;
  const layerColors = [['#4d8f6a', '#1d3350'], ['#35734f', '#16283e'], ['#245c3c', '#101f30']];
  if (mode !== 'dynamic') {
  const layers = L.forest.map((f, i) => ({
    y: f.y, r: f.r, seed: f.seed, color: lerpColor(layerColors[i][0], layerColors[i][1], n)
  }));
  for (const layer of layers) {
    const rnd = seeded(layer.seed);
    ctx.fillStyle = layer.color;
    for (let x = -40; x < W + 60; x += 34) {
      const r = layer.r * (0.72 + rnd() * 0.5);
      ellipse(x + rnd() * 16, layer.y + rnd() * 22, r, r * 0.72); ctx.fill();
    }
    // textura de folhas: pontinhos de luz e sombra
    for (let i = 0; i < (L.land ? 380 : 240); i++) {
      const x = rnd() * W, y = layer.y - layer.r * 0.55 + rnd() * layer.r * 0.95;
      ctx.fillStyle = rnd() < 0.5
        ? 'rgba(255,240,190,' + (0.10 * (1 - n * 0.7)) + ')'
        : 'rgba(0,0,0,0.13)';
      ellipse(x, y, 2 + rnd() * 4, 1.4 + rnd() * 2.6, rnd() * 3); ctx.fill();
    }
    // troncos e copas com luz no topo (profundidade da mata)
    ctx.strokeStyle = 'rgba(46,30,16,' + (0.5 - n * 0.25) + ')';
    ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const tx = rnd() * W, tw = 5 + rnd() * 7;
      ctx.lineWidth = tw;
      ctx.beginPath();
      ctx.moveTo(tx, layer.y + layer.r * 0.62);
      ctx.quadraticCurveTo(tx + (rnd() - 0.5) * 22, layer.y, tx + (rnd() - 0.5) * 34, layer.y - layer.r * 0.42);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,238,180,' + (0.14 * (1 - n * 0.75)) + ')';
    for (let i = 0; i < 26; i++) {
      const x = rnd() * W, y = layer.y - layer.r * (0.34 + rnd() * 0.3);
      ellipse(x, y, 9 + rnd() * 20, 4 + rnd() * 7, -0.25); ctx.fill();
    }
  }
  } // fim das camadas da mata (cache)
  if (mode === 'static') return;
  // passarinhos distantes
  ctx.strokeStyle = 'rgba(30,44,54,' + (0.65 * (1 - n)) + ')';
  ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const bx = ((now / 46 + i * 137) % (W + 120)) - 60;
    const by = (L.land ? 62 : 118) + i * (L.land ? 17 : 27) + Math.sin(now / 700 + i * 2) * 6;
    const flap = Math.sin(now / 150 + i * 1.8) * 4.5;
    ctx.beginPath();
    ctx.moveTo(bx - 11, by - flap);
    ctx.quadraticCurveTo(bx - 4, by + 3, bx, by);
    ctx.quadraticCurveTo(bx + 4, by + 3, bx + 11, by - flap);
    ctx.stroke();
  }
}

function drawOca(x, y, s, now, mode) {
  const n = game.night;
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  if (mode === 'dynamic') {
    // só a fumaça e o brilho tremulando da porta por cima do cache
    for (let i = 0; i < 4; i++) {
      const t = ((now / 2600 + i * 0.27 + x * 0.001) % 1);
      ctx.fillStyle = 'rgba(245,248,250,' + (0.20 * (1 - t) * (1 - n * 0.4)).toFixed(3) + ')';
      ellipse(16 + Math.sin(now / 900 + i * 2 + t * 5) * 9 + t * 22, -132 - t * 58, 7 + t * 17, 5 + t * 11);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,190,90,' + (0.22 + Math.sin(now / 700 + x) * 0.10) + ')';
    rr(-13, -32, 26, 34, 12); ctx.fill();
    ctx.restore();
    return;
  }
  // sombra no chão + fumaça subindo do telhado
  ctx.fillStyle = 'rgba(30,16,4,.30)';
  ellipse(4, 4, 76, 10); ctx.fill();
  for (let i = 0; i < 4; i++) {
    const t = ((now / 2600 + i * 0.27 + x * 0.001) % 1);
    ctx.fillStyle = 'rgba(245,248,250,' + (0.20 * (1 - t) * (1 - n * 0.4)).toFixed(3) + ')';
    ellipse(16 + Math.sin(now / 900 + i * 2 + t * 5) * 9 + t * 22, -132 - t * 58, 7 + t * 17, 5 + t * 11);
    ctx.fill();
  }
  // parede
  const wall = ctx.createLinearGradient(0, -58, 0, 0);
  wall.addColorStop(0, lerpColor('#c99a63', '#5d4630', n));
  wall.addColorStop(1, lerpColor('#9a6c3e', '#453222', n));
  ctx.fillStyle = wall;
  rr(-52, -58, 104, 60, 10); ctx.fill();
  // ripas verticais
  ctx.strokeStyle = 'rgba(70,42,18,.45)'; ctx.lineWidth = 2;
  for (let i = -44; i <= 44; i += 11) {
    ctx.beginPath(); ctx.moveTo(i, -56); ctx.lineTo(i, 0); ctx.stroke();
  }
  // telhado de palha fio a fio
  const roof = ctx.createLinearGradient(0, -128, 0, -48);
  roof.addColorStop(0, lerpColor('#e3bc72', '#6e5732', n));
  roof.addColorStop(1, lerpColor('#a97c3c', '#4e3d24', n));
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(-72, -50);
  ctx.quadraticCurveTo(-58, -118, 0, -130);
  ctx.quadraticCurveTo(58, -118, 72, -50);
  ctx.quadraticCurveTo(0, -34, -72, -50);
  ctx.closePath(); ctx.fill();
  const rnd = seeded(99);
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 90; i++) {
    const a = rnd() * Math.PI;
    const rx = Math.cos(a) * 66, ry = -52 - Math.sin(a) * 72;
    ctx.strokeStyle = rnd() < 0.5 ? 'rgba(255,232,170,.5)' : 'rgba(90,58,22,.45)';
    ctx.beginPath();
    ctx.moveTo(rx * 0.35, -124 + rnd() * 14);
    ctx.lineTo(rx, ry + 12);
    ctx.stroke();
  }
  // faixa de grafismo
  ctx.fillStyle = '#2a1608';
  ctx.fillRect(-52, -46, 104, 13);
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? '#f2e3c2' : '#c73e1d';
    const gx = -46 + i * 13;
    ctx.beginPath();
    ctx.moveTo(gx, -35); ctx.lineTo(gx + 6, -44); ctx.lineTo(gx + 12, -35);
    ctx.closePath(); ctx.fill();
  }
  // porta com luz quente
  const doorGlow = 0.75 + Math.sin(now / 700 + x) * 0.12;
  ctx.fillStyle = 'rgba(255,176,66,' + doorGlow + ')';
  rr(-13, -32, 26, 34, 12); ctx.fill();
  ctx.fillStyle = 'rgba(70,32,8,.85)';
  rr(-3, -32, 6, 34, 3); ctx.fill();
  ctx.restore();
}

function drawPalm(x, y, s, lean, now) {
  const n = game.night;
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  ctx.strokeStyle = lerpColor('#7a5326', '#3c2c1c', n);
  ctx.lineWidth = 13; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(lean * 26, -90, lean * 62, -168);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = 3;
  for (let i = 1; i < 7; i++) {
    const t = i / 7;
    const px = lean * 62 * t * t, py = -168 * t;
    ctx.beginPath(); ctx.moveTo(px - 7, py); ctx.lineTo(px + 7, py - 4); ctx.stroke();
  }
  const topX = lean * 62, topY = -168;
  // cocos
  ctx.fillStyle = lerpColor('#5d7a2e', '#2c3a22', n);
  for (const [ox, oy] of [[-9, 8], [8, 10], [0, 16]]) {
    ellipse(topX + ox, topY + oy, 8, 9); ctx.fill();
  }
  // folhas
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI * 0.92 + i * (Math.PI * 0.95 / 7) + Math.sin(now / 1400 + i) * 0.03;
    const len = 92 + (i % 3) * 14;
    const ex = topX + Math.cos(a) * len, ey = topY + Math.sin(a) * len * 0.62 + 30;
    ctx.strokeStyle = lerpColor(i % 2 ? '#2f7a44' : '#3f9955', '#17301f', n);
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(topX + Math.cos(a) * len * 0.55, topY + Math.sin(a) * len * 0.5 - 16, ex, ey);
    ctx.stroke();
    ctx.lineWidth = 2.4;
    for (let j = 1; j < 6; j++) {
      const t = j / 6;
      const px = topX + (ex - topX) * t, py = topY + (ey - topY) * t - Math.sin(t * Math.PI) * 12;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + 9, py + 13); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - 9, py + 13); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBankAndRiver(now, mode) {
  const n = game.night;
  if (mode === 'dynamic') {
    // só o capim balançando + vida do rio por cima do cenário em cache
    const rndG = seeded(4243);
    ctx.strokeStyle = lerpColor('#3f9955', '#1c3a28', n);
    ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 60; i++) {
      const x = rndG() * W, y = L.bankTop + 18 + rndG() * 66, h = 9 + rndG() * 15;
      const sway = Math.sin(now / 900 + i * 2.1) * 3;
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + sway, y - h * 0.6, x + sway * 1.7, y - h);
    }
    ctx.stroke();
    drawRiverLife(now);
    return;
  }
  // margem de terra
  const bank = ctx.createLinearGradient(0, L.bankTop, 0, L.bankBottom - 3);
  bank.addColorStop(0, lerpColor('#8a5a30', '#3a2a1e', n));
  bank.addColorStop(0.55, lerpColor('#a06a38', '#463322', n));
  bank.addColorStop(1, lerpColor('#c08a4e', '#54402a', n));
  ctx.fillStyle = bank;
  ctx.beginPath();
  ctx.moveTo(0, L.bankTop + 24);
  ctx.quadraticCurveTo(W * 0.33, L.bankTop, W * 0.63, L.bankTop + 20);
  ctx.quadraticCurveTo(W * 0.87, L.bankTop + 34, W, L.bankTop + 22);
  ctx.lineTo(W, L.bankBottom);
  ctx.quadraticCurveTo(W * 0.67, L.bankBottom - 26, W * 0.33, L.bankBottom - 12);
  ctx.quadraticCurveTo(W * 0.11, L.bankBottom - 4, 0, L.bankBottom - 16);
  ctx.closePath(); ctx.fill();
  // textura da terra + pedras + capim
  const rnd = seeded(4242);
  for (let i = 0; i < 260; i++) {
    const x = rnd() * W, y = L.bankTop + 14 + rnd() * (L.bankBottom - L.bankTop - 28);
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(255,220,160,.16)' : 'rgba(40,20,6,.18)';
    ellipse(x, y, 2 + rnd() * 6, 1.2 + rnd() * 2.6); ctx.fill();
  }
  for (let i = 0; i < 26; i++) {
    const x = rnd() * W, y = L.bankBottom - 56 + rnd() * 44, r = 5 + rnd() * 11;
    ctx.fillStyle = lerpColor('#8d8578', '#454a55', n);
    ellipse(x, y, r, r * 0.62); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.22)';
    ellipse(x - r * 0.3, y - r * 0.24, r * 0.42, r * 0.2); ctx.fill();
  }
  // rio turquesa
  const river = ctx.createLinearGradient(0, L.waterTop - 12, 0, H);
  river.addColorStop(0, lerpColor('#35b8a6', '#123a52', n));
  river.addColorStop(0.4, lerpColor('#15917f', '#0d2f47', n));
  river.addColorStop(1, lerpColor('#0a5f63', '#081f36', n));
  ctx.fillStyle = river;
  ctx.beginPath();
  ctx.moveTo(0, L.waterTop);
  ctx.quadraticCurveTo(W * 0.33, L.waterTop + 16, W * 0.67, L.waterTop + 2);
  ctx.quadraticCurveTo(W * 0.87, L.waterTop - 6, W, L.waterTop + 6);
  ctx.lineTo(W, H); ctx.lineTo(0, H);
  ctx.closePath(); ctx.fill();

  // profundidade: fundo do rio com pedras, plantas e sombra das margens
  ctx.save();
  ctx.beginPath(); ctx.rect(0, L.waterTop - 4, W, H - L.waterTop + 4); ctx.clip();
  const deep = ctx.createLinearGradient(0, H * 0.73, 0, H);
  deep.addColorStop(0, 'rgba(4,44,58,0)');
  deep.addColorStop(1, 'rgba(3,32,48,.42)');
  ctx.fillStyle = deep;
  ctx.fillRect(0, H * 0.72, W, H * 0.28);
  const rndD = seeded(60606);
  for (let i = 0; i < 34; i++) {
    const x = rndD() * W, y = L.waterTop + 34 + rndD() * (H - L.waterTop - 70), r = 9 + rndD() * 30;
    ctx.fillStyle = 'rgba(6,58,66,' + (0.16 + rndD() * 0.16) + ')';
    ellipse(x, y, r, r * 0.42); ctx.fill();
    ctx.fillStyle = 'rgba(190,255,238,.10)';
    ellipse(x - r * 0.28, y - r * 0.2, r * 0.44, r * 0.16); ctx.fill();
  }
  ctx.restore();
  if (mode === 'static') return;
  drawRiverLife(now);
}

// Vida animada do rio (por cima do cache): plantas, brilhos, reflexo
// do sol, cáusticas, vitórias-régias e espuma da beira.
function drawRiverLife(now) {
  const n = game.night;
  const rndD = seeded(60606);
  for (let i = 0; i < 204; i++) rndD(); // pula as pedras do fundo (cache)
  ctx.save();
  ctx.beginPath(); ctx.rect(0, L.waterTop - 4, W, H - L.waterTop + 4); ctx.clip();
  // plantas aquáticas balançando
  ctx.strokeStyle = 'rgba(24,110,84,.5)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 22; i++) {
    const x = rndD() * W, baseY = L.waterTop + 108 + rndD() * Math.max(40, H - L.waterTop - 140), h = (34 + rndD() * 62) * (L.land ? 0.62 : 1);
    ctx.lineWidth = 3 + rndD() * 3;
    const sway = Math.sin(now / 1100 + i * 1.9) * 9;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.quadraticCurveTo(x + sway * 0.4, baseY - h * 0.6, x + sway, baseY - h);
    ctx.stroke();
  }
  // brilhos dançando na superfície
  for (let i = 0; i < 36; i++) {
    const x = rndD() * W, y = L.waterTop + 8 + rndD() * (H - L.waterTop - 30);
    const tw = Math.max(0, Math.sin(now / 520 + i * 2.7));
    ctx.fillStyle = 'rgba(255,250,220,' + (0.34 * tw * tw * (1 - n * 0.55)).toFixed(3) + ')';
    ellipse(x, y, 3 + rndD() * 8, 1.1 + rndD() * 1.4); ctx.fill();
  }
  ctx.restore();

  // reflexo do sol/lua tremulando
  ctx.save();
  ctx.beginPath(); ctx.rect(0, L.waterTop - 4, W, H - L.waterTop + 4); ctx.clip();
  for (let i = 0; i < 34; i++) {
    const y = L.waterTop + 13 + i * ((H - L.waterTop - 30) / 34);
    const wob = Math.sin(now / 620 + i * 1.35) * (8 + i * 0.5);
    const w = 26 + i * 2.4 + Math.sin(now / 430 + i) * 12;
    ctx.fillStyle = 'rgba(255,226,160,' + Math.max(0, 0.30 - i * 0.005) * (1 - n * 0.45) + ')';
    rr(L.sun.x - w / 2 + wob, y, w, 3.4, 2); ctx.fill();
  }
  // cáusticas: arcos de luz se movendo
  ctx.lineWidth = 2;
  for (let i = 0; i < 40; i++) {
    const rnd2 = seeded(1000 + i);
    const bx = rnd2() * W, by = L.waterTop + 16 + rnd2() * (H - L.waterTop - 40);
    const x = bx + Math.sin(now / 1100 + i * 2.3) * 13;
    const r = 12 + rnd2() * 26;
    ctx.strokeStyle = 'rgba(210,255,244,' + (0.10 + 0.07 * Math.sin(now / 700 + i)) * (1 - n * 0.5) + ')';
    ctx.beginPath();
    ctx.ellipse(x, by, r, r * 0.30, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
  }
  // vitórias-régias
  for (const [lx, ly, s] of [[W * 0.12, H * 0.84, 1], [W * 0.84, H * 0.77, 0.8], [W * 0.73, H * 0.92, 1.15], [W * 0.19, H * 0.956, 0.9], [W * 0.55, H * 0.88, 0.85]]) {
    const bob = Math.sin(now / 1000 + lx) * 2.4;
    ctx.fillStyle = lerpColor('#2e8f57', '#173d2c', n);
    ctx.beginPath();
    ctx.ellipse(lx, ly + bob, 30 * s, 11 * s, 0, 0.35, Math.PI * 2 - 0.35);
    ctx.lineTo(lx, ly + bob);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(220,255,225,.4)'; ctx.lineWidth = 1.4;
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(lx, ly + bob);
      ctx.lineTo(lx + Math.cos(a) * 27 * s, ly + bob + Math.sin(a) * 9.5 * s);
      ctx.stroke();
    }
  }
  // flor de vitória-régia
  ctx.fillStyle = '#f6b8d0';
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    ellipse(W * 0.12 + Math.cos(a) * 7, H * 0.84 - 8 + Math.sin(now / 1000 + 66) * 2.4 + Math.sin(a) * 3, 6, 3.6, a);
    ctx.fill();
  }
  ctx.fillStyle = '#ffd98a';
  ellipse(W * 0.12, H * 0.84 - 8 + Math.sin(now / 1000 + 66) * 2.4, 3.6, 3); ctx.fill();
  ctx.restore();

  // espuma na beira
  ctx.strokeStyle = 'rgba(240,255,250,.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 14) {
    const y = L.waterTop + 4 + Math.sin(x / 46 + now / 800) * 3.4;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function drawFish(fish, now, scaleMul) {
  // profundidade: peixe mais fundo no rio parece menor e mais azulado
  const depth = clamp((fish.y - L.fishMinY) / Math.max(1, L.fishMaxY - L.fishMinY), 0, 1);
  const s = fish.size * (scaleMul || 1) * (0.82 + depth * 0.3);
  const wig = Math.sin(fish.phase * 2.2) * 0.16;
  ctx.save();
  ctx.translate(fish.x, fish.y);
  ctx.scale(fish.dir * s, s);
  ctx.rotate(wig * 0.35);
  // sombra na água (mais suave e distante quanto mais fundo)
  ctx.fillStyle = 'rgba(3,40,44,' + (0.34 - depth * 0.14).toFixed(3) + ')';
  ellipse(2, 17 + depth * 9, 40 + depth * 8, 8 + depth * 3); ctx.fill();
  // véu azulado da água por cima do corpo
  ctx.globalAlpha = 0.92 - (1 - depth) * 0.13;
  // cauda
  ctx.fillStyle = fish.fin;
  ctx.beginPath();
  ctx.moveTo(-30, 0);
  ctx.quadraticCurveTo(-52, -19 + Math.sin(fish.phase * 2.2) * 7, -55, -21 + Math.sin(fish.phase * 2.2) * 9);
  ctx.quadraticCurveTo(-44, 0, -55, 21 + Math.sin(fish.phase * 2.2) * 9);
  ctx.quadraticCurveTo(-52, 19 + Math.sin(fish.phase * 2.2) * 7, -30, 0);
  ctx.closePath(); ctx.fill();
  // corpo com gradiente
  const g = ctx.createLinearGradient(0, -19, 0, 19);
  g.addColorStop(0, fish.body);
  g.addColorStop(0.62, fish.body);
  g.addColorStop(1, fish.belly);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-36, 0);
  ctx.quadraticCurveTo(-14, -21, 16, -17);
  ctx.quadraticCurveTo(38, -12, 42, 0);
  ctx.quadraticCurveTo(38, 13, 14, 18);
  ctx.quadraticCurveTo(-16, 21, -36, 0);
  ctx.closePath(); ctx.fill();
  // escamas
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,.38)';
  ctx.lineWidth = 1.5;
  for (let row = -2; row <= 2; row++) {
    for (let col = 0; col < 6; col++) {
      const sx = -24 + col * 10 + (row % 2 ? 5 : 0);
      const sy = row * 8;
      ctx.beginPath();
      ctx.arc(sx, sy, 6.4, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  }
  // listras do tucunaré / brilho do dourado
  ctx.fillStyle = fish.stripe;
  ctx.globalAlpha = fish.type === 'tucunare' ? 0.75 : 0.4;
  for (const sx of [-14, 2, 18]) {
    ctx.beginPath();
    ctx.ellipse(sx, 0, 4.6, 18, 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  ctx.beginPath();
  ctx.ellipse(4, -11, 26, 5.4, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // nadadeira dorsal e peitoral
  ctx.fillStyle = fish.fin;
  ctx.beginPath();
  ctx.moveTo(-12, -15);
  ctx.quadraticCurveTo(2, -27, 16, -15);
  ctx.quadraticCurveTo(2, -11, -12, -15);
  ctx.closePath(); ctx.fill();
  ctx.save();
  ctx.translate(8, 8);
  ctx.rotate(0.55 + Math.sin(fish.phase * 2.2) * 0.35);
  ctx.beginPath();
  ctx.ellipse(0, 7, 6, 12, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // guelra e raios das nadadeiras
  ctx.strokeStyle = 'rgba(20,40,40,.38)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(18, 0, 13, Math.PI * 0.62, Math.PI * 1.42);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.4)';
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(-34, -8 + i * 5.4);
    ctx.lineTo(-52, -16 + i * 10 + Math.sin(fish.phase * 2.2) * 6);
    ctx.stroke();
  }
  // olho e boca
  ctx.fillStyle = '#fff';
  ellipse(29, -5, 5.6, 5.6); ctx.fill();
  ctx.fillStyle = '#17202a';
  ellipse(30.6, -5, 3, 3); ctx.fill();
  ctx.fillStyle = '#fff';
  ellipse(31.6, -6.4, 1.2, 1.2); ctx.fill();
  ctx.strokeStyle = 'rgba(30,30,30,.65)';
  ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(37, 3, 5, Math.PI * 0.15, Math.PI * 0.75);
  ctx.stroke();
  if (fish.golden) {
    ctx.fillStyle = 'rgba(255,233,168,' + (0.55 + 0.4 * Math.sin(now / 180 + fish.phase)) + ')';
    ellipse(-6, -16, 3, 3); ctx.fill();
    ellipse(20, 12, 2.4, 2.4); ctx.fill();
  }
  ctx.restore();
}

function drawCapybara(now) {
  if (!capybara) return;
  const c = capybara;
  const bob = Math.sin(now / 260) * 3;
  ctx.save();
  ctx.translate(c.x, c.y + bob);
  // rastro na água
  ctx.strokeStyle = 'rgba(230,255,250,.6)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(-52 - i * 22, 20, 20 + i * 9, 5 + i * 2, 0, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }
  const fur = ctx.createLinearGradient(0, -34, 0, 24);
  fur.addColorStop(0, '#9a6b40');
  fur.addColorStop(1, '#6e4a2a');
  ctx.fillStyle = fur;
  ctx.beginPath();
  ctx.ellipse(0, 0, 56, 33, 0, 0, Math.PI * 2);
  ctx.fill();
  // textura do pelo
  const rnd = seeded(5150);
  ctx.strokeStyle = 'rgba(50,30,14,.4)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 70; i++) {
    const x = -50 + rnd() * 96, y = -28 + rnd() * 48;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 7, y + 3); ctx.stroke();
  }
  // cabeça e focinho quadrado
  ctx.fillStyle = '#8a5f38';
  rr(34, -30, 46, 42, 15); ctx.fill();
  ctx.fillStyle = '#75502e';
  rr(62, -14, 24, 26, 9); ctx.fill();
  ctx.fillStyle = '#3a2614';
  ellipse(80, -4, 3.4, 4.6); ctx.fill();
  ctx.strokeStyle = '#3a2614'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(84, 6); ctx.quadraticCurveTo(76, 11, 68, 9); ctx.stroke();
  // orelha e olho
  ctx.fillStyle = '#6e4a2a';
  ellipse(42, -32, 9, 8); ctx.fill();
  ctx.fillStyle = '#8a5f38';
  ellipse(42, -32, 5, 4.4); ctx.fill();
  ctx.fillStyle = '#1c1208';
  ellipse(56, -16, 4.2, 4.2); ctx.fill();
  ctx.fillStyle = '#fff';
  ellipse(57.4, -17.4, 1.4, 1.4); ctx.fill();
  // patinhas nadando
  ctx.strokeStyle = '#5d3f24';
  ctx.lineWidth = 9;
  for (const [lx, ph] of [[-34, 0], [26, 2.4]]) {
    const kick = Math.sin(now / 180 + ph) * 9;
    ctx.beginPath();
    ctx.moveTo(lx, 24);
    ctx.quadraticCurveTo(lx - 4, 38, lx - 12 + kick, 44);
    ctx.stroke();
  }
  ctx.restore();
}

function drawDonut(now) {
  if (!donutAnim) return;
  const d = donutAnim;
  const falling = d.phase === 'fall';
  const bob = falling ? 0 : Math.sin(now / 340) * 5;
  const sink = falling ? 0 : clamp((d.t - 6.4) / 1.2, 0, 1); // afunda no fim dos 8s
  const alpha = 1 - sink * 0.85;

  // sombra crescendo na água enquanto cai (os peixes fogem dela!)
  const shadowK = falling ? clamp((d.y + 120) / (d.ty + 120), 0, 1) : 1;
  ctx.save();
  ctx.globalAlpha = 0.34 * shadowK * alpha;
  ctx.fillStyle = '#06332e';
  ctx.beginPath();
  ctx.ellipse(d.x, d.ty + 26, 34 + 62 * shadowK, 10 + 17 * shadowK, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(d.x, d.y + bob + sink * 34);
  ctx.rotate(d.rot);
  const R = 74;
  // massa dourada com volume
  const dough = ctx.createRadialGradient(-24, -28, 12, 0, 0, R + 8);
  dough.addColorStop(0, '#f2c078');
  dough.addColorStop(0.62, '#dd9a4e');
  dough.addColorStop(1, '#b06f2c');
  ctx.fillStyle = dough;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.fill();
  // cobertura rosa escorrendo nas bordas
  const icing = ctx.createRadialGradient(-20, -26, 10, 0, 0, R);
  icing.addColorStop(0, '#ffb3d1');
  icing.addColorStop(0.6, '#f26fa7');
  icing.addColorStop(1, '#d94f8a');
  ctx.fillStyle = icing;
  ctx.beginPath();
  const rndEdge = seeded(4242);
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const rr2 = R - 7 + Math.sin(a * 7 + 1.3) * 6 + rndEdge() * 5;
    const x = Math.cos(a) * rr2, y = Math.sin(a) * rr2;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  // granulado colorido
  const rndSpr = seeded(9911);
  const sprinkleColors = ['#fff3f8', '#ffe27a', '#7fe3c3', '#8ec9ff', '#c9a7ff'];
  ctx.lineCap = 'round';
  for (let i = 0; i < 64; i++) {
    const a = rndSpr() * Math.PI * 2;
    const distC = 34 + rndSpr() * 32;
    const x = Math.cos(a) * distC, y = Math.sin(a) * distC;
    const ang = rndSpr() * Math.PI;
    ctx.strokeStyle = sprinkleColors[i % sprinkleColors.length];
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(ang) * 5, y - Math.sin(ang) * 5);
    ctx.lineTo(x + Math.cos(ang) * 5, y + Math.sin(ang) * 5);
    ctx.stroke();
  }
  // buraco do meio (água do rio aparecendo através dele)
  const hole = ctx.createRadialGradient(-6, -8, 4, 0, 0, 29);
  hole.addColorStop(0, falling ? '#a8d4e4' : '#57c4bd');
  hole.addColorStop(1, falling ? '#6fa8c4' : '#1d7a76');
  ctx.fillStyle = hole;
  ctx.beginPath();
  ctx.arc(0, 0, 27, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,84,32,.75)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 27, 0, Math.PI * 2);
  ctx.stroke();
  // brilho da cobertura
  ctx.fillStyle = 'rgba(255,255,255,.4)';
  ctx.beginPath();
  ctx.ellipse(-30, -42, 24, 10, -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // coroa do splash logo depois de cair
  if (!falling && d.t < 0.55) {
    const k = d.t / 0.55;
    ctx.save();
    ctx.globalAlpha = (1 - k) * 0.9;
    ctx.strokeStyle = '#e8fbff';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.08 + i * 0.105);
      const x1 = d.x + Math.cos(a) * 66;
      const y1 = d.ty + 18 - Math.sin(a) * 16;
      const x2 = d.x + Math.cos(a) * (86 + k * 54);
      const y2 = d.ty + 18 - Math.sin(a) * (52 + k * 66);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo((x1 + x2) / 2, Math.min(y1, y2) - 26, x2, y2 + k * 30);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawBasket(now) {
  const { x, y } = BASKET_POS;
  ctx.save();
  ctx.translate(x, y);
  // escudo do coração
  if (now < game.shieldUntil) {
    const pulse = 1 + Math.sin(now / 300) * 0.05;
    ctx.strokeStyle = 'rgba(255,120,150,.9)';
    ctx.lineWidth = 3.4;
    ctx.setLineDash([9, 7]);
    ctx.beginPath();
    ctx.ellipse(0, -16, 56 * pulse, 52 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ff7d9c';
    const hy = -72 + Math.sin(now / 340) * 3;
    ctx.beginPath();
    ctx.moveTo(0, hy + 10);
    ctx.bezierCurveTo(-17, hy - 4, -9, hy - 17, 0, hy - 7);
    ctx.bezierCurveTo(9, hy - 17, 17, hy - 4, 0, hy + 10);
    ctx.fill();
  }
  // peixes dentro do cesto (rabinhos pra fora)
  const shown = Math.min(game.basket, 6);
  for (let i = 0; i < shown; i++) {
    const a = -0.7 + i * 0.28;
    ctx.save();
    ctx.translate(Math.sin(a) * 24, -34 + Math.cos(a) * 4);
    ctx.rotate(a + Math.sin(now / 300 + i * 2) * 0.14);
    ctx.fillStyle = ['#7fb3b0', '#c96a2e', '#f2b63c'][i % 3];
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(-11, -17); ctx.lineTo(3, -13); ctx.lineTo(12, -18);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // cesto de palha trançada
  const g = ctx.createLinearGradient(0, -38, 0, 22);
  g.addColorStop(0, '#c98f45');
  g.addColorStop(1, '#8a5a26');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-38, -36);
  ctx.lineTo(38, -36);
  ctx.quadraticCurveTo(34, 14, 22, 22);
  ctx.lineTo(-22, 22);
  ctx.quadraticCurveTo(-34, 14, -38, -36);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(70,42,14,.55)';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 5; i++) {
    const yy = -26 + i * 11;
    ctx.beginPath();
    ctx.moveTo(-37 + i * 1.6, yy);
    ctx.quadraticCurveTo(0, yy + 6, 37 - i * 1.6, yy);
    ctx.stroke();
  }
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 11, -36);
    ctx.quadraticCurveTo(i * 10, -6, i * 7.5, 21);
    ctx.stroke();
  }
  ctx.fillStyle = '#e0aa58';
  rr(-41, -42, 82, 11, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(70,42,14,.6)';
  ctx.strokeRect(-41, -42, 82, 11);
  ctx.restore();
}

function drawMonkey(now) {
  if (!monkey) return;
  const m = monkey;
  const swing = Math.sin(now / 190) * (m.phase === 'swing' ? 0.22 : 0.08);
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.rotate(swing);
  // rabo enrolado
  ctx.strokeStyle = '#6e4a2a';
  ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-16, 26);
  ctx.bezierCurveTo(-46, 34, -52, 2, -34, -6);
  ctx.bezierCurveTo(-22, -12, -18, 2, -27, 7);
  ctx.stroke();
  // pernas
  ctx.lineWidth = 10;
  for (const s of [-1, 1]) {
    const kick = Math.sin(now / 150 + s * 2) * 8;
    ctx.beginPath();
    ctx.moveTo(s * 10, 30);
    ctx.quadraticCurveTo(s * 20, 48, s * 16 + kick, 60);
    ctx.stroke();
  }
  // corpo
  const fur = ctx.createLinearGradient(0, -26, 0, 40);
  fur.addColorStop(0, '#96683c');
  fur.addColorStop(1, '#6e4a2a');
  ctx.fillStyle = fur;
  ctx.beginPath();
  ctx.ellipse(0, 8, 27, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8c9a0';
  ctx.beginPath();
  ctx.ellipse(0, 16, 17, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  // braços: um segurando a corda/peixe, outro abanando
  ctx.strokeStyle = '#7a532e';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(-20, -8);
  ctx.quadraticCurveTo(-42, -34, -34, -58);
  ctx.stroke();
  const wave = Math.sin(now / 130) * 10;
  ctx.beginPath();
  ctx.moveTo(20, -6);
  ctx.quadraticCurveTo(42, 4 + wave, 48, -16 + wave);
  ctx.stroke();
  // peixe roubado na mão
  if (m.stolen > 0) {
    ctx.save();
    ctx.translate(50, -12 + wave);
    ctx.rotate(0.7);
    ctx.fillStyle = '#7fb3b0';
    ctx.beginPath();
    ctx.ellipse(0, 0, 19, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-16, 0); ctx.lineTo(-28, -9); ctx.lineTo(-28, 9);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#17202a';
    ellipse(11, -2, 2.4, 2.4); ctx.fill();
    ctx.restore();
  }
  // cabeça
  ctx.fillStyle = '#96683c';
  ellipse(-24, -38, 11, 11); ctx.fill();
  ellipse(24, -38, 11, 11); ctx.fill();
  ctx.fillStyle = '#e8c9a0';
  ellipse(-24, -38, 6, 6); ctx.fill();
  ellipse(24, -38, 6, 6); ctx.fill();
  ctx.fillStyle = '#a47444';
  ellipse(0, -36, 25, 24); ctx.fill();
  ctx.fillStyle = '#f0d4ac';
  ctx.beginPath();
  ctx.ellipse(0, -28, 19, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  // olhos arregalados de ladrão
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#fff';
    ellipse(s * 9, -40, 6.4, 7); ctx.fill();
    ctx.fillStyle = '#1c1208';
    ellipse(s * 9 + (m.phase === 'grab' ? 2.4 : 0), -39, 3.2, 3.6); ctx.fill();
  }
  // focinho e boquinha de ladrão
  ctx.fillStyle = '#e2ba8c';
  ctx.beginPath();
  ctx.ellipse(0, -24, 12, 8.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5d3f24';
  ellipse(-3.6, -27, 1.7, 1.2); ctx.fill();
  ellipse(3.6, -27, 1.7, 1.2); ctx.fill();
  ctx.strokeStyle = '#5d3f24';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, -21, 6.5, Math.PI * 0.18, Math.PI * 0.82);
  ctx.stroke();
  // tufo de pelo no topo da cabeça
  ctx.strokeStyle = '#6e4a2a';
  ctx.lineWidth = 4;
  for (const dx of [-7, 0, 7]) {
    ctx.beginPath();
    ctx.moveTo(dx, -57);
    ctx.quadraticCurveTo(dx + 3, -68, dx + 8, -70);
    ctx.stroke();
  }
  ctx.restore();
}


function drawJaguar(now) {
  if (!jaguar) return;
  const j = jaguar;
  const running = j.phase !== 'eat';
  const stride = running ? Math.sin(now / 72) : 0;
  const bob = running ? Math.abs(Math.sin(now / 72)) * -5 : Math.sin(now / 260) * 1.6;
  const headDip = j.phase === 'eat' ? Math.sin(Math.min(1, j.t / 0.72) * Math.PI) * 22 : 0;

  ctx.save();
  ctx.translate(j.x, j.y + bob);

  // sombra no chão da margem
  ctx.fillStyle = 'rgba(30,16,4,.34)';
  ctx.beginPath();
  ctx.ellipse(2, 72 - bob, 88, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // rabo comprido com manchas e ponta escura
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#c9852f';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(-68, -12);
  ctx.bezierCurveTo(-104, -28, -116, 8 + stride * 5, -96, 34);
  ctx.stroke();
  ctx.strokeStyle = '#5b3418';
  ctx.lineWidth = 5;
  for (const [tx, ty] of [[-88, -18], [-104, 2], [-99, 24]]) {
    ctx.beginPath();
    ctx.moveTo(tx - 5, ty);
    ctx.lineTo(tx + 5, ty + 5);
    ctx.stroke();
  }

  // pernas traseiras e dianteiras em corrida
  const leg = (x, phase, shade) => {
    const swing = running ? Math.sin(now / 72 + phase) * 25 : 0;
    const lift = running ? Math.max(0, Math.cos(now / 72 + phase)) * 13 : 0;
    ctx.strokeStyle = shade;
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(x, 22);
    ctx.quadraticCurveTo(x + swing * 0.35, 48 - lift * 0.35, x + swing, 68 - lift);
    ctx.stroke();
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.ellipse(x + swing + 7, 70 - lift, 13, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  leg(-48, Math.PI, '#a96c24');
  leg(48, 0, '#a96c24');

  // corpo musculoso dourado
  const fur = ctx.createLinearGradient(0, -48, 0, 42);
  fur.addColorStop(0, '#e8aa45');
  fur.addColorStop(0.58, '#d18a2e');
  fur.addColorStop(1, '#a96c24');
  ctx.fillStyle = fur;
  ctx.beginPath();
  ctx.ellipse(0, 0, 76, 39, -0.03, 0, Math.PI * 2);
  ctx.fill();
  // peito/barriga claros
  ctx.fillStyle = 'rgba(255,232,190,.82)';
  ctx.beginPath();
  ctx.ellipse(18, 25, 52, 17, -0.04, 0, Math.PI * 2);
  ctx.fill();
  // ombro e quadril
  ctx.fillStyle = 'rgba(255,199,105,.48)';
  ctx.beginPath(); ctx.ellipse(49, -8, 28, 31, -0.18, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-50, -6, 29, 32, 0.14, 0, Math.PI * 2); ctx.fill();

  // rosetas da onça-pintada: arcos escuros em volta de um centro mais escuro
  const rosettes = [
    [-58, -20, 10], [-35, -31, 9], [-10, -24, 11], [17, -33, 9], [43, -25, 10],
    [-48, 3, 9], [-20, -3, 11], [8, 2, 9], [35, -2, 10], [58, 8, 8],
    [-32, 18, 8], [0, 17, 8], [28, 18, 8]
  ];
  for (const [rx, ry, rr2] of rosettes) {
    ctx.fillStyle = 'rgba(126,72,24,.72)';
    ctx.beginPath(); ctx.ellipse(rx, ry, rr2 * 0.52, rr2 * 0.42, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4a2812';
    ctx.lineWidth = 3.2;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + rx * 0.03;
      ctx.beginPath();
      ctx.arc(rx, ry, rr2 * 0.78, a, a + 1.05);
      ctx.stroke();
    }
  }

  leg(-38, 0, '#c9852f');
  leg(58, Math.PI, '#c9852f');
  // pintinhas nas pernas da frente
  ctx.fillStyle = '#4a2812';
  for (const [px, py] of [[50, 38], [63, 50], [-45, 44], [-32, 55]]) {
    ctx.beginPath(); ctx.ellipse(px, py, 3.2, 2.4, 0.4, 0, Math.PI * 2); ctx.fill();
  }

  // cabeça abaixando no cesto quando come
  ctx.save();
  ctx.translate(76, -28 + headDip);
  ctx.rotate(headDip * 0.012);
  // orelhas redondas
  for (const [ex, ey] of [[-17, -27], [17, -29]]) {
    ctx.fillStyle = '#b87928';
    ctx.beginPath(); ctx.ellipse(ex, ey, 12, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2d5a4';
    ctx.beginPath(); ctx.ellipse(ex, ey + 1, 6.5, 5.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4a2812';
    ctx.beginPath(); ctx.ellipse(ex, ey - 7, 4.8, 3.2, 0, 0, Math.PI * 2); ctx.fill();
  }
  const headFur = ctx.createRadialGradient(-10, -16, 8, 0, 0, 42);
  headFur.addColorStop(0, '#f0b856');
  headFur.addColorStop(1, '#c9852f');
  ctx.fillStyle = headFur;
  ctx.beginPath(); ctx.ellipse(0, 0, 36, 32, 0, 0, Math.PI * 2); ctx.fill();
  // manchas da testa e bochechas
  ctx.fillStyle = '#4a2812';
  for (const [sx, sy, sr] of [[-18, -18, 3], [-5, -24, 2.6], [9, -22, 3], [21, -13, 2.7], [-24, -3, 2.6], [25, 2, 2.5]]) {
    ctx.beginPath(); ctx.ellipse(sx, sy, sr, sr * 0.75, 0.3, 0, Math.PI * 2); ctx.fill();
  }
  // focinho claro, nariz e boca
  ctx.fillStyle = '#ffe8bd';
  ctx.beginPath(); ctx.ellipse(24, 13, 22, 16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a3328';
  ctx.beginPath(); ctx.ellipse(42, 5, 7, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a2812';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(42, 10);
  ctx.quadraticCurveTo(38, 19, 29, 20);
  ctx.quadraticCurveTo(38, 24, 45, 19);
  ctx.stroke();
  // dentinhos aparecendo na mordida
  if (j.phase === 'eat' && j.t > 0.25 && j.t < 0.82) {
    ctx.fillStyle = '#fff8e8';
    for (const dx of [31, 40]) {
      ctx.beginPath();
      ctx.moveTo(dx, 20); ctx.lineTo(dx + 4, 20); ctx.lineTo(dx + 2, 27);
      ctx.closePath(); ctx.fill();
    }
  }
  // olho âmbar bem vivo
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath(); ctx.ellipse(13, -8, 8.5, 7.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d98a1f';
  ctx.beginPath(); ctx.ellipse(15, -8, 5.6, 6.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1c1208';
  ctx.beginPath(); ctx.ellipse(16.5, -8, 2.5, 4.8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.ellipse(14.2, -11, 1.5, 1.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a2812';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(13, -9, 9.5, Math.PI * 1.08, Math.PI * 1.72); ctx.stroke();
  // bigodes
  ctx.strokeStyle = 'rgba(255,248,232,.9)';
  ctx.lineWidth = 1.7;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(34, 10 + i * 4);
    ctx.quadraticCurveTo(52, 7 + i * 5, 67, 3 + i * 7);
    ctx.stroke();
  }
  // rabinho de peixe na boca depois de limpar o cesto
  if (j.ate > 0 && j.phase !== 'approach') {
    ctx.save();
    ctx.translate(43, 24);
    ctx.rotate(0.55 + Math.sin(now / 120) * 0.12);
    ctx.fillStyle = '#7fb3b0';
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(20, -10); ctx.lineTo(17, 0); ctx.lineTo(21, 10);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  ctx.restore();
}

// Pescador Pataxó: cocar azul escuro detalhado, pintura com grafismos,
// colar de sementes de pau-brasil (vermelhas) e tento (pretas).
function drawFisherman(now) {
  const react = game.react && now < game.react.until ? game.react.kind : null;
  const bounce = react === 'festa' ? Math.abs(Math.sin(now / 170)) * 9
    : Math.sin(now / 900) * 1.6;
  const lean = react === 'triste' ? 0.07 : react === 'macaco' ? 0.10 : 0.02;
  const x = L.fisherman.x, feetY = L.fisherman.feetY - bounce;

  // sombra
  ctx.fillStyle = 'rgba(30,16,4,.35)';
  ellipse(x + 6, L.fisherman.feetY + 4, 52, 9); ctx.fill();

  ctx.save();
  ctx.translate(x, feetY);
  ctx.scale(L.fisherman.scale, L.fisherman.scale); // protagonista da cena
  ctx.rotate(lean);

  const skin = ctx.createLinearGradient(0, -150, 0, 0);
  skin.addColorStop(0, '#b5794a');
  skin.addColorStop(1, '#8a5a34');
  const skinDark = '#7c4f2c';

  // pernas e pés
  ctx.strokeStyle = skinDark;
  ctx.lineWidth = 15; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-13, -52); ctx.quadraticCurveTo(-19, -26, -21, -4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(14, -52); ctx.quadraticCurveTo(24, -28, 30, -5); ctx.stroke();
  ctx.fillStyle = skinDark;
  ellipse(-19, -2, 13, 5.4); ctx.fill();
  ellipse(34, -3, 13, 5.4); ctx.fill();
  // tornozeleira de sementes
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? '#1c1c22' : '#c1272d';
    ellipse(-27 + i * 3.4, -13 + Math.sin(i) * 1.4, 2.2, 2.2); ctx.fill();
  }

  // bermuda
  const shorts = ctx.createLinearGradient(0, -86, 0, -44);
  shorts.addColorStop(0, '#14524c');
  shorts.addColorStop(1, '#0b3733');
  ctx.fillStyle = shorts;
  rr(-27, -88, 56, 42, 9); ctx.fill();
  ctx.fillStyle = '#c73e1d';
  ctx.fillRect(-27, -88, 56, 7);
  // grafismo na barra da bermuda
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#f2e3c2' : '#f2c879';
    const gx = -22 + i * 11;
    ctx.beginPath();
    ctx.moveTo(gx, -50); ctx.lineTo(gx + 5, -58); ctx.lineTo(gx + 10, -50);
    ctx.closePath(); ctx.fill();
  }

  // tronco
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.moveTo(-24, -84);
  ctx.quadraticCurveTo(-28, -122, -17, -140);
  ctx.quadraticCurveTo(0, -150, 18, -140);
  ctx.quadraticCurveTo(28, -120, 24, -84);
  ctx.quadraticCurveTo(0, -76, -24, -84);
  ctx.closePath(); ctx.fill();
  // luz no ombro/peito
  ctx.fillStyle = 'rgba(255,220,170,.28)';
  ctx.beginPath();
  ctx.ellipse(9, -128, 15, 20, 0.4, 0, Math.PI * 2);
  ctx.fill();

  // pintura corporal: grafismo no peito (losangos e linhas)
  ctx.strokeStyle = '#241611';
  ctx.lineWidth = 3; ctx.lineJoin = 'round';
  for (const [cx, cy, s] of [[0, -116, 13], [-15, -104, 8], [15, -104, 8]]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - s); ctx.lineTo(cx + s * 0.72, cy);
    ctx.lineTo(cx, cy + s); ctx.lineTo(cx - s * 0.72, cy);
    ctx.closePath(); ctx.stroke();
    ctx.fillStyle = '#c1272d';
    ellipse(cx, cy, 2.6, 2.6); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(36,22,17,.85)';
  ctx.lineWidth = 2.6;
  for (const yy of [-94, -88]) {
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) {
      const px = -19 + i * 6.4, py = yy + (i % 2 ? -3.4 : 3.4);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // colar de sementes: pau-brasil vermelhas + tento pretas, duas voltas
  for (const [radius, cy, dot] of [[22, -141, 4.3], [28, -136, 3.8]]) {
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI * (0.08 + 0.84 * i / 12);
      const sx = Math.cos(a) * radius;
      const sy = cy + Math.sin(a) * radius * 0.92;
      ctx.fillStyle = i % 2 ? '#1c1c22' : '#c1272d';
      ellipse(sx, sy, dot, dot * 1.18); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      ellipse(sx - 1, sy - 1.2, 1, 1); ctx.fill();
    }
  }
  // pingente de semente maior
  ctx.fillStyle = '#c1272d';
  ctx.beginPath();
  ctx.ellipse(0, -108, 5.4, 7.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1c1c22';
  ellipse(0, -108, 2.2, 3); ctx.fill();

  // braços (pose muda com a reação)
  ctx.strokeStyle = skinDark;
  ctx.lineWidth = 13;
  const handRod = { x: 38, y: -96 };
  if (react === 'festa') {
    ctx.beginPath(); ctx.moveTo(-19, -134); ctx.quadraticCurveTo(-46, -152, -52, -186); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(19, -134); ctx.quadraticCurveTo(38, -118, handRod.x, handRod.y); ctx.stroke();
    ctx.fillStyle = skinDark;
    ellipse(-52, -190, 7.4, 7.4); ctx.fill();
  } else if (react === 'macaco') {
    // aponta pro cesto/macaco, de olho no ladrão
    ctx.beginPath(); ctx.moveTo(-19, -134); ctx.quadraticCurveTo(-34, -112, -22, -92); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(19, -134); ctx.quadraticCurveTo(52, -128, 74, -112); ctx.stroke();
    ctx.fillStyle = skinDark;
    ellipse(78, -110, 7.4, 7.4); ctx.fill();
  } else if (react === 'triste') {
    ctx.beginPath(); ctx.moveTo(-19, -134); ctx.quadraticCurveTo(-34, -108, -28, -82); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(19, -134); ctx.quadraticCurveTo(34, -112, handRod.x, handRod.y); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(-19, -134); ctx.quadraticCurveTo(-6, -112, 22, -100); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(19, -134); ctx.quadraticCurveTo(38, -118, handRod.x, handRod.y); ctx.stroke();
  }
  // pulseira de sementes no braço da vara
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#c1272d' : '#1c1c22';
    ellipse(30 + i * 3.2, -104 + i * 1.6, 2.3, 2.3); ctx.fill();
  }
  ctx.fillStyle = skinDark;
  ellipse(handRod.x, handRod.y, 8, 8); ctx.fill();

  // cabeça
  const headY = -164 + (react === 'triste' ? 5 : 0);
  const headTilt = react === 'macaco' ? 0.16 : react === 'triste' ? 0.1 : 0;
  ctx.save();
  ctx.translate(2, headY);
  ctx.rotate(headTilt);
  // cabelo atrás
  ctx.fillStyle = '#17110d';
  ctx.beginPath();
  ctx.ellipse(-3, 4, 27, 31, 0, 0, Math.PI * 2);
  ctx.fill();
  // rosto
  const face = ctx.createRadialGradient(7, -8, 6, 0, 0, 34);
  face.addColorStop(0, '#c08552');
  face.addColorStop(1, '#96683c');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.ellipse(0, 0, 24, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  // sombra suave de um lado do rosto + bochechas
  ctx.fillStyle = 'rgba(90,50,22,.20)';
  ctx.beginPath(); ctx.ellipse(-15, 2, 10, 24, 0.12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(214,120,80,.30)';
  ellipse(-14, 9, 6.4, 4); ctx.fill();
  ellipse(16, 9, 6.4, 4); ctx.fill();
  // orelhas
  ctx.fillStyle = '#96683c';
  ellipse(-24, 2, 5.4, 7.4); ctx.fill();
  ellipse(24, 2, 5.4, 7.4); ctx.fill();
  // pintura no rosto: linhas nas bochechas e testa
  ctx.strokeStyle = '#241611';
  ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(s * (10 + i * 4.4), 4 + i * 1.4);
      ctx.lineTo(s * (15 + i * 4.4), 12 + i * 1.4);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = '#c1272d';
  ctx.beginPath(); ctx.moveTo(-9, -17); ctx.lineTo(0, -22); ctx.lineTo(9, -17); ctx.stroke();
  // olhos conforme a reação
  ctx.fillStyle = '#1c1208';
  if (react === 'festa') {
    ctx.strokeStyle = '#1c1208'; ctx.lineWidth = 3;
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.arc(s * 9, -4, 5, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
    }
  } else {
    const look = react === 'macaco' ? 3 : game.hooked ? 2 : 1;
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#fff';
      ellipse(s * 9, -5, 5.2, react === 'macaco' ? 6.4 : 5.4); ctx.fill();
      ctx.fillStyle = '#1c1208';
      ellipse(s * 9 + look, -5 + (react === 'triste' ? 1.6 : 0), 2.7, 3.1); ctx.fill();
    }
    // sobrancelhas: concentração na fisgada, susto com o macaco
    ctx.strokeStyle = '#241611'; ctx.lineWidth = 3;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      const lift = react === 'macaco' ? -5 : game.hooked ? 2.4 : 0;
      ctx.moveTo(s * 4, -14 + lift + (game.hooked ? 2 : 0));
      ctx.lineTo(s * 15, -15 + lift);
      ctx.stroke();
    }
  }
  // nariz e boca
  ctx.strokeStyle = 'rgba(70,40,18,.8)';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(2, -1); ctx.quadraticCurveTo(5, 5, 1, 7); ctx.stroke();
  if (react === 'festa') {
    ctx.fillStyle = '#6e2a1a';
    ctx.beginPath();
    ctx.ellipse(2, 14, 8.4, 6.4, 0, 0, Math.PI);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff';
    rr(-5, 13.4, 14, 3.6, 1.8); ctx.fill();
  } else if (react === 'macaco') {
    ctx.fillStyle = '#6e2a1a';
    ellipse(3, 14, 5, 6.4); ctx.fill();
  } else if (react === 'triste') {
    ctx.strokeStyle = '#4a2a16'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(2, 20, 7, Math.PI * 1.18, Math.PI * 1.82); ctx.stroke();
  } else {
    ctx.strokeStyle = '#4a2a16'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(2, 10, 8, Math.PI * 0.18, Math.PI * 0.82); ctx.stroke();
  }

  // cocar azul escuro em camadas: leque de trás mais escuro e alto
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const a = -Math.PI * 0.98 + t * Math.PI * 0.96;
    const len = 74 + Math.sin(t * Math.PI) * 52;
    ctx.save();
    ctx.translate(0, -15);
    ctx.rotate(a + Math.PI / 2 + Math.sin(now / 900 + i) * 0.012);
    const gradB = ctx.createLinearGradient(0, 0, 0, -len);
    gradB.addColorStop(0, '#081f47');
    gradB.addColorStop(0.75, '#0f3576');
    gradB.addColorStop(1, '#2568b8');
    ctx.fillStyle = gradB;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-8.6, -len * 0.45, 0, -len);
    ctx.quadraticCurveTo(8.6, -len * 0.45, 0, 0);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // leque da frente com pontas claras
  const feathers = 13;
  for (let i = 0; i < feathers; i++) {
    const t = i / (feathers - 1);
    const a = -Math.PI * 0.94 + t * Math.PI * 0.88;
    const len = 58 + Math.sin(t * Math.PI) * 42;
    const sway = Math.sin(now / 800 + i * 0.8) * 2.2;
    const tipX = Math.cos(a) * len + sway;
    const tipY = -16 + Math.sin(a) * len;
    const grad = ctx.createLinearGradient(0, -16, tipX, tipY);
    grad.addColorStop(0, '#0d2a5e');
    grad.addColorStop(0.72, '#17458f');
    grad.addColorStop(1, '#3f8fd2');
    ctx.fillStyle = grad;
    ctx.save();
    ctx.translate(0, -16);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-7.4, -len * 0.45, 0, -len);
    ctx.quadraticCurveTo(7.4, -len * 0.45, 0, 0);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(160,210,255,.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, -len + 5); ctx.stroke();
    // barbas da pena
    ctx.strokeStyle = 'rgba(190,225,255,.34)';
    ctx.lineWidth = 1.1;
    for (let b = 1; b < 7; b++) {
      const by = -len * (0.18 + b * 0.12);
      const bw = 6.4 * Math.sin(Math.PI * (0.18 + b * 0.12));
      ctx.beginPath(); ctx.moveTo(0, by); ctx.lineTo(-bw, by - 5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, by); ctx.lineTo(bw, by - 5); ctx.stroke();
    }
    // ponta clara da pena
    ctx.fillStyle = 'rgba(214,238,255,.85)';
    ellipse(0, -len + 4, 2.6, 4.6); ctx.fill();
    ctx.restore();
  }
  // faixa do cocar com grafismo
  ctx.fillStyle = '#7a1f14';
  ctx.beginPath();
  ctx.ellipse(0, -17, 26, 11, 0, Math.PI, Math.PI * 2);
  ctx.closePath(); ctx.fill();
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = i % 2 ? '#f2e3c2' : '#f2c879';
    const gx = -21 + i * 7;
    ctx.beginPath();
    ctx.moveTo(gx, -16); ctx.lineTo(gx + 3.4, -23); ctx.lineTo(gx + 6.8, -16);
    ctx.closePath(); ctx.fill();
  }
  // penas laterais caindo
  for (const s of [-1, 1]) {
    const grad = ctx.createLinearGradient(0, -14, s * 30, 34);
    grad.addColorStop(0, '#17458f');
    grad.addColorStop(1, '#3f8fd2');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(s * 22, -14);
    ctx.quadraticCurveTo(s * 34, 8, s * 28, 36);
    ctx.quadraticCurveTo(s * 20, 12, s * 16, -8);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore(); // cabeça
  ctx.restore(); // corpo

  return { hand: { x: x + 38 * L.fisherman.scale, y: feetY - 96 * L.fisherman.scale } };
}

function drawRodAndLure(now, hand) {
  // animação de arremesso: a vara gira pra trás e lança pra frente
  const castT = (now - game.castAt) / 720;
  let castSwing = 0;
  if (castT >= 0 && castT < 1) {
    castSwing = castT < 0.38
      ? -0.85 * (castT / 0.38)
      : -0.85 + 1.25 * ((castT - 0.38) / 0.62);
  }
  const baseAngle = Math.atan2(game.lure.y - hand.y, game.lure.x - hand.x);
  const angle = clamp(baseAngle, -0.5, 0.75) - 0.42 + castSwing * 0.55;
  const rodLen = L.rodLen;
  const bend = game.hooked ? 0.24 + game.tension / 100 * 0.5 : game.rodBend * 0.3;
  const tip = {
    x: hand.x + Math.cos(angle) * rodLen,
    y: hand.y + Math.sin(angle) * rodLen + bend * 46
  };
  const mid = {
    x: hand.x + Math.cos(angle - bend * 0.35) * rodLen * 0.55,
    y: hand.y + Math.sin(angle - bend * 0.35) * rodLen * 0.55
  };
  // vara
  ctx.strokeStyle = '#6e4a2a';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hand.x - Math.cos(angle) * 26, hand.y - Math.sin(angle) * 26);
  ctx.quadraticCurveTo(mid.x, mid.y, tip.x, tip.y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,220,170,.5)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(hand.x, hand.y - 2);
  ctx.quadraticCurveTo(mid.x, mid.y - 2, tip.x, tip.y - 1);
  ctx.stroke();

  // linha: frouxa sem peixe, esticada e tremendo com tensão alta
  const tensionShake = game.hooked && game.tension > 68 ? Math.sin(now / 24) * 2.2 : 0;
  const sag = game.hooked ? 6 : 42;
  ctx.strokeStyle = game.hooked && game.tension > 68
    ? 'rgba(255,120,90,.95)' : 'rgba(255,255,255,.85)';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo(
    (tip.x + game.lure.x) / 2 + tensionShake,
    (tip.y + game.lure.y) / 2 + sag,
    game.lure.x, game.lure.y - 8
  );
  ctx.stroke();

  // boia
  const bob = Math.sin(now / 420) * 2.6 + (game.hooked ? Math.sin(now / 70) * 3.4 : 0);
  ripples.length < 26 && Math.random() < 0.05 &&
    ripples.push({ x: game.lure.x, y: game.lure.y + 4, r: 5, alpha: 0.55 });
  ctx.fillStyle = '#f4f1de';
  ctx.beginPath();
  ctx.ellipse(game.lure.x, game.lure.y + bob, 9, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d63a22';
  ctx.beginPath();
  ctx.ellipse(game.lure.x, game.lure.y - 4 + bob, 9, 7, 0, Math.PI, Math.PI * 2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ellipse(game.lure.x, game.lure.y - 13 + bob, 3, 4.4); ctx.fill();
  // isca embaixo da água
  ctx.strokeStyle = 'rgba(255,255,255,.6)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(game.lure.x, game.lure.y + 8 + bob);
  ctx.lineTo(game.lure.x + 3, game.lure.y + 24);
  ctx.stroke();
  ctx.fillStyle = '#e8b04b';
  ellipse(game.lure.x + 4, game.lure.y + 27, 4.6, 3.2, 0.5); ctx.fill();

  // medidor de tensão da linha
  if (game.hooked) {
    const bw = 168, bx = clamp(game.lure.x - bw / 2, 14, W - L.rightMargin - bw);
    const by = game.lure.y - 74;
    ctx.fillStyle = 'rgba(4,33,29,.82)';
    rr(bx - 8, by - 24, bw + 16, 40, 11); ctx.fill();
    ctx.fillStyle = '#ffe3ae';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(game.tension > 68 ? 'LINHA ESTICADA!' : 'Tensão da linha', bx, by - 9);
    ctx.fillStyle = 'rgba(255,255,255,.22)';
    rr(bx, by, bw, 10, 5); ctx.fill();
    const tg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    tg.addColorStop(0, '#39e07a');
    tg.addColorStop(0.62, '#ffc93c');
    tg.addColorStop(1, '#ff4d2e');
    ctx.fillStyle = tg;
    if (game.tension > 1) { rr(bx, by, bw * clamp(game.tension, 0, 100) / 100, 10, 5); ctx.fill(); }
  }
}

// Galáxia (sabotagem): escurece quase a tela toda e só a isca brilha,
// com halo de luz em volta dela. As estrelas e a faixa da galáxia são
// redesenhadas por cima da escuridão no céu.
function drawGalaxyDarkness(now) {
  const n = game.night;
  if (n <= 0.01) return;
  const lx = game.lure.x, ly = game.lure.y;
  const dark = ctx.createRadialGradient(lx, ly, 26, lx, ly, L.land ? Math.max(W, H) * 0.58 : 430);
  dark.addColorStop(0, 'rgba(2,4,20,0)');
  dark.addColorStop(0.24, 'rgba(2,4,20,' + (0.34 * n).toFixed(3) + ')');
  dark.addColorStop(0.55, 'rgba(2,4,20,' + (0.72 * n).toFixed(3) + ')');
  dark.addColorStop(1, 'rgba(1,2,14,' + (0.88 * n).toFixed(3) + ')');
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, W, H);

  // céu estrelado de galáxia por cima da escuridão
  const rnd = seeded(777);
  for (let i = 0; i < 150; i++) {
    const x = rnd() * W, y = rnd() * (L.skyH - 30), r = rnd() * 1.9 + 0.5;
    const tw = 0.55 + 0.45 * Math.sin(now / 380 + i * 1.7);
    ctx.fillStyle = 'rgba(255,246,214,' + (n * tw).toFixed(3) + ')';
    ellipse(x, y, r, r); ctx.fill();
    if (i % 15 === 0) {
      ctx.strokeStyle = 'rgba(220,210,255,' + (n * 0.85).toFixed(3) + ')';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x - 7, y); ctx.lineTo(x + 7, y);
      ctx.moveTo(x, y - 7); ctx.lineTo(x, y + 7);
      ctx.stroke();
    }
  }
  ctx.save();
  ctx.translate(W / 2, H * 0.156); ctx.rotate(-0.42);
  const band = ctx.createLinearGradient(0, -52, 0, 52);
  band.addColorStop(0, 'rgba(150,130,255,0)');
  band.addColorStop(0.5, 'rgba(190,170,255,' + (0.30 * n).toFixed(3) + ')');
  band.addColorStop(1, 'rgba(150,130,255,0)');
  ctx.fillStyle = band;
  ctx.fillRect(-Math.max(360, W * 0.55), -52, Math.max(720, W * 1.1), 104);
  ctx.restore();

  // halo pulsante: só a isca brilha no escuro
  const pulse = 1 + Math.sin(now / 260) * 0.10;
  const halo = ctx.createRadialGradient(lx, ly, 2, lx, ly, 92 * pulse);
  halo.addColorStop(0, 'rgba(255,244,190,' + (0.95 * n).toFixed(3) + ')');
  halo.addColorStop(0.28, 'rgba(255,214,120,' + (0.48 * n).toFixed(3) + ')');
  halo.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.ellipse(lx, ly, 92 * pulse, 66 * pulse, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,252,230,' + n.toFixed(3) + ')';
  ellipse(lx, ly - 6, 5.5, 7.5); ctx.fill();
  ctx.strokeStyle = 'rgba(255,233,168,' + (0.9 * n).toFixed(3) + ')';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(lx, ly + 4, 20 * pulse, 7 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawForeground(now) {
  const n = game.night;
  // folhas em primeiro plano (cantos, sem cobrir o centro)
  ctx.fillStyle = lerpColor('#1d4d30', '#0c1f18', n);
  for (const [lx, ly, a, s] of [[-16, 120, 0.7, 1.2], [6, H * 0.26, 1.05, 1], [-8, H - 80, -0.6, 1.15], [W - 20, 92, 2.4, 0.95], [W - 8, H - 70, 2.9, 1.05]]) {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(a + Math.sin(now / 1600 + lx) * 0.035);
    ctx.scale(s, s);
    for (let i = -2; i <= 2; i++) {
      ctx.save();
      ctx.rotate(i * 0.34);
      const leafGrad = ctx.createLinearGradient(0, 0, 78, 0);
      leafGrad.addColorStop(0, lerpColor('#27663f', '#10291b', n));
      leafGrad.addColorStop(1, lerpColor('#3f9955', '#1a3d28', n));
      ctx.fillStyle = leafGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(26, -15, 78, -4);
      ctx.quadraticCurveTo(28, 13, 0, 0);
      ctx.closePath(); ctx.fill();
      // nervura central e laterais
      ctx.strokeStyle = 'rgba(220,255,225,.4)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(2, 0); ctx.quadraticCurveTo(38, -6, 74, -4); ctx.stroke();
      ctx.lineWidth = 1;
      for (let v = 1; v < 6; v++) {
        const vx = v * 12;
        ctx.beginPath(); ctx.moveTo(vx, -v * 0.8); ctx.lineTo(vx + 8, -9 + v); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(vx, -v * 0.8); ctx.lineTo(vx + 8, 6 - v * 0.6); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }
  // faixa de grafismo na borda esquerda
  ctx.globalAlpha = 0.85 * (1 - n * 0.62);
  for (let i = 0; i < Math.ceil(H / 40); i++) {
    ctx.fillStyle = i % 2 ? '#c73e1d' : '#f2e3c2';
    const y = i * 40;
    ctx.beginPath();
    ctx.moveTo(0, y); ctx.lineTo(11, y + 20); ctx.lineTo(0, y + 40);
    ctx.closePath(); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // vinheta quente
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.max(W, H) * 0.36, W / 2, H / 2, Math.max(W, H) * 0.82);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(10,20,14,.34)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
}

// Cenário estático em cache: céu, mata, ocas, palmeiras, margem e fundo
// do rio são pintados uma vez num canvas fora de tela e só repintados
// quando muda a tela/orientação ou a noite da galáxia avança um passo.
// Era o maior custo por frame (milhares de pontinhos de textura).
let bgCanvas = null, bgKey = '';
function ensureBackground(now) {
  const nightStep = Math.round(game.night * 8);
  const key = [W, H, canvas.width, canvas.height, nightStep].join('x');
  if (bgCanvas && key === bgKey) return;
  bgKey = key;
  bgCanvas = bgCanvas || document.createElement('canvas');
  bgCanvas.width = canvas.width;
  bgCanvas.height = canvas.height;
  const mainCtx = ctx;
  ctx = bgCanvas.getContext('2d');
  ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  drawSky(now, 'static');
  drawForest(now, 'static');
  for (const [ox, oy, os] of L.ocas) drawOca(ox, oy, os, now, 'static');
  for (const [px, py, ps, lean] of L.palms) drawPalm(px, py, ps, lean, now);
  drawBankAndRiver(now, 'static');
  ctx = mainCtx;
}

function draw(now) {
  const scaleX = canvas.width / W;
  const scaleY = canvas.height / H;
  ensureBackground(now);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(bgCanvas, 0, 0);
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);

  // camada viva por cima do cache
  drawSky(now, 'dynamic');
  drawForest(now, 'dynamic');
  for (const [ox, oy, os] of L.ocas) drawOca(ox, oy, os, now, 'dynamic');
  drawBankAndRiver(now, 'dynamic');
  drawAtmosphere(now, false);

  // ponto dourado da ilha
  if (now < game.islandUntil) {
    const s = game.islandSpot;
    const pulse = 1 + Math.sin(now / 330) * 0.07;
    const g = ctx.createRadialGradient(s.x, s.y, 6, s.x, s.y, 96 * pulse);
    g.addColorStop(0, 'rgba(255,224,140,.75)');
    g.addColorStop(0.65, 'rgba(255,196,80,.34)');
    g.addColorStop(1, 'rgba(255,196,80,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, 96 * pulse, 42 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,233,168,.95)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 8]);
    ctx.lineDashOffset = -now / 40;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, 82 * pulse, 35 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fff3d6';
    ctx.font = '900 19px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('×5', s.x, s.y - 40);
  }

  // ondinhas
  for (const r of ripples) {
    ctx.strokeStyle = 'rgba(230,255,250,' + Math.max(0, r.alpha) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.r, r.r * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const fish of fishes) drawFish(fish, now);
  drawCapybara(now);
  drawDonut(now);

  // peixe voando pro cesto
  for (const f of flyingFish) {
    const t = f.t;
    const x = f.x + (BASKET_POS.x - f.x) * t;
    const y = f.y + (BASKET_POS.y - 40 - f.y) * t - Math.sin(t * Math.PI) * 120;
    const ghost = { ...f.fish, x, y, dir: BASKET_POS.x >= f.x ? 1 : -1, phase: now / 60 };
    drawFish(ghost, now, 1 - t * 0.25);
  }

  drawBasket(now);
  const { hand } = drawFisherman(now);
  drawRodAndLure(now, hand);
  drawMonkey(now);
  drawJaguar(now);

  // coco caindo
  for (const c of coconuts) {
    const t = Math.min(1, c.t);
    const x = c.x + (c.tx - c.x) * t;
    const y = c.y + (c.ty - c.y) * t * t;
    ctx.fillStyle = '#5d7a2e';
    ellipse(x, y, 13, 15); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.3)';
    ellipse(x - 4, y - 5, 4, 5); ctx.fill();
  }
  // pétalas de rosa
  for (const p of petals) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.sin(now / 400 + p.sway) * 0.9);
    ctx.fillStyle = 'rgba(244,114,160,.92)';
    ctx.beginPath();
    ctx.ellipse(0, 0, p.r, p.r * 0.58, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,205,226,.8)';
    ctx.beginPath();
    ctx.ellipse(-p.r * 0.25, -p.r * 0.18, p.r * 0.42, p.r * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  drawGalaxyDarkness(now);

  // partículas
  for (const p of particles) {
    const age = (now - p.born) / (p.life * 1000);
    ctx.globalAlpha = Math.max(0, 1 - age);
    ctx.fillStyle = p.color;
    if (p.star) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(now / 300 + p.x);
      ctx.fillRect(-p.r * 1.7, -p.r * 0.42, p.r * 3.4, p.r * 0.84);
      ctx.fillRect(-p.r * 0.42, -p.r * 1.7, p.r * 0.84, p.r * 3.4);
      ctx.restore();
    } else {
      ellipse(p.x, p.y, p.r, p.r); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // textos flutuantes
  ctx.textAlign = 'center';
  for (const f of floaters) {
    const age = (now - f.born) / 1900;
    ctx.globalAlpha = Math.max(0, 1 - age * age);
    const pop = age < 0.16 ? 0.6 + 2.5 * age * (2 - age * 6.25) * 0.64 : 1; // ease-out com leve overshoot
    ctx.font = '900 ' + Math.round(25 * Math.min(1.12, pop)) + 'px system-ui, sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(20,40,30,.85)';
    const y = f.y - (1 - Math.pow(1 - age, 2)) * 62; // sobe desacelerando
    ctx.strokeText(f.text, f.x, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, y);
  }
  ctx.globalAlpha = 1;

  drawForeground(now);
  drawAtmosphere(now, true);
}

function frame(now) {
  update(now);
  draw(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
