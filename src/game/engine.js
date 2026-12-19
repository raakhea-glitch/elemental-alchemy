// Elemental Alchemy 16-bit - engine.js
// Game loop, wave, boss, dan alur permainan.
// Dipecah dari index.backup.html (migrasi Vite); perilaku tidak diubah.
import { sfxBoss, sfxBossRoar, sfxWaveStart, startBGM } from './audio.js';
import { ARENA, ELEMENTS, ENEMY_DEFS, H, PARTICLE_COLORS, REACTION_GUIDE, UPGRADES, W, WAVE_MODS, bossTypeForWave, clamp, pick, rand, randi, zoneContains } from './constants.js';
import { addParticle, ambientDust, ambientEmbers, applyStatus, createPlayer, damageEnemy, explode, gameOver, gainXP, killEnemy, magnetizeCoins, poolStats, spawnEnemy, swordAttack, tryDash, updateDecals, spawnPosition, updateCrystals, updateEffects, updateEnemies, updateGhosts, updateNumbers, updateParticles, updatePlayer, updateProjectiles, updateShockwaves, updateSpawnQueue, updateSummons, updateWalls, updateZones, setStance, weaponFinisher, updateCoins } from './entities.js';
import { earthWallFrame, render, setBiome } from './renderer.js';
import { enableTouch, touch, touchControlRects } from './touch.js';
import { biomeForWave } from './biomes.js';
import { ALL_KEYS, SPELLS, castSpell } from './spells.js';
import { checkMeleeReaction, reactionStats, spawnArenaProps, updateProps } from './reactions.js';
import { G, decayShake } from './state.js';
import { openShop, shopRects, waveMultReset } from './relics.js';
import { bookTabRects, drawScreenUI } from './ui.js';

// Hook reaksi lingkungan untuk tebasan melee Spellblade (dash-strike).
G.onMeleePass = checkMeleeReaction;

