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
  banner: $('banner'), efeitos: $('efeitos-ativos'),
  caos: $('caos'), caosPct: $('caos-pct'), caosBarra: $('caos-preenchimento'), caosLegenda: $('caos-legenda'),
  inicio: $('inicio'), fim: $('fim'), fimTitulo: $('fim-titulo'), fimResumo: $('fim-resumo'), fimRanking: $('fim-ranking'),
  inicioStatus: $('inicio-status'), contaInput: $('conta-input'),
  painelTeste: $('painel-teste'), nomeTeste: $('nome-teste'), btnSom: $('btn-som'),
  cantoSecreto: $('canto-secreto')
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
    // Pescador bem pro lado direito da margem, virado pro rio (flip -1):
    // placar, caos, lista de presentes e efeitos ficam na esquerda e
    // não cobrem mais o indígena nem o cesto (que fica ao lado dele).
    L.fisherman = { x: 424, feetY: 512 * k, scale: 1.02 * clamp(k, 0.82, 1.05), flip: -1 };
    L.basket = L.basket || {}; L.basket.x = 306; L.basket.y = 488 * k;
    L.ocas = [[150, 462 * k, 0.92], [278, 470 * k, 0.62], [58, 468 * k, 0.54]];
    L.palms = [[518, 490 * k, 0.72, -1], [38, 478 * k, 0.72, 1]];
    L.ambientFish = 7;                   // peixes ambientes no rio
    L.capybaraY = 612 * k;
    L.dinoY = 500 * k;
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
    // Na paisagem os textos ocupam a esquerda (caos/efeitos) e a direita
    // (lista de presentes): o pescador fica na faixa livre logo depois
    // dos painéis da esquerda, com o cesto ao lado, sem letra por cima.
    L.fisherman = { x: clamp(W * 0.42, 340, 430), feetY: 306, scale: 0.86, flip: 1 };
    L.basket = L.basket || {}; L.basket.x = L.fisherman.x + 118; L.basket.y = 292;
    L.ocas = [[W * 0.60, 272, 0.72], [W * 0.78, 278, 0.54], [W * 0.93, 274, 0.62]];
    L.palms = [[W - 52, 288, 0.72, -1], [42, 284, 0.58, 1]];
    L.ambientFish = 11;                  // rio largo: mais peixe visível
    L.capybaraY = 372;
    L.dinoY = 292;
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
  hookedDifficulty: null, // dificuldade do fisgado, pelos pontos dele
  pullsNeeded: 1,
  pullsDone: 0,
  escapeAt: 0,
  tension: 0,            // tensão da linha 0..100; estoura se passar
  struggleAt: 0,         // próximo tranco do peixe fisgado
  castAt: 0,             // início da animação de arremesso
  react: null,           // reação do personagem {kind, until}
  biteCooldownUntil: 0,
  galaxyUntil: 0,
  scareUntil: 0,
  hurricaneUntil: 0,     // chapéu e bigode: FURACÃO leva os peixes por 20s
  bowUntil: 0,           // Super GG: arco e flecha por 20s (mirar e atirar)
  fastUntil: 0,          // Amo você: peixes mais rápidos por 10s
  basketShieldUntil: 0,  // Bengala Doce: cesto protegido por 7s (macaco/pássaros não roubam)
  lastShieldBlockAt: 0,  // anti-spam do aviso de bloqueio do escudo
  bowCooldownUntil: 0,   // intervalo entre flechadas
  bowShotAt: 0,          // última flechada (animação de soltar a corda)
  bowDrawAt: 0,          // início da puxada da próxima flecha
  bowReleasePull: 1,     // quanto a corda estava puxada ao atirar
  ufoUntil: 0,           // corgi (299): nave desce sobre o rio por 20s, abduz tudo e devolve só o pescador
  roundId: 0,            // identifica a rodada (pra nave não descontar cesto de rodada nova)
  murkyUntil: 0,         // coqueiro: água turva por 30s
  murkiness: 0,          // 0 água limpa .. 1 água bem turva (animado)
  waterDropUntil: 0,     // donut: nível da água cai pela metade
  waterLevel: 0,         // 0 normal .. 1 água pela metade (animado)
  chaos: 0,              // medidor do Caos do Rio 0..100
  chaosInvasionUntil: 0, // invasão em bando ativa até aqui
  chaosCount: 0,         // quantas invasões já vieram (não zera entre rodadas)
  chaosBeast: null,      // bicho da invasão atual (jacaré/onça/jiboia)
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

// Expressões do pescador: cada acontecimento muda o rosto/pose por uns
// segundos e depois volta ao normal (olhando pra isca).
//   surpresa (fisgou) · feliz/festa (ajuda/peixe no cesto) ·
//   frustrado/triste (escapou/fim ruim) · raiva (macaco/pássaros) ·
//   susto (presente que atrapalha) · panico (abdução) · aliviado.
function setFisherExpression(kind, durationMs) {
  game.react = { kind, until: performance.now() + (durationMs || 1800) };
}

let fishes = [];
let particles = [];
let floaters = [];   // textos flutuantes (+40)
let petals = [];
let flyingFish = []; // peixe voando pro cesto
let birds = [];      // pássaros das mãos fazendo coração
let miniDino = null; // mini dino que espanta os peixes
let capybara = null;
let donutAnim = null; // donut gigante caindo / boiando no rio
let monkeys = [];     // macacos da rosa, roubando peixes do cesto
let otter = null;     // lontra do Heart Me trazendo peixe raro
let hurricane = null; // furacão do chapéu e bigode atravessando o rio
let ufo = null;       // nave espacial do corgi sobre o rio (sem cutscene)
let fisherLook = { x: 0, y: 0 }; // olhar do pescador, suavizado, seguindo a isca
const corgiImg = new Image(); corgiImg.src = 'img/corgi.png'; // figura do presente
// Arte do Tahw: corgi pilotando a nave que desce sobre o rio.
// PNG recortada (img/corgi_nave.png): só a nave e o corgi, com o fundo
// espacial (Terra, galáxia, planetas, asteroides) removido — entra na
// cena com transparência, sem retângulo nem borda esfumada.
const corgiNaveImg = new Image();
corgiNaveImg.src = 'img/corgi_nave.png';
// Arte nova do personagem principal (menino de cocar azul/vermelho,
// colares de sementes, saia de palha e vara na mão), fundo recortado.
// A boia fixa da arte foi removida: a linha sai da ponta da vara dele
// até a isca do jogo.
const pescadorImg = new Image();
pescadorImg.src = 'img/pescador.png';
// Mesma arte SEM a vara e sem os antebraços (img/pescador_arco.png):
// no Super GG ele larga a vara e segura o arco, com os braços
// desenhados e animados por cima puxando a corda (drawBowArms).
const pescadorArcoImg = new Image();
pescadorArcoImg.src = 'img/pescador_arco.png';
let chaosAnimals = []; // bando da invasão do Caos do Rio
let arrows = [];     // flechas voando (presente do arco)
let ripples = [];

const FISH_TYPES = {
  lambari:  { name: 'Lambari',  points: 10,  size: 0.62, pulls: 3, body: '#b8d4d8', belly: '#eef6f2', fin: '#7fb3b0', stripe: '#5e8f96' },
  piau:     { name: 'Piau',     points: 20,  size: 0.85, pulls: 3, body: '#9db8a4', belly: '#e8eed2', fin: '#6d8f6a', stripe: '#49684e' },
  tucunare: { name: 'Tucunaré', points: 40,  size: 1.15, pulls: 4, body: '#7fae56', belly: '#e9e3a8', fin: '#c96a2e', stripe: '#33512e' },
  raro:     { name: 'Peixe Raro', points: 60, size: 1.0, pulls: 4, body: '#37b8a6', belly: '#c9f2e4', fin: '#f2c879', stripe: '#14665a' },
  dourado:  { name: 'Dourado',  points: 100, size: 1.05, pulls: 5, body: '#f2b63c', belly: '#ffe9a8', fin: '#d97c1e', stripe: '#b35c12' },
  lendario: { name: 'Peixe Lendário', points: 250, size: 1.32, pulls: 5, body: '#b678e8', belly: '#f3d9ff', fin: '#ffd98a', stripe: '#6b2ea6' },
  // Peixes raros de nome real que a lontra do Heart Me traz pro cesto:
  tambaqui:     { name: 'Tambaqui',     points: 120, size: 1.22, pulls: 5, body: '#6d7a52', belly: '#d8c690', fin: '#4c5638', stripe: '#39412a' },
  tucunare_acu: { name: 'Tucunaré-açu', points: 130, size: 1.28, pulls: 5, body: '#5f9e4e', belly: '#f0d98a', fin: '#d96a2e', stripe: '#223d22' },
  surubim:      { name: 'Surubim',      points: 140, size: 1.34, pulls: 5, body: '#8a8f7a', belly: '#eef0dc', fin: '#5d6250', stripe: '#3a3e30' },
  pirarara:     { name: 'Pirarara',     points: 150, size: 1.3,  pulls: 5, body: '#7a6a58', belly: '#e8dcc4', fin: '#c23b2a', stripe: '#4a3a2a' },
  jau:          { name: 'Jaú',          points: 160, size: 1.42, pulls: 5, body: '#6e6250', belly: '#d9cdb2', fin: '#4a4034', stripe: '#33291e' },
  pirarucu:     { name: 'Pirarucu',     points: 180, size: 1.5,  pulls: 5, body: '#8a5a48', belly: '#e0b490', fin: '#b03a2a', stripe: '#5d3428' }
};
// Raros que a lontra pode trazer (nome real + muitos pontos):
const OTTER_RARE_FISH = ['tambaqui', 'tucunare_acu', 'surubim', 'pirarara', 'jau', 'pirarucu'];

// Dificuldade de puxar escala pelos PONTOS do peixe (pedido do Tahw):
// peixe de menos pontos = umas 3 puxadas; peixe de mais pontos = umas 5
// puxadas RÁPIDAS (janela curta, tem que puxar no ritmo sem estourar a
// tensão). Lambari/piau 3, tucunaré/raro 4, dourado/raro da lontra/
// lendário 5.
function fishDifficulty(fish) {
  const points = fish.points || 0;
  const level = clamp((points - 10) / 240, 0, 1); // 0 lambari .. 1 lendário
  return {
    level,
    pulls: points >= 100 ? 5 : points >= 40 ? 4 : 3,
    tensionPerPull: 13 + level * 7 + fish.size * 2,
    tensionDecay: 42 - level * 10,              // por segundo (puxada rápida)
    struggleTension: 6 + level * 10,            // base do tranco (× tamanho)
    struggleEvery: 1 - level * 0.3,             // trancos mais frequentes
    escapeWindowMs: 3000 - level * 700,         // janela inicial menor
    pullWindowMs: 1800 - level * 500            // folga curta: puxa rápido!
  };
}