export function pickWaveMod(n) {
  if (n < 3 || n % 5 === 0) return null;
  const pool = WAVE_MODS.filter(m => m.id !== G.lastModId);
  const m = pick(pool);
  G.lastModId = m.id;
  return m;
}
export function startRun(forceClass) {
  // TODO: Re-enable Spellblade later.
  // Keluar dari Training: seluruh state khusus latihan dibersihkan.
  G.training = false; G.trainingBook = false; G.trainingNoCd = true; G.pendingTrainingCast = null;
  G.trainingDmg = []; G.trainingTotal = 0; G.trainingLastCast = null; G.trainingLastReact = null;
  const cls = (typeof forceClass === 'string' && forceClass) ? forceClass : 'alchemist';
  G.selectedClass = 'alchemist';
  G.player = createPlayer(cls);
  G.enemies = []; G.projectiles = []; G.particles = []; G.zones = []; G.spellWalls = [];
  G.crystals = []; G.numbers = []; G.summons = []; G.effects = []; G.shockwaves = []; G.decals = []; G.props = [];
  G.spawnQueue = [];
  G.waveMod = null; G.lastModId = null;
  G.bookTab = 'resep';
  G.ghosts = [];
  G.screenFlash = null;
  G.hurtFlash = 0;
  G.inputBuffer = null;
  G.hoveredEnemy = null;
  G.lockedTarget = null;
  G.found = new Set();
  G.stats = { kills: 0, casts: 0, damage: 0 };
  G.wave = 0; G.waveCooldown = 1.2; G.pendingLevels = 0; G.upgradeChoices = []; G.uiCards = [];
  G.shake = 0; G.camKickX = 0; G.camKickY = 0; G.zoomPunch = 0; G.hitStop = 0;
  G.castSeq = 0; G.castTier = 0; G.comboN = 0; G.comboT = 0; G.comboPop = 0;
  // Roguelite reset penuh: relic, gold, reroll, multiplier wave, koin, buff brew.
  G.gold = 0; G.relics = []; G.coins = []; G.shop = null; G.shopDoneWave = 0;
  G.waveMultStacks = 0; G.brewBuffT = 0; G.lastRecipeKey = null;
  G.biome = 'moss_dungeon'; G.biomeFadeT = 0;
  G.overlayOpenedAt = 0;
  // Grace period overlay: 500ms di permainan normal; 0 di suite debug agar deterministik.
  G.overlayLockMs = (typeof window !== 'undefined' && window.__EA_DEBUG) ? 0 : 500;
  setBiome('moss_dungeon', true); // restart selalu kembali ke Dungeon Batu Lumut
  G.state = 'playing';
  startBGM(); // pastikan musik latar langsung hidup saat mulai main
  G.banner = { title: 'ELEMENTAL ALCHEMY', sub: 'Selamat datang, alkemis. Gelombang 1 segera dimulai.', t: 2.6 };
}
// ---------------------------------------------------------------- Training Arena
// Arena uji bebas: tanpa wave, tanpa game over, 3 dummy abadi.
export function startTraining() {
  startRun('alchemist');
  G.training = true;
  G.trainingNoCd = true;
  G.trainingBook = false;
  G.trainingDmg = [];
  G.trainingTotal = 0;
  G.trainingLastCast = null;
  G.trainingLastReact = null;
  G.pendingTrainingCast = null;
  G.wave = 0; G.waveCooldown = 9999;
  G.spawnQueue.length = 0;
  G.shop = null; G.shopDoneWave = 0;
  G.enemies.length = 0; G.projectiles.length = 0; G.zones.length = 0;
  G.effects.length = 0; G.shockwaves.length = 0; G.decals.length = 0; G.props.length = 0;
  G.coins.length = 0; G.crystals.length = 0; G.spellWalls.length = 0;
  // Semua elemen & 3 slot terbuka agar 34 resep bisa langsung dicoba.
  if (G.player) {
    G.player.unlockedElements = new Set(['Q', 'W', 'E', 'R']);
    G.player.maxSlots = 3;
    G.player.elemCharges = { Q: 3, W: 3, E: 3, R: 3 };
  }
  setBiome('moss_dungeon', true);
  G.banner = { title: 'TRAINING ARENA', sub: 'Uji 34 resep · tanpa wave · tanpa game over', t: 3 };
  spawnTrainingDummies();
}
export function exitTraining() {
  G.training = false;
  G.trainingBook = false;
  G.pendingTrainingCast = null;
  G.state = 'title';
  G.enemies.length = 0; G.projectiles.length = 0; G.zones.length = 0;
  G.effects.length = 0; G.spawnQueue.length = 0; G.particles.length = 0; G.spellWalls.length = 0;
  G.banner = null;
  setBiome('moss_dungeon', true);
}
export function spawnTrainingDummies() {
  G.enemies = G.enemies.filter(e => !e.dummy);
  const cx = ARENA.x + ARENA.w / 2, cy = ARENA.y + ARENA.h / 2;
  const spots = [['dummy', cx - 190, cy - 20], ['dummyFrost', cx, cy - 20], ['dummyCinder', cx + 190, cy - 20]];
  for (const [tp, x, y] of spots) {
    const e = spawnEnemy(tp, x, y, 1, { spawnT: 0 });
    if (e) { e.homeX = x; e.homeY = y; e.spawnT = 0; }
  }
}
export function resetTrainingArena() {
  G.zones.length = 0; G.projectiles.length = 0; G.effects.length = 0;
  G.shockwaves.length = 0; G.decals.length = 0; G.numbers.length = 0; G.particles.length = 0; G.coins.length = 0;
  G.spellWalls.length = 0;
  G.trainingDmg = []; G.trainingTotal = 0; G.trainingLastReact = null;
  spawnTrainingDummies();
}
function consumeInputBuffer(dt) {
  const b = G.inputBuffer;
  if (!b || G.state !== 'playing' || !G.player) return;
  b.t -= dt;
  if (b.type === 'cast') {
    if (G.player.castCd <= 0 && G.player.queue.length > 0) { castSpell(); G.inputBuffer = null; return; }
  } else if (b.type === 'dash') {
    if (G.player.dashCd <= 0) { tryDash(); G.inputBuffer = null; return; }
  } else if (b.type === 'slash') {
    // Spellblade: buffer tebasan manual (<= 0,15 dtk).
    if ((G.player.attackCd || 0) <= 0) {
      G.player.attackCd = 0;
      swordAttack();
      G.inputBuffer = null;
      return;
    }
  }
  if (b.t <= 0) { G.inputBuffer = null; }
}
export function update(dt) {
  G.time += dt;
  if (G.biomeFadeT > 0) G.biomeFadeT = Math.max(0, G.biomeFadeT - dt * 1.6);
  if (G.screenFlash) {
    G.screenFlash.t -= dt;
    if (G.screenFlash.t <= 0) G.screenFlash = null;
  }
  if (G.hurtFlash > 0) G.hurtFlash = Math.max(0, G.hurtFlash - dt);
  if (G.training && G.trainingNoCd && G.player) { G.player.castCd = 0; G.player.dashCd = 0; }
  if (G.state === 'playing' && G.hitStop > 0) {
    G.hitStop = Math.max(0, G.hitStop - dt);
    decayShake(dt);
    return;
  }
  // Training: eksekusi resep dari buku cepat.
  if (G.training && G.pendingTrainingCast && G.state === 'playing') {
    const key = G.pendingTrainingCast;
    G.pendingTrainingCast = null;
    if (G.player && SPELLS[key]) {
      G.player.queue.length = 0;
      for (const ch of key) G.player.queue.push(ch);
      G.player.castCd = 0;
      castSpell();
    }
  }
  if (G.state === 'playing') {
    updateSpawnQueue(dt);
    updatePlayer(dt);
    consumeInputBuffer(dt);
    updateEnemies(dt);
    updateProjectiles(dt);
    updateZones(dt);
    updateWalls(dt);
    updateSummons(dt);
    updateEffects(dt);
    updateCrystals(dt);
    updateWaves(dt);
    ambientEmbers(dt);
    ambientDust(dt);
    updateParticles(dt);
    updateCoins(dt);
    if (G.brewBuffT > 0) G.brewBuffT = Math.max(0, G.brewBuffT - dt);
    updateDecals(dt);
    updateGhosts(dt);
    updateNumbers(dt);
    updateShockwaves(dt);
    updateProps(dt);
    // Training: buang riwayat damage di luar jendela DPS (5 dtk cukup untuk 3 dtk terakhir).
    if (G.training) {
      const cut = G.time - 5;
      while (G.trainingDmg.length && G.trainingDmg[0].t < cut) G.trainingDmg.shift();
    }
    G.enemies = G.enemies.filter(e => !e.dead);
    G.projectiles = G.projectiles.filter(p => !p.dead);
    G.zones = G.zones.filter(z => !z.dead);
    G.spellWalls = G.spellWalls.filter(w => !w.dead);
    G.summons = G.summons.filter(s => !s.dead);
    G.effects = G.effects.filter(e => !e.dead);
    G.crystals = G.crystals.filter(c => !c.dead);
    // Locked target harus langsung null saat musuh mati/invalid.
    if (G.player && G.player.lockedTargetId != null) {
      const lt = G.enemies.find(e => e.id === G.player.lockedTargetId && !e.dead && e.spawnT <= 0);
      if (!lt) G.player.lockedTargetId = null;
    }
    if (G.banner) { G.banner.t -= dt; if (G.banner.t <= 0) G.banner = null; }
    decayShake(dt);
    if (G.comboT > 0) { G.comboT = Math.max(0, G.comboT - dt); if (G.comboT === 0) G.comboN = 0; }
    G.comboPop = Math.max(0, G.comboPop - dt * 4);
    G.camKickX *= Math.pow(0.0008, dt);
    G.camKickY *= Math.pow(0.0008, dt);
    G.zoomPunch *= Math.pow(0.0004, dt);
  } else if (G.state === 'title') {
    updateParticles(dt);
    updateShockwaves(dt);
    ambientEmbers(dt);
    ambientDust(dt);
    if (Math.random() < dt * 24) {
      addParticle(rand(0, W), rand(0, H), rand(-12, 12), rand(-30, -6), rand(0.8, 2.2), pick(PARTICLE_COLORS.xp), randi(1, 3), 0, true);
    }
  }
}
export function updateWaves(dt) {
  if (G.training) return; // Training Arena: tidak ada wave, shop, atau game over
  if (G.enemies.length === 0 && G.spawnQueue.length === 0) {
    // Jaminan wave clear: tarik cepat semua koin tersisa SEBELUM overlay
    // (Kartu Upgrade / Altar Alkimia) dibuka.
    if (G.coins.length) { magnetizeCoins(); return; }
    // Kumpulkan kristal XP sisa sebelum Altar Alkimia terbuka.
    if (G.crystals.length) {
      for (const c of G.crystals) gainXP(c.value || 0);
      G.crystals.length = 0;
      if (G.state !== 'playing') return; // level-up lebih dulu
    }
    // Altar Alkimia (shop) sekali per wave setelah wave selesai.
    if (G.wave > 0 && (G.shopDoneWave || 0) < G.wave) { openShop(); return; }
    G.waveCooldown -= dt;
    if (G.waveCooldown <= 0) startWave(G.wave + 1);
  }
}
export function startWave(n) {
  G.wave = n;
  const biomeId = biomeForWave(n).id;
  // Bioma berganti tiap 3 wave dengan crossfade halus.
  setBiome(biomeId);
  waveMultReset(); // Catalyst Coin: Mult wave kembali 0 tiap wave baru.
  G.waveCooldown = 4;
  G.waveMod = pickWaveMod(n);
  if (n % 5 === 0) {
    // Boss unik per bioma (siklus Ironwood -> Magma Wyrm -> Glacial Archon).
    // Fallback ke boss legacy bila siklus tidak menghasilkan tipe.
    const bossType = bossTypeForWave(n) || 'boss';
    const bdef = ENEMY_DEFS[bossType] || {};
    if (bdef.homeBiome) setBiome(bdef.homeBiome);
    G.banner = { title: 'GELOMBANG ' + n + ' · BOSS', sub: (bdef.name || 'BOSS') + ' terbangun...', t: 3 };
    if (bossType === 'boss') sfxBoss(); else sfxBossRoar(bossType);
    G.shake = 12;
    spawnEnemy(bossType, W / 2, ARENA.y + 90, n);
    for (let i = 0; i < Math.min(4, 1 + Math.floor(n / 5)); i++) {
      const pos = spawnPosition();
      spawnEnemy('imp', pos.x, pos.y, n, { delay: 1.6 + i * 0.4 });
    }
  } else {
    const m = G.waveMod || { hpMul: 1, speedMul: 1, xpMul: 1, eliteChance: 0, forceElite: 0 };
    const baseCount = Math.min(10, 2 + Math.ceil(n * 0.9));
    const count = clamp(baseCount + (G.waveMod ? G.waveMod.count : 0), 3, 12);
    G.banner = { title: 'GELOMBANG ' + n, sub: G.waveMod ? count + ' musuh · ' + G.waveMod.label : count + ' musuh mendekat', t: 2.2 };
    sfxWaveStart(n);
    const pool = ['slime'];
    if (n >= 2) pool.push('goblin');
    if (n >= 3) pool.push('imp', 'frostBrute', 'cinderShield');
    // Variasi musuh terikat bioma: Mirror Slime & Gale Archer (lumut/kuil es),
    // Bomber Imp (kawah magma + wave tengah ke atas), Leech Shaman dijamin di bawah.
    if (n >= 2 && (biomeId === 'moss_dungeon' || biomeId === 'frost_sanctum')) pool.push('mirrorSlime');
    if (n >= 3 && (biomeId === 'moss_dungeon' || biomeId === 'frost_sanctum')) pool.push('galeArcher');
    if (n >= 4) {
      pool.push('golem');
      if (biomeId === 'magma_cavern') pool.push('bomberImp');
    }
    if (n >= 7) pool.push('imp', 'goblin', 'bomberImp');
    if (n >= 8 && biomeId === 'magma_cavern') pool.push('bomberImp');
    // Leech Shaman: wave 4+, maksimal 1-2 per arena, dihitung DI DALAM batas 3-12 musuh.
    const shamanN = n >= 4 ? (n >= 7 ? 2 : 1) : 0;
    const normalN = Math.max(0, count - shamanN);
    const forceIdx = m.forceElite > 0 ? randi(0, Math.max(0, normalN - 1)) : -1;
    for (let i = 0; i < normalN; i++) {
      const pos = spawnPosition();
      const elite = i === forceIdx || (n >= 3 && Math.random() < 0.15 + m.eliteChance);
      spawnEnemy(pick(pool), pos.x, pos.y, n, { elite, hpMul: m.hpMul, speedMul: m.speedMul, xpMul: m.xpMul, delay: 0.2 + i * 0.4 });
    }
    for (let s = 0; s < shamanN; s++) {
      const pos = spawnPosition();
      spawnEnemy('leechShaman', pos.x, pos.y, n, { hpMul: m.hpMul, speedMul: m.speedMul, xpMul: m.xpMul, delay: 0.9 + s * 0.6 });
    }
  }
  // Objek arena interaktif untuk wave ini (3-5, posisi aman).
  spawnArenaProps();
}
export let lastT = performance.now();
export function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  update(dt);
  render();
  drawScreenUI();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------------------------------------------------------------- debug (tes)