// Donut: com a água pela metade, os peixes só nadam na metade de baixo.
function waterDropPx() {
  return game.waterLevel * Math.max(0, (L.fishMaxY - L.fishMinY) / 2);
}
function effectiveFishMinY() { return L.fishMinY + waterDropPx(); }
function effectiveFishClampMinY() { return L.fishClampMinY + waterDropPx(); }
function effectiveLureMinY() { return L.lureBounds.y1 + waterDropPx(); }
function ambientTarget() {
  return performance.now() < game.waterDropUntil
    ? Math.ceil(L.ambientFish / 2) : L.ambientFish;
}
function spawnFish(type, opts) {
  opts = opts || {};
  const t = FISH_TYPES[type] || FISH_TYPES.lambari;
  const fromLeft = opts.fromLeft !== undefined ? opts.fromLeft : Math.random() < 0.5;
  const fish = {
    type, ...t,
    x: opts.x !== undefined ? opts.x : (fromLeft ? -50 : W + 50),
    y: opts.y !== undefined ? opts.y : rand(effectiveFishMinY(), L.fishMaxY),
    dir: fromLeft ? 1 : -1,
    speed: opts.speed || rand(36, 68) * (type === 'lambari' ? 1.3 : 1),
    phase: rand(0, Math.PI * 2),
    attracted: opts.attracted || 0, // segundos nadando rumo à isca
    golden: type === 'dourado' || type === 'lendario',
    expiresAt: opts.expiresAt || 0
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
  for (const list of [particles, floaters, petals, ripples, flyingFish, birds, chaosAnimals, arrows]) {
    for (const o of list) move(o);
  }
  if (miniDino) { miniDino.x *= sx; miniDino.y = L.dinoY; }
  if (capybara) { capybara.x *= sx; capybara.y = L.capybaraY; }
  if (donutAnim) { move(donutAnim); donutAnim.ty *= sy; }
  for (const m of monkeys) move(m);
  if (otter) move(otter);
  if (hurricane) hurricane.x *= sx;
  if (ufo) {
    for (const c of ufo.captured) { c.homeX *= sx; c.homeY *= sy; }
    for (const c of ufo.capturedBasket || []) { c.homeX *= sx; c.homeY *= sy; }
  }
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
    // rio largo pede mais peixe na água
    const ambient = fishes.filter((f) => !f.golden && f.type !== 'raro').length;
    {
      for (let i = ambient; i < ambientTarget(); i++) {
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
// Sons gerados por WebAudio, sem arquivo externo (não pesa no carregamento).
// O navegador só libera áudio depois de um toque/clique: ensureAudio()
// destrava no primeiro gesto e retoma se o contexto suspender. Tudo passa
// por um ganho mestre + compressor, pra vários sons juntos não estourarem.
let audioCtx = null;
let masterGain = null;
let noiseBuffer = null;
let soundOn = true;
try { soundOn = localStorage.getItem('pescaRioSom') !== 'nao'; } catch (e) {}
function ensureAudio() {
  if (!soundOn) return null;
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.9;
      const comp = audioCtx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 8;
      masterGain.connect(comp).connect(audioCtx.destination);
      // ruído branco reaproveitado: splash, chuva, vento, spray, rugido
      noiseBuffer = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  } catch (e) { return null; }
}
// Destrava o áudio no primeiro gesto (toque, clique, tecla) e retoma
// sempre que o navegador suspender o contexto (troca de aba, tela cheia).
for (const ev of ['pointerdown', 'touchstart', 'keydown', 'click']) {
  window.addEventListener(ev, () => ensureAudio(), { capture: true, passive: true });
}
function tone(freq, dur, type, gain, slideTo, delay) {
  const ctx = ensureAudio();
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.1, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(masterGain);
    o.start(t0); o.stop(t0 + dur + 0.05);
  } catch (e) { /* sem som, sem problema */ }
}
function beep(freq, dur, type, gain, slideTo) { tone(freq, dur, type, gain, slideTo, 0); }
function noiseHit(dur, filterFreq, gain, slideTo, delay, filterType) {
  const ctx = ensureAudio();
  if (!ctx || !noiseBuffer) return;
  try {
    const t0 = ctx.currentTime + (delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    src.playbackRate.value = 0.7 + Math.random() * 0.6;
    const f = ctx.createBiquadFilter();
    f.type = filterType || 'lowpass';
    f.frequency.setValueAtTime(filterFreq, t0);
    if (slideTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f).connect(g).connect(masterGain);
    src.start(t0, Math.random() * 0.5); src.stop(t0 + dur + 0.05);
  } catch (e) { /* sem som, sem problema */ }
}
function notes(list, type, gain, step, delay) {
  list.forEach((f, i) => tone(f, 0.22, type || 'triangle', gain || 0.11, null, (delay || 0) + i * (step || 0.11)));
}
// Loops ambientes (chuva do coqueiro, vento do furacão, zumbido da nave,
// tambor da invasão): nós criados uma vez, ganho sobe/desce suave.
const ambientLoops = {};
function ambientLoop(name, build) {
  if (ambientLoops[name]) return ambientLoops[name];
  const ctx = ensureAudio();
  if (!ctx) return null;
  try {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(masterGain);
    build(ctx, gain);
    ambientLoops[name] = gain;
    return gain;
  } catch (e) { return null; }
}
function noiseLoop(ctx, out, type, freq, q) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer; src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q || 0.6;
  src.connect(f).connect(out);
  src.start();
  return f;
}
let ambientKey = '';
function updateAmbient(now) {
  const rain = now < game.murkyUntil;
  const wind = now < game.hurricaneUntil;
  const ufoOn = !!ufo;
  const chaos = now < game.chaosInvasionUntil;
  const key = [rain, wind, ufoOn, chaos, soundOn].join('|');
  if (key === ambientKey) return;
  ambientKey = key;
  if (!soundOn) return;
  const set = (name, build, target) => {
    const g = ambientLoop(name, build);
    if (g && audioCtx) g.gain.setTargetAtTime(target, audioCtx.currentTime, 0.45);
  };
  set('chuva', (ctx, out) => noiseLoop(ctx, out, 'lowpass', 1100), rain ? 0.055 : 0);
  set('vento', (ctx, out) => {
    const f = noiseLoop(ctx, out, 'bandpass', 480, 1.4);
    const lfo = ctx.createOscillator(); const lg = ctx.createGain();
    lfo.frequency.value = 0.23; lg.gain.value = 260;
    lfo.connect(lg).connect(f.frequency); lfo.start();
  }, wind ? 0.11 : 0);
  set('nave', (ctx, out) => {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 392;
    const lfo = ctx.createOscillator(); const lg = ctx.createGain();
    lfo.frequency.value = 0.7; lg.gain.value = 130;
    lfo.connect(lg).connect(o.frequency);
    o.connect(out); o.start(); lfo.start();
  }, ufoOn ? 0.028 : 0);
  set('caos', (ctx, out) => {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 58;
    const lfo = ctx.createOscillator(); const lg = ctx.createGain();
    lfo.type = 'square'; lfo.frequency.value = 2.4; lg.gain.value = 0.5;
    const pulse = ctx.createGain(); pulse.gain.value = 0.5;
    lfo.connect(lg).connect(pulse.gain);
    o.connect(pulse).connect(out); o.start(); lfo.start();
  }, chaos ? 0.09 : 0);
}
const sfx = {
  click: () => tone(720, 0.07, 'square', 0.05, 980),
  start: () => { notes([523, 659, 784, 1047], 'triangle', 0.12, 0.09); noiseHit(0.35, 900, 0.05, 300, 0.1); },
  bite: () => { tone(880, 0.1, 'square', 0.07, 1400); tone(1400, 0.14, 'square', 0.07, null, 0.1); noiseHit(0.22, 1400, 0.07, 500); },
  pull: (done, needed) => {
    const base = 360 + done * 130;
    tone(base, 0.16, 'sawtooth', 0.045, base * 1.7);
    noiseHit(0.18, 1100, 0.05, 450);
    if (done >= needed - 1) tone(1180, 0.12, 'triangle', 0.08, 1560, 0.08);
  },
  creak: () => tone(190, 0.22, 'sawtooth', 0.035, 300),
  catch: (points) => {
    noiseHit(0.3, 1200, 0.09, 350);
    const p = points || 10;
    if (p >= 250) { notes([659, 784, 988, 1319, 1568, 2093], 'triangle', 0.13, 0.1); }
    else if (p >= 100) { notes([587, 880, 1175, 1568], 'triangle', 0.12, 0.09); }
    else if (p >= 40) { notes([523, 784, 1047], 'triangle', 0.11, 0.09); }
    else { notes([523, 784], 'triangle', 0.1, 0.1); }
  },
  escape: () => { tone(620, 0.32, 'sine', 0.08, 210); noiseHit(0.3, 900, 0.06, 300, 0.05); },
  splash: () => noiseHit(0.28, 1100, 0.08, 320),
  gift: () => notes([659, 988], 'triangle', 0.1, 0.12),
  queue: () => { tone(880, 0.09, 'sine', 0.06); tone(880, 0.09, 'sine', 0.05, null, 0.14); },
  follow: () => notes([784, 988, 1319], 'sine', 0.09, 0.09),
  bird: () => { tone(1700, 0.09, 'sine', 0.06, 2200); tone(2100, 0.11, 'sine', 0.055, 1600, 0.1); tone(1850, 0.09, 'sine', 0.05, 2300, 0.21); },
  dino: () => { tone(150, 0.65, 'sawtooth', 0.13, 62); noiseHit(0.6, 500, 0.1, 160); tone(98, 0.7, 'square', 0.07, 55, 0.08); },
  gator: (beastKey) => {
    const base = beastKey === 'onca' ? 240 : beastKey === 'jiboia' ? 320 : 110;
    tone(base, 0.7, 'sawtooth', 0.12, base * 0.5);
    tone(base * 0.82, 0.6, 'sawtooth', 0.1, base * 0.42, 0.24);
    noiseHit(0.8, 600, 0.08, 200);
  },
  chaosEnd: () => notes([392, 523, 659], 'triangle', 0.09, 0.12),
  donutFall: () => tone(1300, 0.8, 'sine', 0.06, 170),
  donutSplash: () => { noiseHit(0.55, 700, 0.16, 160); tone(180, 0.45, 'sine', 0.12, 55); tone(520, 0.2, 'triangle', 0.07, 240, 0.1); },
  galaxy: () => { notes([1568, 1319, 1047, 784, 523], 'sine', 0.09, 0.16); tone(262, 1.4, 'sine', 0.05, 196, 0.2); },
  bow: () => { noiseHit(0.16, 2600, 0.07, 900, 0, 'bandpass'); tone(1500, 0.18, 'sawtooth', 0.04, 420); },
  bowDraw: () => tone(320, 0.35, 'triangle', 0.08, 760),
  ufo: () => { tone(1240, 1.2, 'sine', 0.07, 240); tone(760, 1.0, 'triangle', 0.06, 1640, 0.45); tone(1640, 0.9, 'sine', 0.05, 520, 1.05); noiseHit(1.5, 900, 0.05, 2400, 0.15, 'bandpass'); },
  ufoBeam: () => { tone(196, 1.8, 'sine', 0.1, 392); tone(587, 1.5, 'triangle', 0.06, 1175, 0.15); noiseHit(1.4, 1800, 0.045, 700, 0, 'bandpass'); },
  ufoDepart: () => { tone(1568, 1.7, 'sine', 0.08, 220); noiseHit(1.5, 2400, 0.07, 500, 0, 'bandpass'); },
  ufoReturn: () => { tone(440, 1.1, 'sine', 0.07, 880); tone(880, 0.9, 'triangle', 0.055, 587, 0.55); },
  monkey: () => { tone(950, 0.08, 'square', 0.07, 1500); tone(1300, 0.08, 'square', 0.07, 850, 0.09); tone(1050, 0.11, 'square', 0.07, 1600, 0.18); },
  otter: () => { tone(660, 0.13, 'sine', 0.08, 990); tone(990, 0.16, 'sine', 0.08, 1320, 0.12); noiseHit(0.3, 1000, 0.05, 400, 0.05); },
  hurricane: () => { noiseHit(1.4, 420, 0.16, 1400, 0, 'bandpass'); tone(82, 1.1, 'sawtooth', 0.1, 210); tone(55, 0.8, 'sine', 0.12, 42, 0.25); },
  hurricaneEnd: () => { noiseHit(0.9, 1200, 0.07, 300, 0, 'bandpass'); notes([523, 659, 784], 'triangle', 0.08, 0.12); },
  thunder: () => { noiseHit(1.1, 320, 0.17, 90); tone(64, 0.9, 'sine', 0.12, 38, 0.05); },
  shield: () => { notes([1047, 1319, 1568], 'sine', 0.09, 0.08); tone(2093, 0.35, 'sine', 0.05, null, 0.24); },
  shieldBlock: () => { tone(1568, 0.14, 'sine', 0.08, 1175); noiseHit(0.12, 2400, 0.04, 1200, 0, 'highpass'); },
  coin: () => { tone(1319, 0.09, 'square', 0.06); tone(1760, 0.22, 'square', 0.06, null, 0.08); },
  perfume: () => { noiseHit(0.4, 5200, 0.06, 3000, 0, 'highpass'); notes([988, 1319, 1760], 'sine', 0.08, 0.1); },
  love: () => notes([784, 988, 1175, 988, 1319], 'sine', 0.09, 0.13),
  capybara: () => { noiseHit(0.45, 800, 0.1, 260); tone(300, 0.3, 'sine', 0.09, 520, 0.1); },
  tick: (last) => tone(last ? 1320 : 880, last ? 0.3 : 0.1, 'square', 0.07),
  endRound: (isRecord) => {
    // herói: fanfarra maior; vilão: sting menor logo depois
    notes([523, 659, 784, 1047], 'triangle', 0.13, 0.13);
    notes([440, 415, 392], 'sawtooth', 0.06, 0.16, 0.55);
    tone(262, 0.7, 'triangle', 0.1, null, 0.95);
    if (isRecord) notes([1047, 1319, 1568, 2093], 'triangle', 0.12, 0.1, 1.15);
  }
};
// Um som próprio pra cada presente, tocado quando o efeito dispara.
function giftSound(key) {
  if (key === 'rose') sfx.monkey();
  else if (key === 'gg') { sfx.coin(); sfx.splash(); }
  else if (key === 'candy_cane') sfx.shield();
  else if (key === 'love_you') sfx.love();
  else if (key === 'heart_me') sfx.otter();
  else if (key === 'heart_hands') sfx.bird();
  else if (key === 'mini_dino') sfx.dino();
  else if (key === 'perfume') sfx.perfume();
  else if (key === 'capybara') sfx.capybara();
  else if (key === 'donut') sfx.donutFall();
  else if (key === 'mustache') sfx.hurricane();
  else if (key === 'super_gg') sfx.bowDraw();
  else if (key === 'coconut_tree') sfx.thunder();
  else if (key === 'piranhas') sfx.ufo();
  else if (key === 'galaxy') sfx.galaxy();
  else sfx.gift();
}

// ------------------------------------------------------------------ banner
let bannerTimer = null;
function showBanner(title, sub, ms, img, opts) {
  els.banner.innerHTML = '';
  if (opts && opts.person) {
    // Foto de perfil de quem mandou, num CÍRCULO grande (pedido do
    // Tahw), com a figura do presente como selo no canto do círculo.
    // Sem foto (teste) ou foto que falhar: inicial do nome em círculo
    // colorido (avatarHTML cuida dos dois casos).
    const quem = document.createElement('div');
    quem.className = 'banner-quem';
    quem.innerHTML = avatarHTML(opts.person, 'banner-avatar');
    if (img) {
      const im = document.createElement('img');
      im.className = 'gift-img banner-gift-badge'; im.src = img; im.alt = ''; im.draggable = false;
      quem.appendChild(im);
    }
    els.banner.appendChild(quem);
  } else if (img) {
    const im = document.createElement('img');
    im.className = 'gift-img banner-img'; im.src = img; im.alt = ''; im.draggable = false;
    els.banner.appendChild(im);
  }
  els.banner.appendChild(document.createTextNode(title));
  if (sub) {
    const small = document.createElement('small');
    small.textContent = sub;
    els.banner.appendChild(small);
  }
  // Rosa/macaco: o banner desce pra longe do cesto pra NÃO tampar o
  // macaco descendo de cipó (correção pedida pelo Tahw).
  els.banner.classList.toggle('banner-longe-macaco', !!(opts && opts.awayFromMonkey));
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
  game.roundId += 1;
  roundRanking = new Map(); // herói/vilão é por rodada (presente que continua pontua ao disparar)
  game.score = 0;
  game.basket = 0;
  game.basketFish = [];
  game.timeLeft = ROUND_SECONDS;
  game.hooked = null;
  game.hookedDifficulty = null;
  game.tension = 0;
  // PRESENTE NÃO ACABA COM A RODADA (pedido do Tahw): efeitos ativos, fila
  // de presentes e o medidor do Caos do Rio NÃO zeram ao reiniciar — o
  // efeito segue contando o tempo que falta e a fila dispara normalmente
  // na rodada nova. Por isso aqui NÃO mexemos em activeEffects, giftQueue,
  // game.chaos/chaosInvasionUntil/chaosCount/chaosBeast nem nos prazos dos
  // efeitos (galaxyUntil, scareUntil, hurricaneUntil, bowUntil, fastUntil,
  // basketShieldUntil,
  // ufoUntil, murkyUntil, waterDropUntil, hurricaneUntil) e nas
  // criaturas em cena (birds, miniDino, capybara, donutAnim, monkeys,
  // otter, hurricane, ufo, chaosAnimals e arrows): tudo continua.
  els.inicio.classList.add('escondido');
  els.fim.classList.add('escondido');
  els.painelTeste.classList.add('fechado');
  game.castAt = performance.now();
  showBanner('Valendo! Encha o cesto!', padIndex !== null
    ? 'Analógico move a isca e o X azul puxa quando fisgar. Com calma: linha esticada arrebenta!'
    : 'Arraste o dedo pra mover a isca. Fisgou? Toque na tela pra puxar, com calma: linha esticada arrebenta!', 3000);
  setFisherExpression('feliz', 1800);
  sfx.start();
  updateHud();
}
function endRound() {
  game.playing = false;
  game.hooked = null;
  const isRecord = game.score > game.record.score;
  saveRecord();
  els.fimTitulo.textContent = isRecord ? 'Recorde novo, pescador!' : 'Fim da pescaria!';
  els.fimResumo.textContent =
    'Você pescou ' + game.basket + (game.basket === 1 ? ' peixe' : ' peixes') +
    ' e fez ' + game.score + ' pontos.' +
    (isRecord ? ' Melhor pescaria até agora!' : ' Recorde: ' + game.record.score + ' pontos.') +
    ((activeEffects.length || giftQueue.length || game.chaos > 0)
      ? ' Os presentes não acabaram: efeitos, fila e Caos do Rio continuam na próxima rodada!'
      : '');
  renderEndRanking();
  // fim de rodada: a cara acompanha o resultado
  setFisherExpression(isRecord || game.score >= 300 ? 'festa'
    : game.score > 0 ? 'feliz' : 'frustrado', 5000);
  sfx.endRound(isRecord); // fanfarra do herói + sting do vilão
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
  renderEffectsPanel();
  renderChaos();
}

// ------------------------------------------------------------------ pesca
function bite(fish) {
  const diff = fishDifficulty(fish); // mais pontos = mais puxadas rápidas
  game.hooked = fish;
  game.hookedDifficulty = diff;
  game.pullsNeeded = diff.pulls; // 3 puxadas (barato) a 5 rápidas (valioso)
  game.pullsDone = 0;
  game.tension = 18;
  game.struggleAt = performance.now() + rand(700, 1300) * diff.struggleEvery;
  // Janela menor quanto mais o peixe vale. Demorou, escapou.
  game.escapeAt = performance.now() + diff.escapeWindowMs;
  // Sem botão na tela (pedido do Tahw): fisgou, o sinal é no mundo —
  // peixe se debatendo, linha tremendo, exclamação no pescador, som da
  // fisgada e o medidor mostrando as puxadas. Puxa tocando na tela
  // (qualquer lugar do rio) ou com o X azul do controle.
  addFloater(game.lure.x, game.lure.y - 58, 'FISGOU! Toque na tela', '#ffe27a');
  setFisherExpression('surpresa', 1700); // fisgou! exclamação no pescador
  splash(game.lure.x, game.lure.y, 26);
  sfx.bite();
  if (navigator.vibrate) navigator.vibrate(60);
  padRumble(0.7, 0.4, 160); // controle vibra na fisgada
}
function pull() {
  if (!game.playing || !game.hooked) return;
  const fish = game.hooked;
  const diff = game.hookedDifficulty || fishDifficulty(fish);
  // Puxar com força demais estica a linha: se a tensão estourar, arrebenta.
  // O truque é puxar, esperar a tensão baixar um pouco e puxar de novo.
  // Peixe que vale mais pontos estica bem mais a linha a cada puxada.
  game.tension += diff.tensionPerPull;
  game.rodBend = 1;
  splash(game.lure.x, game.lure.y, 10);
  sfx.pull(game.pullsDone, game.pullsNeeded);
  if (game.tension >= 100) {
    addFloater(game.lure.x, game.lure.y - 52, 'A linha arrebentou!', '#ff9a7a');
    escapeFish(true);
    return;
  }
  game.pullsDone += 1;
  if (game.pullsDone < game.pullsNeeded) {
    addFloater(game.lure.x, game.lure.y - 58,
      (game.tension > 68 ? 'CALMA…' : 'Isso!') +
      ' ' + game.pullsDone + '/' + game.pullsNeeded,
      game.tension > 68 ? '#ffb59a' : '#eafff2');
    game.escapeAt = Math.max(game.escapeAt,
      performance.now() + diff.pullWindowMs);
    return;
  }
  catchFish(fish);
}
function catchFish(fish) {
  const now = performance.now();
  const points = fish.points;
  game.score += points;
  game.basket += 1;
  game.basketFish.push(points);
  game.lastCatchAt = now;
  flyingFish.push({ fish, x: fish.x, y: fish.y, t: 0 });
  fishes = fishes.filter((f) => f !== fish);
  game.hooked = null;
  game.hookedDifficulty = null;
  game.tension = 0;
  game.castAt = now + 350; // arremessa de novo depois de guardar o peixe
  setFisherExpression(fish.golden || points >= 100 ? 'festa' : 'feliz', 1900); // peixe no cesto: comemora
  game.biteCooldownUntil = now + 700;
  addFloater(game.lure.x, game.lure.y - 46,
    '+' + points + ' ' + fish.name,
    fish.golden ? '#ffd98a' : '#eafff2');
  sparkle(game.lure.x, game.lure.y - 10, fish.golden ? 30 : 14);
  sfx.catch(points); // splash + plim, mais agudo/festivo quanto mais pontos
  if (navigator.vibrate) navigator.vibrate([40, 40, 80]);
  padRumble(0.5, 0.8, 220); // e comemora na captura
  updateHud();
}
function escapeFish(snapped) {
  if (!game.hooked) return;
  if (!snapped) addFloater(game.lure.x, game.lure.y - 40, 'Escapou!', '#ffb59a');
  game.tension = 0;
  setFisherExpression('frustrado', 1900); // escapou…
  game.hooked.attracted = 0;
  game.hooked.speed *= 2.2;
  game.hooked = null;
  game.hookedDifficulty = null;
  game.biteCooldownUntil = performance.now() + 1200;
  sfx.escape();
}
// ------------------------------------------------------------------ arco e flecha
// Super GG (100 moedas): por 20s a vara vira arco e flecha. Tem que MIRAR
// e ATIRAR nos peixes — bem mais difícil que a isca.
//   Toque/mouse: arrasta pra mirar (mira vermelha), SOLTA pra atirar.
//   Controle Bluetooth: analógico/D-pad mira, X azul atira.
function bowActive() { return performance.now() < game.bowUntil; }
// Animação dos braços no arco: ele PUXA a corda (pull 0→1), segura
// mirando com tremidinha, SOLTA ao atirar (a mão acompanha a corda
// pra frente) e puxa de novo pra próxima flecha.
function bowPullState(now) {
  const sinceShot = now - game.bowShotAt;
  if (game.bowShotAt && sinceShot < 240) {
    return { pull: game.bowReleasePull * Math.pow(1 - sinceShot / 240, 1.6), phase: 'soltou' };
  }
  const t = clamp((now - game.bowDrawAt) / 560, 0, 1);
  return { pull: t * t * (3 - 2 * t), phase: t < 1 ? 'puxando' : 'mirando' };
}
function shootArrow() {
  const now = performance.now();
  if (!game.playing || !bowActive() || now < game.bowCooldownUntil) return;
  game.bowCooldownUntil = now + 850; // uma flechada por vez, sem metralhar
  game.bowReleasePull = Math.max(0.25, bowPullState(now).pull);
  game.bowShotAt = now;              // soltou a corda!
  game.bowDrawAt = now + 320;        // pausa curta e puxa a próxima
  setTimeout(() => { if (bowActive()) sfx.bowDraw(); }, 320);
  // a flecha sai da empunhadura do arco (cotovelo da frente + braço esticado)
  const elbow = {
    x: L.fisherman.x + 22 * L.fisherman.scale * (L.fisherman.flip || 1),
    y: L.fisherman.feetY - 137 * L.fisherman.scale
  };
  const dx = game.lure.x - elbow.x, dy = game.lure.y - elbow.y;
  const d = Math.hypot(dx, dy) || 1;
  const origin = {
    x: elbow.x + dx / d * 78 * L.fisherman.scale,
    y: elbow.y + dy / d * 78 * L.fisherman.scale
  };
  const speed = 980;
  arrows.push({
    x: origin.x, y: origin.y,
    vx: dx / d * speed, vy: dy / d * speed,
    tx: game.lure.x, ty: game.lure.y, born: now
  });
  setFisherExpression('surpresa', 500); // mira e atira!
  sfx.bow();
  padRumble(0.35, 0.2, 90);
}
function updateArrows(dt) {
  const now = performance.now();
  for (let i = arrows.length - 1; i >= 0; i--) {
    const a = arrows[i];
    const px = a.x, py = a.y;
    a.x += a.vx * dt; a.y += a.vy * dt;
    // acertou algum peixe no caminho? (distância do trecho percorrido)
    let hit = null;
    for (const fish of fishes) {
      const vx = a.x - px, vy = a.y - py;
      const len2 = vx * vx + vy * vy || 1;
      const t = clamp(((fish.x - px) * vx + (fish.y - py) * vy) / len2, 0, 1);
      const cx = px + vx * t, cy = py + vy * t;
      if (dist(cx, cy, fish.x, fish.y) < 34 * fish.size + 8) { hit = fish; break; }
    }
    if (hit) {
      arrows.splice(i, 1);
      // peixe flechado vai direto pro cesto, com os pontos dele
      const points = hit.points;
      game.score += points;
      game.basket += 1;
      game.basketFish.push(points);
      game.lastCatchAt = now;
      flyingFish.push({ fish: hit, x: hit.x, y: hit.y, t: 0 });
      fishes = fishes.filter((f) => f !== hit);
      addFloater(hit.x, hit.y - 48, '🏹 +' + points + ' ' + hit.name, hit.golden ? '#ffd98a' : '#eafff2');
      setFisherExpression(hit.golden || points >= 100 ? 'festa' : 'feliz', 1700);
      splash(hit.x, hit.y, 20);
      sparkle(hit.x, hit.y - 8, hit.golden ? 30 : 14);
      sfx.catch(points);
      if (navigator.vibrate) navigator.vibrate([40, 40, 80]);
      padRumble(0.5, 0.8, 200);
      updateHud();
      continue;
    }
    // chegou no alvo ou saiu do rio: splash de erro e some
    if (dist(a.x, a.y, a.tx, a.ty) < 26 || a.x < -40 || a.x > W + 40 || a.y > H + 40 || now - a.born > 1400) {
      splash(clamp(a.x, 20, W - 20), clamp(a.y, L.waterTop + 16, H - 30), 12);
      setFisherExpression('frustrado', 900); // flecha errou
      sfx.splash();
      arrows.splice(i, 1);
    }
  }
}
// ------------------------------------------------------------------ presentes
// Sistema oficial de presentes (definido pelo Tahw):
//   ✨ GG 1 ajuda · 🍬 Bengala Doce 1 ajuda (cesto protegido 7s) ·
//   🫶 Heart Me 1 ajuda (lontra traz peixe raro) ·
//   🧴 Perfume 20 ajuda (+5s) · 🦫 Capivara 30 ajuda
//   🌹 Rosa 1 (macaco rouba 2 peixes) · 💖 Amo você 1 ·
//   🫰 Mãos coração 5 · 🦖 Mini Dino 10 · 🍩 Donut 30 ·
//   🎩 Chapéu e Bigode 99 (FURACÃO) · 🏹 Super GG 100 (arco e flecha) ·
//   🌴 Coqueiro 199 (água turva) · 🐶 Corgi 299 (nave abduzindo) ·
//   🌌 Galáxia 1.000 atrapalham
// COMBO: 3 presentes do mesmo NÃO viram um só — cada presente do combo
// conta separado e as contagens se ENFILEIRAM: cada uma começa depois
// que a outra acabar (presente do mesmo tipo não roda junto consigo).
// LIMITE OBRIGATÓRIO: no máximo 3 efeitos ativos ao mesmo tempo. Se
// chegar outro presente com 3 ativos, ele aguarda na FILA (visível na
// tela) e dispara quando abrir vaga.
// CAOS DO RIO: TODO presente enche o medidor de 3% em 3% (CHAOS_PER_GIFT;
// combo multiplica até ×5, teto de +15% por disparo), pra não encher tão
// rápido. A 100% vem a invasão em bando por 10s e depois o contador zera.
const MAX_ACTIVE_EFFECTS = 3;
const CHAOS_INVASION_MS = 10000;
const CHAOS_PER_GIFT = 3; // todo presente = +3% de caos (cada um do combo conta)
const PERFUME_TIME_BONUS = 5; // perfume: +5 segundos no relógio da rodada
const GIFT_DEFS = {
  rose:            { label: 'uma ROSA', icon: '🌹', img: 'img/rose.png', coins: 1, side: 'atrapalha', rank: 10, durationMs: 6000,
                     effect: 'Macaco roubando peixes', sub: 'Um MACACO desceu e vai roubar 2 peixes do cesto! Toque nele pra espantar!' },
  gg:              { label: 'um GG', icon: '✨', img: 'img/gg.png', coins: 1, side: 'ajuda', rank: 10, durationMs: 3000,
                     effect: 'Peixe extra no cesto', sub: 'Um peixe extra caiu direto no cesto!' },
  candy_cane:      { label: 'uma BENGALA DOCE', icon: '🍬', coins: 1, side: 'ajuda', rank: 10, durationMs: 7000,
                     effect: 'Cesto protegido', sub: 'Escudo no cesto por 7s: macaco e pássaros não roubam nada!' },
  love_you:        { label: 'um AMO VOCÊ', icon: '💖', coins: 1, side: 'atrapalha', rank: 10, durationMs: 10000,
                     effect: 'Peixes mais rápidos', sub: 'Os peixes ficaram mais RÁPIDOS por 10s: difícil de pescar!' },
  heart_me:        { label: 'um HEART ME', icon: '🫶', img: 'img/heart_me.png', coins: 1, side: 'ajuda', rank: 50, durationMs: 7000,
                     effect: 'Lontra trazendo peixe raro', sub: 'Uma LONTRA apareceu trazendo um peixe raro pro cesto!' },
  heart_hands:     { label: 'MÃOS FAZENDO CORAÇÃO', icon: '🫰', coins: 5, side: 'atrapalha', rank: 25, durationMs: 4000,
                     effect: 'Pássaros comendo do cesto', sub: 'Pássaros invadiram e comem peixes do cesto por 4s!' },
  mini_dino:       { label: 'um MINI DINO', icon: '🦖', img: 'img/mini_dino.png', coins: 10, side: 'atrapalha', rank: 20, durationMs: 5000,
                     effect: 'Peixes assustados', sub: 'O mini dino apareceu e rugiu: TODOS os peixes fugiram de medo por 5s!' },
  perfume:         { label: 'um PERFUME', icon: '🧴', coins: 20, side: 'ajuda', rank: 20, durationMs: 3000,
                     effect: '+5s no relógio', sub: 'Perfume no ar: +5 segundos no relógio da rodada!' },
  capybara:        { label: 'uma CAPIVARA', icon: '🦫', img: 'img/capybara.png', coins: 30, side: 'ajuda', rank: 60, durationMs: 6000,
                     effect: 'Capivara trazendo lendário', sub: 'Ela pula no rio trazendo um PEIXE LENDÁRIO!' },
  donut:           { label: 'um DONUT', icon: '🍩', img: 'img/donut.png', coins: 30, side: 'atrapalha', rank: 30, durationMs: 10000,
                     effect: 'Água pela metade', sub: 'A água caiu pela metade: menos peixes por 10s!' },
  mustache:        { label: 'um CHAPÉU E BIGODE', icon: '🎩', img: 'img/mustache.png', coins: 99, side: 'atrapalha', rank: 50, durationMs: 20000,
                     effect: 'Furacão no rio', sub: 'EVENTO CLIMÁTICO: um FURACÃO passa pelo rio levando TODOS os peixes por 20s!' },
  super_gg:        { label: 'um SUPER GG', icon: '🏹', coins: 100, side: 'atrapalha', rank: 60, durationMs: 20000,
                     effect: 'Arco e flecha', sub: 'A vara virou ARCO E FLECHA por 20s: mire e atire nos peixes!' },
  coconut_tree:    { label: 'um COQUEIRO', icon: '🌴', img: 'img/coconut_tree.png', coins: 199, side: 'atrapalha', rank: 70, durationMs: 30000,
                     effect: 'Água turva, chuva e lama', sub: 'Chuva forte e lama: água TURVA por 30s, difícil enxergar os peixes!' },
  piranhas:        { label: 'um CORGI', icon: '🐶', img: 'img/corgi.png', coins: 299, side: 'atrapalha', rank: 90, durationMs: 20000,
                     effect: 'Nave do corgi abduzindo (20s)', sub: 'A NAVE do corgi desce sobre o rio, abduz TODOS os peixes e o pescador, vai embora levando tudo e depois volta só com o pescador, SEM os peixes do cesto! (-5s no relógio)' },
  galaxy:          { label: 'uma GALÁXIA', icon: '🌌', img: 'img/galaxy.png', coins: 1000, side: 'atrapalha', rank: 100, durationMs: GALAXY_NIGHT_MS,
                     effect: 'Noite escura', sub: 'Noite escura por 10s: só a isca brilha!' },
  other:           { label: 'um presente', icon: '🎁', coins: 1, side: 'ajuda', rank: 5, durationMs: 5000,
                     effect: 'Peixes chegando', sub: 'O rio agradece: peixes chegando!' }
};

// Figuras dos presentes do TikTok (PNG em public/img/); quem não tem figura
// continua com o emoji de reserva. Preload pra não piscar quando chegar.
for (const k in GIFT_DEFS) if (GIFT_DEFS[k].img) { const i = new Image(); i.src = GIFT_DEFS[k].img; }
function giftIconHTML(def) {
  return def.img
    ? '<img class="gift-img" src="' + def.img + '" alt="" draggable="false">'
    : '<span class="gift-emoji">' + def.icon + '</span>';
}

// ------------------------------------------------------------------ herói x vilão
// Ranking da rodada: quem mais AJUDOU (herói) e quem mais ATRAPALHOU
// (vilão), mostrado na tela de fim com nome + fotinha redonda do TikTok.
// Pontuação: cada presente vale um peso pelo efeito (def.rank: GG 10, bengala doce 10,
// perfume 20, heart me 50, capivara 60 × ajuda; rosa 10, amo você 10,
// mini dino 20, mãos coração 25, donut 30, chapéu 50, super GG 60,
// coqueiro 70, corgi/nave 90, galáxia 100 × atrapalha). Cada presente do
// combo conta separado, um de cada vez. Conta
// quando o efeito DISPARA na rodada — presente na fila que continua pra
// próxima rodada pontua na rodada em que entrar em cena. A fotinha vem do
// servidor (profilePictureUrl do evento); sem foto (teste), vai a inicial
// do nome num círculo colorido.
let roundRanking = new Map(); // id -> {name, avatar, help, harm, helpGifts, harmGifts}
function escHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function safeAvatar(url) {
  return (typeof url === 'string' && /^https:\/\//i.test(url) && url.length <= 600) ? url : null;
}
function avatarHTML(person, cls) {
  // Fotinha sempre num CÍRCULO (pedido do Tahw), no herói/vilão e no ranking.
  if (person.avatar) {
    return '<img class="avatar-redondo ' + cls + '" src="' + escHtml(person.avatar) +
      '" alt="" draggable="false" referrerpolicy="no-referrer" onerror="this.outerHTML=avatarFallbackHTML(\'' +
      escHtml(person.name).replace(/'/g, '') + '\',\'' + cls + '\')">';
  }
  return avatarFallbackHTML(person.name, cls);
}
function avatarFallbackHTML(name, cls) {
  const letter = (String(name || '?').trim().charAt(0) || '?').toUpperCase();
  let h = 0;
  for (const ch of String(name || '')) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return '<span class="avatar-redondo avatar-inicial ' + cls + '" style="background:hsl(' + h +
    ',62%,42%)" aria-hidden="true">' + escHtml(letter) + '</span>';
}
function rankGift(item) {
  const def = GIFT_DEFS[item.key];
  const id = (item.uniqueId || item.from || 'Alguém').toLowerCase();
  let p = roundRanking.get(id);
  if (!p) {
    p = { name: item.from || 'Alguém', avatar: null, help: 0, harm: 0, helpGifts: 0, harmGifts: 0 };
    roundRanking.set(id, p);
  }
  p.name = item.from || p.name;
  if (item.avatar) p.avatar = item.avatar;
  const pts = def.rank; // cada presente do combo pontua sozinho, em sequência
  if (def.side === 'ajuda') { p.help += pts; p.helpGifts += 1; }
  else { p.harm += pts; p.harmGifts += 1; }
}
function rankingSide(field) {
  return [...roundRanking.values()]
    .filter((p) => p[field] > 0)
    .sort((a, b) => b[field] - a[field] || a.name.localeCompare(b.name));
}
function renderEndRanking() {
  if (!els.fimRanking) return;
  const heroes = rankingSide('help');
  const villains = rankingSide('harm');
  if (!heroes.length && !villains.length) {
    els.fimRanking.innerHTML =
      '<p class="rank-vazio">Ninguém mandou presente nessa rodada.<br>Na próxima, quem vai ser o herói… e o vilão? 🎁</p>';
    return;
  }
  const card = (p, kind) => p
    ? '<div class="hv-card ' + kind + '">' +
        '<div class="hv-titulo">' + (kind === 'heroi' ? '🦸 HERÓI da rodada' : '😈 VILÃO da rodada') + '</div>' +
        avatarHTML(p, 'hv-avatar') +
        '<div class="hv-nome">' + escHtml(p.name) + '</div>' +
        '<div class="hv-pontos">' + (kind === 'heroi' ? p.help : p.harm) + ' pts · ' +
          (kind === 'heroi' ? p.helpGifts : p.harmGifts) + ' presente(s)</div></div>'
    : '<div class="hv-card ' + kind + ' hv-vazio"><div class="hv-titulo">' +
        (kind === 'heroi' ? '🦸 HERÓI da rodada' : '😈 VILÃO da rodada') +
        '</div><div class="hv-nome">ninguém… ainda</div></div>';
  const list = (people, field, giftsField, empty) =>
    '<ol class="rank-lista">' + (people.length
      ? people.slice(0, 5).map((p, i) =>
          '<li><span class="rank-pos">' + (i + 1) + 'º</span>' + avatarHTML(p, 'rank-avatar') +
          '<span class="rank-nome">' + escHtml(p.name) + '</span>' +
          '<span class="rank-pts">' + p[field] + ' pts</span></li>').join('')
      : '<li class="rank-ninguem">' + empty + '</li>') + '</ol>';
  els.fimRanking.innerHTML =
    '<div class="hv-duelo">' + card(heroes[0], 'heroi') +
      '<div class="hv-vs" aria-hidden="true">×</div>' + card(villains[0], 'vilao') + '</div>' +
    '<div class="rank-duplo">' +
      '<div class="rank-coluna ajuda"><h3>💚 Quem mais ajudou</h3>' +
        list(heroes, 'help', 'helpGifts', 'ninguém ajudou') + '</div>' +
      '<div class="rank-linha" aria-hidden="true"></div>' +
      '<div class="rank-coluna atrapalha"><h3>🔥 Quem mais atrapalhou</h3>' +
        list(villains, 'harm', 'harmGifts', 'ninguém atrapalhou') + '</div>' +
    '</div>';
}

let activeEffects = []; // {key, from, repeat, endsAt}
let giftQueue = [];     // presentes aguardando vaga (máx. 3 ativos)
const BASKET_POS = L.basket; // posição do cesto conforme a orientação

const MAX_COMBO_EXPAND = 100; // teto de segurança pra fila não explodir
function applyGift(ev) {
  const key = GIFT_DEFS[ev.giftKey] ? ev.giftKey : 'other';
  // CORREÇÃO DE COMBO (pedido do Tahw): 3 presentes do mesmo NÃO contam
  // como um só. O combo vira N presentes individuais enfileirados: cada
  // contagem começa depois que a outra acabar (mesmo tipo não roda junto
  // consigo), respeitando o limite de 3 efeitos ativos.
  const count = Math.min(MAX_COMBO_EXPAND, Math.max(1, ev.repeatCount || 1));
  const base = {
    key,
    from: ev.from || 'Alguém',
    avatar: safeAvatar(ev.avatar),
    uniqueId: typeof ev.uniqueId === 'string' ? ev.uniqueId.slice(0, 40) : null,
    repeat: 1
  };
  for (let i = 0; i < count; i++) giftQueue.push({ ...base });
  const started = processGiftQueue();
  if (started < count) {
    const def = GIFT_DEFS[key];
    const waiting = count - started;
    showBanner((def.img ? '' : def.icon + ' ') + base.from + ' mandou ' + def.label +
      (count > 1 ? ' ×' + count : '') + '!',
      !game.playing
        ? 'Guardado! Dispara na próxima rodada, um de cada vez (' + giftQueue.length + ' na fila).'
        : (waiting > 1
          ? waiting + ' aguardam na fila e disparam um depois do outro, quando o anterior acabar!'
          : 'Entrou na fila (' + giftQueue.length + 'º) e dispara quando abrir vaga!'),
      3200, def.img, { awayFromMonkey: key === 'rose',
        person: { name: base.from, avatar: base.avatar } });
    sfx.queue();
  }
  renderEffectsPanel();
}

// Dispara da fila o que couber: no máximo 3 efeitos ativos e nunca dois
// do MESMO presente ao mesmo tempo — cada contagem do combo começa só
// depois que a anterior acabar. Presente de outro tipo pode passar na
// frente de um que está esperando o seu gêmeo terminar.
function processGiftQueue() {
  if (!game.playing) return 0;
  let started = 0;
  let progressed = true;
  while (progressed && activeEffects.length < MAX_ACTIVE_EFFECTS) {
    progressed = false;
    for (let i = 0; i < giftQueue.length; i++) {
      if (activeEffects.some((e) => e.key === giftQueue[i].key)) continue;
      startGiftEffect(giftQueue.splice(i, 1)[0]);
      started += 1;
      progressed = true;
      break;
    }
  }
  return started;
}

function startGiftEffect(item) {
  const now = performance.now();
  const def = GIFT_DEFS[item.key];
  activeEffects.push({ ...item, endsAt: now + def.durationMs });
  rankGift(item); // herói/vilão: pontua na rodada em que o efeito dispara
  showBanner((def.img ? '' : def.icon + ' ') + item.from + ' mandou ' + def.label + '!',
    def.sub, undefined, def.img, { awayFromMonkey: item.key === 'rose',
      person: { name: item.from, avatar: item.avatar } });
  giftSound(item.key); // cada presente tem seu som próprio
  addChaos(CHAOS_PER_GIFT); // 3% por presente — cada um do combo enche o seu
  // cara do pescador: ajuda alegra, atrapalha assusta (os casos
  // especiais abaixo refinam: raiva, pânico, festa…)
  setFisherExpression(def.side === 'ajuda' ? 'feliz' : 'susto', 2000);

  if (item.key === 'rose') {
    // Rosa agora ATRAPALHA: um macaco desce pela margem e rouba 2 peixes
    // do cesto (desconta os pontos exatos). Tocar nele (ou B no controle)
    // espanta e recupera parte do roubo.
    for (let i = 0; i < 16; i++) {
      petals.push({ x: rand(20, W - 60), y: rand(-160, -10), vy: rand(38, 78), sway: rand(0, 6.28), r: rand(5, 9) });
    }
    summonMonkey(item.from);
  } else if (item.key === 'gg') {
    // GG: um peixe extra direto no cesto, com os pontos dele.
    // (Combo de GG: cada um entra em sequência, um peixe por vez.)
    const type = ['lambari', 'piau', 'piau', 'tucunare'][Math.floor(Math.random() * 4)];
    addFishToBasket(type, 'GG!');
  } else if (item.key === 'candy_cane') {
    // Bengala Doce: escudo no cesto por 7s — macaco (rosa) e pássaros
    // (mãos coração) batem no escudo e não roubam/comem nada.
    game.basketShieldUntil = Math.max(game.basketShieldUntil, now + def.durationMs);
    addFloater(BASKET_POS.x, BASKET_POS.y - 104, '🍬 CESTO PROTEGIDO! 7s', '#a8f0ff');
    sparkle(BASKET_POS.x, BASKET_POS.y - 40, 24, '#a8f0ff');
    setFisherExpression('feliz', 1800);
    if (navigator.vibrate) navigator.vibrate([40, 40, 80]);
  } else if (item.key === 'love_you') {
    // Amo você: peixes mais rápidos por 10s, difícil de pescar.
    game.fastUntil = Math.max(game.fastUntil, now + def.durationMs);
    for (let i = 0; i < 18; i++) {
      petals.push({ x: rand(20, W - 60), y: rand(-140, -10), vy: rand(46, 92), sway: rand(0, 6.28), r: rand(5, 9) });
    }
    sparkle(game.lure.x, game.lure.y, 22, '#ff9ec4');
    setFisherExpression('susto', 1800);
  } else if (item.key === 'heart_me') {
    summonOtter(item.from);
  } else if (item.key === 'heart_hands') {
    summonBirds(item.from);
  } else if (item.key === 'mini_dino') {
    summonMiniDino(item.from);
  } else if (item.key === 'perfume') {
    // Perfume: +5 segundos no relógio (combo enfileira: +5s de cada vez).
    const bonus = PERFUME_TIME_BONUS;
    game.timeLeft += bonus;
    addFloater(W / 2, L.waterTop + 54, '🧴 PERFUME! +' + bonus + 's', '#ffd9f2');
    sparkle(W / 2, L.waterTop + 42, 26, '#ff9ec4');
    sparkle(game.lure.x, game.lure.y - 18, 16, '#ffe3ae');
    setFisherExpression('feliz', 1800);
    if (navigator.vibrate) navigator.vibrate([40, 40, 80]);
  } else if (item.key === 'capybara') {
    if (!capybara) capybara = { x: -90, y: L.capybaraY, phase: 'swim', t: 0, delivered: false, from: item.from };
  } else if (item.key === 'donut') {
    summonDonut(item.from);
  } else if (item.key === 'mustache') {
    // Chapéu e Bigode: evento climático — FURACÃO treme a tela toda,
    // passa pelo rio e leva TODOS os peixes por 20 segundos.
    summonHurricane(item.from);
  } else if (item.key === 'coconut_tree') {
    // Coqueiro: água turva por 30s com CHUVA FORTE e lama — névoa e
    // manchas de lama sobre o rio, peixes esmaecidos, chuva caindo e
    // respingando; a isca é desenhada depois da névoa e continua visível.
    game.murkyUntil = Math.max(game.murkyUntil, now + def.durationMs);
    setFisherExpression('susto', 2400);
    splash(game.lure.x, game.lure.y, 24, '#a9824f'); // respingo de lama
    splash(W / 2, L.waterTop + 40, 18, '#c9d8e8');    // chuva batendo no rio
    if (navigator.vibrate) navigator.vibrate([60, 40, 90]);
  } else if (item.key === 'piranhas') {
    summonCorgiUfo(item.from);
  } else if (item.key === 'super_gg') {
    game.bowUntil = Math.max(game.bowUntil, now + def.durationMs);
    game.bowShotAt = 0;
    game.bowDrawAt = now + 120; // larga a vara, pega o arco e já puxa a corda
    if (game.hooked) { // solta o fisgado: agora é na flecha
      game.hooked.attracted = 0;
      game.hooked = null;
      game.tension = 0;
    }
    setFisherExpression('surpresa', 2200); // a vara virou arco!
    sparkle(L.fisherman.x + 60 * (L.fisherman.flip || 1), L.fisherman.feetY - 130, 24, '#ffd98a');
  } else if (item.key === 'galaxy') {
    game.galaxyUntil = Math.max(game.galaxyUntil, now + GALAXY_NIGHT_MS);
    sparkle(W / 2 - 40, H * 0.24, 28, '#cfc4ff');
    setFisherExpression('susto', 2400);
  } else {
    spawnSchool('lambari', 3, 7);
    sparkle(game.lure.x, game.lure.y, 20);
  }
  updateHud();
}

// Peixe que entra direto no cesto (GG e lendário da capivara), guardando
// o valor exato pra desconto futuro fechar a conta.
function addFishToBasket(type, floaterText) {
  const t = FISH_TYPES[type] || FISH_TYPES.lambari;
  game.score += t.points;
  game.basket += 1;
  game.basketFish.push(t.points);
  flyingFish.push({
    fish: { type, ...t, x: game.lure.x, y: game.lure.y, dir: 1, phase: 0, golden: type === 'lendario' },
    x: game.lure.x, y: game.lure.y, t: 0
  });
  addFloater(BASKET_POS.x, BASKET_POS.y - 92,
    '+' + t.points + ' ' + (floaterText || t.name), type === 'lendario' ? '#e9c6ff' : '#a8f0c0');
  sparkle(BASKET_POS.x, BASKET_POS.y - 30, type === 'lendario' ? 36 : 16,
    type === 'lendario' ? '#d9a7ff' : '#ffd98a');
  setFisherExpression(type === 'lendario' || t.points >= 100 ? 'festa' : 'feliz', 1900);
  updateHud();
}

// Expira efeitos, abre vaga e dispara o próximo da fila (um de cada vez
// por tipo: a próxima contagem do combo só começa quando a anterior acaba).
function updateGiftEffects(now) {
  let changed = false;
  for (let i = activeEffects.length - 1; i >= 0; i--) {
    if (now >= activeEffects[i].endsAt) { activeEffects.splice(i, 1); changed = true; }
  }
  // A fila só dispara com a rodada valendo: presente guardado no fim da
  // rodada entra em cena na próxima, sem se perder na tela de fim.
  if (processGiftQueue() > 0) changed = true;
  if (changed) renderEffectsPanel();
}

function renderEffectsPanel() {
  if (!els.efeitos) return;
  const now = performance.now();
  const lines = activeEffects.map((e) => {
    const def = GIFT_DEFS[e.key];
    const secs = Math.max(0, Math.ceil((e.endsAt - now) / 1000));
    return '<li>' + avatarHTML({ name: e.from, avatar: e.avatar }, 'efeito-avatar') + ' ' +
      giftIconHTML(def) + ' <b>' + def.effect + '</b> · ' + secs + 's</li>';
  });
  if (now < game.chaosInvasionUntil && game.chaosBeast) {
    lines.push('<li>' + game.chaosBeast.icon + ' <b>INVASÃO DE ' + game.chaosBeast.plural + '</b> · ' +
      Math.ceil((game.chaosInvasionUntil - now) / 1000) + 's</li>');
  }
  let html = '<div class="efeitos-titulo"><span>EFEITOS ATIVOS NA PESCARIA</span><span>' +
    activeEffects.length + '/' + MAX_ACTIVE_EFFECTS + ' efeitos ativos</span></div>';
  html += lines.length ? '<ul>' + lines.join('') + '</ul>'
    : '<ul><li>Nenhum efeito agora — manda um presente!</li></ul>';
  if (giftQueue.length > 0) {
    // Exibição agrupada (×N), mas por dentro cada presente é um item só,
    // disparando um depois do outro quando o anterior acabar.
    const grouped = [];
    for (const q of giftQueue) {
      // Agrupa por presente E por quem mandou, pra fotinha da fila ser
      // da pessoa certa (combo da mesma pessoa vira ×N num item só).
      const id = q.key + '|' + (q.uniqueId || q.from || '');
      const g = grouped.find((x) => x.id === id);
      if (g) g.n += 1;
      else grouped.push({ id, key: q.key, from: q.from, avatar: q.avatar, n: 1 });
    }
    html += '<div class="fila">⏳ Na fila: ' + grouped.map((g) =>
      avatarHTML({ name: g.from, avatar: g.avatar }, 'efeito-avatar') + ' ' +
      giftIconHTML(GIFT_DEFS[g.key]) + ' ' + GIFT_DEFS[g.key].effect +
      (g.n > 1 ? ' ×' + g.n : '')).join(' · ') + '</div>';
  }
  if (html !== renderEffectsPanel._html) {
    renderEffectsPanel._html = html;
    els.efeitos.innerHTML = html;
  }
}

// ------------------------------------------------------------------ escudo do cesto
// Bengala Doce (1): protege o cesto por 7 segundos. Enquanto o escudo
// estiver ativo, macaco (rosa) e pássaros (mãos coração) NÃO roubam nem
// comem peixes do cesto — batem na bolha e vão embora de mãos vazias.
function basketProtected(now) {
  return (now == null ? performance.now() : now) < game.basketShieldUntil;
}
function shieldBlockFloater(text) {
  sfx.shieldBlock();
  const now = performance.now();
  if (now - game.lastShieldBlockAt < 1200) return; // um aviso por vez
  game.lastShieldBlockAt = now;
  addFloater(BASKET_POS.x, BASKET_POS.y - 104, text, '#a8f0ff');
  sparkle(BASKET_POS.x, BASKET_POS.y - 48, 14, '#a8f0ff');
  setFisherExpression('aliviado', 1600); // escudo segurou o roubo
}

// ------------------------------------------------------------------ macaco
// Rosa (1) agora atrapalha: o macaco desce de cipó até o cesto e rouba
// 2 peixes, descontando exatamente os pontos deles. Tocar nele (ou
// apertar B/Círculo no controle) espanta: antes do roubo, ele foge sem
// levar nada; depois do roubo, ele solta 1 peixe de volta (parte do
// roubo) e foge com o outro.
function summonMonkey(from) {
  monkeys.push({
    x: clamp(BASKET_POS.x + rand(-70, 70), 60, W - 60), y: -70,
    phase: 'descend', t: 0, stolen: [], scared: false, from: from || ''
  });
  setFisherExpression('raiva', 2600); // macaco vindo roubar o cesto!
  if (navigator.vibrate) navigator.vibrate([50, 40, 90]);
}
function scareMonkey(m) {
  if (!m || m.scared) return false; // dá pra espantar até fugindo com o roubo
  m.scared = true;
  m.phase = 'leave';
  m.t = 0;
  if (m.stolen.length > 0) {
    // Recupera parte do roubo: 1 peixe volta pro cesto com os pontos dele.
    const back = m.stolen.pop();
    game.basket += 1;
    game.basketFish.push(back);
    game.score += back;
    addFloater(BASKET_POS.x, BASKET_POS.y - 104,
      '🐵 Espantou! Recuperou 1 peixe (+' + back + ' pts)', '#a8f0c0');
    sparkle(BASKET_POS.x, BASKET_POS.y - 44, 16, '#a8f0c0');
    setFisherExpression('festa', 1800); // recuperou o peixe!
  } else {
    addFloater(m.x, Math.max(70, m.y - 44), '🐵 Macaco espantado!', '#a8f0c0');
    setFisherExpression('feliz', 1500);
  }
  sfx.monkey();
  if (navigator.vibrate) navigator.vibrate(60);
  padRumble(0.5, 0.4, 140);
  updateHud();
  return true;
}
function updateMonkeys(dt) {
  for (const m of monkeys) {
    m.t += dt;
    if (m.phase === 'descend') {
      const tx = BASKET_POS.x, ty = BASKET_POS.y - 58;
      m.x += (tx - m.x) * Math.min(1, dt * 3.4);
      m.y += (ty - m.y) * Math.min(1, dt * 3.4) + Math.sin(performance.now() / 160 + m.x) * 0.8;
      if (Math.abs(m.y - ty) < 14 && Math.abs(m.x - tx) < 18) {
        m.phase = 'grab'; m.t = 0;
        if (game.playing && basketProtected()) {
          shieldBlockFloater('🍬 Escudo! O macaco não roubou nada!');
          sfx.monkey();
        } else if (game.playing && game.basket > 0) {
          const take = Math.min(2, game.basket);
          m.stolen = game.basketFish.splice(-take);
          const stolenPoints = m.stolen.reduce((sum, v) => sum + v, 0);
          game.basket -= take;
          game.score -= stolenPoints;
          addFloater(BASKET_POS.x, BASKET_POS.y - 104,
            '🐵 O macaco roubou ' + take + (take === 1 ? ' peixe' : ' peixes') +
            ' (-' + stolenPoints + ' pts)!', '#ffb59a');
          sparkle(BASKET_POS.x, BASKET_POS.y - 40, 12, '#ffd98a');
          setFisherExpression('raiva', 2800); // roubou os peixes!
          sfx.monkey();
          updateHud();
        } else {
          addFloater(BASKET_POS.x, BASKET_POS.y - 104, '🐵 Cesto vazio… o macaco ficou sem nada!', '#ffe3ae');
        }
      }
    } else if (m.phase === 'grab') {
      m.y = BASKET_POS.y - 58 + Math.abs(Math.sin(performance.now() / 140)) * -6;
      if (m.t > 0.8) { m.phase = 'leave'; m.t = 0; }
    } else { // leave: sobe pelo cipó e some (com o que sobrou do roubo)
      m.y -= dt * 240;
      m.x += Math.sin(performance.now() / 200 + m.y) * 30 * dt;
    }
  }
  for (let i = monkeys.length - 1; i >= 0; i--) {
    if (monkeys[i].phase === 'leave' && monkeys[i].y < -90) monkeys.splice(i, 1);
  }
}

// ------------------------------------------------------------------ lontra
// Heart Me: uma LONTRA aparece nadando e traz um peixe raro de NOME REAL
// (pirarucu, jaú, pirarara, surubim, tucunaré-açu, tambaqui) direto pro
// cesto, valendo muitos pontos — o nome aparece na tela.
function summonOtter(from) {
  const type = OTTER_RARE_FISH[Math.floor(Math.random() * OTTER_RARE_FISH.length)];
  otter = { x: -90, y: clamp(L.fishMinY + 70, L.fishClampMinY + 30, L.fishMaxY - 30),
    phase: 'swim', t: 0, delivered: false, fishType: type, from: from || '' };
  setFisherExpression('feliz', 2200);
  if (navigator.vibrate) navigator.vibrate([50, 40, 90]);
}
function updateOtter(dt) {
  if (!otter) return;
  const o = otter;
  o.t += dt;
  o.x += 118 * dt;
  o.y += Math.sin(o.t * 3.2) * 16 * dt;
  if (Math.random() < dt * 7) splash(o.x - 40, o.y + 14, 4);
  if (!o.delivered && o.x > W * 0.42) {
    o.delivered = true;
    const t = FISH_TYPES[o.fishType];
    addFishToBasket(o.fishType, t.name.toUpperCase() + '!');
    showBanner('🦦 A lontra trouxe um ' + t.name.toUpperCase() + '!',
      'Peixe raro de verdade: +' + t.points + ' pontos direto no cesto!', 3600, 'img/heart_me.png');
    setFisherExpression('festa', 2400);
    sfx.catch(t.points);
  }
  if (o.x > W + 120) otter = null;
}

// ------------------------------------------------------------------ furacão
// Chapéu e Bigode (99): evento climático — o FURACÃO treme a tela toda,
// passa pelo rio e leva TODOS os peixes por 20 segundos. Depois ele vai
// embora e os peixes voltam aos poucos.
function hurricaneActive() { return performance.now() < game.hurricaneUntil; }
function summonHurricane(from) {
  const now = performance.now();
  game.hurricaneUntil = Math.max(game.hurricaneUntil, now + 20000);
  hurricane = { x: -80, dir: 1, t: 0, from: from || '' };
  if (game.hooked) { // o furacão arranca até o fisgado da linha
    game.hooked = null;
    game.hookedDifficulty = null;
    game.tension = 0;
  }
  for (const fish of fishes) splash(fish.x, fish.y, 10, '#e8fbff');
  fishes = []; // levou TODOS os peixes do rio
  game.biteCooldownUntil = now + 20000;
  addFloater(W / 2, L.waterTop + 60, '🌪️ O FURACÃO LEVOU OS PEIXES!', '#cfe8ff');
  setFisherExpression('panico', 3200); // furacão!
  if (navigator.vibrate) navigator.vibrate([90, 60, 140, 60, 140]);
  padRumble(1, 0.8, 500);
}
function updateHurricane(dt) {
  const now = performance.now();
  if (hurricane && !hurricaneActive()) {
    // Passou: os peixes voltam pro rio.
    hurricane = null;
    game.biteCooldownUntil = Math.min(game.biteCooldownUntil, now + 400);
    spawnSchool('lambari', 4, 5);
    spawnSchool('piau', 2, 5);
    showBanner('🌪️ O furacão passou!', 'Os peixes voltaram pro rio. Bora pescar!', 3000);
    setFisherExpression('aliviado', 2000);
    sfx.hurricaneEnd();
    renderEffectsPanel();
    return;
  }
  if (!hurricane) return;
  hurricane.t += dt;
  hurricane.x += hurricane.dir * 150 * dt; // atravessa o rio de um lado pro outro
  if (hurricane.x > W + 60) hurricane.dir = -1;
  if (hurricane.x < -60) hurricane.dir = 1;
  // vento arrancando respingos e folhas do rio
  if (Math.random() < dt * 22) {
    splash(clamp(hurricane.x + rand(-90, 90), 16, W - 16),
      rand(L.waterTop + 24, L.fishMaxY), 5, '#e8fbff');
  }
  if (Math.random() < dt * 10) {
    petals.push({ x: hurricane.x + rand(-60, 60), y: rand(L.waterTop, L.fishMaxY),
      vy: rand(-160, -70), sway: rand(0, 6.28), r: rand(4, 8) });
  }
  // nenhum peixe fica no rio enquanto o furacão dura
  if (fishes.length) { game.hooked = null; fishes = []; }
}

// ------------------------------------------------------------------ nave do corgi
// Corgi (299 moedas): SEM cutscene — como era antes. A nave só DESCE
// sobre o rio, acende o feixe e ABDUZ os peixes do rio, os do cesto e
// o pescador, VAI EMBORA levando tudo e depois VOLTA só com o pescador
// (cesto vazio, pontos descontados). Duração total: 20 SEGUNDOS.
//   0–2,5s     a nave desce e paira acima do rio;
//   2,5–7,5s   feixe ligado: peixes, cesto e pescador sobem;
//   7,5–11s    a nave vai embora levando todos;
//   11–14s     rio sem pescador (a nave sumiu com todo mundo);
//   14–16,5s   a nave volta e paira de novo sobre o rio;
//   16,5–20s   devolve só o pescador e sobe embora.
// Mantém o -5s no contador da rodada. (Substitui as piranhas de antes.)
const UFO_TIME_PENALTY = 5;
const UFO_SECONDS = 20;
// Tempos de cada fase dos 20s (segundos desde o presente).
const UFO_T = {
  descendEnd: 2.5, beamStart: 2.5, abductEnd: 7.5,
  departEnd: 11, returnStart: 14, returnEnd: 16.5,
  fisherReturnStart: 16.5, fisherLand: 19.3
};
function ufoActive() { return !!ufo; }
function smooth01(v) {
  v = clamp(v, 0, 1);
  return v * v * (3 - 2 * v);
}
function lerp(a, b, k) { return a + (b - a) * k; }
function ufoHoverPos() {
  return {
    x: W * (L.land ? 0.55 : 0.54),
    y: L.land ? 158 : clamp(L.waterTop * 0.34, 122, 192)
  };
}
// Posição/tamanho da nave em cada fase: desce, paira, foge, volta.
function ufoShipState() {
  const t = ufo ? ufo.t : 0;
  const hover = ufoHoverPos();
  const hoverScale = L.land ? 1.02 : 0.94;
  if (t < UFO_T.descendEnd) { // desce sobre o rio
    const k = smooth01(t / UFO_T.descendEnd);
    return {
      x: hover.x,
      y: lerp(-150, hover.y, k),
      scale: lerp(0.72, hoverScale, k),
      alpha: smooth01(t / 0.6),
      beam: 0, phase: 'desce'
    };
  }
  if (t < UFO_T.abductEnd) { // feixe ligado, abduzindo tudo
    return {
      x: hover.x + Math.sin(t * 1.1) * 12,
      y: hover.y + Math.sin(t * 2.2) * 5,
      scale: hoverScale, alpha: 1,
      beam: smooth01((t - UFO_T.beamStart) / 0.7) * (1 - smooth01((t - 7.1) / 0.5)),
      phase: 'abduz'
    };
  }
  if (t < UFO_T.departEnd) { // vai embora levando todos
    const k = smooth01((t - UFO_T.abductEnd) / 3.5);
    return {
      x: lerp(hover.x, W + 300, k),
      y: lerp(hover.y, -180, k * k),
      scale: lerp(hoverScale, 0.34, k),
      alpha: 1 - smooth01((t - 10.1) / 0.9),
      beam: 0, phase: 'foge'
    };
  }
  if (t < UFO_T.returnStart) { // sumiu com todo mundo: rio sem pescador
    return { x: hover.x, y: -180, scale: 0.5, alpha: 0, beam: 0, phase: 'sumiu' };
  }
  if (t < UFO_T.returnEnd) { // volta pra devolver o pescador
    const k = smooth01((t - UFO_T.returnStart) / 2.5);
    return {
      x: lerp(W * 0.74, hover.x, k),
      y: lerp(-140, hover.y, k),
      scale: lerp(0.62, hoverScale, k),
      alpha: smooth01((t - UFO_T.returnStart) / 0.5),
      beam: smooth01((t - UFO_T.fisherReturnStart) / 0.7),
      phase: 'devolve'
    };
  }
  // desfecho: solta o pescador e sobe embora
  const k = smooth01((t - UFO_T.returnEnd) / 3.5);
  return {
    x: lerp(hover.x, hover.x + 140, k),
    y: lerp(hover.y, -190, k),
    scale: lerp(hoverScale, 0.5, k),
    alpha: 1 - smooth01((t - 19.4) / 0.6),
    beam: 1 - smooth01((t - UFO_T.fisherLand) / 0.7),
    phase: 'some'
  };
}
function ufoShipPos() { const s = ufoShipState(); return { x: s.x, y: s.y }; }
// 0 = no rio/cesto, 1 = dentro da nave (com atraso por criatura).
// Depois da fuga continua 1: os peixes NÃO voltam.
function abductionLift(delay) {
  if (!ufo) return 0;
  return smooth01((ufo.t - 2.9 - (delay || 0) * 1.6) / 3.6);
}
// Pose do pescador: sobe no feixe, vai embora com a nave e é
// devolvido sozinho pra margem no fim.
function ufoFisherPose() {
  if (!ufo) return null;
  const t = ufo.t;
  const ship = ufoShipState();
  const home = { x: L.fisherman.x, feetY: L.fisherman.feetY };
  if (t < 3.4) return { lift: 0, x: home.x, feetY: home.feetY, alpha: 1, scaleMul: 1, spin: 0 };
  if (t < UFO_T.abductEnd) {
    const lift = smooth01((t - 3.4) / 3.6);
    return {
      lift,
      x: lerp(home.x, ship.x, lift),
      feetY: lerp(home.feetY, ship.y + 158 * ship.scale, lift),
      alpha: 1, scaleMul: 1 - lift * 0.2, spin: lift
    };
  }
  if (t < UFO_T.returnStart) { // levado embora junto com a nave
    return {
      lift: 1, x: ship.x, feetY: ship.y + 158 * ship.scale,
      alpha: ship.alpha, scaleMul: clamp(ship.scale, 0.34, 1) * 0.8, spin: 1
    };
  }
  if (t < UFO_T.fisherLand) { // descendo de volta, sozinho, no feixe
    const k = smooth01((t - UFO_T.fisherReturnStart) / 2.8);
    return {
      lift: 1 - k,
      x: lerp(ship.x, home.x, k),
      feetY: lerp(ship.y + 158 * ship.scale, home.feetY, k),
      alpha: 1, scaleMul: lerp(0.8, 1, k), spin: 1 - k
    };
  }
  return { lift: 0, x: home.x, feetY: home.feetY, alpha: 1, scaleMul: 1, spin: 0 };
}
function fisherAbducted() {
  const pose = ufoFisherPose();
  return !!pose && pose.lift > 0.04;
}
// Peixe visual pros peixes do cesto subirem no feixe também.
function basketFishVisual(points, i) {
  const type = points >= 250 ? 'lendario' : points >= 100 ? 'dourado'
    : points >= 60 ? 'raro' : points >= 40 ? 'tucunare' : points >= 20 ? 'piau' : 'lambari';
  const base = FISH_TYPES[type];
  return { type, ...base, points, x: BASKET_POS.x, y: BASKET_POS.y - 38,
    dir: i % 2 ? 1 : -1, phase: i * 1.3, golden: type === 'lendario' };
}
function summonCorgiUfo(from) {
  const now = performance.now();
  game.ufoUntil = Math.max(game.ufoUntil, now + UFO_SECONDS * 1000);
  // abduz TODOS os peixes do rio (inclusive o fisgado), os do cesto e o pescador
  ufo = {
    t: 0, from: from || '', roundId: game.roundId,
    captured: fishes.map((fish, i) => ({
      fish, homeX: fish.x, homeY: fish.y, delay: (i % 7) * 0.13
    })),
    capturedBasket: game.basketFish.map((points, i) => ({
      fish: basketFishVisual(points, i), points,
      homeX: BASKET_POS.x + ((i % 5) - 2) * 13,
      homeY: BASKET_POS.y - 38 - Math.floor(i / 5) * 8,
      delay: 0.15 + (i % 7) * 0.11
    })),
    basketSettled: false, basketPointsLost: 0, basketCountLost: 0,
    beamSound: false, departSound: false, returnSound: false, landSound: false
  };
  fishes = [];
  if (game.hooked) {
    game.hooked = null;
    game.hookedDifficulty = null;
    game.tension = 0;
  }
  game.biteCooldownUntil = now + 20400;
  game.timeLeft = Math.max(0, game.timeLeft - UFO_TIME_PENALTY); // -5s do contador
  addFloater(W / 2, L.waterTop + 58, '🛸 ABDUÇÃO! -' + UFO_TIME_PENALTY + 's', '#b8ffd9');
  setFisherExpression('panico', UFO_SECONDS * 1000); // pânico a abdução toda
  if (navigator.vibrate) navigator.vibrate([70, 60, 120, 60, 180]);
  padRumble(0.9, 0.7, 500);
  updateHud();
}
// Quando o feixe fecha, os peixes do cesto foram levados de verdade:
// cesto esvazia e os pontos exatos deles são descontados. Peixe que
// entrou no cesto DEPOIS do presente (outro presente) não é levado.
function settleCorgiBasket() {
  if (!ufo || ufo.basketSettled) return;
  ufo.basketSettled = true;
  if (ufo.roundId !== game.roundId) return; // rodada nova: não desconta dela
  const take = Math.min(ufo.capturedBasket.length, game.basket, game.basketFish.length);
  if (take <= 0) return;
  const removed = game.basketFish.splice(0, take);
  const points = removed.reduce((sum, p) => sum + p, 0);
  game.basket -= take;
  game.score -= points;
  ufo.basketCountLost = take;
  ufo.basketPointsLost = points;
  addFloater(BASKET_POS.x, BASKET_POS.y - 104,
    '🛸 Cesto levado! -' + points + ' pts', '#ffb3c2');
  updateHud();
}
function updateCorgiUfo(dt) {
  if (!ufo) return;
  ufo.t += dt;
  const t = ufo.t;
  // peixe que aparecer no meio da abdução (outro presente) também é levado
  if (t < UFO_T.returnStart && fishes.length) {
    for (const fish of fishes) {
      ufo.captured.push({ fish, homeX: fish.x, homeY: fish.y, delay: 0 });
    }
    fishes = [];
    game.hooked = null;
  }
  if (t >= UFO_T.beamStart && !ufo.beamSound) { ufo.beamSound = true; sfx.ufoBeam(); padRumble(0.7, 0.9, 700); }
  if (t >= 7.1) settleCorgiBasket(); // feixe fechou: cesto levado
  if (t >= UFO_T.abductEnd && !ufo.departSound) { ufo.departSound = true; sfx.ufoDepart(); }
  if (t >= UFO_T.returnStart && !ufo.returnSound) { ufo.returnSound = true; sfx.ufoReturn(); }
  if (t >= UFO_T.fisherLand && !ufo.landSound) {
    ufo.landSound = true;
    sfx.splash();
    splash(L.fisherman.x, L.fisherman.feetY + 4, 16, '#c9f2ff');
    if (navigator.vibrate) navigator.vibrate(60);
  }
  if (t >= UFO_T.beamStart && t < UFO_T.abductEnd && Math.random() < dt * 18) { // brilhos subindo no feixe
    const ship = ufoShipState();
    sparkle(ship.x + rand(-100, 100), rand(L.waterTop, L.fishMaxY), 3, '#9dffd0');
  }
  if (t >= UFO_SECONDS) {
    // a nave devolve SÓ o pescador: peixes do rio e do cesto foram levados
    const from = ufo.from;
    const lost = ufo.basketPointsLost;
    const lostCount = ufo.basketCountLost;
    ufo = null;
    game.biteCooldownUntil = performance.now() + 500;
    showBanner('🛸 A nave devolveu só o pescador!',
      (from ? 'O corgi de ' + from + ' ' : 'O corgi ') +
      'levou os peixes do rio e do cesto' +
      (lostCount ? ' (' + lostCount + (lostCount === 1 ? ' peixe' : ' peixes') +
        ', -' + lost + ' pts)' : '') +
      '… cesto vazio!',
      3800, 'img/corgi.png');
    setFisherExpression('aliviado', 2200); // voltou pra margem!
    sfx.ufoReturn();
    renderEffectsPanel();
    updateHud();
  }
}

// ------------------------------------------------------------------ caos do rio
// Cada invasão na mesma rodada traz um bando diferente, nesta ordem:
// 1ª jacarés 🐊, 2ª onças pintadas 🐆, 3ª jiboias 🐍 — depois alterna
// de novo na mesma sequência. Todos em bando, 10s, peixes fogem.
const CHAOS_BEASTS = [
  { key: 'jacare', icon: '🐊', plural: 'JACARÉS', name: 'jacarés' },
  { key: 'onca',   icon: '🐆', plural: 'ONÇAS PINTADAS', name: 'onças pintadas' },
  { key: 'jiboia', icon: '🐍', plural: 'JIBOIAS', name: 'jiboias' }
];
function nextChaosBeast() { return CHAOS_BEASTS[game.chaosCount % CHAOS_BEASTS.length]; }
function addChaos(amount) {
  const now = performance.now();
  if (now < game.chaosInvasionUntil) return; // durante a invasão não acumula
  game.chaos = clamp(game.chaos + amount, 0, 100);
  if (game.chaos >= 100) startChaosInvasion();
  renderChaos();
}
function startChaosInvasion() {
  const now = performance.now();
  game.chaos = 100;
  game.chaosInvasionUntil = now + CHAOS_INVASION_MS;
  game.scareUntil = Math.max(game.scareUntil, game.chaosInvasionUntil);
  game.chaosBeast = nextChaosBeast();
  game.chaosCount += 1;
  chaosAnimals = [];
  const count = L.land ? 7 : 5;
  for (let i = 0; i < count; i++) {
    const fromLeft = i % 2 === 0;
    chaosAnimals.push({
      x: fromLeft ? -90 - i * 46 : W + 90 + i * 46,
      y: rand(effectiveFishMinY() + 24, L.fishMaxY - 16),
      dir: fromLeft ? 1 : -1,
      speed: rand(52, 92),
      phase: rand(0, Math.PI * 2),
      size: rand(0.85, 1.25)
    });
  }
  for (const fish of fishes) {
    if (game.hooked !== fish) {
      fish.attracted = 0;
      fish.fleeUntil = game.chaosInvasionUntil;
    }
  }
  setFisherExpression('susto', 3200); // invasão do caos!
  const beast = game.chaosBeast;
  showBanner(beast.icon + beast.icon + beast.icon + ' 100% — INVASÃO DE ' + beast.plural + '!',
    'Os ' + beast.name + ' invadiram o rio em bando! Os peixes fogem por 10 segundos!', 4200);
  sfx.gator(beast.key);
  if (navigator.vibrate) navigator.vibrate([90, 60, 140]);
  padRumble(0.9, 0.6, 320);
  renderChaos();
  renderEffectsPanel();
}
function updateChaos(now) {
  if (game.chaosInvasionUntil && now >= game.chaosInvasionUntil) {
    game.chaosInvasionUntil = 0;
    game.chaos = 0; // terminou a invasão, o contador volta a zero
    const beast = game.chaosBeast;
    chaosAnimals = [];
    game.chaosBeast = null;
    showBanner('Os ' + (beast ? beast.name : 'bichos') + ' foram embora!',
      'O rio acalmou… por enquanto. Caos zerado — o próximo bando é de ' +
      nextChaosBeast().name + '!', 2800);
    setFisherExpression('aliviado', 2000);
    sfx.chaosEnd();
    renderChaos();
    renderEffectsPanel();
  }
}
function renderChaos() {
  if (!els.caos) return;
  const now = performance.now();
  const invasion = now < game.chaosInvasionUntil;
  const pct = Math.round(game.chaos);
  const beast = invasion && game.chaosBeast ? game.chaosBeast : nextChaosBeast();
  const key = pct + '|' + invasion + '|' + beast.key + '|' +
    (invasion ? Math.ceil((game.chaosInvasionUntil - now) / 1000) : '');
  if (key === renderChaos._key) return;
  renderChaos._key = key;
  els.caosPct.textContent = pct + '%';
  els.caosBarra.style.width = pct + '%';
  els.caos.classList.toggle('invasao', invasion);
  els.caosLegenda.textContent = invasion
    ? beast.icon + beast.icon + beast.icon + ' INVASÃO DE ' + beast.plural + '! ' +
      Math.ceil((game.chaosInvasionUntil - now) / 1000) + 's de caos!'
    : 'Presentes enchem o caos… a 100% invadem ' + beast.icon + ' ' + beast.name + '!';
}
function updateChaosAnimals(dt) {
  for (const g of chaosAnimals) {
    g.phase += dt * 5;
    g.x += g.dir * g.speed * dt;
    if (Math.random() < dt * 3) splash(g.x - g.dir * 52 * g.size, g.y + 10, 3);
    if (g.x < -150) { g.x = W + 130; g.y = rand(effectiveFishMinY() + 24, L.fishMaxY - 16); }
    if (g.x > W + 150) { g.x = -130; g.y = rand(effectiveFishMinY() + 24, L.fishMaxY - 16); }
  }
}

// ------------------------------------------------------------------ pássaros
// Mãos fazendo coração: pássaros mergulham no cesto e comem peixes por
// 4 segundos, descontando exatamente os pontos de cada peixe comido.
function summonBirds(from) {
  birds = [];
  for (let i = 0; i < 4; i++) {
    birds.push({
      x: rand(W * 0.35, W * 0.95), y: rand(-90, -30),
      phase: 'dive', t: -i * 0.55, // chegam um atrás do outro
      targetX: BASKET_POS.x + rand(-24, 24), targetY: BASKET_POS.y - 44,
      ate: 0, from: from || ''
    });
  }
  setFisherExpression('raiva', 3000); // pássaros vindo comer do cesto!
}
function updateBirds(dt) {
  const now = performance.now();
  for (const b of birds) {
    b.t += dt;
    if (b.t < 0) continue;
    if (b.phase === 'dive') {
      const k = Math.min(1, b.t / 0.8);
      const ease = 1 - Math.pow(1 - k, 2);
      b.x += (b.targetX - b.x) * Math.min(1, dt * 5.2);
      b.y += (b.targetY - b.y) * Math.min(1, dt * 5.2) + Math.sin(now / 90 + b.targetX) * 0.7;
      if (k >= 1 && Math.abs(b.y - b.targetY) < 16) {
        b.phase = 'eat'; b.t = 0;
        if (game.playing && basketProtected()) {
          shieldBlockFloater('🍬 Escudo! Os pássaros não comeram nada!');
          sfx.bird();
        } else if (game.playing && game.basket > 0) {
          const eatenFish = game.basketFish.splice(-1);
          const eatenPoints = eatenFish.reduce((sum, p) => sum + p, 0);
          game.basket -= 1;
          game.score -= eatenPoints;
          b.ate += 1;
          addFloater(BASKET_POS.x, BASKET_POS.y - 96,
            '🐦 -' + eatenPoints + ' pontos!', '#ffb59a');
          sparkle(BASKET_POS.x, BASKET_POS.y - 40, 8, '#ffffff');
          setFisherExpression('raiva', 2400); // comeram um peixe!
          sfx.bird();
          updateHud();
        }
      }
    } else if (b.phase === 'eat') {
      b.y = b.targetY + Math.abs(Math.sin(now / 130 + b.targetX)) * -7; // bicando
      if (b.t > 0.55) { b.phase = 'leave'; b.t = 0; }
    } else {
      b.x += dt * 190;
      b.y -= dt * 150;
    }
  }
  for (let i = birds.length - 1; i >= 0; i--) {
    if (birds[i].phase === 'leave' && birds[i].y < -70) birds.splice(i, 1);
  }
}

// ------------------------------------------------------------------ mini dino
function summonMiniDino(from) {
  const now = performance.now();
  // O dinossauro APARECE no cenário: entra correndo pela margem, para e
  // ruge (drawMiniDino) — e TODOS os peixes fogem de medo por 5 segundos,
  // inclusive o que estiver fisgado, que se solta e foge junto.
  miniDino = { x: -80, y: L.dinoY, phase: 'enter', t: 0, from: from || '' };
  game.scareUntil = Math.max(game.scareUntil, now + 5000);
  if (game.hooked) {
    game.hooked = null;
    game.hookedDifficulty = null;
    game.tension = 0;
    game.biteCooldownUntil = now + 5000;
  }
  for (const fish of fishes) {
    fish.attracted = 0;
    fish.fleeUntil = now + 5000;
    fish.dir = fish.x >= 168 ? 1 : -1; // foge pra longe do dino, na margem esquerda
    addFloater(clamp(fish.x, 60, W - 110), fish.y - 34, '!', '#ffe27a');
  }
  setFisherExpression('susto', 2800);
  if (navigator.vibrate) navigator.vibrate([60, 40, 90]);
}
function updateMiniDino(dt) {
  if (!miniDino) return;
  const d = miniDino;
  d.t += dt;
  const stopX = L.land ? 300 : 168;
  if (d.phase === 'enter') {
    d.x += 230 * dt;
    if (d.x >= stopX) { d.x = stopX; d.phase = 'roar'; d.t = 0; splash(d.x + 44, L.waterTop + 26, 22); }
  } else if (d.phase === 'roar') {
    if (d.t > 2.6) { d.phase = 'leave'; d.t = 0; }
  } else {
    d.x -= 260 * dt;
    if (d.x < -110) miniDino = null;
  }
}

// ------------------------------------------------------------------ capivara
function updateCapybara(dt) {
  if (!capybara) return;
  capybara.t += dt;
  capybara.x += 105 * dt;
  if (Math.random() < dt * 7) splash(capybara.x - 34, capybara.y + 16, 4);
  // No meio do rio ela solta o peixe lendário direto no cesto.
  if (!capybara.delivered && capybara.x > W * 0.45) {
    capybara.delivered = true;
    addFishToBasket('lendario', 'PEIXE LENDÁRIO!');
    showBanner('A capivara trouxe um PEIXE LENDÁRIO!',
      '+' + FISH_TYPES.lendario.points + ' pontos direto no cesto!', 3400, 'img/capybara.png');
    setFisherExpression('festa', 2200);
    sfx.catch(FISH_TYPES.lendario.points);
  }
  if (capybara.x > W + 110) capybara = null;
}

// ------------------------------------------------------------------ donut
// Donut: cai gigante no rio e o nível da água cai pela metade por 10s —
// os peixes só nadam na metade de baixo e aparecem menos peixes.
function summonDonut(from) {
  const now = performance.now();
  donutAnim = {
    x: clamp(game.lure.x + rand(-40, 40), 130, W - 130),
    y: -120,
    ty: clamp(game.lure.y + rand(-20, 40), effectiveFishMinY() + 30, L.fishMaxY - 60),
    t: 0,
    phase: 'fall',
    rot: rand(-0.4, 0.4),
    from: from || ''
  };
  game.waterDropUntil = Math.max(game.waterDropUntil, now + 10000);
  setFisherExpression('susto', 2600);
}
function donutSplash() {
  const d = donutAnim;
  splash(d.x, d.ty, 38, '#e8fbff');
  splash(d.x, d.ty, 18, '#ff9ec4');
  for (let i = 0; i < 5; i++) {
    ripples.push({ x: d.x, y: d.ty, r: 18 + i * 26, alpha: 0.9 - i * 0.14 });
  }
  // Metade dos peixes ambientes vai embora: rio raso tem menos peixe.
  let ambient = fishes.filter((f) => !f.golden && f.type !== 'raro' && game.hooked !== f);
  const excess = ambient.length - ambientTarget();
  for (let i = 0; i < excess; i++) {
    const fish = ambient[i];
    splash(fish.x, fish.y, 8);
    fishes = fishes.filter((f) => f !== fish);
  }
  showBanner('SPLASH! A água baixou pela metade!',
    (d.from ? d.from + ' jogou um donut gigante. ' : '') + 'Menos peixes por 10 segundos!', 3400);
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
    d.rot += dt * 0.55;
    if (d.t > 9.4) donutAnim = null;
  }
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
  // Tocou no macaco da rosa? Espanta e recupera parte do roubo!
  const m = monkeys.find((mm) => !mm.scared && dist(p.x, p.y, mm.x, mm.y) < 76);
  if (m && scareMonkey(m)) return;
  // Fisgou? Toque em qualquer lugar da tela puxa (sem botão na tela).
  // Não arrasta a isca nesse toque: cada toque é uma puxada.
  if (game.playing && game.hooked && !bowActive()) { pull(); return; }
  dragging = true;
  moveLure(p); // com arco: arrasta pra mirar…
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => { if (dragging) moveLure(pointerToGame(e)); });
canvas.addEventListener('pointerup', () => {
  dragging = false;
  if (bowActive()) shootArrow(); // …e solta pra atirar a flecha
});
canvas.addEventListener('pointercancel', () => { dragging = false; });
function moveLure(p) {
  // Isca longe da direita (botões do TikTok) e de baixo (chat da live);
  // na paisagem ela passeia pelo rio largo inteiro. Com a água baixa
  // (donut), a isca também fica na metade de baixo do rio.
  if (bowActive()) {
    // Mira do arco passeia pelo rio inteiro, atrás dos peixes.
    game.lure.tx = clamp(p.x, 46, W - 36);
    game.lure.ty = clamp(p.y, effectiveFishClampMinY(), L.fishClampMaxY);
    return;
  }
  game.lure.tx = clamp(p.x, L.lureBounds.x1, L.lureBounds.x2);
  game.lure.ty = clamp(p.y, effectiveLureMinY(), L.lureBounds.y2);
}

// ------------------------------------------------------------------ controle Bluetooth (gamepad)
// Dá pra pescar sem tocar na tela, junto com o toque/mouse:
//   analógico esquerdo ou D-pad  -> move a isca pelo rio
//   A / X (botão 0)              -> puxar o peixe / atirar flecha / iniciar rodada
//   B / Círculo (botão 1)        -> fecha o painel de teste
//   Quadrado rosa (botão 2)      -> abre/fecha o painel de teste
//   LT / RT (gatilhos 6/7)       -> isca desce / sobe (profundidade)
//   LB / RB (botões 4/5)         -> isca devagar (precisão) / rápida
//   Start (botão 9)              -> iniciar rodada
//   Select+Start (8+9)           -> painel de teste (escondido do público)
let padIndex = null;
let padPrevButtons = [];
const PAD_DEADZONE = 0.18;

function padRumble(strong, weak, ms) {
  const pad = padIndex !== null && navigator.getGamepads ? navigator.getGamepads()[padIndex] : null;
  if (pad && pad.vibrationActuator && pad.vibrationActuator.playEffect) {
    pad.vibrationActuator.playEffect('dual-rumble', {
      duration: ms || 120, strongMagnitude: strong || 0.5, weakMagnitude: weak || 0.3
    }).catch(() => {});
  }
}
function padConnected() {
  if (!navigator.getGamepads) return false;
  for (const p of navigator.getGamepads()) { if (p && p.connected) return true; }
  return false;
}
window.addEventListener('gamepadconnected', (e) => {
  padIndex = e.gamepad.index;
  padPrevButtons = [];
  // sem guia/aviso de controle na tela (pedido do Tahw): só vibra pra confirmar
  padRumble(0.4, 0.2, 140);
});
window.addEventListener('gamepaddisconnected', (e) => {
  if (e.gamepad.index !== padIndex) return;
  padIndex = null;
  padPrevButtons = [];
  // Sem botão na tela: se o controle cair, é só tocar na tela pra puxar.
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
    if (!pad) { padIndex = null; return; }
    if (pad.index !== padIndex) {
      padIndex = pad.index;
      padPrevButtons = [];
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
    // Com o arco ativo, o analógico mira; sem arco, move a isca.
    moveLure({
      x: game.lure.tx + mx * speed * dt,
      y: game.lure.ty + (my * speed + depth * speed * 0.85) * dt
    });
  }

  // --- botões (só no aperto, sem repetir) ---
  if (padPressed(pad, 0)) {           // A / X: confirmar
    if (!game.playing) { enterFullscreen(); startRound(); }
    else if (bowActive()) shootArrow(); // X azul atira a flecha
    else if (game.hooked) pull();
    else splash(game.lure.x, game.lure.y, 8); // mexe a isca pra chamar atenção
  }
  if (padPressed(pad, 1)) {           // B / Círculo: espanta o macaco / fecha o teste
    const m = monkeys.find((mm) => !mm.scared);
    if (!m || !scareMonkey(m)) els.painelTeste.classList.add('fechado');
  }
  if (padPressed(pad, 2)) {           // Quadrado rosa: abre/fecha o painel de teste
    els.painelTeste.classList.toggle('fechado');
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
    if (i !== 0 && i !== 1 && i !== 2 && i !== 9) padPrevButtons[i] = pad.buttons[i].pressed;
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
    const before = Math.ceil(game.timeLeft);
    game.timeLeft -= dt;
    const after = Math.ceil(game.timeLeft);
    // contagem final: apito a cada segundo nos últimos 5, mais agudo no fim
    if (after !== before && after <= 5 && after >= 0) sfx.tick(after === 0);
    if (game.timeLeft <= 0) { game.timeLeft = 0; endRound(); }
  }
  updateAmbient(now); // chuva/vento/nave/caos em loop enquanto duram

  // isca segue o dedo com leve atraso (sensação de água)
  game.lure.x += (game.lure.tx - game.lure.x) * Math.min(1, dt * 9);
  game.lure.y += (game.lure.ty - game.lure.y) * Math.min(1, dt * 9);
  game.rodBend = Math.max(0, game.rodBend - dt * 2.4);

  // noite da galáxia entra e sai suave
  const nightTarget = now < game.galaxyUntil ? 1 : 0;
  game.night += (nightTarget - game.night) * Math.min(1, dt * 1.6);
  // donut: nível da água desce/sobe suave
  const waterTarget = now < game.waterDropUntil ? 1 : 0;
  game.waterLevel += (waterTarget - game.waterLevel) * Math.min(1, dt * 1.4);
  // coqueiro: água turva entra e sai suave (30s de névoa no rio)
  const murkyTarget = now < game.murkyUntil ? 1 : 0;
  game.murkiness += (murkyTarget - game.murkiness) * Math.min(1, dt * 1.1);
  if (game.lure.ty < effectiveLureMinY()) game.lure.ty = effectiveLureMinY();
  updateGiftEffects(now); // limite de 3 efeitos + fila
  updateChaos(now);       // invasão em bando / contador zerando

  // peixes
  const scared = now < game.scareUntil;
  const fastFish = now < game.fastUntil; // Amo você: peixes mais rápidos por 10s
  for (const fish of fishes) {
    fish.phase += dt * (fastFish ? 11 : 6);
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
      const sp = fish.speed * 1.7 * (fastFish ? 1.9 : 1);
      if (d > 34) { fish.x += dx / d * sp * dt; fish.y += dy / d * sp * dt; }
      else { fish.x += Math.sin(now / 420 + fish.phase) * 22 * dt; }
      fish.dir = dx >= 0 ? 1 : -1;
    } else {
      const sp = fish.speed * (scared || now < (fish.fleeUntil || 0) ? 2.6 : fastFish ? 2.3 : 1);
      fish.x += fish.dir * sp * dt;
      fish.y += Math.sin(fish.phase * 0.7) * 9 * dt;
      if (scared && miniDino) fish.dir = fish.x >= miniDino.x ? 1 : -1; // longe do dino
      else if (scared && chaosAnimals.length) fish.dir = fish.x < W / 2 ? -1 : 1;
    }
    fish.y = clamp(fish.y, effectiveFishClampMinY(), L.fishClampMaxY);
    if (fish.x < -90) { fish.x = W + 80; fish.y = rand(effectiveFishMinY(), L.fishMaxY); }
    if (fish.x > W + 90) { fish.x = -80; fish.y = rand(effectiveFishMinY(), L.fishMaxY); }
  }
  // mantém o rio povoado (com a água baixa do donut, metade dos peixes)
  let ambient = 0;
  for (const f of fishes) if (!f.golden && f.type !== 'raro') ambient++;
  // durante o furacão o rio fica sem peixe nenhum (20s)
  if (!hurricaneActive() && !ufoActive() && ambient < ambientTarget() && Math.random() < dt * 0.8) {
    spawnFish(['lambari', 'lambari', 'piau', 'piau', 'tucunare'][Math.floor(Math.random() * 5)]);
  }

  // fisgada
  if (game.playing && !game.hooked && !bowActive() && !ufoActive() && now > game.biteCooldownUntil && !scared) {
    for (const fish of fishes) {
      const d = dist(fish.x, fish.y, game.lure.x, game.lure.y + 16);
      if (d < 50) {
        const chance = dt * 0.52 * (fish.attracted > 0 ? 1.45 : 1) * (fastFish ? 0.6 : 1) *
          (now < game.chaosInvasionUntil ? 0.3 : 1); // invasão: pescaria bem mais difícil
        if (Math.random() < chance) { bite(fish); break; }
      }
    }
  }
  if (game.hooked) {
    // A tensão baixa aos poucos (mais devagar no peixe que vale mais);
    // o peixe dá trancos que esticam a linha, mais fortes e frequentes
    // quanto mais pontos ele vale.
    const diff = game.hookedDifficulty || fishDifficulty(game.hooked);
    game.tension = Math.max(0, game.tension - dt * diff.tensionDecay);
    if (now > game.struggleAt) {
      game.struggleAt = now + rand(650, 1250) * diff.struggleEvery;
      game.tension += rand(diff.struggleTension, diff.struggleTension * 1.7) * game.hooked.size *
        (now < game.chaosInvasionUntil ? 1.35 : 1);
      splash(game.lure.x, game.lure.y, 8);
      sfx.creak(); // linha esticando no tranco do peixe
      if (game.tension >= 100) {
        addFloater(game.lure.x, game.lure.y - 52, 'A linha arrebentou!', '#ff9a7a');
        escapeFish(true);
      }
    }
    if (game.hooked && now > game.escapeAt) escapeFish();
  }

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

  updateBirds(dt);
  updateMonkeys(dt);
  updateOtter(dt);
  updateHurricane(dt);
  updateCorgiUfo(dt);
  updateMiniDino(dt);
  updateCapybara(dt);
  updateDonut(dt);
  updateChaosAnimals(dt);
  updateArrows(dt);

  hudTick += dt;
  if (hudTick > 0.25) { hudTick = 0; updateHud(); }
}

// ------------------------------------------------------------------ websocket
let ws = null;
let wsRetry = null;
let currentUsername = localStorage.getItem('pescaRioConta') || 'eutahw';
// Segurança na transmissão: o campo começa vazio e não mostra a conta
// conectada; ele só serve para digitar uma troca.
els.contaInput.value = '';

function safeStatusMessage(state, message) {
  // Segurança na transmissão: conectado mostra só AO VIVO. Qualquer outro
  // status é genérico e nunca ecoa @ nem sala, mesmo se um servidor antigo
  // mandar esses dados na mensagem.
  if (state === 'online') return 'AO VIVO';
  let safe = String(message || '')
    .replace(/\s*\(sala[^)]*\)/gi, '')
    .replace(/\bsala\s+[A-Za-z0-9_-]+/gi, 'live')
    .replace(/@[A-Za-z0-9._]+/g, 'a conta');
  if (currentUsername) {
    const escaped = currentUsername.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    safe = safe.replace(new RegExp('\\b' + escaped + '\\b', 'gi'), 'a conta');
  }
  return safe || 'Procurando a live...';
}
function setStatusUi(state, message) {
  const safeMessage = safeStatusMessage(state, message);
  els.statusPonto.className = 'ponto ' + (state || 'aguardando');
  els.statusTexto.textContent = safeMessage;
  els.inicioStatus.textContent = safeMessage;
}
function connectWs() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(proto + '//' + location.host);
  ws.addEventListener('open', () => {
    setStatusUi('conectando', 'Servidor do jogo conectado. Procurando a live...');
    ws.send(JSON.stringify({ type: 'setUsername', username: currentUsername }));
  });
  ws.addEventListener('message', (e) => {
    let data;
    try { data = JSON.parse(e.data); } catch (err) { return; }
    if (data.type === 'status') {
      setStatusUi(data.state, data.message || '');
    } else if (data.type === 'gift') {
      applyGift(data);
    } else if (data.type === 'follow') {
      showBanner((data.from || 'Alguém') + ' seguiu a live!', 'Bem-vindo à aldeia! Cardume de boas-vindas!', 2800,
        null, { person: { name: data.from || 'Alguém', avatar: safeAvatar(data.avatar) } });
      spawnSchool('lambari', 4, 7);
      sfx.follow();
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
  els.contaInput.value = '';
  els.contaInput.blur();
  try { localStorage.setItem('pescaRioConta', clean); } catch (e) {}
  setStatusUi('conectando', 'Trocando de conta. Procurando a live...');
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
els.contaInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') switchAccount(els.contaInput.value); });
document.querySelectorAll('[data-conta]').forEach((btn) => {
  btn.addEventListener('click', () => switchAccount(btn.dataset.conta));
});
// Painel de teste escondido do público (sem botão visível na tela).
// GESTO DO DONO: segurar o canto superior esquerdo da tela por 1,2s
// abre/fecha o painel. No controle: Quadrado rosa (botão 2) ou Select+Start juntos.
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
els.btnSom.textContent = 'Som: ' + (soundOn ? 'sim' : 'não');
els.btnSom.addEventListener('click', () => {
  soundOn = !soundOn;
  els.btnSom.textContent = 'Som: ' + (soundOn ? 'sim' : 'não');
  try { localStorage.setItem('pescaRioSom', soundOn ? 'sim' : 'nao'); } catch (e) {}
  ambientKey = ''; // reavalia os loops ambientes
  if (soundOn) { ensureAudio(); sfx.click(); }
  else if (masterGain && audioCtx) {
    for (const k in ambientLoops) ambientLoops[k].gain.setTargetAtTime(0, audioCtx.currentTime, 0.1);
  }
});
// Clique de botão em tudo que é botão (menos o de som, que já confirma).
document.addEventListener('click', (e) => {
  if (e.target.closest && e.target.closest('button') && e.target.id !== 'btn-som') sfx.click();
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

// Macaco da rosa: desce de cipó até o cesto, rouba 2 peixes e foge
// segurando o roubo. Tocar nele espanta e recupera parte.
function drawMonkeys(now) {
  for (const m of monkeys) {
    ctx.save();
    ctx.translate(m.x, m.y);
    const sway = Math.sin(now / 240 + m.x) * 0.08;
    ctx.rotate(sway);
    // cipó até o topo da tela
    ctx.strokeStyle = '#3f6b35';
    ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.quadraticCurveTo(Math.sin(now / 300 + m.x) * 16, -m.y / 2 - 30, -m.x * 0.12, -m.y - 40);
    ctx.stroke();
    ctx.fillStyle = '#4e8f42';
    for (let i = 1; i <= 3; i++) {
      ellipse(Math.sin(now / 300 + m.x + i) * 10, -m.y * i / 4 - 26, 9, 4.6);
      ctx.fill();
    }
    // rabo enrolado
    ctx.strokeStyle = '#6e4a2a';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-20, 16);
    ctx.quadraticCurveTo(-46, 26, -42, 2);
    ctx.quadraticCurveTo(-39, -12, -28, -8);
    ctx.stroke();
    // corpo
    const fur = ctx.createLinearGradient(0, -30, 0, 34);
    fur.addColorStop(0, '#8a5f38');
    fur.addColorStop(1, '#5d3d20');
    ctx.fillStyle = fur;
    ctx.beginPath(); ctx.ellipse(0, 6, 27, 31, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8c9a0';
    ctx.beginPath(); ctx.ellipse(0, 14, 17, 20, 0, 0, Math.PI * 2); ctx.fill();
    // braços: um segurando o cipó, outro alcançando o cesto/roubo
    ctx.strokeStyle = '#6e4a2a';
    ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(-14, -12); ctx.quadraticCurveTo(-24, -30, -6, -38); ctx.stroke();
    const reach = m.phase === 'grab' ? Math.sin(now / 90) * 5 : 0;
    ctx.beginPath(); ctx.moveTo(16, -6); ctx.quadraticCurveTo(34, 8 + reach, 30, 26 + reach); ctx.stroke();
    // pernas
    ctx.lineWidth = 11;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 13, 30);
      ctx.quadraticCurveTo(s * 26, 42, s * 20, 52 + Math.sin(now / 180 + s) * 3);
      ctx.stroke();
    }
    // orelhas grandes
    ctx.fillStyle = '#8a5f38';
    ellipse(-27, -26, 11, 11); ctx.fill();
    ellipse(27, -26, 11, 11); ctx.fill();
    ctx.fillStyle = '#e8a9a0';
    ellipse(-27, -26, 6, 6); ctx.fill();
    ellipse(27, -26, 6, 6); ctx.fill();
    // cabeça e focinho
    ctx.fillStyle = '#7a5230';
    ctx.beginPath(); ctx.ellipse(0, -26, 24, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f0d3ac';
    ctx.beginPath(); ctx.ellipse(0, -20, 16, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -12, 11, 7.5, 0, 0, Math.PI * 2); ctx.fill();
    // olhos espertos e sorriso de ladrão
    ctx.fillStyle = '#fff';
    ellipse(-8, -27, 5, 5.6); ctx.fill();
    ellipse(8, -27, 5, 5.6); ctx.fill();
    ctx.fillStyle = '#17202a';
    ellipse(-7, -26, 2.6, 3); ctx.fill();
    ellipse(9, -26, 2.6, 3); ctx.fill();
    ctx.strokeStyle = '#4a2f18';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, -14, 7, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
    // peixes roubados na mão
    if (m.stolen.length > 0) {
      for (let i = 0; i < m.stolen.length; i++) {
        ctx.save();
        ctx.translate(30, 30 + i * 13);
        ctx.rotate(0.7 + Math.sin(now / 120 + i * 2) * 0.24);
        ctx.fillStyle = i ? '#7fae56' : '#b8d4d8';
        ctx.beginPath(); ctx.ellipse(0, 0, 15, 6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-13, 0); ctx.lineTo(-23, -7); ctx.lineTo(-23, 7);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#17202a';
        ellipse(9, -1.6, 1.8, 1.8); ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }
}

// Lontra do Heart Me: nadando e trazendo o peixe raro nas patinhas.
function drawOtter(now) {
  if (!otter) return;
  const o = otter;
  const bob = Math.sin(now / 240) * 3;
  ctx.save();
  ctx.translate(o.x, o.y + bob);
  // rastro na água
  ctx.strokeStyle = 'rgba(230,255,250,.6)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(-56 - i * 22, 16, 20 + i * 9, 5 + i * 2, 0, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }
  // rabo comprido remando
  ctx.strokeStyle = '#4a3421';
  ctx.lineCap = 'round';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(-42, 6);
  ctx.quadraticCurveTo(-76, 12 + Math.sin(now / 200) * 7, -98, 2 + Math.sin(now / 200 + 1) * 9);
  ctx.stroke();
  // corpo esguio
  const fur = ctx.createLinearGradient(0, -22, 0, 22);
  fur.addColorStop(0, '#7a5636');
  fur.addColorStop(1, '#4a3421');
  ctx.fillStyle = fur;
  ctx.beginPath(); ctx.ellipse(0, 0, 52, 23, -0.06, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9a877';
  ctx.beginPath(); ctx.ellipse(6, 9, 36, 12, -0.04, 0, Math.PI * 2); ctx.fill();
  // patinhas remando
  ctx.strokeStyle = '#4a3421';
  ctx.lineWidth = 9;
  for (const [px, ph] of [[-24, 0], [24, Math.PI]]) {
    ctx.beginPath();
    ctx.moveTo(px, 14);
    ctx.quadraticCurveTo(px + Math.sin(now / 170 + ph) * 10, 28, px + Math.sin(now / 170 + ph) * 14, 34);
    ctx.stroke();
  }
  // cabeça redonda, focinho e bigodes
  ctx.fillStyle = '#6b4a2e';
  ctx.beginPath(); ctx.ellipse(48, -12, 21, 17, 0.1, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e6cda6';
  ctx.beginPath(); ctx.ellipse(58, -6, 12, 9, 0.1, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2a1c10';
  ellipse(67, -9, 4.4, 3.6); ctx.fill(); // nariz
  ctx.strokeStyle = 'rgba(240,230,210,.85)';
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.moveTo(64, -5 + i * 2.6); ctx.lineTo(80, -9 + i * 4); ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  ellipse(50, -17, 4.6, 4.6); ctx.fill();
  ctx.fillStyle = '#17202a';
  ellipse(51.6, -17, 2.5, 2.5); ctx.fill();
  ctx.fillStyle = '#fff';
  ellipse(52.4, -18.2, 1, 1); ctx.fill();
  // orelhinha
  ctx.fillStyle = '#4a3421';
  ellipse(36, -26, 6, 5); ctx.fill();
  // peixe raro segurado (antes de entregar no cesto)
  if (!o.delivered) {
    const t = FISH_TYPES[o.fishType];
    ctx.save();
    ctx.translate(38, 22);
    ctx.rotate(0.32 + Math.sin(now / 130) * 0.16);
    ctx.fillStyle = t.body;
    ctx.beginPath(); ctx.ellipse(0, 0, 26, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = t.fin;
    ctx.beginPath();
    ctx.moveTo(-23, 0); ctx.lineTo(-38, -10); ctx.lineTo(-38, 10);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,233,168,' + (0.6 + 0.4 * Math.sin(now / 160)) + ')';
    ellipse(2, -8, 3.2, 3.2); ctx.fill();
    ctx.fillStyle = '#17202a';
    ellipse(17, -2, 2.2, 2.2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,158,196,' + (0.65 + 0.35 * Math.sin(now / 200)) + ')';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('♥', 30, -38);
  }
  ctx.restore();
}

// Furacão do chapéu e bigode: funil girando atravessando o rio, com
// respingos, folhas e detritos voando em volta. A tela treme junto
// (ver draw()).
function drawHurricane(now) {
  if (!hurricane || !hurricaneActive()) return;
  const hx = hurricane.x;
  const topY = Math.max(30, L.waterTop - 190);
  const botY = L.fishMaxY + 26;
  ctx.save();
  // céu de temporal por cima do rio
  ctx.fillStyle = 'rgba(38,52,66,.28)';
  ctx.fillRect(0, 0, W, L.waterTop + 30);
  // funil: faixas elípticas girando, largas no topo e finas na água
  const bands = 15;
  for (let i = 0; i < bands; i++) {
    const k = i / (bands - 1); // 0 topo .. 1 base
    const y = topY + (botY - topY) * k;
    const rx = 118 - k * 88 + Math.sin(now / 130 + i * 1.7) * 7;
    const ry = 15 - k * 7;
    const sway = Math.sin(now / 260 + k * 4.2) * (10 + k * 22);
    ctx.fillStyle = i % 2
      ? 'rgba(210,228,240,.5)'
      : 'rgba(140,168,190,.55)';
    ctx.beginPath();
    ctx.ellipse(hx + sway, y, Math.max(16, rx), Math.max(5, ry), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // núcleo mais claro girando
  ctx.strokeStyle = 'rgba(245,252,255,.75)';
  ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const k = i / 4;
    const y = topY + 26 + (botY - topY - 40) * k;
    const rx = 92 - k * 66;
    const a0 = now / 90 + i * 1.9;
    ctx.beginPath();
    ctx.ellipse(hx + Math.sin(now / 260 + k * 4.2) * (10 + k * 22), y,
      Math.max(14, rx), 10 - k * 4, 0, a0, a0 + Math.PI * 1.15);
    ctx.stroke();
  }
  // detritos voando em volta do funil
  const rnd = seeded(777);
  for (let i = 0; i < 22; i++) {
    const ang = now / (190 + rnd() * 160) + rnd() * Math.PI * 2;
    const rad = 46 + rnd() * 105;
    const dx = hx + Math.cos(ang) * rad;
    const dy = topY + 30 + rnd() * (botY - topY - 40) + Math.sin(now / 200 + i) * 8;
    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(ang * 2.4);
    ctx.fillStyle = ['#4e8f42', '#c9a877', '#e8fbff', '#8a5f38'][i % 4];
    ctx.fillRect(-6, -2.4, 12, 4.8);
    ctx.restore();
  }
  // espuma violenta na base, onde o funil toca o rio
  ctx.strokeStyle = 'rgba(240,255,250,.8)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(hx, botY - 8 + i * 7, 54 + i * 30 + Math.sin(now / 110 + i) * 8,
      9 + i * 4, 0, Math.PI * 0.08, Math.PI * 0.92);
    ctx.stroke();
  }
  ctx.restore();
}

// A nave em si (PNG recortada do corgi pilotando; reserva desenhada com
// cúpula enquanto a imagem carrega), descendo e pairando sobre o rio.
function drawUfoShip(now, ship) {
  if (ship.alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = ship.alpha;
  ctx.translate(ship.x, ship.y);
  ctx.scale(ship.scale, ship.scale);
  ctx.rotate(Math.sin(ufo.t * 1.4) * 0.035);
  // halo misterioso atrás da nave
  const halo = ctx.createRadialGradient(0, 0, 20, 0, 0, 200);
  halo.addColorStop(0, 'rgba(150,255,215,.36)');
  halo.addColorStop(1, 'rgba(150,255,215,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.ellipse(0, 0, 200, 100, 0, 0, Math.PI * 2); ctx.fill();
  // A arte do corgi pilotando a nave sobre o rio. Bobbing leve +
  // brilho dos propulsores por baixo.
  if (corgiNaveImg.complete && corgiNaveImg.naturalWidth > 0) {
    const iw = L.land ? 305 : 332;
    const ih = iw * (corgiNaveImg.naturalHeight / corgiNaveImg.naturalWidth); // PNG recortada
    const bob = Math.sin(now / 340) * 4;
    // clarão azul dos propulsores, pulsando embaixo da nave
    const thrust = ctx.createRadialGradient(0, 70, 6, 0, 70, iw * 0.42);
    thrust.addColorStop(0, 'rgba(110,225,255,' + (0.5 + Math.sin(now / 120) * 0.16).toFixed(3) + ')');
    thrust.addColorStop(1, 'rgba(110,225,255,0)');
    ctx.fillStyle = thrust;
    ctx.beginPath(); ctx.ellipse(0, 70, iw * 0.42, ih * 0.20, 0, 0, Math.PI * 2); ctx.fill();
    ctx.drawImage(corgiNaveImg, -iw / 2, 78 - ih + bob, iw, ih); // base do casco sobre a boca do feixe
    // boca do feixe embaixo da nave (acende na abdução/devolução)
    ctx.fillStyle = 'rgba(190,255,220,' + (0.30 + 0.60 * ship.beam).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(0, 30, 54, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return;
  }
  // reserva (imagem ainda carregando): nave desenhada com o corgi na cúpula
  // cúpula de vidro com o CORGI pilotando dentro
  const dome = ctx.createLinearGradient(0, -74, 0, -6);
  dome.addColorStop(0, 'rgba(205,245,255,.92)');
  dome.addColorStop(1, 'rgba(110,190,225,.55)');
  ctx.fillStyle = dome;
  ctx.beginPath(); ctx.ellipse(0, -8, 62, 58, 0, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
  if (corgiImg.complete && corgiImg.naturalWidth) {
    ctx.save();
    ctx.beginPath(); ctx.ellipse(0, -8, 58, 54, 0, Math.PI, Math.PI * 2); ctx.closePath(); ctx.clip();
    ctx.drawImage(corgiImg, -46, -78 + Math.sin(now / 260) * 2.4, 92, 92);
    ctx.restore();
  }
  ctx.strokeStyle = 'rgba(230,252,255,.85)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, -8, 62, 58, 0, Math.PI, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  ctx.beginPath(); ctx.ellipse(-30, -44, 17, 8, -0.6, 0, Math.PI * 2); ctx.fill();
  // antena com luzinha
  ctx.strokeStyle = '#9fb6c9'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -64); ctx.lineTo(0, -88); ctx.stroke();
  ctx.fillStyle = Math.sin(now / 190) > 0 ? '#ff5c7a' : '#7a2438';
  ellipse(0, -93, 7, 7); ctx.fill();
  // disco da nave
  const hull = ctx.createLinearGradient(0, -18, 0, 34);
  hull.addColorStop(0, '#d7e6f2');
  hull.addColorStop(0.45, '#8fa9bf');
  hull.addColorStop(1, '#4c6378');
  ctx.fillStyle = hull;
  ctx.beginPath(); ctx.ellipse(0, 4, 128, 34, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#637d94';
  ctx.beginPath(); ctx.ellipse(0, 16, 96, 24, 0, 0, Math.PI); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(240,252,255,.7)';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.ellipse(0, 2, 128, 34, 0, Math.PI * 1.04, Math.PI * 1.96); ctx.stroke();
  // luzinhas piscando em volta do disco
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.08 + 0.84 * i / 8);
    const lx = Math.cos(a) * 112, ly = 6 + Math.sin(a) * 27;
    const on = Math.sin(now / 170 + i * 1.35) > -0.15;
    ctx.fillStyle = on ? ['#7dffc4', '#ffe27a', '#ff9ec4'][i % 3] : 'rgba(40,60,76,.85)';
    ellipse(lx, ly, 7.5, 7.5); ctx.fill();
    if (on) {
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ellipse(lx - 2, ly - 2, 2.2, 2.2); ctx.fill();
    }
  }
  // boca do feixe embaixo da nave
  ctx.fillStyle = 'rgba(190,255,220,' + (0.35 + 0.55 * ship.beam).toFixed(3) + ')';
  ctx.beginPath(); ctx.ellipse(0, 30, 54, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// Nave do corgi sobre o rio (sem cutscene): feixe de abdução, peixes
// do rio e do cesto subindo, a nave descendo/fugindo/voltando e um
// aviso discreto com a contagem dos 20s.
function drawCorgiUfo(now) {
  if (!ufo) return;
  const t = ufo.t;
  const ship = ufoShipState();
  ctx.save();

  // feixe de abdução: cone de luz da nave até o rio (e na devolução)
  if (ship.beam > 0.02) {
    const topY = ship.y + 30 * ship.scale;
    const botY = Math.min(H - 24, L.fishMaxY + 42);
    const topHalf = 54 * ship.scale, botHalf = L.land ? 260 : 205;
    const beam = ctx.createLinearGradient(0, topY, 0, botY);
    beam.addColorStop(0, 'rgba(190,255,220,' + (0.66 * ship.beam).toFixed(3) + ')');
    beam.addColorStop(0.55, 'rgba(120,255,200,' + (0.32 * ship.beam).toFixed(3) + ')');
    beam.addColorStop(1, 'rgba(90,240,190,' + (0.12 * ship.beam).toFixed(3) + ')');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(ship.x - topHalf, topY);
    ctx.lineTo(ship.x + topHalf, topY);
    ctx.lineTo(ship.x + botHalf, botY);
    ctx.lineTo(ship.x - botHalf, botY);
    ctx.closePath(); ctx.fill();
    // anéis de luz subindo pelo feixe
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const k = ((now / 1150 + i / 6) % 1);
      const y = botY - k * (botY - topY);
      const half = botHalf - k * (botHalf - topHalf);
      ctx.strokeStyle = 'rgba(210,255,235,' + (0.55 * ship.beam * (1 - k * 0.5)).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(ship.x, y, half, 13 - k * 6, 0, 0, Math.PI * 2); ctx.stroke();
    }
    // clarão onde o feixe toca a água
    const glow = ctx.createRadialGradient(ship.x, botY - 18, 8, ship.x, botY - 18, botHalf);
    glow.addColorStop(0, 'rgba(200,255,230,' + (0.52 * ship.beam).toFixed(3) + ')');
    glow.addColorStop(1, 'rgba(200,255,230,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.ellipse(ship.x, botY - 18, botHalf, 42, 0, 0, Math.PI * 2); ctx.fill();
  }

  // peixes abduzidos (rio + cesto): sobem girando no feixe, vão embora
  // com a nave e NÃO voltam — só o pescador é devolvido.
  const drawCaptured = (c, i) => {
    const lift = abductionLift(c.delay);
    if (lift <= 0.01) { // ainda no rio/cesto, esperando o feixe
      drawFish({ ...c.fish, x: c.homeX, y: c.homeY, phase: c.fish.phase + now / 160 }, now);
      return;
    }
    if (t >= UFO_T.departEnd) return; // já foram levados pra longe
    const spread = ((i * 67) % 170) - 85;
    const tx = ship.x + spread * ship.scale + Math.sin(now / 300 + i * 1.7) * 20 * lift;
    const ty = ship.y + (86 + (i % 4) * 32) * ship.scale + Math.sin(now / 380 + i) * 6;
    const x = lerp(c.homeX, tx, lift);
    const y = lerp(c.homeY, ty, lift);
    ctx.save();
    ctx.globalAlpha = t < UFO_T.abductEnd ? 1 : ship.alpha;
    drawFish({ ...c.fish, x, y, dir: i % 2 ? 1 : -1,
      phase: c.fish.phase + now / 90 }, now,
      (1 - lift * 0.2) * (t < UFO_T.abductEnd ? 1 : clamp(ship.scale, 0.34, 1)));
    ctx.restore();
  };
  ufo.captured.forEach(drawCaptured);
  ufo.capturedBasket.forEach((c, i) => drawCaptured(c, i + 3));

  drawUfoShip(now, ship);

  // aviso discreto do que está acontecendo + contagem dos 20s
  const caption = t < UFO_T.descendEnd ? '🛸 A nave do corgi desceu sobre o rio!'
    : t < UFO_T.abductEnd ? '🛸 ABDUÇÃO! Levando tudo!'
    : t < UFO_T.returnStart ? '🛸 A nave foi embora levando todos…'
    : t < UFO_T.fisherLand ? '🛸 Ela voltou… só com o pescador!'
    : '🎣 Pescador devolvido… cesto vazio!';
  const secs = Math.max(0, Math.ceil(UFO_SECONDS - t));
  const label = caption + ' · ' + secs + 's';
  ctx.font = '900 ' + (L.land ? 16 : 17) + 'px system-ui, sans-serif';
  const tw = ctx.measureText(label).width;
  const bx = clamp(W / 2 - tw / 2 - 16, 10, W - tw - 42);
  const by = H - 52;
  ctx.fillStyle = 'rgba(6,12,34,.88)';
  rr(bx, by, tw + 32, 38, 13); ctx.fill();
  ctx.strokeStyle = 'rgba(125,255,196,.8)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#c9ffe2'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(label, bx + 16, by + 20);
  ctx.restore();
}

function drawFish(fish, now, scaleMul) {
  // profundidade: peixe mais fundo no rio parece menor e mais azulado
  const depth = clamp((fish.y - L.fishMinY) / Math.max(1, L.fishMaxY - L.fishMinY), 0, 1);
  const s = fish.size * (scaleMul || 1) * (0.82 + depth * 0.3);
  const hooked = game.hooked === fish; // fisgado se debate forte: sinal claro sem botão
  const wig = Math.sin(fish.phase * (hooked ? 5.2 : 2.2)) * (hooked ? 0.42 : 0.16);
  // coqueiro: na água turva o peixe fica esmaecido (a névoa por cima
  // completa o efeito; a isca é desenhada depois e segue bem visível)
  const murkAlpha = 1 - game.murkiness * 0.38;
  ctx.save();
  ctx.globalAlpha = murkAlpha;
  ctx.translate(fish.x + (hooked ? Math.sin(now / 55) * 3.2 : 0), fish.y + (hooked ? Math.cos(now / 68) * 2.4 : 0));
  ctx.scale(fish.dir * s, s);
  ctx.rotate(wig * 0.35);
  // sombra na água (mais suave e distante quanto mais fundo)
  ctx.fillStyle = 'rgba(3,40,44,' + (0.34 - depth * 0.14).toFixed(3) + ')';
  ellipse(2, 17 + depth * 9, 40 + depth * 8, 8 + depth * 3); ctx.fill();
  // véu azulado da água por cima do corpo
  ctx.globalAlpha = (0.92 - (1 - depth) * 0.13) * murkAlpha;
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
  ctx.globalAlpha = (fish.type === 'tucunare' ? 0.75 : 0.4) * murkAlpha;
  for (const sx of [-14, 2, 18]) {
    ctx.beginPath();
    ctx.ellipse(sx, 0, 4.6, 18, 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = murkAlpha;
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
  // peixes dentro do cesto (rabinhos pra fora); na abdução do corgi os
  // peixes capturados saem do cesto pro feixe e não voltam
  const hiddenByUfo = (ufo && ufo.t >= UFO_T.beamStart && !ufo.basketSettled && ufo.roundId === game.roundId)
    ? Math.min(game.basket, ufo.capturedBasket.length) : 0;
  const shown = Math.min(Math.max(0, game.basket - hiddenByUfo), 6);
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

function drawBasketShield(now) {
  if (!basketProtected(now)) return;
  const { x, y } = BASKET_POS;
  const secs = Math.max(1, Math.ceil((game.basketShieldUntil - now) / 1000));
  const pulse = 1 + Math.sin(now / 180) * 0.045;
  ctx.save();
  ctx.translate(x, y - 18);
  ctx.scale(pulse, pulse);
  // bolha do escudo sobre o cesto
  const g = ctx.createRadialGradient(-18, -34, 8, 0, 0, 78);
  g.addColorStop(0, 'rgba(200,245,255,.34)');
  g.addColorStop(0.72, 'rgba(110,210,255,.16)');
  g.addColorStop(1, 'rgba(110,210,255,.03)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(0, 0, 66, 62, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(168,240,255,.92)';
  ctx.lineWidth = 3.2;
  ctx.setLineDash([10, 7]);
  ctx.lineDashOffset = -now / 28;
  ctx.beginPath(); ctx.ellipse(0, 0, 66, 62, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  // brilho na bolha
  ctx.strokeStyle = 'rgba(255,255,255,.75)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, 54, Math.PI * 1.12, Math.PI * 1.48); ctx.stroke();
  // bengala doce + contagem do escudo
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = '🍬 ' + secs + 's';
  const w = ctx.measureText(label).width + 18;
  ctx.fillStyle = 'rgba(7,51,46,.78)';
  rr(-w / 2, -88, w, 26, 13); ctx.fill();
  ctx.strokeStyle = 'rgba(168,240,255,.85)';
  ctx.lineWidth = 1.6;
  rr(-w / 2, -88, w, 26, 13); ctx.stroke();
  ctx.fillStyle = '#dff7ff';
  ctx.fillText(label, 0, -74);
  ctx.restore();
}

function drawBirds(now) {
  for (const b of birds) {
    if (b.t < 0) continue;
    const flap = Math.sin(now / 55 + b.targetX) * 0.75;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(b.phase === 'leave' ? 1 : -1, 1);
    // asas batendo
    ctx.fillStyle = '#3a6ea8';
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.rotate(s * (0.5 + flap * 0.55));
      ctx.beginPath();
      ctx.ellipse(s * 17, -4, 19, 7, s * -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // corpo, cabeça e bico
    const body = ctx.createLinearGradient(0, -12, 0, 12);
    body.addColorStop(0, '#7fb3e8');
    body.addColorStop(1, '#3a6ea8');
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.ellipse(0, 0, 17, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#eaf4ff';
    ctx.beginPath(); ctx.ellipse(3, 4, 11, 6.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5b93cc';
    ctx.beginPath(); ctx.ellipse(15, -6, 8.5, 7.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2a03c';
    ctx.beginPath();
    ctx.moveTo(22, -7); ctx.lineTo(33, -3.4); ctx.lineTo(22, -0.5);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#17202a';
    ellipse(17.5, -8, 2.1, 2.1); ctx.fill();
    // rabo
    ctx.fillStyle = '#2e5a8c';
    ctx.beginPath();
    ctx.moveTo(-15, 0); ctx.lineTo(-30, -7); ctx.lineTo(-27, 1); ctx.lineTo(-31, 8);
    ctx.closePath(); ctx.fill();
    // peixe no bico depois de comer do cesto
    if (b.ate > 0 && b.phase !== 'dive') {
      ctx.save();
      ctx.translate(30, 3);
      ctx.rotate(0.65);
      ctx.fillStyle = '#7fb3b0';
      ctx.beginPath(); ctx.ellipse(0, 0, 13, 5.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-11, 0); ctx.lineTo(-20, -6); ctx.lineTo(-20, 6);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}

function drawMiniDino(now) {
  if (!miniDino) return;
  const d = miniDino;
  const running = d.phase !== 'roar';
  const stride = running ? Math.sin(now / 80) : 0;
  const bob = running ? Math.abs(Math.sin(now / 80)) * -4 : Math.sin(now / 300) * 1.6;
  const roar = d.phase === 'roar' ? Math.sin(Math.min(1, d.t / 0.5) * Math.PI) : 0;
  ctx.save();
  ctx.translate(d.x, d.y + bob);
  if (d.phase === 'leave') ctx.scale(-1, 1);
  // sombra
  ctx.fillStyle = 'rgba(30,16,4,.32)';
  ctx.beginPath(); ctx.ellipse(0, 46 - bob, 56, 8, 0, 0, Math.PI * 2); ctx.fill();
  // rabo grosso
  ctx.strokeStyle = '#4e8f4a';
  ctx.lineCap = 'round';
  ctx.lineWidth = 17;
  ctx.beginPath();
  ctx.moveTo(-30, 6);
  ctx.quadraticCurveTo(-72, 2 + stride * 4, -92, 26);
  ctx.stroke();
  // pernas fortes
  ctx.lineWidth = 14;
  for (const [lx, ph] of [[-16, 0], [18, Math.PI]]) {
    const swing = running ? Math.sin(now / 80 + ph) * 17 : 0;
    const lift = running ? Math.max(0, Math.cos(now / 80 + ph)) * 9 : 0;
    ctx.strokeStyle = ph ? '#437c40' : '#4e8f4a';
    ctx.beginPath();
    ctx.moveTo(lx, 20);
    ctx.quadraticCurveTo(lx + swing * 0.3, 36 - lift * 0.4, lx + swing, 45 - lift);
    ctx.stroke();
    ctx.fillStyle = '#3c6e39';
    ctx.beginPath(); ctx.ellipse(lx + swing + 6, 46 - lift, 11, 5, 0, 0, Math.PI * 2); ctx.fill();
  }
  // corpo
  const skin = ctx.createLinearGradient(0, -44, 0, 34);
  skin.addColorStop(0, '#6fbf5e');
  skin.addColorStop(0.6, '#4e9a4a');
  skin.addColorStop(1, '#38703a');
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.ellipse(0, -2, 47, 34, -0.08, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(240,250,205,.85)';
  ctx.beginPath(); ctx.ellipse(12, 17, 30, 15, -0.06, 0, Math.PI * 2); ctx.fill();
  // placas nas costas
  ctx.fillStyle = '#2e5f33';
  for (let i = 0; i < 6; i++) {
    const px = -36 + i * 14, py = -30 - Math.sin(i / 5 * Math.PI) * 9;
    ctx.beginPath();
    ctx.moveTo(px - 6, py + 8); ctx.lineTo(px, py - 8); ctx.lineTo(px + 7, py + 8);
    ctx.closePath(); ctx.fill();
  }
  // bracinhos
  ctx.strokeStyle = '#437c40';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(34, 4);
  ctx.quadraticCurveTo(48, 10 + stride * 3, 52, 20);
  ctx.stroke();
  // cabeça grande com bocão
  ctx.save();
  ctx.translate(46, -30 - roar * 4);
  ctx.rotate(-roar * 0.14);
  const head = ctx.createRadialGradient(-8, -12, 6, 0, 0, 40);
  head.addColorStop(0, '#7cc96a');
  head.addColorStop(1, '#4e9a4a');
  ctx.fillStyle = head;
  ctx.beginPath(); ctx.ellipse(0, 0, 31, 24, 0, 0, Math.PI * 2); ctx.fill();
  // focinho e mandíbula abrindo no rugido
  ctx.fillStyle = '#5da653';
  ctx.beginPath(); ctx.ellipse(20, 2, 19, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(8, 10);
  ctx.rotate(roar * 0.5);
  ctx.fillStyle = '#4e9a4a';
  ctx.beginPath(); ctx.ellipse(14, 4, 18, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (roar > 0.12) {
    ctx.fillStyle = '#7a2a22';
    ctx.beginPath(); ctx.ellipse(24, 9, 15, 4 + roar * 7, 0.1, 0, Math.PI * 2); ctx.fill();
    // ondas do rugido
    ctx.strokeStyle = 'rgba(255,243,214,' + (0.75 * roar).toFixed(3) + ')';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(42, 4, 14 + i * 15 + (now / 9) % 15, -0.75, 0.75);
      ctx.stroke();
    }
  }
  // dentinhos
  ctx.fillStyle = '#fff8e8';
  for (const dx of [12, 22, 32]) {
    ctx.beginPath();
    ctx.moveTo(dx, 9); ctx.lineTo(dx + 5, 9); ctx.lineTo(dx + 2.5, 16);
    ctx.closePath(); ctx.fill();
  }
  // narina e olho bravo
  ctx.fillStyle = '#2e5f33';
  ellipse(32, -6, 2.6, 2); ctx.fill();
  ctx.fillStyle = '#fff';
  ellipse(8, -11, 7, 7); ctx.fill();
  ctx.fillStyle = '#17202a';
  ellipse(10.5, -11, 3.4, 4); ctx.fill();
  ctx.strokeStyle = '#2e5f33';
  ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-1, -21); ctx.lineTo(15, -16); ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function drawChaosAnimals(now) {
  const beastKey = game.chaosBeast ? game.chaosBeast.key : 'jacare';
  for (const g of chaosAnimals) {
    if (beastKey === 'onca') { drawJaguar(g, now); continue; }
    if (beastKey === 'jiboia') { drawBoa(g, now); continue; }
    drawGator(g, now);
  }
}
function drawJaguar(g, now) {
  // onça pintada nadando em bando: corpo dourado com rosetas, cabeça fora d'água
  const s = g.size;
  ctx.save();
  ctx.translate(g.x, g.y + Math.sin(g.phase) * 2.2);
  ctx.scale(g.dir * s, s);
  ctx.strokeStyle = 'rgba(230,255,250,.55)';
  ctx.lineWidth = 2.6;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(-52 - i * 22, 12, 18 + i * 8, 4.4 + i * 1.8, 0, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }
  // cauda longa com ponta escura, ondulando
  const wag = Math.sin(g.phase * 1.7) * 10;
  ctx.strokeStyle = '#c98a2e'; ctx.lineCap = 'round'; ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(-42, 0);
  ctx.quadraticCurveTo(-76, -14 + wag, -102, -4 + wag * 1.4);
  ctx.stroke();
  ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(-96, -5 + wag * 1.35);
  ctx.quadraticCurveTo(-108, -3 + wag * 1.5, -114, 2 + wag * 1.6);
  ctx.stroke();
  // corpo meio submerso
  const fur = ctx.createLinearGradient(0, -20, 0, 18);
  fur.addColorStop(0, '#e8b34b'); fur.addColorStop(0.6, '#d1972f'); fur.addColorStop(1, '#a8741f');
  ctx.fillStyle = fur;
  ctx.beginPath(); ctx.ellipse(0, 2, 52, 19, 0, 0, Math.PI * 2); ctx.fill();
  // rosetas
  ctx.fillStyle = 'rgba(58,36,16,.85)';
  const rnd = seeded(4242);
  for (let i = 0; i < 16; i++) {
    const rx = -44 + rnd() * 88, ry = -12 + rnd() * 20;
    ctx.beginPath(); ctx.ellipse(rx, ry, 4.6, 3.4, rnd(), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(232,179,75,.9)';
    ctx.beginPath(); ctx.ellipse(rx, ry, 1.8, 1.3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(58,36,16,.85)';
  }
  // patas remando
  ctx.strokeStyle = '#b57f26'; ctx.lineWidth = 10;
  for (const [lx, ph] of [[-30, 0], [30, 2.4]]) {
    const kick = Math.sin(g.phase * 2 + ph) * 9;
    ctx.beginPath();
    ctx.moveTo(lx, 14);
    ctx.quadraticCurveTo(lx - 4, 27, lx - 12 + kick, 32);
    ctx.stroke();
  }
  // cabeça com orelhas redondas e focinho claro
  ctx.fillStyle = '#e8b34b';
  ctx.beginPath(); ctx.ellipse(54, -12, 24, 19, 0, 0, Math.PI * 2); ctx.fill();
  for (const ex of [40, 62]) {
    ctx.beginPath(); ctx.ellipse(ex, -29, 8, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a5a1a';
    ctx.beginPath(); ctx.ellipse(ex, -29, 4, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8b34b';
  }
  ctx.fillStyle = '#f7e3b0';
  ctx.beginPath(); ctx.ellipse(70, -4, 13, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a3b2e';
  ctx.beginPath(); ctx.ellipse(80, -9, 4.4, 3.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(58,36,16,.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(80, -6); ctx.quadraticCurveTo(78, 0, 70, 1); ctx.stroke();
  // olhos verdes de caçadora
  for (const ex of [52, 66]) {
    ctx.fillStyle = '#fff'; ellipse(ex, -16, 4.6, 4.6); ctx.fill();
    ctx.fillStyle = '#2e7d46'; ellipse(ex + 1, -16, 2.8, 2.8); ctx.fill();
    ctx.fillStyle = '#17202a'; ellipse(ex + 1.4, -16, 1.2, 2.4); ctx.fill();
  }
  ctx.restore();
}
function drawBoa(g, now) {
  // jiboia nadando em S: corpo grosso com manchas, cabeça erguida e língua
  const s = g.size;
  ctx.save();
  ctx.translate(g.x, g.y + Math.sin(g.phase) * 2);
  ctx.scale(g.dir * s, s);
  ctx.strokeStyle = 'rgba(230,255,250,.5)';
  ctx.lineWidth = 2.6;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(-60 - i * 24, 13, 20 + i * 8, 4.6 + i * 1.8, 0, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }
  // corpo em S (segmentos do rabo à cabeça)
  const segs = 9;
  for (let i = segs - 1; i >= 0; i--) {
    const t = i / (segs - 1);
    const sx = -96 + t * 150;
    const sy = Math.sin(g.phase * 1.5 + t * 5.2) * 13 * (1 - t * 0.45);
    const r = 7 + Math.sin(t * Math.PI) * 10;
    ctx.fillStyle = i % 2 ? '#8a6b35' : '#a37f3f';
    ctx.beginPath(); ctx.ellipse(sx, sy, r * 1.25, r, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(74,50,20,.75)';
    ctx.beginPath(); ctx.ellipse(sx, sy - r * 0.35, r * 0.55, r * 0.34, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,200,.35)';
    ctx.beginPath(); ctx.ellipse(sx - r * 0.3, sy - r * 0.55, r * 0.4, r * 0.18, -0.3, 0, Math.PI * 2); ctx.fill();
  }
  // cabeça erguida na frente
  const hy = Math.sin(g.phase * 1.5 + 5.2) * 7 - 12;
  ctx.fillStyle = '#a37f3f';
  ctx.beginPath(); ctx.ellipse(66, hy, 19, 12, -0.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(74,50,20,.8)';
  ctx.beginPath(); ctx.ellipse(60, hy - 6, 8, 4.6, 0.2, 0, Math.PI * 2); ctx.fill();
  // língua bifurcada
  const flick = Math.sin(now / 160 + g.phase) > 0.2 ? 1 : 0.35;
  ctx.strokeStyle = '#d63a22'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(84, hy + 2); ctx.lineTo(84 + 15 * flick, hy + 3);
  ctx.moveTo(84 + 15 * flick, hy + 3); ctx.lineTo(84 + 22 * flick, hy - 2);
  ctx.moveTo(84 + 15 * flick, hy + 3); ctx.lineTo(84 + 22 * flick, hy + 8);
  ctx.stroke();
  // olho dourado
  ctx.fillStyle = '#f2d24b'; ellipse(70, hy - 4, 4.4, 4.4); ctx.fill();
  ctx.fillStyle = '#17202a'; ellipse(71, hy - 4, 1.6, 3.4); ctx.fill();
  ctx.restore();
}
function drawGator(g, now) {
  {
    const s = g.size;
    ctx.save();
    ctx.translate(g.x, g.y + Math.sin(g.phase) * 2.4);
    ctx.scale(g.dir * s, s);
    // rastro e ondinhas
    ctx.strokeStyle = 'rgba(230,255,250,.55)';
    ctx.lineWidth = 2.6;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(-58 - i * 24, 12, 20 + i * 8, 4.6 + i * 1.8, 0, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
    // cauda ondulando
    const tailWag = Math.sin(g.phase * 1.6) * 9;
    ctx.strokeStyle = '#3f6b35';
    ctx.lineCap = 'round';
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(-38, 2);
    ctx.quadraticCurveTo(-72, -4 + tailWag, -98, 8 + tailWag * 1.5);
    ctx.stroke();
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-92, 7 + tailWag * 1.5);
    ctx.quadraticCurveTo(-112, 12 + tailWag * 2, -124, 4 + tailWag * 2.2);
    ctx.stroke();
    // corpo couraçado meio submerso
    const hide = ctx.createLinearGradient(0, -20, 0, 18);
    hide.addColorStop(0, '#5d8f4c');
    hide.addColorStop(0.55, '#406b36');
    hide.addColorStop(1, '#2c4f2a');
    ctx.fillStyle = hide;
    ctx.beginPath(); ctx.ellipse(0, 2, 56, 19, 0, 0, Math.PI * 2); ctx.fill();
    // placas do dorso
    ctx.fillStyle = '#2c4f2a';
    for (let i = 0; i < 7; i++) {
      const px = -42 + i * 14;
      ctx.beginPath();
      ctx.moveTo(px - 6, -12); ctx.lineTo(px, -22 - Math.sin(i / 6 * Math.PI) * 4); ctx.lineTo(px + 7, -12);
      ctx.closePath(); ctx.fill();
    }
    // patas remando
    ctx.strokeStyle = '#35592f';
    ctx.lineWidth = 9;
    for (const [lx, ph] of [[-28, 0], [30, 2.2]]) {
      const kick = Math.sin(g.phase * 1.8 + ph) * 8;
      ctx.beginPath();
      ctx.moveTo(lx, 14);
      ctx.quadraticCurveTo(lx - 6, 26, lx - 14 + kick, 31);
      ctx.stroke();
    }
    // cabeça e focinho comprido com dentes
    ctx.fillStyle = '#4c7a3e';
    ctx.beginPath(); ctx.ellipse(52, -6, 27, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(82, -1, 27, 9.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a6130';
    ctx.beginPath(); ctx.ellipse(84, 7, 25, 6.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff8e8';
    for (let i = 0; i < 6; i++) {
      const dx = 66 + i * 8;
      ctx.beginPath();
      ctx.moveTo(dx, 4); ctx.lineTo(dx + 4.6, 4); ctx.lineTo(dx + 2.3, 10.5);
      ctx.closePath(); ctx.fill();
    }
    // narinas e olhos saltados
    ctx.fillStyle = '#223d1f';
    ellipse(102, -6, 2.6, 2); ctx.fill();
    ellipse(94, -8, 2.4, 1.8); ctx.fill();
    for (const ex of [40, 56]) {
      ctx.fillStyle = '#4c7a3e';
      ellipse(ex, -19, 7.5, 6.5); ctx.fill();
      ctx.fillStyle = '#f2d24b';
      ellipse(ex, -20, 4.6, 4.6); ctx.fill();
      ctx.fillStyle = '#17202a';
      ellipse(ex + 1, -20, 1.8, 3.6); ctx.fill();
    }
    ctx.restore();
  }
}

// Donut: faixa de lama da margem exposta quando a água cai pela metade.
function drawLowWater(now) {
  if (game.waterLevel <= 0.01) return;
  const drop = waterDropPx();
  const top = L.waterTop;
  const bottom = top + drop + 26;
  ctx.save();
  const mud = ctx.createLinearGradient(0, top - 6, 0, bottom + 30);
  mud.addColorStop(0, '#a06a38');
  mud.addColorStop(0.55, '#8a5a30');
  mud.addColorStop(1, 'rgba(122,82,44,0)');
  ctx.fillStyle = mud;
  ctx.globalAlpha = 0.92 * game.waterLevel;
  ctx.beginPath();
  ctx.moveTo(0, top);
  ctx.quadraticCurveTo(W * 0.33, top + 14, W * 0.67, top + 2);
  ctx.quadraticCurveTo(W * 0.87, top - 4, W, top + 6);
  ctx.lineTo(W, bottom);
  ctx.quadraticCurveTo(W * 0.7, bottom + 18 + Math.sin(now / 700) * 3, W * 0.4, bottom + 8);
  ctx.quadraticCurveTo(W * 0.15, bottom + 16, 0, bottom + 4);
  ctx.closePath(); ctx.fill();
  // lama rachada e poças
  const rnd = seeded(31337);
  ctx.strokeStyle = 'rgba(60,36,16,.5)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 42; i++) {
    const x = rnd() * W, y = top + 12 + rnd() * Math.max(10, drop - 8);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 12 + rnd() * 22, y + rand(-4, 4));
    ctx.lineTo(x + 22 + rnd() * 26, y + rand(-6, 8));
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(87,196,189,.55)';
  for (let i = 0; i < 9; i++) {
    const x = rnd() * W, y = top + 18 + rnd() * Math.max(10, drop - 14);
    ctx.beginPath(); ctx.ellipse(x, y, 16 + rnd() * 30, 4 + rnd() * 4, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// Pescador desenhado (reserva enquanto a arte nova carrega): cocar azul
// escuro detalhado, pintura com grafismos, colar de sementes de
// pau-brasil (vermelhas) e tento (pretas), olhos seguindo a isca.
function drawFishermanDesenhado(now) {
  // ABDUÇÃO DO CORGI: o pescador é levado junto — sobe girando no
  // feixe, vai embora com a nave e no fim é devolvido SOZINHO pra margem.
  const pose = ufoFisherPose();
  const lift = pose ? pose.lift : 0;
  // expressão vigente; subindo no feixe é pânico, aconteça o que acontecer
  const react = lift > 0.04 ? 'panico'
    : (game.react && now < game.react.until ? game.react.kind : null);
  const bounce = react === 'festa' ? Math.abs(Math.sin(now / 170)) * 9
    : react === 'panico' ? Math.abs(Math.sin(now / 90)) * 3
    : Math.sin(now / 900) * 1.6;
  const lean = (react === 'triste' || react === 'frustrado') ? 0.07
    : react === 'susto' ? 0.10
    : react === 'raiva' ? -0.05
    : react === 'panico' ? Math.sin(now / 110) * 0.08
    : 0.02;
  const x = pose ? pose.x : L.fisherman.x;
  const feetY = pose && lift > 0
    ? pose.feetY + Math.sin(now / 320) * 7 * lift
    : L.fisherman.feetY - bounce;

  const flip = L.fisherman.flip || 1; // -1: virado pro rio no retrato
  // OLHAR NA ISCA: as pupilas acompanham o anzol/isca na água (na
  // abdução, olham pra nave). Suavizado pra não tremer a cada frame.
  const lookTarget = lift > 0.04 ? ufoShipPos() : game.lure;
  const headWorldX = x + 2 * flip * L.fisherman.scale;
  const headWorldY = feetY - 164 * L.fisherman.scale;
  const lookGoalX = clamp((lookTarget.x - headWorldX) * flip / 95, -2.7, 2.7);
  const lookGoalY = clamp((lookTarget.y - headWorldY) / 120, -2.0, 2.6);
  fisherLook.x += (lookGoalX - fisherLook.x) * 0.18;
  fisherLook.y += (lookGoalY - fisherLook.y) * 0.18;
  // sombra (some conforme ele sobe no feixe)
  ctx.fillStyle = 'rgba(30,16,4,' + (0.35 * (1 - lift)).toFixed(3) + ')';
  ellipse(x + 6 * flip, L.fisherman.feetY + 4, 52 * (1 - lift * 0.5), 9); ctx.fill();

  ctx.save();
  if (pose) ctx.globalAlpha = pose.alpha;
  ctx.translate(x, feetY);
  const poseScale = pose ? pose.scaleMul : 1;
  ctx.scale(L.fisherman.scale * flip * poseScale, L.fisherman.scale * poseScale); // protagonista da cena
  ctx.rotate(lean * flip + (pose ? pose.spin : 0) * Math.sin(now / 420) * 0.16); // girando no feixe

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
  } else if (react === 'panico' || react === 'surpresa') {
    // braços pra cima, se debatendo (pânico) ou de surpresa (fisgou!)
    const flail = react === 'panico' ? Math.sin(now / 70) * 16 : Math.sin(now / 160) * 5;
    ctx.beginPath(); ctx.moveTo(-19, -134); ctx.quadraticCurveTo(-48, -158, -56, -188 + flail); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(19, -134); ctx.quadraticCurveTo(48, -158, 56, -188 - flail); ctx.stroke();
    ctx.fillStyle = skinDark;
    ellipse(-56, -192 + flail, 7.4, 7.4); ctx.fill();
    ellipse(56, -192 - flail, 7.4, 7.4); ctx.fill();
  } else if (react === 'raiva') {
    // punho tremendo pro ladrão do cesto (macaco/pássaros)
    const shake = Math.sin(now / 45) * 3;
    ctx.beginPath(); ctx.moveTo(-19, -134); ctx.quadraticCurveTo(-40, -118, -34, -96); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(19, -134); ctx.quadraticCurveTo(54, -140, 72 + shake, -156); ctx.stroke();
    ctx.fillStyle = skinDark;
    ellipse(74 + shake, -158, 8, 8); ctx.fill();
  } else if (react === 'susto') {
    // aponta assustado pra confusão no rio
    ctx.beginPath(); ctx.moveTo(-19, -134); ctx.quadraticCurveTo(-34, -112, -22, -92); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(19, -134); ctx.quadraticCurveTo(52, -128, 74, -112); ctx.stroke();
    ctx.fillStyle = skinDark;
    ellipse(78, -110, 7.4, 7.4); ctx.fill();
  } else if (react === 'triste' || react === 'frustrado') {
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
  const headY = -164 + ((react === 'triste' || react === 'frustrado') ? 5 : 0);
  const headTilt = react === 'susto' ? 0.16
    : (react === 'triste' || react === 'frustrado') ? 0.1
    : react === 'raiva' ? -0.06
    : fisherLook.x * 0.022; // cabecinha acompanha o olhar pra isca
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
  // olhos conforme a reação — pupilas seguindo a isca (fisherLook),
  // com piscadinha de vez em quando pra ele parecer vivo
  const blinking = !react && (now % 3400) < 115;
  if (react === 'festa' || react === 'aliviado' || blinking) {
    // olhinhos fechados de alegria/alívio (ou piscando)
    ctx.strokeStyle = '#1c1208'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      if (blinking) { ctx.moveTo(s * 9 - 4.6, -5); ctx.lineTo(s * 9 + 4.6, -5); }
      else ctx.arc(s * 9, -4, 5, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    }
  } else {
    const wide = (react === 'panico' || react === 'surpresa') ? 1.35
      : react === 'susto' ? 1.18 : 1;
    const narrow = react === 'raiva' ? 0.55 : 1; // olho apertado de raiva
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#fff';
      ellipse(s * 9, -5, 5.2 * wide, 5.4 * wide * narrow); ctx.fill();
      ctx.fillStyle = '#1c1208';
      ellipse(s * 9 + fisherLook.x,
        -5 + fisherLook.y + ((react === 'triste' || react === 'frustrado') ? 1.2 : 0),
        2.7, 3.1 * narrow); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ellipse(s * 9 + fisherLook.x + 0.9, -6.2 + fisherLook.y, 0.9, 0.9); ctx.fill();
    }
  }
  // sobrancelhas: cada expressão tem a sua
  ctx.strokeStyle = '#241611'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    if (react === 'raiva') { // V de bravo, descendo pro meio
      ctx.moveTo(s * 3.4, -10.5); ctx.lineTo(s * 15, -16);
    } else if (react === 'panico' || react === 'surpresa' || react === 'susto') { // erguidas
      ctx.moveTo(s * 4, -19); ctx.lineTo(s * 15, -20);
    } else if (react === 'triste' || react === 'frustrado') { // caídas, pontinha pra cima no meio
      ctx.moveTo(s * 4, -16.5); ctx.lineTo(s * 15, -12.5);
    } else if (react === 'festa' || react === 'feliz' || react === 'aliviado') {
      ctx.moveTo(s * 4, -16); ctx.lineTo(s * 15, -17);
    } else if (game.hooked) { // concentração puxando o peixe
      ctx.moveTo(s * 4, -11.6); ctx.lineTo(s * 15, -14.6);
    } else {
      ctx.moveTo(s * 4, -14); ctx.lineTo(s * 15, -15);
    }
    ctx.stroke();
  }
  // gotinhas de suor no pânico/frustração; veiazinha de raiva na testa
  if (react === 'panico' || react === 'frustrado') {
    ctx.fillStyle = 'rgba(150,220,255,.92)';
    for (const s of [-1, 1]) {
      const dy = ((now / 9 + (s > 0 ? 14 : 0)) % 26);
      ctx.beginPath();
      ctx.ellipse(s * 25, -12 + dy, 2.6, 3.8, s * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (react === 'raiva') {
    ctx.strokeStyle = '#c1272d'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(15, -24); ctx.lineTo(19, -19); ctx.lineTo(15, -14);
    ctx.moveTo(23, -24); ctx.lineTo(19, -19); ctx.lineTo(23, -14);
    ctx.stroke();
  }
  // nariz e boca
  ctx.strokeStyle = 'rgba(70,40,18,.8)';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(2, -1); ctx.quadraticCurveTo(5, 5, 1, 7); ctx.stroke();
  if (react === 'festa') {
    // bocão aberto comemorando
    ctx.fillStyle = '#6e2a1a';
    ctx.beginPath();
    ctx.ellipse(2, 14, 8.4, 6.4, 0, 0, Math.PI);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff';
    rr(-5, 13.4, 14, 3.6, 1.8); ctx.fill();
  } else if (react === 'panico') {
    // grito de pânico na abdução
    ctx.fillStyle = '#5e2113';
    ellipse(3, 15, 6.4, 8.6); ctx.fill();
    ctx.fillStyle = '#e88a9a';
    ellipse(3, 19.5, 4, 3); ctx.fill();
  } else if (react === 'surpresa' || react === 'susto') {
    ctx.fillStyle = '#6e2a1a';
    ellipse(3, 14, 5, 6.4); ctx.fill();
  } else if (react === 'raiva') {
    // dentes cerrados
    ctx.fillStyle = '#fff';
    rr(-4, 11.5, 13, 6, 2); ctx.fill();
    ctx.strokeStyle = '#4a2a16'; ctx.lineWidth = 2;
    rr(-4, 11.5, 13, 6, 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2.5, 11.5); ctx.lineTo(2.5, 17.5); ctx.stroke();
  } else if (react === 'triste' || react === 'frustrado') {
    ctx.strokeStyle = '#4a2a16'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(2, 20, 7, Math.PI * 1.18, Math.PI * 1.82); ctx.stroke();
  } else if (react === 'feliz' || react === 'aliviado') {
    ctx.strokeStyle = '#4a2a16'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(2, 9, 9, Math.PI * 0.14, Math.PI * 0.86); ctx.stroke();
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

  return {
    hand: { x: x + 38 * L.fisherman.scale * flip, y: feetY - 96 * L.fisherman.scale },
    rodTip: null,
    bowPose: {
      elbowBack: { x: x - 24 * L.fisherman.scale * flip, y: feetY - 118 * L.fisherman.scale },
      elbowFront: { x: x + 24 * L.fisherman.scale * flip, y: feetY - 122 * L.fisherman.scale },
      head: { x: x + 2 * flip * L.fisherman.scale, y: feetY - 164 * L.fisherman.scale },
      flip, height: 250 * L.fisherman.scale
    }
  };
}

// Personagem principal: arte do Tahw (img/pescador.png). A âncora é o
// centro do corpo nos pés; no retrato ele é espelhado pra pescar pro
// rio (esquerda) e na paisagem fica virado pra direita. O rosto é
// desenhado sobre a arte nas coordenadas dela (drawPescadorFace):
// pupilas seguindo o anzol, piscada, sobrancelhas e boca por expressão,
// com os efeitos (exclamação, suor, veia, corações) como reforço; o
// corpinho também inclina de leve na direção da isca.
const PESCADOR_ARTE = {
  anchorX: 0.354,      // centro do corpo na largura da arte
  handDX: 0.167,       // mão da frente, em fração da largura
  handDY: 0.404,       // mão da frente, em fração da altura acima dos pés
  rodTipDX: 0.633,     // ponta da vara dele
  rodTipDY: 0.632,
  headDX: 0.021,       // centro da cabeça
  headDY: 0.699
};
// Rosto animado sobre a arte do pescador, nas coordenadas da própria
// arte (frações da largura/altura de img/pescador.png, medidas nos
// olhos/boca/sobrancelhas originais). Os olhos originais são cobertos
// pela parte branca nova — assim a pupila móvel não duplica — e
// sobrancelhas/boca são retocadas com a cor da pele antes de redesenhar.
// Desenha dentro do mesmo transform da arte (espelho/rotação/escala).
const PESCADOR_ROSTO = {
  olhos: [ // olho maior (esquerda da arte) e olho menor (direita)
    { cx: 0.3265, cy: 0.3395, rx: 0.0285, ry: 0.0275, sobrY: 0.2925, sobrRx: 0.037 },
    { cx: 0.4110, cy: 0.3325, rx: 0.0200, ry: 0.0275, sobrY: 0.2855, sobrRx: 0.026 }
  ],
  boca: { cx: 0.3745, cy: 0.3865 }
};
function drawPescadorFace(now, react, width, height) {
  const X = (fx) => (fx - PESCADOR_ARTE.anchorX) * width;
  const Y = (fy) => (fy - 1) * height;
  const u = height / 292; // unidade da arte no tamanho de referência
  const pele = ctx.createRadialGradient(X(0.365), Y(0.345), 2, X(0.365), Y(0.345), height * 0.11);
  pele.addColorStop(0, '#f6873f');
  pele.addColorStop(0.6, '#ee7434');
  pele.addColorStop(1, '#e96a2e');
  const traco = '#241611';
  // piscada de vez em quando, quando ele está tranquilo
  const cicloPiscada = now % 3400;
  const piscada = (!react || react === 'feliz' || react === 'aliviado') && cicloPiscada < 130
    ? Math.sin(cicloPiscada / 130 * Math.PI) : 0;
  const esforco = !react && (game.hooked || (bowActive() && bowPullState(now).pull > 0.65)); // puxando peixe/corda: concentração
  const arregalo = react === 'panico' ? 1.22
    : (react === 'surpresa' || react === 'susto') ? 1.12 : 1;
  const palpebra = Math.max(piscada,
    react === 'festa' ? 1
    : react === 'aliviado' ? 0.45
    : react === 'raiva' ? 0.38
    : (react === 'frustrado' || react === 'triste') ? 0.30
    : esforco ? 0.18
    : react === 'feliz' ? 0.08 : 0);
  // pupila segue o anzol/isca (fisherLook já vem suavizado e no
  // sentido da arte, mesmo espelhado no retrato)
  const olharX = clamp(fisherLook.x, -2.7, 2.7) / 2.7;
  const olharY = clamp(fisherLook.y, -2.0, 2.6) / 2.6;

  for (const olho of PESCADOR_ROSTO.olhos) {
    const cx = X(olho.cx), cy = Y(olho.cy);
    const rx = olho.rx * width * arregalo, ry = olho.ry * height * arregalo;
    const dentro = olho.cx < 0.37 ? 1 : -1; // lado de dentro do rosto
    // retoque: apaga a sobrancelha original com a pele
    ctx.fillStyle = pele;
    ctx.beginPath();
    ctx.ellipse(cx, Y(olho.sobrY), olho.sobrRx * width * 1.12, height * 0.016, 0, 0, Math.PI * 2);
    ctx.fill();
    // sobrancelha da expressão
    const sobe = (react === 'surpresa' || react === 'susto' || react === 'panico') ? -0.009
      : (react === 'feliz' || react === 'festa') ? -0.004 : 0;
    const pontaDentro = react === 'raiva' ? 0.010
      : (react === 'frustrado' || react === 'triste') ? -0.009
      : esforco ? 0.005 : 0;
    const pontaFora = react === 'raiva' ? -0.002
      : (react === 'frustrado' || react === 'triste') ? 0.004 : 0;
    ctx.strokeStyle = traco;
    ctx.lineWidth = 3.4 * u; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - dentro * olho.sobrRx * width, Y(olho.sobrY + sobe + pontaFora));
    ctx.quadraticCurveTo(cx, Y(olho.sobrY + sobe - 0.007),
      cx + dentro * olho.sobrRx * width, Y(olho.sobrY + sobe + pontaDentro));
    ctx.stroke();
    // olho: parte branca nova cobre o olho original (sem duplicar)
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = traco; ctx.lineWidth = 1.8 * u;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.clip();
    if (palpebra < 0.98) {
      const encolhe = (react === 'panico' || react === 'susto') ? 0.55 : 1;
      const px = cx + olharX * rx * 0.34, py = cy + olharY * ry * 0.30;
      ctx.fillStyle = '#17110d';
      ctx.beginPath();
      ctx.ellipse(px, py, rx * 0.62 * encolhe, ry * 0.78 * encolhe, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.95)'; // brilhinho no olho
      ctx.beginPath();
      ctx.ellipse(px - rx * 0.20, py - ry * 0.30, rx * 0.16, ry * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (palpebra > 0.02) {
      // pálpebra descendo (piscada, festa, raiva, tristeza…), inclinada
      // conforme a expressão: raiva abaixa por dentro, triste por fora
      const inclinacao = react === 'raiva' ? -dentro * ry * 0.55
        : (react === 'frustrado' || react === 'triste') ? dentro * ry * 0.4 : 0;
      const topo = cy - ry - 1, base = cy - ry + palpebra * ry * 2;
      ctx.fillStyle = pele;
      ctx.beginPath();
      ctx.moveTo(cx - rx - 1, topo);
      ctx.lineTo(cx + rx + 1, topo);
      ctx.lineTo(cx + rx + 1, base - inclinacao);
      ctx.lineTo(cx - rx - 1, base + inclinacao);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = traco; ctx.lineWidth = 1.8 * u;
      ctx.beginPath();
      if (palpebra > 0.98) { // olho fechado de festa/piscada: arco de alegria
        ctx.moveTo(cx - rx * 0.85, cy + ry * 0.12);
        ctx.quadraticCurveTo(cx, cy - ry * 0.55, cx + rx * 0.85, cy + ry * 0.12);
      } else {
        ctx.moveTo(cx - rx, base + inclinacao);
        ctx.quadraticCurveTo(cx, base + ry * 0.22, cx + rx, base - inclinacao);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // boca: retoque com a pele apaga o sorriso original e redesenha
  const bx = X(PESCADOR_ROSTO.boca.cx), by = Y(PESCADOR_ROSTO.boca.cy);
  ctx.fillStyle = pele;
  ctx.beginPath();
  ctx.ellipse(bx, by, width * 0.034, height * 0.016, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = traco; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const bocaAberta = (rxFrac, ryFrac, dentes) => {
    const rx = width * rxFrac, ry = height * ryFrac;
    ctx.fillStyle = '#6e2412'; ctx.lineWidth = 1.8 * u;
    ctx.beginPath(); ctx.ellipse(bx, by + ry * 0.25, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.ellipse(bx, by + ry * 0.25, rx, ry, 0, 0, Math.PI * 2); ctx.clip();
    if (dentes) { ctx.fillStyle = '#ffffff'; ctx.fillRect(bx - rx, by + ry * 0.25 - ry, rx * 2, ry * 0.55); }
    ctx.fillStyle = '#e86a7a'; // língua
    ctx.beginPath(); ctx.ellipse(bx, by + ry * 1.05, rx * 0.62, ry * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };
  if (react === 'panico') bocaAberta(0.016, 0.026, true); // grito de pânico
  else if (react === 'festa') bocaAberta(0.024, 0.020, true); // risada de festa
  else if (react === 'feliz') bocaAberta(0.020, 0.014, false); // sorriso aberto
  else if (react === 'surpresa') bocaAberta(0.010, 0.014, false); // boca em O
  else if (react === 'susto') bocaAberta(0.008, 0.010, false); // o pequenininho
  else if (react === 'raiva' || esforco) {
    // dentes cerrados
    const rx = width * 0.021, ry = height * 0.009;
    ctx.fillStyle = '#ffffff'; ctx.lineWidth = 1.8 * u;
    rr(bx - rx, by - ry, rx * 2, ry * 2, ry * 0.7);
    ctx.fill(); ctx.stroke();
    ctx.lineWidth = 1.1 * u;
    ctx.beginPath();
    ctx.moveTo(bx - rx, by); ctx.lineTo(bx + rx, by);
    for (const k of [-0.5, 0, 0.5]) { ctx.moveTo(bx + k * rx, by - ry); ctx.lineTo(bx + k * rx, by + ry); }
    ctx.stroke();
  } else if (react === 'frustrado' || react === 'triste') {
    ctx.lineWidth = 2.3 * u; // boca pra baixo
    ctx.beginPath();
    ctx.moveTo(bx - width * 0.020, by + height * 0.008);
    ctx.quadraticCurveTo(bx, by - height * 0.008, bx + width * 0.020, by + height * 0.008);
    ctx.stroke();
  } else {
    ctx.lineWidth = 2.3 * u; // sorriso tranquilo (normal/aliviado)
    const abre = react === 'aliviado' ? 0.008 : 0.011;
    ctx.beginPath();
    ctx.moveTo(bx - width * 0.024, by - height * 0.003);
    ctx.quadraticCurveTo(bx, by + height * abre, bx + width * 0.024, by - height * 0.004);
    ctx.stroke();
  }
}
function drawFishermanArte(now) {
  const pose = ufoFisherPose();
  const lift = pose ? pose.lift : 0;
  const react = lift > 0.04 ? 'panico'
    : (game.react && now < game.react.until ? game.react.kind : null);
  const flip = L.fisherman.flip || 1;
  const poseScale = pose ? pose.scaleMul : 1;
  const height = 292 * L.fisherman.scale * poseScale;
  // Super GG: arte SEM vara (braços animados por cima segurando o arco)
  const arte = bowActive() && lift <= 0.04 && pescadorArcoImg.complete && pescadorArcoImg.naturalWidth > 0
    ? pescadorArcoImg : pescadorImg;
  const width = height * (arte.naturalWidth / arte.naturalHeight);
  // balanço, pulinho de festa, tremidinha de raiva/pânico, susto que pula
  const bounce = react === 'festa' ? Math.abs(Math.sin(now / 170)) * 10
    : react === 'panico' ? Math.abs(Math.sin(now / 90)) * 3
    : react === 'susto' ? 7
    : Math.sin(now / 900) * 1.6;
  const trembleX = react === 'raiva' ? Math.sin(now / 45) * 2.4
    : react === 'panico' ? Math.sin(now / 60) * 2
    : 0;
  const x = (pose ? pose.x : L.fisherman.x) + trembleX;
  const feetY = pose && lift > 0
    ? pose.feetY + Math.sin(now / 320) * 7 * lift
    : L.fisherman.feetY - bounce;
  // olhar/corpo na direção da isca (na abdução, pra nave), suavizado
  const lookTarget = lift > 0.04 ? ufoShipPos() : game.lure;
  const headWorldX = x + PESCADOR_ARTE.headDX * width * flip;
  const headWorldY = feetY - PESCADOR_ARTE.headDY * height;
  const lookGoalX = clamp((lookTarget.x - headWorldX) * flip / 95, -2.7, 2.7);
  const lookGoalY = clamp((lookTarget.y - headWorldY) / 120, -2.0, 2.6);
  fisherLook.x += (lookGoalX - fisherLook.x) * 0.18;
  fisherLook.y += (lookGoalY - fisherLook.y) * 0.18;
  // arremesso: o corpo gira pra trás e lança pra frente junto com a vara
  const castT = (now - game.castAt) / 720;
  let castSwing = 0;
  if (castT >= 0 && castT < 1 && !bowActive()) {
    castSwing = castT < 0.38 ? -0.10 * (castT / 0.38)
      : -0.10 + 0.16 * ((castT - 0.38) / 0.62);
  }
  const lean = (react === 'triste' || react === 'frustrado') ? 0.06
    : react === 'susto' ? -0.05
    : react === 'raiva' ? 0.05
    : react === 'panico' ? Math.sin(now / 110) * 0.09
    : game.hooked ? -0.045 - game.tension / 100 * 0.05 // puxando o peixe, corpo pra trás
    : fisherLook.x * 0.012; // inclina de leve pra onde está a isca
  const angle = (lean + castSwing) * flip
    + (pose ? pose.spin : 0) * Math.sin(now / 420) * 0.16; // girando no feixe
  const pop = react === 'festa' ? 1 + Math.abs(Math.sin(now / 170)) * 0.045
    : react === 'susto' || react === 'surpresa' ? 1.05
    : 1;
  // sombra (some conforme ele sobe no feixe)
  ctx.fillStyle = 'rgba(30,16,4,' + (0.35 * (1 - lift)).toFixed(3) + ')';
  ellipse(L.fisherman.x + 6 * flip, L.fisherman.feetY + 4, 54 * (1 - lift * 0.5), 9); ctx.fill();

  ctx.save();
  if (pose) ctx.globalAlpha = pose.alpha;
  ctx.translate(x, feetY);
  ctx.rotate(angle);
  ctx.scale(flip * pop, pop);
  ctx.drawImage(arte, -PESCADOR_ARTE.anchorX * width, -height, width, height);
  drawPescadorFace(now, react, width, height); // olhos/boca/sobrancelhas sobre a arte
  ctx.restore();

  // ponto da arte (mão/ponta da vara/cabeça) no mundo, com a mesma
  // rotação/espelho — a linha e o arco nascem no lugar certo
  const point = (dxFrac, dyFrac) => {
    const lx = dxFrac * width * flip * pop;
    const ly = -dyFrac * height * pop;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    return { x: x + lx * cos - ly * sin, y: feetY + lx * sin + ly * cos };
  };
  const hand = point(PESCADOR_ARTE.handDX, PESCADOR_ARTE.handDY);
  const rodTip = point(PESCADOR_ARTE.rodTipDX, PESCADOR_ARTE.rodTipDY);
  const head = point(PESCADOR_ARTE.headDX, PESCADOR_ARTE.headDY);
  drawFisherExpressionFx(now, react, head, flip, height);
  // cotovelos da arte sem vara: os braços animados do arco nascem aqui
  const bowPose = {
    elbowBack: point(-0.120, 0.441),   // cotovelo de trás (puxa a corda)
    elbowFront: point(0.096, 0.471),   // cotovelo da frente (segura o arco)
    head, flip, height
  };
  return { hand, rodTip, bowPose };
}
// Expressões como efeitos sobre a arte, ao lado do rosto (pro lado do rio)
function drawFisherExpressionFx(now, react, head, flip, height) {
  const s = height / 292;
  const fx = head.x + flip * 58 * s;
  const fy = head.y - 34 * s;
  ctx.save();
  ctx.textAlign = 'center';
  if (react === 'surpresa' || react === 'susto' || react === 'panico') {
    const pulse = 1 + Math.sin(now / 90) * 0.16;
    ctx.font = '900 ' + Math.round(44 * s * pulse) + 'px system-ui, sans-serif';
    ctx.lineWidth = 6 * s; ctx.strokeStyle = 'rgba(90,20,8,.9)';
    ctx.strokeText('!', fx, fy);
    ctx.fillStyle = react === 'panico' ? '#ff4d2e' : '#ffc93c';
    ctx.fillText('!', fx, fy);
  }
  if (react === 'feliz' || react === 'festa' || react === 'aliviado') {
    ctx.font = Math.round(26 * s) + 'px system-ui, sans-serif';
    for (let i = 0; i < 3; i++) {
      const rise = ((now / 14 + i * 22) % 52) * s;
      ctx.globalAlpha = 1 - rise / (58 * s);
      ctx.fillText(react === 'aliviado' ? '✨' : '💖',
        fx + flip * (i - 1) * 20 * s, fy - rise);
    }
    ctx.globalAlpha = 1;
  }
  if (react === 'panico' || react === 'frustrado' || react === 'triste') {
    ctx.fillStyle = 'rgba(150,220,255,.95)';
    for (const side of [-1, 1]) {
      const dy = ((now / 9 + (side > 0 ? 14 : 0)) % 30) * s;
      ctx.beginPath();
      ctx.ellipse(head.x + side * 40 * s, head.y - 16 * s + dy,
        4 * s, 6 * s, side * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (react === 'raiva') {
    // veiazinha pulsando na testa + fumacinha
    const pulse = 1 + Math.sin(now / 80) * 0.2;
    ctx.strokeStyle = '#c1272d'; ctx.lineWidth = 3.4 * s; ctx.lineCap = 'round';
    const vx = head.x + flip * 26 * s, vy = head.y - 40 * s;
    ctx.beginPath();
    ctx.moveTo(vx - 7 * s * pulse, vy - 8 * s); ctx.lineTo(vx, vy);
    ctx.lineTo(vx - 7 * s * pulse, vy + 8 * s);
    ctx.moveTo(vx + 7 * s * pulse, vy - 8 * s); ctx.lineTo(vx, vy);
    ctx.lineTo(vx + 7 * s * pulse, vy + 8 * s);
    ctx.stroke();
    ctx.font = Math.round(24 * s) + 'px system-ui, sans-serif';
    ctx.fillText('💢', fx, fy - 8 * s);
  }
  if (!react && game.hooked) {
    // concentração puxando o peixe: risquinhos de esforço
    ctx.strokeStyle = 'rgba(255,227,174,.9)';
    ctx.lineWidth = 3 * s; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a = -0.7 + i * 0.55 + Math.sin(now / 120) * 0.05;
      ctx.beginPath();
      ctx.moveTo(fx + Math.cos(a) * 10 * s, fy + Math.sin(a) * 10 * s);
      ctx.lineTo(fx + Math.cos(a) * 24 * s, fy + Math.sin(a) * 24 * s);
      ctx.stroke();
    }
  }
  ctx.restore();
}
function drawFisherman(now) {
  // arte nova é o personagem; o desenhado só aparece enquanto ela carrega
  if (pescadorImg.complete && pescadorImg.naturalWidth > 0) return drawFishermanArte(now);
  return drawFishermanDesenhado(now);
}

// Braços animados do arco (a arte pescador_arco.png não tem vara nem
// antebraços): o da frente estica segurando a empunhadura e o de trás
// PUXA a corda até perto do peito, segura mirando e solta ao atirar.
function drawBowArm(from, joint, to, s, braceletAt) {
  const skin = '#d86c32', outline = '#2a1a10';
  const trace = (width, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo(joint.x, joint.y, to.x, to.y);
    ctx.stroke();
  };
  trace(23 * s, outline);       // contorno cartoon, igual ao da arte
  trace(17 * s, skin);          // pele
  // luz por cima do braço
  ctx.strokeStyle = 'rgba(255,196,140,.55)'; ctx.lineWidth = 5 * s; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(from.x, from.y - 4 * s);
  ctx.quadraticCurveTo(joint.x, joint.y - 4 * s, to.x, to.y - 4 * s);
  ctx.stroke();
  // pulseira de grafismo no pulso (preta com desenhos brancos, como a arte)
  if (braceletAt) {
    const dx = to.x - joint.x, dy = to.y - joint.y;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d, uy = dy / d;
    const bx = to.x - ux * 15 * s, by = to.y - uy * 15 * s;
    ctx.strokeStyle = '#1d1d24'; ctx.lineWidth = 20 * s; ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(bx - ux * 7 * s, by - uy * 7 * s);
    ctx.lineTo(bx + ux * 7 * s, by + uy * 7 * s);
    ctx.stroke();
    ctx.fillStyle = '#f4f1de';
    for (const k of [-4.5, 0, 4.5]) {
      ctx.beginPath();
      ctx.ellipse(bx + ux * k * s, by + uy * k * s, 2.2 * s, 2.2 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
function drawBowFist(x, y, s, angle) {
  // mãozinha fechada segurando (empunhadura do arco / corda)
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#d86c32';
  ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 2.6 * s;
  ctx.beginPath(); ctx.ellipse(0, 0, 11.5 * s, 10 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 1.8 * s; // dedinhos enrolados
  for (const k of [-5.5, 0, 5.5]) {
    ctx.beginPath();
    ctx.moveTo(k * s, -8 * s);
    ctx.quadraticCurveTo((k + 2.5) * s, 0, k * s, 8 * s);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBowAndArrows(now, hand, bowPose) {
  // Arco e flecha (Super GG): SEM vara — arte sem vara, braços animados
  // puxando a corda, mira vermelha no alvo. Soltar o dedo / X azul atira.
  const aim = game.lure;
  const pose = bowPose || { elbowBack: hand, elbowFront: hand, flip: 1, height: 292 };
  const s = pose.height / 292;
  const elbowFront = pose.elbowFront, elbowBack = pose.elbowBack;
  const angle = Math.atan2(aim.y - elbowFront.y, aim.x - elbowFront.x);
  const dir = { x: Math.cos(angle), y: Math.sin(angle) };
  const perp = { x: -dir.y, y: dir.x };
  const { pull, phase } = bowPullState(now);
  // tremidinha segurando a corda no máximo + vibração ao soltar
  const tremble = phase === 'mirando' ? Math.sin(now / 55) * 1.3 * s
    : phase === 'soltou' ? Math.sin(now / 16) * 2.4 * s * pull : 0;
  // empunhadura: braço da frente esticado na direção da mira
  const grip = {
    x: elbowFront.x + dir.x * 78 * s + perp.x * tremble,
    y: elbowFront.y + dir.y * 78 * s + perp.y * tremble
  };
  // pontas do arco recuam conforme a corda é puxada; arco enverga mais
  const bowLen = 64 * s;
  const tipBack = pull * 15 * s;
  const tipA = { x: grip.x + perp.x * bowLen - dir.x * tipBack, y: grip.y + perp.y * bowLen - dir.y * tipBack };
  const tipB = { x: grip.x - perp.x * bowLen - dir.x * tipBack, y: grip.y - perp.y * bowLen - dir.y * tipBack };
  // mão que puxa: acompanha a corda até perto do peito
  const nock = {
    x: grip.x - dir.x * (7 + pull * 63) * s + perp.x * tremble,
    y: grip.y - dir.y * (7 + pull * 63) * s + perp.y * tremble
  };
  const ready = now >= game.bowCooldownUntil;
  const hasArrow = phase !== 'soltou' && now >= game.bowDrawAt - 60;

  // linha pontilhada da mira
  ctx.save();
  ctx.strokeStyle = 'rgba(255,90,70,.55)';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 9]);
  ctx.beginPath();
  ctx.moveTo(grip.x + dir.x * 30 * s, grip.y + dir.y * 30 * s);
  ctx.lineTo(aim.x, aim.y);
  ctx.stroke();
  ctx.restore();

  // BRAÇOS: o de trás puxando a corda (cotovelo pra trás e pra cima),
  // o da frente esticado segurando o arco
  const drawJoint = {
    x: (elbowBack.x + nock.x) / 2 - dir.x * 22 * s,
    y: (elbowBack.y + nock.y) / 2 - 26 * s
  };
  drawBowArm(elbowBack, drawJoint, nock, s, true);
  const frontJoint = {
    x: (elbowFront.x + grip.x) / 2,
    y: (elbowFront.y + grip.y) / 2 + 9 * s
  };
  drawBowArm(elbowFront, frontJoint, grip, s, true);

  // corda (puxada até a mão de trás)
  ctx.strokeStyle = 'rgba(255,246,220,.95)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(tipA.x, tipA.y); ctx.lineTo(nock.x, nock.y); ctx.lineTo(tipB.x, tipB.y);
  ctx.stroke();
  // arco de madeira curvado (enverga com a puxada)
  const curve = (17 + pull * 17) * s;
  ctx.strokeStyle = '#7a4a22';
  ctx.lineWidth = 6.5 * s; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(tipA.x, tipA.y);
  ctx.quadraticCurveTo(grip.x + dir.x * curve, grip.y + dir.y * curve, tipB.x, tipB.y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,220,170,.55)';
  ctx.lineWidth = 2.2 * s;
  ctx.beginPath();
  ctx.moveTo(tipA.x, tipA.y);
  ctx.quadraticCurveTo(grip.x + dir.x * (curve + 3 * s), grip.y + dir.y * (curve + 3 * s), tipB.x, tipB.y);
  ctx.stroke();
  // empunhadura enrolada
  ctx.strokeStyle = '#5d3a1a'; ctx.lineWidth = 8 * s;
  ctx.beginPath();
  ctx.moveTo(grip.x - perp.x * 9 * s, grip.y - perp.y * 9 * s);
  ctx.lineTo(grip.x + perp.x * 9 * s, grip.y + perp.y * 9 * s);
  ctx.stroke();
  // flecha encaixada na corda, apontando pra mira (some ao soltar)
  if (hasArrow) {
    const len = 88 * s;
    drawArrowShape(nock.x + dir.x * len * 0.42, nock.y + dir.y * len * 0.42, angle, len);
  }
  // mãozinhas por cima: uma na empunhadura, outra segurando a corda
  drawBowFist(grip.x, grip.y, s, angle);
  drawBowFist(nock.x, nock.y, s, angle);
  // mira (retícula) pulsante no alvo
  const pulse = 1 + Math.sin(now / 180) * 0.12;
  ctx.strokeStyle = ready ? '#ff4d2e' : 'rgba(255,120,90,.5)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(aim.x, aim.y, 24 * pulse, 24 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  for (const [dx, dy] of [[0, -34], [0, 34], [-34, 0], [34, 0]]) {
    ctx.moveTo(aim.x + dx * 0.72 * pulse, aim.y + dy * 0.72 * pulse);
    ctx.lineTo(aim.x + dx * pulse, aim.y + dy * pulse);
  }
  ctx.stroke();
  ctx.fillStyle = '#ff4d2e';
  ellipse(aim.x, aim.y, 3.4, 3.4); ctx.fill();
  // flechas voando
  for (const a of arrows) drawArrowShape(a.x, a.y, Math.atan2(a.vy, a.vx), 64);
  // contagem do arco
  const secs = Math.max(0, Math.ceil((game.bowUntil - now) / 1000));
  ctx.fillStyle = 'rgba(4,33,29,.85)';
  const label = '🏹 ARCO E FLECHA · ' + secs + 's — mire e atire!';
  ctx.font = '800 15px system-ui, sans-serif';
  const tw = ctx.measureText(label).width;
  const bx = clamp(W / 2 - tw / 2 - 14, 10, W - tw - 38);
  const by = L.waterTop - 52;
  rr(bx, by, tw + 28, 34, 12); ctx.fill();
  ctx.fillStyle = '#ffe3ae';
  ctx.textAlign = 'left';
  ctx.fillText(label, bx + 14, by + 22);
}
function drawArrowShape(x, y, angle, len) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = '#8a5a30';
  ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-len * 0.42, 0); ctx.lineTo(len * 0.58, 0); ctx.stroke();
  // ponta de pedra
  ctx.fillStyle = '#cfd8dc';
  ctx.beginPath();
  ctx.moveTo(len * 0.58, -6); ctx.lineTo(len * 0.78, 0); ctx.lineTo(len * 0.58, 6);
  ctx.closePath(); ctx.fill();
  // penas vermelhas
  ctx.fillStyle = '#d63a22';
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-len * 0.42, 0);
    ctx.quadraticCurveTo(-len * 0.3, dir * 11, -len * 0.14, dir * 3);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function drawRodAndLure(now, hand, rodTip, bowPose) {
  if (bowActive()) { drawBowAndArrows(now, hand, bowPose); return; }
  // animação de arremesso: a vara gira pra trás e lança pra frente
  const castT = (now - game.castAt) / 720;
  let castSwing = 0;
  if (castT >= 0 && castT < 1) {
    castSwing = castT < 0.38
      ? -0.85 * (castT / 0.38)
      : -0.85 + 1.25 * ((castT - 0.38) / 0.62);
  }
  const baseAngle = Math.atan2(game.lure.y - hand.y, game.lure.x - hand.x);
  // Vara sempre apontando pra cima e pro lado da isca (o pescador do
  // retrato fica na direita e pesca pra esquerda).
  const toLeft = game.lure.x < hand.x;
  const angle = toLeft
    ? Math.PI - clamp(Math.PI - baseAngle, -0.5, 0.75) + 0.42 - castSwing * 0.55
    : clamp(baseAngle, -0.5, 0.75) - 0.42 + castSwing * 0.55;
  const rodLen = L.rodLen;
  const bend = game.hooked ? 0.24 + game.tension / 100 * 0.5 : game.rodBend * 0.3;
  // com a arte nova, a vara é a que ele já segura: a linha nasce na
  // ponta dela (rodTip) e não se desenha uma segunda vara por cima
  const tip = rodTip || {
    x: hand.x + Math.cos(angle) * rodLen,
    y: hand.y + Math.sin(angle) * rodLen + bend * 46
  };
  const mid = {
    x: hand.x + Math.cos(angle - bend * 0.35) * rodLen * 0.55,
    y: hand.y + Math.sin(angle - bend * 0.35) * rodLen * 0.55
  };
  if (!rodTip) {
  // vara (só no pescador desenhado de reserva)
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
  }

  // linha: frouxa sem peixe, esticada e tremendo com tensão alta
  const tensionShake = game.hooked ? Math.sin(now / 24) * (1.1 + game.tension / 100 * 2.4) : 0;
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
    ctx.fillText((game.tension > 68 ? 'CALMA… LINHA ESTICADA!' : 'FISGOU! Toque na tela') +
      ' · ' + game.pullsDone + '/' + game.pullsNeeded, bx, by - 9);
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

// Coqueiro (sabotagem): névoa turva esverdeada sobre o rio por 30s.
// É desenhada DEPOIS dos peixes (que já vêm esmaecidos) e ANTES do
// pescador/vara/isca, então só os peixes somem na turbidez — a isca
// continua bem visível pra mirar.
function drawMurkyWater(now) {
  const m = game.murkiness;
  if (m <= 0.01) return;
  ctx.save();
  // véu turvo cobrindo o rio, com a borda de cima ondulada na linha da água
  const veil = ctx.createLinearGradient(0, L.waterTop, 0, H);
  veil.addColorStop(0, 'rgba(112,124,70,' + (0.34 * m).toFixed(3) + ')');
  veil.addColorStop(0.45, 'rgba(82,96,58,' + (0.48 * m).toFixed(3) + ')');
  veil.addColorStop(1, 'rgba(52,70,44,' + (0.60 * m).toFixed(3) + ')');
  ctx.fillStyle = veil;
  ctx.beginPath();
  ctx.moveTo(0, L.waterTop + 6);
  for (let x = 0; x <= W; x += 18) {
    ctx.lineTo(x, L.waterTop + 4 + Math.sin(x / 52 + now / 900) * 4);
  }
  ctx.lineTo(W, H); ctx.lineTo(0, H);
  ctx.closePath(); ctx.fill();
  // nuvens de sedimento derivando devagar (borram o que está atrás)
  const rnd = seeded(90210);
  for (let i = 0; i < 26; i++) {
    const baseX = rnd() * (W + 240) - 120;
    const y = L.waterTop + 26 + rnd() * Math.max(60, H - L.waterTop - 70);
    const rx = 54 + rnd() * 92, ry = 13 + rnd() * 22;
    const drift = ((now / 90) * (0.35 + rnd() * 0.5) + i * 37) % (W + 320);
    const x = ((baseX + drift) % (W + 320)) - 160;
    const blob = ctx.createRadialGradient(x, y, 2, x, y, rx);
    blob.addColorStop(0, 'rgba(146,158,96,' + (0.30 * m).toFixed(3) + ')');
    blob.addColorStop(1, 'rgba(146,158,96,0)');
    ctx.fillStyle = blob;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // manchas de LAMA marrom boiando/derivando na água turva
  const rndMud = seeded(777001);
  for (let i = 0; i < 16; i++) {
    const baseX = rndMud() * (W + 260) - 130;
    const y = L.waterTop + 22 + rndMud() * Math.max(60, H - L.waterTop - 60);
    const rx = 62 + rndMud() * 96, ry = 9 + rndMud() * 13;
    const drift = ((now / 130) * (0.3 + rndMud() * 0.45) + i * 53) % (W + 340);
    const x = ((baseX + drift) % (W + 340)) - 170;
    ctx.fillStyle = 'rgba(101,72,38,' + (0.20 * m).toFixed(3) + ')';
    ellipse(x, y, rx, ry); ctx.fill();
    ctx.fillStyle = 'rgba(74,50,26,' + (0.16 * m).toFixed(3) + ')';
    ellipse(x + rx * 0.18, y + 2, rx * 0.55, ry * 0.62); ctx.fill();
  }
  // pozinhos de sedimento suspensos na água
  ctx.fillStyle = 'rgba(214,224,170,' + (0.35 * m).toFixed(3) + ')';
  const rnd2 = seeded(42424);
  for (let i = 0; i < 70; i++) {
    const x = (rnd2() * W + now / 140 * (0.4 + rnd2())) % W;
    const y = L.waterTop + 14 + rnd2() * Math.max(50, H - L.waterTop - 40) +
      Math.sin(now / 700 + i * 1.7) * 5;
    ellipse(x, y, 1.4 + rnd2() * 2.2, 1 + rnd2() * 1.4); ctx.fill();
  }
  ctx.restore();
}

// Coqueiro (continuação): CHUVA FORTE caindo e respingando no rio,
// com respingos de lama só nas bordas da tela, com moderação pra não
// tampar a pescaria. Gotas/respingos pré-calculados e desenhados em
// poucos traços por frame — sem custo de partícula nova.
const RAIN_DROPS = (() => {
  const rnd = seeded(13579);
  return Array.from({ length: 150 }, () => ({
    x: rnd(), y: rnd(), speed: 0.75 + rnd() * 0.6, len: 14 + rnd() * 17
  }));
})();
const RAIN_SPLASHES = (() => {
  const rnd = seeded(24680);
  return Array.from({ length: 30 }, () => ({ x: rnd(), y: rnd(), phase: rnd() }));
})();
const MUD_SPLATS = [ // só nas bordas/cantos, longe do centro da ação
  [0.015, 0.965, 27], [0.105, 0.995, 18], [0.975, 0.945, 31], [0.90, 0.995, 17],
  [0.008, 0.72, 13], [0.992, 0.66, 15], [0.05, 0.03, 12], [0.96, 0.025, 13]
];
function drawRainAndMud(now) {
  const m = game.murkiness;
  if (m <= 0.01) return;
  ctx.save();
  // céu de temporal: escurece um pouco a cena inteira
  ctx.fillStyle = 'rgba(28,44,54,' + (0.17 * m).toFixed(3) + ')';
  ctx.fillRect(0, 0, W, H);
  // chuva forte: dois planos de gotas inclinadas pelo vento
  const count = L.land ? RAIN_DROPS.length : 115;
  for (const [from, to, width, alpha] of [[0, count * 0.62, 1.2, 0.30], [count * 0.62, count, 2, 0.5]]) {
    ctx.strokeStyle = 'rgba(196,224,240,' + (alpha * m).toFixed(3) + ')';
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = Math.floor(from); i < to; i++) {
      const d = RAIN_DROPS[i];
      const y = (((d.y + now / 1000 * d.speed * 0.62) % 1) * (H + 50)) - 25;
      const x = d.x * (W + 90) - 45 - y * 0.10;
      ctx.moveTo(x, y);
      ctx.lineTo(x - d.len * 0.22, y + d.len);
    }
    ctx.stroke();
  }
  // respingos da chuva batendo na superfície do rio
  ctx.lineWidth = 1.6;
  for (const s of RAIN_SPLASHES) {
    const phase = (now / 620 + s.phase) % 1;
    const x = 16 + s.x * (W - 32);
    const y = L.waterTop + 12 + s.y * Math.min(150, Math.max(50, H - L.waterTop - 90));
    ctx.strokeStyle = 'rgba(220,240,250,' + ((1 - phase) * 0.55 * m).toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(x, y, 3 + phase * 13, (3 + phase * 13) * 0.32, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // lama respingada nas bordas da tela (manchas irregulares, discretas)
  for (const [fx, fy, r] of MUD_SPLATS) {
    const x = fx * W, y = fy * H;
    ctx.fillStyle = 'rgba(92,64,34,' + (0.30 * m).toFixed(3) + ')';
    ellipse(x, y, r, r * 0.72); ctx.fill();
    ellipse(x + r * 0.55, y - r * 0.28, r * 0.45, r * 0.34); ctx.fill();
    ellipse(x - r * 0.5, y + r * 0.3, r * 0.36, r * 0.27); ctx.fill();
    ctx.fillStyle = 'rgba(64,42,22,' + (0.24 * m).toFixed(3) + ')';
    ellipse(x + r * 0.12, y + r * 0.08, r * 0.52, r * 0.38); ctx.fill();
  }
  ctx.restore();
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
  // FURACÃO: a tela toda treme enquanto ele passa pelo rio.
  const shake = hurricaneActive() ? 1 : 0;
  const shakeX = shake ? (Math.random() - 0.5) * 13 : 0;
  const shakeY = shake ? (Math.random() - 0.5) * 10 : 0;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(bgCanvas, shakeX * scaleX - 10, shakeY * scaleY - 10,
    canvas.width + 20, canvas.height + 20);
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  ctx.translate(shakeX, shakeY);

  // camada viva por cima do cache
  drawSky(now, 'dynamic');
  drawForest(now, 'dynamic');
  for (const [ox, oy, os] of L.ocas) drawOca(ox, oy, os, now, 'dynamic');
  drawBankAndRiver(now, 'dynamic');
  drawAtmosphere(now, false);

  // ondinhas
  for (const r of ripples) {
    ctx.strokeStyle = 'rgba(230,255,250,' + Math.max(0, r.alpha) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.r, r.r * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawLowWater(now);
  for (const fish of fishes) drawFish(fish, now);
  drawChaosAnimals(now);
  drawCapybara(now);
  drawOtter(now);
  drawDonut(now);
  drawMiniDino(now);
  drawHurricane(now);
  drawMurkyWater(now); // coqueiro: névoa turva sobre os peixes (isca vem depois)

  // peixe voando pro cesto
  for (const f of flyingFish) {
    const t = f.t;
    const x = f.x + (BASKET_POS.x - f.x) * t;
    const y = f.y + (BASKET_POS.y - 40 - f.y) * t - Math.sin(t * Math.PI) * 120;
    const ghost = { ...f.fish, x, y, dir: BASKET_POS.x >= f.x ? 1 : -1, phase: now / 60 };
    drawFish(ghost, now, 1 - t * 0.25);
  }

  drawBasket(now);
  const { hand, rodTip, bowPose } = drawFisherman(now);
  if (!fisherAbducted()) drawRodAndLure(now, hand, rodTip, bowPose); // abduzido: sem vara
  drawBirds(now);
  drawMonkeys(now);
  drawBasketShield(now); // escudo da bengala doce por cima dos ladrões
  drawRainAndMud(now); // coqueiro: chuva forte + lama nas bordas (30s)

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
  drawCorgiUfo(now); // nave do corgi sobre o rio, por cima de tudo
}

function frame(now) {
  update(now);
  draw(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