// Hooks untuk suite regresi VM (ea-deep*, ea-enemy). Hanya aktif bila halaman
// memasang window.__EA_DEBUG sebelum bundle dimuat; tidak mengubah gameplay.
if (typeof window !== 'undefined' && window.__EA_DEBUG) installDebugHooks();

export function installDebugHooks() {
  const blade = () => {
    const p = G.player;
    if (!p) return null;
    const core = p.bladeCore || p.activeElement || 'Q';
    const edge = p.bladeEdge || p.activeElement || core;
    const info = (typeof window !== 'undefined' && window.__EA_BLADEINFO) ? window.__EA_BLADEINFO(core, edge) : null;
    // compute locally to avoid import cycle issues
    const order = { Q: 0, W: 1, E: 2, R: 3 };
    const fk = core === edge ? null : (order[core] <= order[edge] ? core + edge : edge + core);
    const names = { Q: 'IGNIS BLADE', W: 'GLACIES BLADE', E: 'TERRA BLADE', R: 'VENTUS BLADE', QW: 'STEAM BLADE', QE: 'MAGMA GREATSWORD', QR: 'SOLAR WHIP', WE: 'GLACIAL HAMMER', WR: 'FROST GALE', ER: 'SANDSTORM CLEAVER' };
    return { core, edge, dual: core !== edge, key: fk || (core + core), name: names[fk || core] || (core + ' BLADE') };
  };
  window.__dbg = () => ({ state: G.state, wave: G.wave, enemies: G.enemies.length, hp: G.player ? G.player.hp : 0, maxHp: G.player ? G.player.maxHp : 0, hpTrail: G.player ? +(G.player.hpTrail === undefined ? G.player.hp : G.player.hpTrail).toFixed(2) : 0, invuln: G.player ? +(G.player.invuln || 0).toFixed(3) : 0, boltRecoil: G.player ? +(G.player.boltRecoilT || 0).toFixed(3) : 0, muzzle: G.player ? (G.player.muzzleKind || '') : '', hurtFlash: +G.hurtFlash.toFixed(3), showHitboxes: !!G.showHitboxes, xp: G.player ? G.player.xp : 0, level: G.player ? G.player.level : 0, found: G.found.size, queue: G.player ? G.player.queue.join('') : '', cards: G.uiCards.length, zones: G.zones.length, particles: G.particles.length, projectiles: G.projectiles.length,
    spawnQ: G.spawnQueue.length, spawning: G.enemies.filter(e => e.spawnT > 0).length, mod: G.waveMod ? G.waveMod.id : null, eliteN: G.enemies.filter(e => e.elite).length,
    upgrades: G.player && G.player.upgrades ? Array.from(G.player.upgrades) : [], bookTab: G.bookTab, ghosts: G.ghosts.length,
    flash: G.screenFlash ? 1 : 0, trail: G.player && G.player.dashTrail ? G.player.dashTrail.length : 0, castAnim: G.player ? G.player.castAnim : 0,
    fury: G.player ? (G.player.fury || 0) : 0, activeElement: G.player ? (G.player.activeElement || '') : '', stanceCd: G.player ? +(G.player.stanceCd || 0).toFixed(2) : 0, finisherCd: G.player ? +(G.player.finisherCd || 0).toFixed(2) : 0, dashCd: G.player ? +(G.player.dashCd || 0).toFixed(2) : 0,
    hs: +G.hitStop.toFixed(3), lastCastColor: G.player ? G.player.lastCastColor : '',
    cls: G.player ? G.player.classId : null, combo: G.player ? G.player.comboIdx : 0, atkCd: G.player ? +(G.player.attackCd || 0).toFixed(2) : 0,
    buffered: G.inputBuffer ? G.inputBuffer.type : null, bladeCore: G.player ? (G.player.bladeCore || '') : '', bladeEdge: G.player ? (G.player.bladeEdge || '') : '',
    gold: +(G.gold || 0).toFixed(2), relics: (G.relics || []).slice(), coins: G.coins.length,
    shop: G.shop ? G.shop.cards.map(c => c.id) : null, reroll: G.shop ? G.shop.rerollCost : 0,
    waveMult: +((1 + 0.1 * (G.waveMultStacks || 0))).toFixed(2), brew: +(G.brewBuffT || 0).toFixed(1) });
  window.__adv = (n, dt) => { dt = dt || 1 / 60; n = Math.max(0, Math.round(n)); for (let i = 0; i < n; i++) update(dt); render(); drawScreenUI(); };
  window.__forceLevel = () => gainXP(9999);
  window.__stance = (el) => setStance(el);
  window.__finisher = () => weaponFinisher();
  window.__blade = () => {
    const p = G.player; if (!p) return null;
    const core = p.bladeCore || p.activeElement || 'Q';
    const edge = p.bladeEdge || p.activeElement || core;
    const order = { Q: 0, W: 1, E: 2, R: 3 };
    const fk = core === edge ? null : (order[core] <= order[edge] ? core + edge : edge + core);
    const names = { Q: 'IGNIS BLADE', W: 'GLACIES BLADE', E: 'TERRA BLADE', R: 'VENTUS BLADE', QW: 'STEAM BLADE', QE: 'MAGMA GREATSWORD', QR: 'SOLAR WHIP', WE: 'GLACIAL HAMMER', WR: 'FROST GALE', ER: 'SANDSTORM CLEAVER' };
    return { core, edge, dual: core !== edge, key: fk || (core + core), name: names[fk || core] || (core + ' BLADE') };
  };
  window.__setBlade = (core, edge) => { const p = G.player; if (!p) return; p.bladeCore = core; p.bladeEdge = edge || core; p.activeElement = p.bladeEdge; };
  window.__setFury = (n) => { const p = G.player; if (!p) return; p.fury = n; };
  window.__lock = (i) => { const p = G.player; if (!p) return; if (i < 0) { p.lockedTargetId = null; return; } const es = G.enemies.filter(e => !e.dead && e.spawnT <= 0); p.lockedTargetId = es[i] ? es[i].id : null; };
  window.__zones = () => G.zones.map(z => ({ kind: z.kind, shape: z.shape || null, ang: +(z.ang || 0).toFixed(3), x: z.x, y: z.y, r: z.r, innerR: z.innerR || null, life: +z.life.toFixed(3) }));
  // Tes collision zona akurat per bentuk (mode debug).
  window.__zoneTest = (i, x, y, pad) => { const z = G.zones[i]; return z ? zoneContains(z, x, y, pad || 0) : false; };
  window.__forceWave = (n) => { G.enemies.length = 0; G.spawnQueue.length = 0; G.projectiles.length = 0; startWave(n); };
  window.__cast = (combo) => { for (const ch of combo) { if (ch === 'W') { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); } else window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Key' + ch })); } window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); };
  window.__spawn = (type) => spawnEnemy(type, ARENA.x + 120, ARENA.y + 200, G.wave);
  window.__spawnAt = (type, x, y) => spawnEnemy(type, x, y, G.wave);
  window.__enemies = () => G.enemies.filter(e => !e.dead).map(e => ({ type: e.type, name: e.name, hp: e.hp, maxHp: e.maxHp, hpTrail: +(e.hpTrail === undefined ? e.hp : e.hpTrail).toFixed(2), contact: e.contact, proj: e.proj, slam: e.slam, x: e.x, y: e.y, r: e.r, spawnT: e.spawnT, maxSpawnT: e.maxSpawnT, elite: !!e.elite, aimT: e.aimT || 0, windup: e.windup || 0, windupMax: e.windupMax || 0, ringT: e.ringT || 0, face: e.face || 1, moving: !!e.moving, steps: e.stepCount || 0, windFx: e.windFx || 0, hurtT: e.hurtT || 0, hurtDir: e.hurtDir || 0, aimKick: e.aimKick || 0, ringKick: e.ringKick || 0, tgSeed: e.tgSeed || 0, aimMax: e.aimMax || 0, ringMax: e.ringMax || 0, fusing: !!e.fusing, fuseT: e.fuseT || 0, enraged: !!e.enraged, healCastT: e.healCastT || 0, chargeT: e.chargeT || 0, chargeAimT: e.chargeAimT || 0, novaAimT: e.novaAimT || 0, fanAimT: e.fanAimT || 0, spiralT: e.spiralT || 0, tpFx: e.tpFx || 0, st: { wet: e.st.wet, burn: e.st.burn, slow: e.st.slow, freeze: e.st.freeze, stun: e.st.stun } }));
  window.__blast = () => explode(G.player.x, G.player.y, 2000, 100, 'fire');
  window.__numbers = () => G.numbers.map(n => ({ text: n.text, size: n.size, maxLife: n.maxLife }));
  window.__cards = () => G.upgradeChoices.map(u => u.id);
  window.__give = (id) => { G.player.upgrades.add(id); };
  window.__take = (id) => { G.player.upgrades.delete(id); };
  window.__player = () => ({ x: G.player.x, y: G.player.y, hp: G.player.hp });
  window.__god = (on) => { if (G.player) G.player.invuln = on ? 999 : 0; };
  window.__movePlayer = (x, y) => { G.player.x = x; G.player.y = y; G.player.moveTarget = null; };
  window.__upgradesAll = () => UPGRADES.map(u => u.id);
  window.__tabCenter = (i) => { const r = bookTabRects()[i]; return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; };
  window.__gameover = () => { G.player.invuln = 0; G.player.shield = 0; G.player.hp = 0; gameOver(); };
  window.__start = (cls) => startRun(cls || 'alchemist');
  window.__pose = () => {
    if (!G.player) return;
    G.player.x = 430; G.player.y = 330; G.player.moveTarget = null; G.player.invuln = 0;
    const sl = G.enemies.find(e => e.type === 'slime'); if (sl) { sl.x = 300; sl.y = 240; sl.spawnT = 0.45; }
    const im = G.enemies.find(e => e.type === 'imp'); if (im) { im.x = 650; im.y = 265; im.spawnT = 0; im.aimT = 0.35; }
    const go = G.enemies.find(e => e.type === 'golem'); if (go) { go.x = 345; go.y = 395; go.spawnT = 0; go.windup = 0.4; go.windupMax = 0.55; }
    G.player.lastCastEls = ['Q', 'W']; G.player.lastCastColor = ELEMENTS.Q.light; G.player.spellColor = SPELLS.QW.color; G.player.castAnim = 0.24;
  };
  window.__burn = (i) => applyStatus(G.enemies[i], { burn: 3 });
  window.__modsAll = () => WAVE_MODS.map(m => m.id);
  window.__queueInfo = () => G.spawnQueue.map(it => ({ type: it.type, elite: !!it.opts.elite, delay: it.opts.delay, hpMul: it.opts.hpMul || 1, speedMul: it.opts.speedMul || 1, xpMul: it.opts.xpMul || 1 }));
  window.__clearWave = () => { G.enemies.length = 0; G.spawnQueue.length = 0; G.projectiles.length = 0; G.waveCooldown = 9999; };
  window.__proj = () => G.projectiles.filter(p => p.owner === 'enemy').map(p => p.kind);
  window.__projInfo = () => G.projectiles.map(p => ({ owner: p.owner, kind: p.kind, damage: p.damage, r: p.r, x: p.x, y: p.y, tier: p.tier || 1, els: p.els ? p.els.length : 0, trail: p.trail ? p.trail.length : 0, rot: +(p.rot || 0).toFixed(3) }));
  window.__playerInfo = () => G.player ? ({ classId: G.player.classId, r: G.player.r, hp: G.player.hp, maxHp: G.player.maxHp, hpTrail: G.player.hpTrail, invuln: G.player.invuln }) : null;
  window.__enemyDefs = () => Object.fromEntries(Object.entries(ENEMY_DEFS).map(([k, v]) => [k, { r: v.r, contact: v.contact, proj: v.proj || null, slam: v.slam || null, hp: v.hp, name: v.name, resist: v.resist || null, weak: v.weak || null, kbResist: v.kbResist || 0, reactionBonus: v.reactionBonus || 0 }]));
  window.__wet = (i) => applyStatus(G.enemies.filter(e => !e.dead)[i], { wet: 2 });
  window.__hit = (i, dmg, opts) => damageEnemy(G.enemies.filter(e => !e.dead)[i], dmg, opts || {});
  window.__kill = (i) => killEnemy(G.enemies.filter(e => !e.dead)[i]);
  window.__gold = (n) => { if (n === undefined) return G.gold; G.gold = n; };
  window.__relics = () => (G.relics || []).slice();
  window.__relic = (id) => { G.relics.push(id); };
  window.__shopInfo = () => G.shop ? { wave: G.shop.wave, cards: G.shop.cards.map(c => ({ id: c.id, price: c.price, sold: c.sold })), reroll: G.shop.rerollCost } : null;
  window.__shopRects = () => { const rc = shopRects(); return { cards: rc.cards, potion: rc.potion, reroll: rc.reroll, cont: rc.cont, sell: rc.sell }; };
  window.__coinInfo = () => G.coins.map(c => ({ x: Math.round(c.x), y: Math.round(c.y), value: +c.value.toFixed(2), homing: !!c.homing, age: +(c.age || 0).toFixed(2), speed: +Math.hypot(c.vx, c.vy).toFixed(1) }));
  window.__biome = () => G.biome;
  window.__lockoutMs = (ms) => { G.overlayLockMs = ms; };
  window.__cardRects = () => G.uiCards.map(c => ({ x: c.x, y: c.y, w: c.w, h: c.h }));
  window.__overlay = () => ({ openedAt: +G.overlayOpenedAt.toFixed(1), lockMs: G.overlayLockMs });
  window.__setBiome = (id) => setBiome(id);
  window.__bookInfo = () => ({ tab: G.bookTab, tabs: bookTabRects(), guide: REACTION_GUIDE.length });
  window.__forceMod = (n, id) => { G.enemies.length = 0; G.spawnQueue.length = 0; G.projectiles.length = 0; G.lastModId = null; const old = pickWaveMod; pickWaveMod = (k) => WAVE_MODS.find(m => m.id === id) || old(k); try { startWave(n); } finally { pickWaveMod = old; } };
  window.__fx = () => G.effects.map(e => e.draw || '?');
  window.__shocks = () => G.shockwaves.length;
  window.__time = () => G.time;
  window.__forceWindup = (i, remain, max) => { const e = G.enemies.filter(e => !e.dead)[i]; e.windup = remain; e.windupMax = max || 0.55; e.tgSeed = 4242; };
  window.__forceAim = (i, remain) => { const e = G.enemies.filter(e => !e.dead)[i]; e.aimT = remain; e.aimMax = 0.45; };
  window.__forceRing = (i, remain) => { const e = G.enemies.filter(e => !e.dead)[i]; e.ringT = remain; e.ringMax = 0.6; };
  window.__setHp = (i, f) => { const e = G.enemies.filter(e => !e.dead)[i]; e.hp = e.maxHp * f; };
  window.__shake = () => G.shake;
  window.__pool = () => poolStats();
  window.__arena = (on) => {
    G.arenaForce = !!on;
    if (on && G.player) spawnArenaProps();
    return G.props.length;
  };
  window.__props = () => G.props.map(o => ({ type: o.type, el: o.el, x: Math.round(o.x), y: Math.round(o.y), hp: Math.round(o.hp), fuse: +o.fuse.toFixed(2) }));
  window.__reactions = () => reactionStats();
  window.__decals = () => G.decals.map(d => ({ kind: d.kind, x: Math.round(d.x), y: Math.round(d.y), r: Math.round(d.r), life: +d.life.toFixed(1) }));
  window.__progress = () => {
    const p = G.player;
    if (!p) return null;
    return { unlocked: Array.from(p.unlockedElements), slots: p.maxSlots, charges: Object.assign({}, p.elemCharges),
      chargeT: Object.assign({}, p.elemChargeT), castCd: +p.castCd.toFixed(2), castCdMax: +(p.castCdMax || 0).toFixed(2),
      demo: !!p.demoProgress, queue: p.queue.join(''), buf: G.inputBuffer ? G.inputBuffer.type : null };
  };
  window.__strictProgress = (on) => {
    const p = G.player;
    if (!p) return;
    p.demoProgress = !on;
    p.queue.length = 0;
    p.castCd = 0; p.castCdMax = 0;
    G.inputBuffer = null;
    if (on) {
      p.unlockedElements = new Set(['Q']);
      p.maxSlots = 1;
      p.elemCharges = { Q: 3, W: 3, E: 3, R: 3 };
      p.elemChargeT = { Q: 0, W: 0, E: 0, R: 0 };
    } else {
      p.unlockedElements = new Set(['Q', 'W', 'E', 'R']);
      p.maxSlots = 3;
    }
  };
  window.__setProgress = (els, slots) => {
    const p = G.player;
    if (!p) return;
    p.unlockedElements = new Set(els);
    p.maxSlots = slots;
    p.queue.length = 0;
  };
  window.__pop = () => G.player ? G.player.pop.slice() : [];
  window.__combo = () => ({ n: G.comboN, t: +G.comboT.toFixed(3) });
  window.__book = () => ({ uses: Object.assign({}, G.bookUses), found: G.bookFound.size, celebrated: G.bookCelebrated });
  window.__banner = () => G.banner ? G.banner.title : '';
  window.__allKeys = () => ALL_KEYS.slice();
  window.__walls = () => G.spellWalls.map(w => ({ x: +w.x.toFixed(1), y: +w.y.toFixed(1), w: w.w, h: w.h, life: +w.life.toFixed(2), delay: +(w.fxDelay || 0).toFixed(2), frame: earthWallFrame(w) }));
  // Mobile / Touch Controller
  window.__touch = () => ({
    enabled: touch.enabled,
    joy: { active: touch.joy.active, dx: +touch.joy.dx.toFixed(2), dy: +touch.joy.dy.toFixed(2) },
    buttons: Object.keys(touch.buttons),
    vec: G.touchVec ? { x: +G.touchVec.x.toFixed(2), y: +G.touchVec.y.toFixed(2) } : null,
    rects: touchControlRects()
  });
  window.__touchEnable = (on) => enableTouch(on);
  // Training Arena (suite regresi & inspeksi)
  window.__training = () => {
    const cut = G.time - 3;
    let sum = 0;
    for (const ev of G.trainingDmg || []) if (ev.t >= cut) sum += ev.d;
    return {
      on: G.training, noCd: G.trainingNoCd, book: G.trainingBook, biome: G.biome,
      total: +(G.trainingTotal || 0).toFixed(2), dps3: +sum.toFixed(2),
      lastCast: G.trainingLastCast, lastReact: G.trainingLastReact,
      dummies: G.enemies.filter(e => e.dummy).map(e => ({
        type: e.type, hp: +e.hp.toFixed(1), maxHp: e.maxHp,
        x: Math.round(e.x), y: Math.round(e.y),
        st: { freeze: +e.st.freeze.toFixed(2), burn: +e.st.burn.toFixed(2), slow: +e.st.slow.toFixed(2) }
      })),
      zones: G.zones.length
    };
  };
  window.__startTraining = () => startTraining();
  window.__exitTraining = () => exitTraining();
  window.__resetTraining = () => resetTrainingArena();
  window.__trainingCast = (k) => { G.pendingTrainingCast = k; };
  window.__trainingDmgReset = () => { G.trainingDmg = []; G.trainingTotal = 0; };
}



