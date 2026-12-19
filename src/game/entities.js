// Elemental Alchemy 16-bit - entities.js
// Player, musuh, proyektil, partikel, dan angka damage.
// Dipecah dari index.backup.html (migrasi Vite); perilaku tidak diubah.
import { duckMusic, sfxBoss, sfxBossAttack, sfxBossDefeat, sfxBossPhase2, sfxBossTelegraph, sfxDeny, sfxFinisher, sfxFuryFull, sfxGameOver, sfxHit, sfxHurt, sfxKill, sfxLevel, sfxPickup, sfxSlash, sfxStance, sfxVictory, tone } from './audio.js';
import { ARENA, BOSS_KILL_HEAL, ELEMENTS, ELEM_ORDER, ENEMY_DEFS, HP_TRAIL_DELAY, HURT_IFRAME, HURT_VIGNETTE_T, H, PARTICLE_COLORS, TAU, TORCHES, UPGRADES, W, angleTo, clamp, clusterBlobs, defaultZoneShape, dist, elementButtonAt, isBossType, lerp, pick, rand, randi, zoneContains, zoneGeom, ZONE_PERSP } from './constants.js';
import { SPRITES, impHandPos } from './renderer.js';
import { G, addHitStop, markOverlayOpened, mouse } from './state.js';
import { hasRelic, onElementReaction, relicDamageMult, relicFlatDamage, relicGoldMul, relicRechargeMul } from './relics.js';
import { BIOMES } from './biomes.js';
import { STANCE_INFO, bladeInfo, classDef, fusionKey } from './classes.js';

export function createPlayer(classId = 'alchemist') {
  // Mode debug (suite regresi) memulai dengan semua elemen & slot terbuka agar
  // mekanik lama bisa diuji; __strictProgress(true) mengembalikan progresi asli.
  const demo = typeof window !== 'undefined' && window.__EA_DEBUG === true;
  const cls = classDef(classId);
  const starter = (typeof window !== 'undefined' && G && ['Q','W','E','R'].includes(G.starterElement)) ? G.starterElement : 'Q';
  return {
    x: W / 2, y: H / 2, r: 11, speed: 150,
    hp: cls.maxHp, maxHp: cls.maxHp, hpTrail: cls.maxHp, hpTrailHold: 0,
    classId: cls.id, className: cls.name, melee: cls.melee,
    level: 1, xp: 0, xpNext: 10,
    facing: 'down', moving: false, walkT: 0, moveTarget: null,
    invuln: 0, castCd: 0, dashCd: 0, castAnim: 0, flash: 0,
    queue: [],
    pop: [0, 0, 0],
    elemMul: { Q: 1, W: 1, E: 1, R: 1 },
    statusMul: 1, castCdMul: 1, xpMul: 1, speedMul: cls.speedMul, echo: 0, pickup: 80,
    dashCdMul: 1, reactionMul: 1,
    spellName: '', spellNameT: 0, spellColor: '#ffe9a8', shield: 0, lastCastEls: [],
    lastCastColor: '#ffe9a8', dashTrail: [], upgrades: new Set(),
    // Progresi elemen & kapasitas Kuali.
    unlockedElements: new Set(demo ? ['Q', 'W', 'E', 'R'] : [starter]),
    maxSlots: demo ? 3 : 1,
    // Charge per elemen (3 stok, isi ulang 1 per 1,5 dtk).
    elemCharges: { Q: 3, W: 3, E: 3, R: 3 },
    elemChargeT: { Q: 0, W: 0, E: 0, R: 0 },
    elemRechargeMul: 1,
    castCdMax: 0,
    demoProgress: demo,
    // Kombo pedang (Spellblade).
    comboIdx: 0, comboT: 0, attackCd: 0,
    // Spellblade: Dual-Infusion Core+Edge & Fury.
    activeElement: cls.defaultElement || starter,
    bladeCore: cls.defaultElement || starter,
    bladeEdge: cls.defaultElement || starter,
    stanceCd: 0, stanceCdMax: cls.stanceCd || 0.5,
    fury: 0, furyMax: cls.furyMax || 3,
    finisherCd: 0, stanceFlash: 0, finisherFlash: 0, hopT: 0,
    meleeMul: 1, attackSpdMul: 1,
    // Efek chill lantai es boss (updateZones mengisi chillT saat pemain di zona beku).
    chillT: 0, chillMul: 0.55,
    lockedTargetId: null
  };
}
// Pool partikel: objek dipakai ulang supaya tidak ada alokasi/GC terus-menerus (60 FPS stabil).
const PARTICLE_CAP = 1600;
const particlePool = [];
let poolAllocs = 0;
export function poolStats() { return { free: particlePool.length, live: G.particles.length, allocs: poolAllocs }; }
function takeParticle() {
  const p = particlePool.pop();
  if (p) return p;
  poolAllocs++;
  return {};
}
export function addParticle(x, y, vx, vy, life, color, size, gravity = 0, glow = false) {
  if (G.particles.length >= PARTICLE_CAP) return null;
  const p = takeParticle();
  p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = life; p.maxLife = life;
  p.color = color; p.size = size; p.gravity = gravity; p.glow = glow;
  p.shape = 'dot'; p.drag = 0.2; p.ang = 0; p.len = 0; p.width = 0; p.rot = 0; p.vrot = 0;
  p.z = 0; p.vz = 0; p.ramp = null;
  G.particles.push(p);
  return p;
}
export function addStreak(x, y, ang, speed, life, color, width = 2, len = 24, drag = 0.7, glow = true) {
  if (G.particles.length >= PARTICLE_CAP) return;
  const p = takeParticle();
  p.x = x; p.y = y; p.vx = Math.cos(ang) * speed; p.vy = Math.sin(ang) * speed;
  p.life = life; p.maxLife = life; p.color = color; p.size = width; p.gravity = 0;
  p.glow = glow; p.shape = 'streak'; p.ang = ang; p.len = len; p.width = width; p.drag = drag;
  p.rot = 0; p.vrot = 0; p.z = 0; p.vz = 0; p.ramp = null;
  G.particles.push(p);
}
export function addRock(x, y, vx, vy, life, color, size, gravity = 380, glow = false, rot = Math.random() * TAU, vrot = rand(-9, 9)) {
  if (G.particles.length >= PARTICLE_CAP) return null;
  const p = takeParticle();
  p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = life; p.maxLife = life;
  p.color = color; p.size = size; p.gravity = gravity; p.glow = glow;
  p.shape = 'rock'; p.rot = rot; p.vrot = vrot; p.drag = 0.25;
  p.ang = 0; p.len = 0; p.width = 0;
  // Fisika mini 2.5D: ketinggian z + kecepatan vertikal vz (memantul di lantai).
  p.z = 0; p.vz = rand(40, 130); p.ramp = null;
  G.particles.push(p);
  return p;
}
// === DECALS: jejak pertarungan di lantai (maks 80, dipakai ulang dari pool) ===
const DECAL_CAP = 80;
const decalPool = [];
export function decalStats() { return { free: decalPool.length, live: G.decals.length }; }
export function addDecal(kind, x, y, r = 26, life = 12) {
  if (G.decals.length >= DECAL_CAP) {
    const old = G.decals.shift();
    if (old) { old.kind = null; decalPool.push(old); }
  }
  const d = decalPool.pop() || {};
  d.kind = kind; d.x = x; d.y = y; d.r = r; d.life = life; d.maxLife = life;
  d.seed = (Math.random() * 9973) | 0;
  G.decals.push(d);
}
export function updateDecals(dt) {
  const arr = G.decals;
  for (let i = arr.length - 1; i >= 0; i--) {
    const d = arr[i];
    d.life -= dt;
    if (d.life <= 0) {
      arr.splice(i, 1);
      if (decalPool.length < DECAL_CAP) { d.kind = null; decalPool.push(d); }
    }
  }
}
const FIRE_RAMP = ['#fffbe6', '#ffd34d', '#ff8a2b', '#d6402b', '#3b3140'];
export function burstParticles(x, y, kind, n = 12, power = 160) {
  const cols = PARTICLE_COLORS[kind] || PARTICLE_COLORS.dark;
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), sp = rand(0.25, 1) * power;
    // Variasi ukuran: kecil 2px, sedang 4px, besar 6-8px (lebih "juicy").
    const sizeRoll = Math.random();
    const size = sizeRoll < 0.45 ? 2 : (sizeRoll < 0.8 ? 4 : randi(6, 8));
    if (kind === 'earth') {
      if (i % 3 === 2) {
        addParticle(x + rand(-6, 6), y + rand(-6, 6), Math.cos(a) * sp * 0.4, Math.sin(a) * sp * 0.3 - 18,
          rand(0.35, 0.75), pick(['#b8a68a', '#d8cfae', '#8b6a2a']), Math.max(2, size - 1), -20, false);
      } else {
        addRock(x + rand(-4, 4), y + rand(-4, 4), Math.cos(a) * sp, Math.sin(a) * sp * 0.8 - 40,
          rand(0.35, 0.8), pick(cols), Math.max(3, size), 420, false);
      }
    } else {
      const pp = addParticle(x + rand(-4, 4), y + rand(-4, 4), Math.cos(a) * sp, Math.sin(a) * sp,
        rand(0.25, 0.75), pick(cols), size, 60, true);
      if (pp) {
        if (kind === 'fire' || kind === 'lava') pp.ramp = FIRE_RAMP;
        if (kind === 'ice') { pp.vz = rand(30, 110); }
      }
    }
  }
}
export function floatText(x, y, text, color = '#ffe9a8', size = 11, life = 0.9) {
  // Angka selalu diformat rapi: tidak pernah tampil "10.501400000000009".
  let str = String(text);
  if (typeof text === 'number' && isFinite(text)) {
    const r1 = Math.round(text * 10) / 10;
    str = Number.isInteger(r1) ? String(r1) : r1.toFixed(1);
  }
  // Training: rekam nama reaksi terakhir agar tampil jelas di panel statistik.
  if (G.training && /^(STEAM|COMBUST|FREEZE|FLARE|MELT|SHATTER|FROZEN|UAP|BEKU|PECAH)!$/.test(str)) {
    G.trainingLastReact = { text: str, t: G.time };
  }
  if (G.numbers.length >= 40) G.numbers.shift(); // cap floating text
  G.numbers.push({ x, y, vy: -34, life, maxLife: life, text: str, color, size });
}
export function shockRing(x, y, maxR, color) {
  G.shockwaves.push({ x, y, r: 8, maxR, life: 0.35, maxLife: 0.35, color });
}
export function applyStatus(e, o) {
  if (!e || e.spawnT > 0) return;
  const mul = G.player ? G.player.statusMul : 1;
  if (!e.st) e.st = { burn: 0, burnDps: 0, wet: 0, slow: 0, slowMul: 0, freeze: 0, stun: 0 };
  if (o.burn) { e.st.burn = Math.max(e.st.burn, o.burn * mul); e.st.burnDps = Math.max(e.st.burnDps, 5); }
  if (o.wet) e.st.wet = Math.max(e.st.wet, o.wet * mul);
  if (o.slow) {
    e.st.slow = Math.max(e.st.slow, (o.slowDur || 2) * mul);
    e.st.slowMul = Math.max(e.st.slowMul, o.slow);
  }
  const wasFrozen = e.st.freeze > 0;
  if (o.freeze) e.st.freeze = Math.max(e.st.freeze, o.freeze * mul * (e.st.wet > 0 ? 1.4 : 1));
  if (!wasFrozen && e.st.freeze > 0) startFreezeFx(e);
  if (o.stun) e.st.stun = Math.max(e.st.stun, o.stun * mul);
}
export function reactElements(e, opts) {
  const st = e.st;
  if (!st) return 1;
  if (e.reactCd && G.time < e.reactCd) return 1;
  const kind = opts.kind;
  let mult = 1;
  if (st.wet > 0 && (opts.burn > 0 || kind === 'fire' || kind === 'lava')) {
    st.wet = 0;
    e.reactCd = G.time + 0.25;
    floatText(e.x, e.y - e.r - 16, 'UAP!', '#bfe4ff', 15, 1.25);
    burstParticles(e.x, e.y, 'steam', 12, 130);
    for (const o of G.enemies) {
      if (o !== e && !o.dead && dist(e.x, e.y, o.x, o.y) < 48) damageEnemy(o, 5, { noReact: true, dot: true, kind: 'steam' });
    }
    tone(700, 0.12, 'sine', 0.1, 320);
    mult = 1.35;
  } else if (st.wet > 0 && (opts.freeze > 0 || kind === 'ice')) {
    e.reactCd = G.time + 0.5;
    floatText(e.x, e.y - e.r - 16, 'BEKU!', '#a5d8ff', 15, 1.25);
    burstParticles(e.x, e.y, 'ice', 10, 120);
    mult = 1.1;
  } else if (st.freeze > 0 && (kind === 'earth' || kind === 'lava')) {
    iceShatter(e);
    st.freeze = 0;
    e.reactCd = G.time + 0.3;
    floatText(e.x, e.y - e.r - 16, 'PECAH!', '#ffd166', 16, 1.3);
    burstParticles(e.x, e.y, 'earth', 12, 160);
    burstParticles(e.x, e.y, 'ice', 10, 140);
    // Uap + percikan panas bersamaan agar tabrakan Tanah × Es terlihat dramatis.
    burstParticles(e.x, e.y, 'steam', 6, 100);
    G.shake = Math.max(G.shake, 5);
    addHitStop(0.035);
    tone(180, 0.15, 'square', 0.14, 80);
    mult = 1.6;
  } else if (st.burn > 0 && kind === 'wind') {
    e.reactCd = G.time + 0.4;
    floatText(e.x, e.y - e.r - 16, 'BARA!', '#ffb347', 15, 1.25);
    for (const o of G.enemies) {
      if (o !== e && !o.dead && dist(e.x, e.y, o.x, o.y) < 64) applyStatus(o, { burn: 2 });
    }
    burstParticles(e.x, e.y, 'fire', 10, 150);
    mult = 1.15;
  }
  if (mult > 1 && G.player) mult *= G.player.reactionMul;
  // Catalyst Coin: setiap reaksi elemen menambah +0,1x Mult selama wave.
  if (mult > 1) onElementReaction();
  return mult;
}
export function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / Math.max(1, dx * dx + dy * dy), 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
// Keluarga elemen untuk afinitas musuh spesialis.
const KIND_FAMILY = { fire: 'fire', lava: 'fire', water: 'water', ice: 'water', steam: 'water', earth: 'earth', mud: 'earth', sand: 'earth', wind: 'wind', dark: 'dark', poison: 'dark' };
export function affinityOf(e, kind) {
  if (!e || !kind) return { mul: 1, tag: null };
  const fam = KIND_FAMILY[kind] || kind;
  const weak = e.weak || [], resist = e.resist || [];
  if (weak.includes(kind) || weak.includes(fam)) return { mul: e.weakMul || 2, tag: 'weak' };
  if (resist.includes(kind) || resist.includes(fam)) return { mul: 0.5, tag: 'resist' };
  return { mul: 1, tag: null };
}
const BOSS_FX_COLOR = { ironwoodGuardian: '#a8e64a', magmaWyrmLord: '#ff7a2a', glacialArchon: '#7fe3ff' };
function bossFxColor(type) { return BOSS_FX_COLOR[type] || '#ff4ad8'; }
// Bomber Imp meledak: ledakan api + damage area + pemain bila berada di radius.
function bomberBlast(x, y, r, dmg) {
  explode(x, y, r, dmg, 'fire', { kb: 140, burn: 1.2 });
  if (G.player && dist(x, y, G.player.x, G.player.y) < r + G.player.r * 0.4) hitPlayer(Math.max(6, Math.round(dmg * 0.75)));
  G.shake = Math.max(G.shake, 9);
  tone(120, 0.25, 'sawtooth', 0.15, 48);
}
// Ledakan hazard boss (hanya melukai pemain, bukan musuh).
function hazardBlast(x, y, r, dmg, kind = 'earth') {
  const cols = PARTICLE_COLORS[kind] || PARTICLE_COLORS.fire;
  shockRing(x, y, r, cols[0]);
  G.effects.push({ draw: 'blast', x, y, r, col: cols[0], life: 0.3, maxLife: 0.3, over: 0 });
  burstParticles(x, y, kind, 18, 240);
  const dk = kind === 'ice' ? 'frost' : kind === 'earth' ? 'cracks' : 'scorch';
  addDecal(dk, x, y, Math.min(80, Math.max(18, r * 0.7)), 12);
  G.shake = Math.max(G.shake, Math.min(14, r * 0.28));
  if (G.player && dist(x, y, G.player.x, G.player.y) < r + G.player.r * 0.45) hitPlayer(dmg);
  tone(kind === 'ice' ? 520 : 110, 0.2, kind === 'ice' ? 'triangle' : 'sawtooth', 0.12, kind === 'ice' ? 880 : 52);
}
// Gelombang kejut boss mengembang (Ironwood fase 2): bahaya cincin yang harus dihindari.
function spawnBossShock(x, y, maxR, dmg, col, speed = 260) {
  const life = Math.max(0.2, maxR / speed);
  G.effects.push({ draw: 'bossShock', x, y, r: 12, maxR, speed, dmg, col: col || '#f2d58a', life, maxLife: life });
  tone(140, 0.22, 'sawtooth', 0.1, 70);
  G.shake = Math.max(G.shake, 6);
}
function isExtinguishHit(e, opts) {
  return opts.kind === 'water' || opts.kind === 'ice' || opts.kind === 'steam'
    || (opts.freeze || 0) > 0 || (e.st && e.st.freeze > 0);
}
// Bomber Imp: sulut sumbu (0,6 dtk); selama menyala HP ditahan 1 sampai meledak atau dipadamkan.
export function igniteBomber(e, fuseT = 0.6) {
  if (!e || e.dead || e.type !== 'bomberImp') return;
  if (e.st && e.st.freeze > 0) return;
  const already = !!e.fusing && e.fuseT > 0;
  e.fusing = true;
  e.fuseCancelled = false;
  e.fuseT = already ? Math.min(e.fuseT, fuseT) : fuseT;
  e.fuseMax = 0.6;
  if (e.hp > 1) e.hp = 1;
  e.blinkT = 0;
}
// === Efek visual status beku (murni tampilan, tidak mengubah mekanik/durasi) ===
// Mulai beku: kilatan 2 frame, balok tumbuh 0,1 dtk dari kaki, frost burst + cincin embun.
function startFreezeFx(e) {
  e.freezeAnimT = 0.1;
  e.freezeFlashT = 0.034; // ~2 frame @60fps
  e.freezeSeed = rand(0, TAU);
  shockRing(e.x, e.y + e.r * 0.55, e.r + 16, '#a5d8ff');
  // Duri es menyembul dari lantai di bawah musuh yang membeku.
  G.effects.push({ draw: 'waterSpike', x: e.x, y: e.y + e.r * 0.85, scale: e.boss ? 1.3 : 0.85, life: 0.46, maxLife: 0.46 });
  const cols = ['#e0f2fe', '#7dd3fc', '#bae6fd', '#38bdf8'];
  for (let i = 0; i < 7; i++) {
    const a = rand(0, TAU), sp = rand(26, 105);
    addParticle(e.x + Math.cos(a) * e.r * 0.5, e.y + Math.sin(a) * e.r * 0.4,
      Math.cos(a) * sp, Math.sin(a) * sp * 0.6 - rand(6, 36),
      rand(0.25, 0.5), pick(cols), randi(1, 3), 130, true);
  }
}
// Es pecah: 8-12 pecahan kristal (2/4/6 px) terpental lalu jatuh dan memudar.
function iceShatter(e) {
  const cols = ['#e0f2fe', '#7dd3fc', '#0284c7'];
  const n = 8 + randi(0, 4);
  const baseY = e.y - e.r * 0.2;
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), sp = rand(45, 150);
    const size = i % 3 === 0 ? 6 : i % 3 === 1 ? 4 : 2;
    const p = addRock(e.x + rand(-e.r * 0.5, e.r * 0.5), baseY + rand(-e.r * 0.6, e.r * 0.4),
      Math.cos(a) * sp, Math.sin(a) * sp * 0.45 - rand(8, 52),
      rand(0.3, 0.6), cols[i % cols.length], size, 330, true);
    if (p) p.vz = 0; // pecahan langsung jatuh ringan, tanpa memantul
  }
  shockRing(e.x, e.y + e.r * 0.5, e.r + 20, '#a5d8ff');
  burstParticles(e.x, e.y, 'ice', 5, 80);
}
// === Poles visual kombo 2-3 elemen (murni tampilan; damage/resep tidak berubah) ===
// Efek hybrid di titik bidik: tekstur kedua elemen pembentuk digabung.
export function comboImpactFx(els, ax, ay, angle) {
  if (!els || els.length < 2) return;
  const uniq = [];
  for (const el of els) if (ELEMENTS[el] && !uniq.includes(el)) uniq.push(el);
  if (!uniq.length) return;
  const tier = els.length;
  const life = tier >= 3 ? 0.5 : 0.4;
  // Mono-elemen (QQQ/EEE/RRR) tetap dapat lapisan overcharge; campuran dapat tekstur hybrid.
  const drawEls = uniq.length >= 2 ? uniq : [uniq[0]];
  G.effects.push({ draw: 'hybrid', x: ax, y: ay, els: drawEls, mono: uniq.length < 2, tier, ang: angle, life, maxLife: life, seed: rand(0, TAU) });
  const light = ELEMENTS[uniq[0]].light;
  if (tier >= 3) {
    // Bayangan target singkat 0,15 dtk (hantaman utama TIDAK ditunda).
    G.effects.push({ draw: 'telegraph', x: ax, y: ay, r: 86, color: light, life: 0.15, maxLife: 0.15, crack: true });
    // Double shockwave: dua cincin dengan kecepatan berbeda.
    shockRing(ax, ay, 104, light);
    shockRing(ax, ay, 56, '#fffdf0');
    // Aftermath decal: hangus / retakan / es tipis yang memudar perlahan.
    const dk = uniq.includes('E') ? 'cracks' : uniq.includes('W') ? 'frost' : uniq.includes('Q') ? 'scorch' : 'dust';
    addDecal(dk, ax, ay, 56, 9);
    if (uniq.includes('W') && uniq.includes('Q')) addDecal('puddle', ax + rand(-14, 14), ay + rand(-8, 8), 30, 7);
    // Charge angin di ujung tongkat untuk skill angin besar 3 elemen.
    if (uniq.includes('R')) G.effects.push({ draw: 'airPreparing', x: ax, y: ay - 8, scale: 1.15, life: 0.4, maxLife: 0.4 });
    // Pilar tanah menyembul untuk overcharge tanah.
    if (uniq.includes('E')) G.effects.push({ draw: 'earthWall', x: ax, y: ay + 14, scale: 1.5, life: 0.6, maxLife: 0.6 });
    // Percikan warna campuran (dibatasi agar 60 FPS stabil).
    for (let i = 0; i < 12; i++) {
      const a = rand(0, TAU), sp = rand(90, 260);
      const el = uniq[i % uniq.length];
      addStreak(ax, ay, a, sp, rand(0.16, 0.3), i % 3 === 0 ? '#fffdf0' : ELEMENTS[el].light, rand(1.4, 2.6), rand(10, 22), 0.55, true);
    }
  }
}
// Reaksi lantai (STEAM!/COMBUST!/FREEZE!): lapisan visual bertekstur + 3-layer readable.
export function floorReactionFx(kind, x, y) {
  if (kind !== 'steam' && kind !== 'combust' && kind !== 'freeze') return;
  const life = kind === 'freeze' ? 0.7 : kind === 'combust' ? 0.55 : 0.6;
  G.effects.push({ draw: 'reaction', kind, x, y, life, maxLife: life, seed: rand(0, TAU) });
  if (kind === 'steam') {
    // Gumpalan uap berlapis memuai cepat ke atas + shadow biru-abu di bawah.
    for (let i = 0; i < 10; i++) {
      const a = rand(0, TAU), rr = rand(0, 22);
      addParticle(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.4, rand(-30, 30), -rand(60, 170),
        rand(0.35, 0.7), i % 3 === 0 ? '#9fb0c4' : (i % 3 === 1 ? '#e6edf5' : '#ffffff'), randi(2, 5), -30, true);
    }
    shockRing(x, y, 60, '#e6f4ff');
  } else if (kind === 'combust') {
    shockRing(x, y, 92, '#ff7a2a');
    shockRing(x, y, 52, '#ffd166');
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU + rand(-0.2, 0.2), sp = rand(90, 240);
      addStreak(x, y, a, sp, rand(0.2, 0.4), i % 3 === 0 ? '#fffdf0' : (i % 3 === 1 ? '#ff8a3d' : '#ffd166'), rand(1.8, 3), rand(12, 24), 0.5, true);
    }
    for (let i = 0; i < 8; i++) addParticle(x + rand(-8, 8), y + rand(-6, 6), rand(-50, 50), -rand(30, 110), rand(0.3, 0.6), pick(['#2a1a14', '#3a2418', '#4a3424']), randi(3, 5), -20, false); // asap tipis
    for (let i = 0; i < 8; i++) addParticle(x + rand(-6, 6), y + rand(-4, 4), rand(-90, 90), rand(-140, -30), rand(0.25, 0.5), pick(['#ffb347', '#ff6b35', '#ffe08a']), randi(1, 3), -40, true); // percikan bara
  } else {
    // FREEZE: gelombang kristal runcing menyebar dari titik reaksi.
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU + rand(-0.1, 0.1);
      addStreak(x, y, a, rand(120, 300), rand(0.2, 0.4), i % 2 ? '#d6fbff' : '#7fd4ff', rand(1.4, 2.6), rand(12, 26), 0.6, true);
    }
    for (let i = 0; i < 8; i++) addParticle(x + rand(-10, 10), y + rand(-8, 8), rand(-60, 60), rand(-80, -20), rand(0.3, 0.55), pick(['#e0f2fe', '#7dd3fc', '#a5d8ff']), randi(1, 3), 120, true);
    shockRing(x, y, 96, '#e0f2fe');
  }
}
// Dummy latihan: HP penuh lagi dengan efek pop kecil (tidak pernah mati).
function refillDummy(e) {
  e.hp = e.maxHp;
  e.hpTrail = e.maxHp;
  e.hpTrailHold = 0;
  e.flash = 0.08;
  burstParticles(e.x, e.y, 'heal', 10, 130);
  shockRing(e.x, e.y, 36, '#7ef0d0');
  floatText(e.x, e.y - e.r - 14, 'REFILL!', '#7ef0d0', 11, 0.8);
}
export function damageEnemy(e, dmg, opts = {}) {
  if (!e || e.dead || e.spawnT > 0) return;
  // Roguelite damage pipeline: Final = (Base + FlatBonus) * ProductOfMultipliers
  const flat = opts.dot ? 0 : relicFlatDamage();
  const reactMul = opts.noReact ? 1 : reactElements(e, opts);
  const relicMul = relicDamageMult(e, opts);
  // Afinitas spesialis (x2 WEAK / x0.5 RESIST) + bonus reaksi lantai Stone Golem.
  const aff = affinityOf(e, opts.kind);
  const reactBonus = (e.reactionBonus && reactMul > 1) ? 1 + e.reactionBonus : 1;
  const totalMul = reactMul * relicMul * aff.mul * reactBonus;
  dmg = Math.max(1, Math.round((dmg + flat) * totalMul));
  const prevHp = e.hp;
  e.hp -= dmg;
  if (e.hpTrail === undefined || e.hpTrail < prevHp) e.hpTrail = prevHp;
  e.hpTrailHold = HP_TRAIL_DELAY;
  e.flash = 0.05; // 2 frame putih penuh
  if (!opts.dot) {
    e.hurtT = 0.14;
    const ha = opts.kbAngle !== undefined ? opts.kbAngle : (G.player ? angleTo(G.player.x, G.player.y, e.x, e.y) : 0);
    e.hurtDir = Math.cos(ha) >= 0 ? 1 : -1;
    // 3-beat impact feel: hit-flash putih 2-3 frame + hitstop + shake proporsional.
    const big3 = G.castTier >= 3 || opts.big;
    const big2 = G.castTier >= 2;
    if (big3 || big2) {
      e.flash = big3 ? 0.06 : 0.05; // 2-3 frame putih penuh (sprite white)
      if (big3) {
        addHitStop(0.055); // 55ms
        G.shake = Math.max(G.shake, 7.5);
      } else {
        addHitStop(0.02);
        G.shake = Math.max(G.shake, 2.8);
      }
    }
    if ((e.boss || e.elite) && e.hsCast !== G.castSeq) {
      e.hsCast = G.castSeq;
      addHitStop(big3 ? 0.06 : 0.03);
      if (e.boss) G.zoomPunch = Math.max(G.zoomPunch, 0.035);
    }
  }
  G.stats.damage += dmg;
  // Training Arena: catat damage untuk panel Total/DPS real-time.
  if (G.training) {
    G.trainingTotal = (G.trainingTotal || 0) + dmg;
    if (!G.trainingDmg) G.trainingDmg = [];
    G.trainingDmg.push({ t: G.time, d: dmg });
    if (G.trainingDmg.length > 300) G.trainingDmg.shift();
  }
  if (opts.dot) {
    e.dotAcc = (e.dotAcc || 0) + dmg;
    if (e.dotAcc >= 9) { floatText(e.x, e.y - e.r - 6, Math.round(e.dotAcc), opts.color || '#ffd166', 10); e.dotAcc = 0; }
  } else {
    const big3 = G.castTier >= 3;
    G.comboN++;
    G.comboT = 0.8;
    G.comboPop = 1;
    if (big3) { hitSpark(e.x, e.y, opts.kind || 'fire', rand(0, TAU), 1.6); shockRing(e.x, e.y, 18, '#fff2c0'); }
    // Feedback afinitas: WEAK! emas / RESIST pucat.
    const weak = aff.tag === 'weak';
    const resist = aff.tag === 'resist';
    const hot = totalMul >= 1.5 && !resist;
    const tag = resist ? ' RESIST' : hot ? ' x' + totalMul.toFixed(1) + '!' : '';
    const baseSize = (opts.big ? 14 : 11) + (big3 ? 2 : 0);
    floatText(e.x + rand(-4, 4), e.y - e.r - 6, dmg + tag,
      weak ? '#fde047' : resist ? '#9aa3b8' : hot ? '#ffd166' : (big3 ? '#fff2c0' : (opts.color || '#ffe9a8')),
      weak ? baseSize + 3 : resist ? Math.max(9, baseSize - 2) : baseSize + (hot ? 3 : 0));
    if (weak) floatText(e.x, e.y - e.r - 20, 'WEAK!', '#fde047', 13, 0.8);
    // Pitch escalation saat Mult tinggi / kelemahan agar kombo berantai terasa memuaskan.
    sfxHit(e.boss ? 'boss' : big3 ? 'crit' : 'normal',
      Math.min(8, Math.round(Math.max(0, totalMul - 1) * 4) + (weak ? 2 : 0)));
  }
  burstParticles(e.x, e.y, opts.kind || 'fire', opts.dot ? 2 : (G.castTier >= 3 ? 10 : 6), opts.dot ? 60 : 130);
  applyStatus(e, opts);
  if (opts.kb) {
    let kb = opts.kb;
    if (e.boss) kb *= 0.35;        // Boss lebih tahan knockback
    else if (e.elite) kb *= 0.7;
    if (e.kbResist) kb *= e.kbResist; // Stone Golem: hanya terdorong 30%
    if (opts.kind === 'earth') kb *= 1.15;
    if (G.castTier >= 3) kb *= 1.15;
    const a = opts.kbAngle !== undefined ? opts.kbAngle : angleTo(G.player ? G.player.x : e.x, G.player ? G.player.y : e.y, e.x, e.y);
    e.kx = (e.kx || 0) + Math.cos(a) * kb;
    e.ky = (e.ky || 0) + Math.sin(a) * kb;
  }
  if (e.hp <= 0) {
    if (e.dummy) {
      refillDummy(e);
    } else if (e.type === 'bomberImp') {
      if (isExtinguishHit(e, opts)) {
        if (e.fusing) {
          e.fusing = false; e.fuseCancelled = true;
          floatText(e.x, e.y - e.r - 14, 'PADAM!', '#a5d8ff', 12, 0.8);
          burstParticles(e.x, e.y, 'steam', 12, 120);
        } else {
          e.fuseCancelled = true;
        }
        killEnemy(e);
      } else {
        // Dipicu Api/Tanah/Angin: sumbu tetap menyala sampai habis (bisa dirantai).
        e.hp = 1;
        igniteBomber(e, e.fusing ? 0.2 : 0.6);
      }
    } else {
      killEnemy(e);
    }
  }
}

export function killEnemy(e) {
  if (e.dead) return;
  e.dead = true;
  // Musuh mati saat membeku: balok es pecah (visual saja).
  if (e.st && e.st.freeze > 0) { e.st.freeze = 0; iceShatter(e); }
  G.stats.kills++;
  const newBoss = e.boss && e.type !== 'boss';
  // Drop Gold/Essence (koin magnet ke pemain).
  {
    const coinBase = e.boss ? (newBoss ? 16 : 14) : e.elite ? 5 : e.type === 'golem' ? 3 : (e.type === 'imp' || e.type === 'goblin' || e.type === 'bomberImp') ? 2 : 1;
    const gmul = relicGoldMul();
    const nCoins = e.boss ? (newBoss ? 10 : 8) : e.elite ? 3 : (Math.random() < 0.4 ? 2 : 1);
    for (let i = 0; i < nCoins; i++) {
      G.coins.push({
        x: e.x + rand(-10, 10), y: e.y + rand(-8, 8),
        vx: rand(-90, 90), vy: rand(-140, -50),
        value: (coinBase / nCoins) * gmul,
        life: 12, t: rand(0, 6), z: rand(3, 10), dead: false
      });
    }
  }
  // Bara Menular: musuh yang sedang terbakar meledak membakar musuh lain (bukan boss).
  if (G.player && G.player.upgrades.has('emberDeath') && !e.boss && e.st.burn > 0) {
    explode(e.x, e.y, 55, 8, 'fire', { burn: 2 });
  }
  const spr0 = SPRITES.enemy[e.type].frames[0];
  G.ghosts.push({ spr: spr0, x: e.x, y: e.y + e.r + 4, w: spr0.width * 2, h: spr0.height * 2, life: 0.25, maxLife: 0.25 });
  const kind = e.st.burn > 0 ? 'fire' : e.st.freeze > 0 ? 'ice' : e.st.wet > 0 ? 'water'
    : (e.type === 'boss' ? 'dark' : e.type === 'slime' || e.type === 'miniSlime' ? 'wind'
      : e.type === 'mirrorSlime' ? 'ice'
      : (e.type === 'imp' || e.type === 'cinderShield' || e.type === 'bomberImp') ? 'fire'
      : e.type === 'frostBrute' || e.type === 'glacialArchon' ? 'ice'
      : e.type === 'leechShaman' ? 'heal'
      : e.type === 'galeArcher' ? 'wind'
      : e.type === 'ironwoodGuardian' ? 'earth'
      : e.type === 'magmaWyrmLord' ? 'lava' : 'earth');
  burstParticles(e.x, e.y, kind, e.boss ? 40 : 16, e.boss ? 300 : 180);
  shockRing(e.x, e.y, e.boss ? 180 : 50, e.boss ? (newBoss ? bossFxColor(e.type) : '#ff4ad8') : '#ffd166');

  const total = e.boss ? (e.type === 'boss' ? 30 : (e.xp || 30)) : e.xp;
  const count = e.boss ? 10 : Math.max(1, Math.min(3, total));
  for (let i = 0; i < count; i++) {
    G.crystals.push({
      x: e.x + rand(-14, 14), y: e.y + rand(-14, 14),
      vx: rand(-60, 60), vy: rand(-90, -20),
      value: total / count, t: 0
    });
  }
  if (e.boss) {
    G.banner = { title: 'BOSS DIKALAHKAN!', sub: newBoss ? (e.name + ' tumbang!') : 'Gelombang ' + G.wave + ' berhasil dibersihkan', t: 3.5 };
    G.shake = Math.max(G.shake, newBoss ? 22 : 18);
    addHitStop(0.12);
    if (newBoss) {
      // Ledakan besar + kilau emas khas boss unik.
      const bc = bossFxColor(e.type);
      sfxBossDefeat(e.type);
      burstParticles(e.x, e.y, kind, 52, 340);
      burstParticles(e.x, e.y, 'heal', 14, 220); // kilau emas/permata
      shockRing(e.x, e.y, 230, bc);
      shockRing(e.x, e.y, 140, '#fff3c4');
      G.effects.push({ draw: 'blast', x: e.x, y: e.y, r: 132, col: bc, life: 0.42, maxLife: 0.42, over: 1 });
      for (let i = 0; i < 10; i++) addStreak(e.x, e.y, rand(0, TAU), rand(220, 420), rand(0.24, 0.46), pick(['#ffd166', '#fff3c4', bc]), rand(1.6, 3), rand(14, 28), 0.55, true);
      addDecal('scorch', e.x, e.y, 86, 16);
    } else {
      sfxBoss(); // legacy boss tetap memakai SFX lama
    }
    sfxVictory();
    duckMusic(newBoss ? 0.22 : 0.22, 260); // beri ruang untuk fanfare kemenangan
    if (G.player) {
      G.player.hp = Math.min(G.player.maxHp, G.player.hp + BOSS_KILL_HEAL);
      floatText(G.player.x, G.player.y - 44, '+' + BOSS_KILL_HEAL + ' HP', '#7ef0d0', 13);
    }
  } else {
    sfxKill();
  }
  // Bomber Imp: bila mati tanpa dipadamkan (mis. terbakar / kena ledakan), tetap meledak.
  if (e.type === 'bomberImp' && !e.exploded && !e.fuseCancelled) {
    e.exploded = true;
    bomberBlast(e.x, e.y, e.blastR || 62, e.blastDmg || 16);
  }
  // Mirror Slime: pecah menjadi 2 Mini Slime saat mati.
  if (e.type === 'mirrorSlime') {
    for (let i = 0; i < 2; i++) {
      const sx = clamp(e.x + (i === 0 ? -16 : 16) + rand(-3, 3), ARENA.x + 12, ARENA.x + ARENA.w - 12);
      const sy = clamp(e.y + rand(-6, 6), ARENA.y + 12, ARENA.y + ARENA.h - 12);
      spawnEnemy('miniSlime', sx, sy, G.wave, { spawnT: 0.2 });
    }
    floatText(e.x, e.y - e.r - 18, 'PECAH!', '#d6fbff', 12, 0.8);
    burstParticles(e.x, e.y, 'ice', 10, 140);
  }
}
export function hitPlayer(dmg = 1) {
  if (!G.player || G.player.invuln > 0 || G.state !== 'playing') return;
  const p = G.player;
  if (p.shield > 0) {
    p.shield--;
    p.invuln = 0.6;
    burstParticles(p.x, p.y, 'wind', 16, 140);
    floatText(p.x, p.y - 40, 'PERISAI', '#7ef0d0', 12);
    tone(600, 0.12, 'triangle', 0.14, 900);
    return;
  }
  const amount = Math.max(1, Math.round(dmg));
  const prevHp = p.hp;
  p.hp = Math.max(0, p.hp - amount);
  if (p.hpTrail === undefined || p.hpTrail < prevHp) p.hpTrail = Math.min(p.maxHp, prevHp);
  p.hpTrailHold = HP_TRAIL_DELAY;
  p.invuln = HURT_IFRAME;          // i-frame 0,5 dtk setelah menerima hit
  p.flash = 0.05;                  // putih penuh 2 frame
  G.hurtFlash = HURT_VIGNETTE_T;   // kilatan vignette merah di tepi layar
  G.shake = Math.max(G.shake, 10);
  addHitStop(0.06);
  sfxHurt();
  // Angka damage merah/oranye melayang di atas kepala pemain.
  floatText(p.x, p.y - 46, '-' + amount, '#ff5a4a', 15, 0.9);
  burstParticles(p.x, p.y, 'fire', 14, 160);
  if (p.hp <= 0) { p.hp = 0; gameOver(); }
}
export function spawnEnemy(type, x, y, waveN = G.wave, opts = {}) {
  if (opts.delay > 0) {
    G.spawnQueue.push({ type, x, y, waveN, opts, t: opts.delay });
    return null;
  }
  const bossType = isBossType(type);
  const d = ENEMY_DEFS[type];
  // Boss unik: HP dasar tetap di wave perdananya (5/10/15) lalu naik ringan tiap siklus 5 wave.
  const hpScale = bossType
    ? (type === 'boss' ? 1 : 1 + Math.max(0, (waveN - 5) / 5) * 0.35)
    : 1 + Math.max(0, waveN - 1) * 0.18;
  const hpMul = opts.hpMul || 1, spdMul = opts.speedMul || 1, xpMul = opts.xpMul || 1;
  const baseHp = d.hp * hpScale * hpMul;
  const e = {
    id: G.idCounter++, type, name: d.name, x, y, r: d.r,
    hp: baseHp, maxHp: baseHp, hpTrail: baseHp, hpTrailHold: 0,
    speed: d.speed * 0.88 * (1 + Math.min(0.4, waveN * 0.01)) * spdMul,
    contact: d.contact, proj: d.proj || d.contact, slam: d.slam || d.contact,
    resist: d.resist || null, weak: d.weak || null, weakMul: d.weakMul || 0, kbResist: d.kbResist || 0, reactionBonus: d.reactionBonus || 0,
    xp: d.xp * xpMul,
    flash: 0, dead: false, anim: rand(0, 10),
    kx: 0, ky: 0, st: { burn: 0, burnDps: 0, wet: 0, slow: 0, slowMul: 0, freeze: 0, stun: 0 },
    shootCd: type === 'galeArcher' ? rand(0.9, 1.7) : rand(1.2, 2.4), slamCd: rand(2, 4), summonCd: 5, windup: 0, windupMax: 0, windupType: '',
    aimT: 0, aimMax: type === 'galeArcher' ? 0.5 : 0.45, aimAng: 0, ringT: 0, ringMax: 0.6,
    atkCd: rand(0.2, 0.8), lungeT: 0, lungeX: 0, lungeY: 0,
    boss: bossType, dotAcc: 0, enraged: false,
    dummy: !!d.dummy, homeX: null, homeY: null,
    spawnT: opts.spawnT ?? (bossType ? 0.5 : 0.3), maxSpawnT: 0, squash: 0,
    face: 1, moving: false, stepT: 0, stepCount: 0, hurtT: 0, hurtDir: 0,
    aimKick: 0, ringKick: 0, aimTick: 0, ringTick: 0, tickT: 0, tgSeed: 0, windFx: 0,
    // AI musuh baru
    fuseT: 0, fuseMax: d.fuse || 0.6, fusing: false, fuseCancelled: false, exploded: false, blastR: d.blastR || 62, blastDmg: d.blastDmg || 16, blinkT: 0,
    healCd: d.healEvery ? rand(1.0, 1.9) : 0, healCastT: 0, strafeDir: Math.random() < 0.5 ? -1 : 1, strafeT: rand(1.2, 2.4),
    // AI boss unik (timer semua berbasis dt)
    rootCd: rand(1.6, 2.4), rootKick: 0, rockCd: rand(3.0, 3.8), rockAimT: 0, rockAimMax: 0.35, rockAimAng: 0, rockKick: 0, shockKick: 0,
    chargeCd: rand(1.8, 2.6), chargeAimT: 0, chargeAimMax: 0.6, chargeAimAng: 0, chargeT: 0, chargeAng: 0, chargeLen: 240, chargeTrailT: 0, chargeTick: 0,
    novaCd: rand(2.4, 3.2), novaAimT: 0, novaAimMax: 0.5, fanCd: rand(1.4, 2.0), fanAimT: 0, fanAimMax: 0.4, fanAimAng: 0, fanKick: 0,
    spiralCd: rand(3.4, 4.2), spiralT: 0, spiralTick: 0, spiralAng: 0, spiralAim: 0, spiralAimMax: 0.35,
    pillarCd: rand(2.2, 3.0), pillarKick: 0, tpCd: rand(3.0, 3.8), tpFx: 0, tpKick: 0, freezeCd: rand(2.4, 3.2),
    // FSM
    state: 'IDLE', stateTimer: 0, recoveryT: 0, attackT: 0
  };
  e.maxSpawnT = e.spawnT;
  if (type === 'boss') {
    e.hp = e.maxHp = 420 * (1 + Math.max(0, waveN / 5 - 1) * 0.6);
    e.xp = 30;
  }
  if (opts.elite && !bossType) {
    e.elite = true;
    e.hp *= 2.2; e.maxHp = e.hp;
    e.speed *= 1.1;
    e.xp *= 3;
  }
  e.hpTrail = e.hp;
  e.hpTrailHold = 0;
  G.enemies.push(e);
  const burstKind = (type === 'imp' || type === 'cinderShield' || type === 'bomberImp') ? 'fire'
    : (type === 'golem' || type === 'ironwoodGuardian') ? 'earth'
    : (type === 'frostBrute' || type === 'glacialArchon') ? 'ice'
    : type === 'magmaWyrmLord' ? 'lava'
    : type === 'leechShaman' ? 'heal'
    : type === 'boss' ? 'dark' : 'wind';
  burstParticles(x, y, burstKind, bossType ? 24 : 14, bossType ? 210 : 160);
  shockRing(x, y, bossType && type !== 'boss' ? 76 : 40, type === 'boss' ? '#ff4ad8' : bossType ? bossFxColor(type) : '#66e0ff');
  return e;
}
export function updateSpawnQueue(dt) {
  for (let i = G.spawnQueue.length - 1; i >= 0; i--) {
    const it = G.spawnQueue[i];
    it.t -= dt;
    if (it.t <= 0) {
      G.spawnQueue.splice(i, 1);
      spawnEnemy(it.type, it.x, it.y, it.waveN, Object.assign({}, it.opts, { delay: 0 }));
    }
  }
}
export function spawnPosition() {
  for (let i = 0; i < 30; i++) {
    const edge = randi(0, 3);
    let x, y;
    if (edge === 0) { x = rand(ARENA.x + 30, ARENA.x + ARENA.w - 30); y = ARENA.y + 24; }
    else if (edge === 1) { x = rand(ARENA.x + 30, ARENA.x + ARENA.w - 30); y = ARENA.y + ARENA.h - 24; }
    else if (edge === 2) { x = ARENA.x + 24; y = rand(ARENA.y + 30, ARENA.y + ARENA.h - 30); }
    else { x = ARENA.x + ARENA.w - 24; y = rand(ARENA.y + 30, ARENA.y + ARENA.h - 30); }
    if (!G.player || dist(x, y, G.player.x, G.player.y) > 200) return { x, y };
  }
  return { x: ARENA.x + 40, y: ARENA.y + 40 };
}
export function spawnProjectile(o) {
  const pr = {
    id: G.idCounter++, x: o.x, y: o.y,
    vx: Math.cos(o.angle) * o.speed, vy: Math.sin(o.angle) * o.speed,
    r: o.r || 6, damage: o.damage || 10, life: o.life || 1.5, maxLife: o.life || 1.5,
    kind: o.kind || 'fire', owner: o.owner || 'player',
    pierce: o.pierce || 0, hitSet: new Set(),
    kb: o.kb || 0, burn: o.burn || 0, wet: o.wet || 0, slow: o.slow || 0,
    freeze: o.freeze || 0, stun: o.stun || 0,
    aoe: o.aoe || 0, aoeDmg: o.aoeDmg || 0, aoeBurn: o.aoeBurn || 0,
    rot: rand(0, TAU), spin: rand(2.5, 5.5) * (Math.random() < 0.5 ? -1 : 1),
    trailT: 0, trail: [],
    tier: o.tier || G.castTier || 1,
    // Metadata visual: elemen penyusun cast (untuk aura kombo). Tidak dipakai mekanik.
    els: o.els || (G.player ? G.player.lastCastEls : null),
    color: (PARTICLE_COLORS[o.kind] || PARTICLE_COLORS.fire)[0]
  };
  G.projectiles.push(pr);
  // Fire Bolt (Q): muzzle flash di ujung tongkat + percikan bara ke depan + recoil ringan.
  if (isFireBolt(pr)) {
    for (let i = 0; i < 4; i++) {
      const a = o.angle + rand(-0.3, 0.3);
      addParticle(o.x, o.y - 6, Math.cos(a) * rand(90, 200), Math.sin(a) * rand(90, 200) - 20,
        rand(0.12, 0.22), i % 2 ? '#facc15' : '#fb923c', 2, 0, true);
    }
    if (G.player) { G.player.boltRecoilT = 0.1; G.player.boltRecoilAng = o.angle; G.player.muzzleKind = 'fire'; }
  }
  // Water Jet (W): riak startup kecil di ujung tongkat + recoil ringan ke belakang.
  if (isWaterJet(pr)) {
    if (!G.player || (G.player.boltRecoilT || 0) <= 0) {
      G.effects.push({ draw: 'waterStartUp', variant: 1, x: o.x, y: o.y + 4, scale: 0.5, life: 0.3, maxLife: 0.3 });
      for (let i = 0; i < 4; i++) {
        const a = o.angle + rand(-0.35, 0.35);
        addParticle(o.x, o.y - 4, Math.cos(a) * rand(70, 170), Math.sin(a) * rand(70, 170) - 10,
          rand(0.12, 0.24), i % 2 ? '#d6fbff' : '#7fd4ff', 2, 60, true);
      }
      if (G.player) { G.player.boltRecoilT = 0.1; G.player.boltRecoilAng = o.angle; G.player.muzzleKind = 'water'; }
    }
  }
  // Wind Gust / Gale Burst: hembusan angin lurus di ujung tongkat.
  if (pr.owner === 'player' && pr.kind === 'wind' && G.player) {
    G.effects.push({ draw: 'airBurst', x: o.x, y: o.y, ang: o.angle, scale: 0.9, life: 0.35, maxLife: 0.35 });
  }
  // Rock Throw (E): kepulan debu cokelat-krem di ujung tongkat + recoil ringan.
  if (isRockThrow(pr)) {
    for (let i = 0; i < 4; i++) {
      const a = o.angle + Math.PI + rand(-0.5, 0.5);
      addParticle(o.x, o.y - 2, Math.cos(a) * rand(30, 90), Math.sin(a) * rand(30, 90) - rand(6, 24),
        rand(0.2, 0.4), i % 2 ? '#b8a68a' : '#d8cfae', randi(2, 3), 30, false);
    }
    if (G.player) { G.player.boltRecoilT = 0.1; G.player.boltRecoilAng = o.angle; G.player.muzzleKind = 'earth'; }
  }
  // Big Fireball (QQ): kilatan bara putih-oranye + recoil sedikit lebih terasa dari Q.
  if (isBigFireball(pr)) {
    G.effects.push({ draw: 'star', x: o.x, y: o.y - 6, ang: o.angle, color: '#ffb347', tier: 3, life: 0.12, maxLife: 0.12 });
    G.effects.push({ draw: 'blast', x: o.x, y: o.y - 4, r: 20, col: '#ff8a3d', life: 0.1, maxLife: 0.1, over: 0 });
    for (let i = 0; i < 5; i++) {
      const a = o.angle + rand(-0.35, 0.35);
      addParticle(o.x, o.y - 5, Math.cos(a) * rand(100, 220), Math.sin(a) * rand(100, 220) - 25,
        rand(0.14, 0.26), i % 2 ? '#facc15' : '#fb923c', 2, 0, true);
    }
    if (G.player) { G.player.boltRecoilT = 0.12; G.player.boltRecoilAng = o.angle; G.player.muzzleKind = 'fireball'; }
  }
  return pr;
}
export function addEffect(o) { G.effects.push(Object.assign({ life: 1, maxLife: 1, tick: 0, interval: 0.2, everyFrame: false, dead: false }, o)); }
export function normAngle(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
export function gameOver() {
  // Training Arena tidak pernah game over: HP dipulihkan, tetap bisa latihan.
  if (G.training) {
    if (G.player) { G.player.hp = G.player.maxHp; G.player.hpTrail = G.player.maxHp; G.player.invuln = 1; }
    return;
  }
  G.state = 'gameover';
  G.shake = 16; G.camKickX = 0; G.camKickY = 0; G.zoomPunch = 0; G.hitStop = 0;
  G.inputBuffer = null;
  mouse.down = false;
  G.hoveredEnemy = null;
  G.lockedTarget = null;
  if (G.player) { G.player.moveTarget = null; G.player.lockedTargetId = null; G.player.queue.length = 0; G.player.castCd = 0; G.player.castCdMax = 0; }
  burstParticles(G.player.x, G.player.y, 'dark', 30, 260);
  sfxGameOver();
  if (G.wave > G.bestWave) {
    G.bestWave = G.wave;
    try { localStorage.setItem('ea_best', String(G.bestWave)); } catch (e) { /* abaikan */ }
  }
}
export function setMoveTarget(x, y) {
  if (!G.player) return;
  G.player.moveTarget = {
    x: clamp(x, ARENA.x + G.player.r, ARENA.x + ARENA.w - G.player.r),
    y: clamp(y, ARENA.y + G.player.r, ARENA.y + ARENA.h - G.player.r)
  };
}
// =====================================================================
// Spellblade: Dual-Infusion Core+Edge (tanpa Kuali) & kontrol manual
// =====================================================================
function stanceOf(el) { return STANCE_INFO[el] || STANCE_INFO.Q; }
function getBlade(p) {
  const core = (p && p.bladeCore && STANCE_INFO[p.bladeCore]) ? p.bladeCore : ((p && p.activeElement) || 'Q');
  const edge = (p && p.bladeEdge && STANCE_INFO[p.bladeEdge]) ? p.bladeEdge : core;
  return { core, edge, info: bladeInfo(core, edge) };
}
function aimAngleFromPlayer(p) {
  // Arah tebasan ke kursor, kecuali ada lockedTarget dalam jangkauan pendek.
  if (p && p.lockedTargetId != null) {
    const t = G.enemies.find(e => e && e.id === p.lockedTargetId && !e.dead && e.spawnT <= 0);
    if (t && (dist(p.x, p.y, t.x, t.y) - t.r) <= 120) return Math.atan2(t.y - p.y, t.x - p.x);
  }
  const ax = clamp(mouse.x, ARENA.x, ARENA.x + ARENA.w);
  const ay = clamp(mouse.y, ARENA.y, ARENA.y + ARENA.h);
  return Math.atan2(ay - p.y, ax - p.x);
}
function edgeDist(a, b) { return dist(a.x, a.y, b.x, b.y) - (b.r || 0); }
function inSlashRange(p, e, reach, half, ang) {
  if (edgeDist(p, e) > reach) return false;
  return Math.abs(normAngle(angleTo(p.x, p.y, e.x, e.y) - ang)) <= half;
}
function addCrackEffect(x, y, r, life = 0.5) {
  const segs = [];
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = i * TAU / n + rand(-0.3, 0.3);
    const L = r * rand(0.55, 1.0);
    const pts = [[0, 0]];
    let cx = 0, cy = 0;
    for (let k = 1; k <= 4; k++) {
      cx += Math.cos(a + rand(-0.4, 0.4)) * (L / 4);
      cy += Math.sin(a + rand(-0.4, 0.4)) * (L / 4) * 0.55;
      pts.push([cx, cy]);
    }
    segs.push(pts);
  }
  G.effects.push({ draw: 'crack', life, maxLife: life, x, y, segs });
}
function meleeZone(x, y, r, kind, life, dps, opts = {}) {
  G.zones.push(Object.assign({
    x, y, r, life, maxLife: life, kind, dps,
    tick: 0.45, tickT: 0, noDamage: false, slow: 0, pull: 0, burn: 0, wet: 0,
    freezeEvery: 0, freezeT: 0, freezeDur: 0, vx: 0, vy: 0
  }, opts));
}
function fireZoneNear(x, y, rad) {
  for (const z of G.zones) {
    if (z.dead) continue;
    const fire = z.kind === 'lava' || z.kind === 'fire' || (z.burn || 0) > 0;
    if (!fire) continue;
    if (dist(x, y, z.x, z.y) <= rad + z.r) return z;
  }
  return null;
}
function flareSweep(x, y, baseDmg) {
  const z = fireZoneNear(x, y, 80);
  if (!z) return false;
  z.maxLife = Math.max(z.maxLife || 3, z.life + 0.9);
  z.life = Math.min(z.maxLife, z.life + 1.6);
  z.r = Math.min(96, z.r + 14);
  floatText(x, y - 34, 'FLARE SWEEP!', '#ff8a3d', 15, 1.3);
  G.effects.push({ draw: 'blast', x: z.x, y: z.y, r: z.r + 26, col: '#ff8a3d', life: 0.28, maxLife: 0.28 });
  shockRing(z.x, z.y, z.r + 24, '#ffb347');
  for (let i = 0; i < 18; i++) {
    const a = rand(0, TAU);
    addStreak(z.x + Math.cos(a) * z.r * 0.4, z.y + Math.sin(a) * z.r * 0.35, a, rand(140, 300), rand(0.2, 0.4), pick(PARTICLE_COLORS.lava), rand(1.4, 2.6), rand(10, 20), 0.6, true);
  }
  for (const o of G.enemies) {
    if (o.dead || o.spawnT > 0) continue;
    if (dist(z.x, z.y, o.x, o.y) <= z.r + 30 + o.r) {
      damageEnemy(o, baseDmg * 0.45, { noReact: true, kind: 'fire', burn: 2.5, kb: 100, kbAngle: angleTo(z.x, z.y, o.x, o.y), color: '#ffb347' });
    }
  }
  G.shake = Math.max(G.shake, 6);
  addHitStop(0.025);
  tone(200, 0.2, 'sawtooth', 0.09, 640);
  return true;
}

function stanceSwapShockwave(p, core, edge) {
  if ((p.fury || 0) < 2) return;
  const C = stanceOf(core), E = stanceOf(edge);
  const info = bladeInfo(core, edge);
  const ang = aimAngleFromPlayer(p);
  const r = 86;
  G.effects.push({ draw: 'slash', life: 0.2, maxLife: 0.2, x: p.x, y: p.y - 8, ang, r, step: 2, col: E.light, half: Math.PI });
  G.effects.push({ draw: 'slash', life: 0.2, maxLife: 0.2, x: p.x, y: p.y - 8, ang: ang + Math.PI, r: r - 10, step: 1, col: C.light, half: Math.PI });
  shockRing(p.x, p.y, r + 18, info.light);
  floatText(p.x, p.y - 56, 'STANCE SWAP!', info.light, 11, 0.8);
  for (const e of G.enemies) {
    if (e.dead || e.spawnT > 0) continue;
    if (edgeDist(p, e) > r) continue;
    damageEnemy(e, 6 * (p.meleeMul || 1), { kb: 120, kbAngle: angleTo(p.x, p.y, e.x, e.y), kind: E.kind, color: E.light, noReact: true });
    applyBladeStatus(e, core, edge, 0, ang, 0);
  }
  addHitStop(0.02);
  G.shake = Math.max(G.shake, 4);
  tone(920, 0.08, 'triangle', 0.06, 1400);
}

function applyBladeStatus(e, core, edge, step, ang, dmg) {
  if (!e || e.dead) return { reacted: null, dMul: 1 };
  const dual = core !== edge;
  const key = fusionKey(core, edge);
  const C = stanceOf(core), E = stanceOf(edge);
  if (!e.st) e.st = { burn: 0, burnDps: 0, wet: 0, slow: 0, slowMul: 0, freeze: 0, stun: 0 };
  let dMul = 1;
  let reacted = null;
  // base edge element status
  if (edge === 'Q' || core === 'Q') applyStatus(e, { burn: dual ? 2.2 : 2.5 });
  if (edge === 'W' || core === 'W') applyStatus(e, { slow: 0.45, slowDur: 1.7 });
  if (edge === 'R') { e.kx = (e.kx || 0) + Math.cos(ang) * 150; e.ky = (e.ky || 0) + Math.sin(ang) * 150; }
  if (core === 'R' && edge !== 'R') { e.kx = (e.kx || 0) + Math.cos(ang) * 80; e.ky = (e.ky || 0) + Math.sin(ang) * 80; }

  // dual fusions
  if (key === 'QW') {
    reacted = 'steam';
    applyStatus(e, { slow: 0.55, slowDur: 2.0, burn: 1.6 });
    floatText(e.x, e.y - e.r - 18, 'STEAM!', '#d6f0ff', 14, 1.1);
    burstParticles(e.x, e.y, 'steam', 10, 140);
    meleeZone(e.x, e.y, 36, 'steam', 1.4, 2.5, { slow: 0.35, burn: 1.2, tick: 0.35 });
  } else if (key === 'QE') {
    applyStatus(e, { burn: 2.8 });
    if (step === 2) {
      meleeZone(clamp(e.x, ARENA.x + 20, ARENA.x + ARENA.w - 20), clamp(e.y, ARENA.y + 20, ARENA.y + ARENA.h - 20), 34, 'lava', 2.2, 4, { burn: 2.5, tick: 0.4 });
      burstParticles(e.x, e.y, 'lava', 10, 160);
    }
  } else if (key === 'QR') {
    applyStatus(e, { burn: 2.4 });
    // sapuan garis depan (cambuk): musuh di belakang target sepanjang arah tebasan ikut kena ringan
    for (const o of G.enemies) {
      if (o === e || o.dead || o.spawnT > 0) continue;
      const da = Math.abs(normAngle(angleTo(pOf().x, pOf().y, o.x, o.y) - ang));
      const dd = edgeDist(pOf(), o);
      if (da < 0.28 && dd < edgeDist(pOf(), e) + 70 && dd > edgeDist(pOf(), e) - 10) {
        damageEnemy(o, Math.max(2, dmg * 0.35), { noReact: true, kind: 'fire', burn: 1.5, color: '#ffd166', kb: 40, kbAngle: ang });
      }
    }
  } else if (key === 'WE') {
    const frozen = (e.st.freeze || 0) > 0;
    applyStatus(e, { freeze: frozen ? 0.3 : 0.8, slow: 0.5, slowDur: 1.6 });
    if (frozen) {
      dMul *= 1.6;
      iceShatter(e);
      e.st.freeze = 0;
      floatText(e.x, e.y - e.r - 18, 'SHATTER!', '#ffd166', 15, 1.2);
      burstParticles(e.x, e.y, 'ice', 12, 180);
      burstParticles(e.x, e.y, 'earth', 8, 140);
      shockRing(e.x, e.y, 42, '#a5d8ff');
      addHitStop(0.03);
      tone(260, 0.12, 'square', 0.08, 90);
      reacted = 'shatter';
    }
  } else if (key === 'WR') {
    // serpihan es berputar (orbit) di sekitar musuh
    G.effects.push({ draw: 'orbit', life: 1.1, maxLife: 1.1, x: e.x, y: e.y, r: e.r + 18, col: '#a5d8ff', followId: e.id });
    applyStatus(e, { slow: 0.55, slowDur: 1.8 });
  } else if (key === 'ER') {
    // tarik ke depan pedang + pusaran pasir
    e.kx = (e.kx || 0) + Math.cos(ang) * 140;
    e.ky = (e.ky || 0) + Math.sin(ang) * 140;
    meleeZone(e.x, e.y, 30, 'sand', 1.4, 2.2, { slow: 0.25, pull: 24, tick: 0.35, vx: Math.cos(ang) * 12, vy: Math.sin(ang) * 12 });
  }

  // base 3-hit special from single elements (still active in dual, lighter where needed)
  if (edge === 'W' && !dual) {
    e.chill = (e.chill || 0) + 1;
    if (e.chill >= 3) {
      e.chill = 0;
      applyStatus(e, { freeze: 1.2 });
      floatText(e.x, e.y - e.r - 18, 'FROZEN!', '#a5d8ff', 14, 1.2);
      burstParticles(e.x, e.y, 'ice', 14, 150);
      shockRing(e.x, e.y, 30, '#a5d8ff');
      tone(1100, 0.12, 'triangle', 0.06, 1500);
    }
  } else if (edge === 'W' && dual && key !== 'WE') {
    e.chill = (e.chill || 0) + 1;
    if (e.chill >= 3) { e.chill = 0; applyStatus(e, { freeze: 1.0 }); floatText(e.x, e.y - e.r - 18, 'FROZEN!', '#a5d8ff', 13, 1.0); burstParticles(e.x, e.y, 'ice', 10, 120); }
  }

  // Steam legacy on actual wet/burn contact for QW feel is already handled.
  // Flare/Thermal melt reactions (kept as bonus reactions).
  const rLock = e.stanceCd && G.time < e.stanceCd;
  if (!rLock) {
    if (edge === 'Q' && (e.st.freeze > 0 || e.st.slow > 0) && key !== 'WR' && key !== 'WE') {
      dMul *= 1.5; if (e.st.freeze > 0) iceShatter(e); e.st.freeze = 0; e.st.slow = 0; e.st.slowMul = 0; e.stanceCd = G.time + 0.8;
      floatText(e.x, e.y - e.r - 18, 'MELT!', '#ffb347', 13, 1.0);
      burstParticles(e.x, e.y, 'fire', 10, 150);
      // Tabrakan 2 elemen dramatis: uap mendidih + percikan panas di atas pecahan es.
      burstParticles(e.x, e.y, 'steam', 8, 120);
      // MELT: cipratan air dari balok es yang meleleh.
      G.effects.push({ draw: 'waterSplash', x: e.x, y: e.y + e.r * 0.7, scale: 0.8, life: 0.44, maxLife: 0.44 });
      for (let i = 0; i < 7; i++) addParticle(e.x + rand(-6, 6), e.y + rand(-8, 4), rand(-50, 50), rand(-130, -40), rand(0.2, 0.42), pick(['#ffd166', '#ff8a3d', '#fffdf0']), randi(1, 3), -30, true);
    } else if (edge === 'R' && fireZoneNear(e.x, e.y, 80) && !reacted) {
      flareSweep(e.x, e.y, dmg || 6);
    }
  }
  return { reacted, dMul };
}
function pOf() { return G.player || { x: W / 2, y: H / 2 }; }

function ensureBladeState(p) {
  if (!p) return;
  if (!p.bladeCore) p.bladeCore = p.activeElement || 'Q';
  if (!p.bladeEdge) p.bladeEdge = p.activeElement || p.bladeCore;
  p.activeElement = p.bladeEdge;
}

// Tekan Q/W/E/R sebagai Spellblade: infusi instan ke Core+Edge (tanpa Kuali).
export function setStance(el) {
  return infuseBlade(el);
}
export function infuseBlade(el) {
  const p = G.player;
  if (!p || G.state !== 'playing' || p.classId !== 'spellblade' || !STANCE_INFO[el]) return false;
  if (!p.unlockedElements.has(el)) {
    sfxDeny();
    floatText(p.x, p.y - 52, 'TERKUNCI', '#9aa3b8', 10);
    return false;
  }
  if ((p.stanceCd || 0) > 0) {
    sfxDeny();
    return false;
  }
  ensureBladeState(p);
  const prevCore = p.bladeCore;
  const prevEdge = p.bladeEdge;
  // Geser slot: Core = Edge lama, Edge = elemen baru. Jika kosong/sama dua-duanya, tetap geser (hasil single).
  p.bladeCore = prevEdge;
  p.bladeEdge = el;
  p.activeElement = el;
  p.stanceCd = p.stanceCdMax || 0.5;
  p.lastCastColor = (STANCE_INFO[el] || STANCE_INFO.Q).light;
  p.stanceFlash = 0.28;
  const info = bladeInfo(p.bladeCore, p.bladeEdge);
  const C = stanceOf(p.bladeCore), E = stanceOf(p.bladeEdge);
  for (let i = 0; i < 14; i++) {
    const a = rand(0, TAU), d = rand(8, 30);
    const col = i % 2 ? E.col : C.col;
    addStreak(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d * 0.7 - 8,
      a + Math.PI + rand(-0.4, 0.4), rand(70, 170), rand(0.16, 0.3),
      pick(PARTICLE_COLORS[col] || PARTICLE_COLORS.fire), rand(1.2, 2.2), rand(8, 16), 0.6, true);
  }
  shockRing(p.x, p.y - 4, 34, info.light);
  floatText(p.x, p.y - 52, info.name, info.light, 10, 0.75);
  // Fury >= 2: Stance-Swap Shockwave otomatis (tanpa jeda).
  const changed = !(prevCore === p.bladeCore && prevEdge === p.bladeEdge);
  if (changed) stanceSwapShockwave(p, p.bladeCore, p.bladeEdge);
  sfxStance(el);
  return true;
}

// Tebasan dasar (SPASI): 3-hit combo manual, isi Fury, efek per Core+Edge.
export function swordAttack() {
  const p = G.player;
  if (!p || G.state !== 'playing' || p.classId !== 'spellblade') return false;
  if ((p.attackCd || 0) > 0) {
    // Input buffering 0,15 dtk sebelum animasi/ cooldown selesai.
    if (p.attackCd <= 0.151) G.inputBuffer = { type: 'slash', t: 0.22 };
    return false;
  }
  ensureBladeState(p);
  const core = p.bladeCore, edge = p.bladeEdge;
  const info = bladeInfo(core, edge);
  const C = stanceOf(core), E = stanceOf(edge);
  const dual = core !== edge;
  const key = fusionKey(core, edge);
  const step = (p.comboT || 0) > 0 ? (p.comboIdx + 1) % 3 : 0;
  p.comboIdx = step;
  p.comboT = 2.0;
  // Tempo: Ventus +35% kecepatan serang; Terra lebih lambat; Frost Gale sangat cepat.
  let cd = step === 2 ? 0.32 : 0.2;
  if (edge === 'R' || core === 'R') cd /= 1.35;
  if (key === 'WR') cd *= 0.78; // super cepat
  if (edge === 'E' || core === 'E') cd *= 1.12;
  p.attackCd = cd / Math.max(0.5, p.attackSpdMul || 1);
  p.castAnim = 0.16;
  p.castKick = 0.8;
  const ang = aimAngleFromPlayer(p);
  p.castAng = ang;
  // Jangkauan & lengkung tebasan (edge-to-edge).
  let reach = step === 2 ? 92 : 68;
  let half = step === 2 ? 1.6 : 1.15;
  if (edge === 'W' || core === 'W') half += 0.28; // Glacies/ice lebih lebar
  if (edge === 'R' || core === 'R') { reach *= 1.28; half += 0.08; } // Ventus lebih panjang
  if (key === 'QR') reach *= 1.35; // Solar Whip +35% (di atas ventus)
  if (key === 'QE') half += 0.15; // Magma Greatsword bilah melebar
  let dmg = (step === 2 ? 12 : 6 + step * 2) * (p.meleeMul || 1);
  if (edge === 'E' || core === 'E') dmg *= 1.4; // Terra +40%
  if (key === 'QE') dmg *= 1.15; // Magma lebih berat
  if (key === 'WE') dmg *= 1.05;
  const targets = [];
  for (const e of G.enemies) {
    if (e.dead || e.spawnT > 0) continue;
    if (!inSlashRange(p, e, reach, half, ang)) continue;
    targets.push(e);
  }
  let hitCount = 0;
  for (const e of targets) {
    if (e.dead) continue;
    const preFrozen = (e.st && e.st.freeze > 0) || false;
    let d = dmg;
    let kb = 70;
    if (edge === 'E' || core === 'E') kb = step === 2 ? 300 : 180;
    else if (step === 2) kb = 150;
    if (edge === 'R') kb = 0; // Ventus menarik, bukan mendorong
    const stRes = applyBladeStatus(e, core, edge, step, ang, d);
    d *= stRes.dMul;
    const opts = { kb, kbAngle: ang, kind: E.kind, color: E.light };
    if (edge === 'Q' || core === 'Q') opts.burn = dual ? 2.2 : 2.5;
    if (edge === 'W' || core === 'W') { opts.slow = 0.45; opts.slowDur = 1.7; }
    if (key === 'QW') { opts.slow = 0.55; opts.slowDur = 2.0; opts.noReact = false; }
    if (key === 'WE' && preFrozen) { opts.noReact = true; }
    damageEnemy(e, d, opts);
    hitCount++;
    for (let i = 0; i < 4; i++) {
      addStreak(e.x, e.y, ang + rand(-0.6, 0.6), rand(120, 250), rand(0.1, 0.2),
        i % 2 ? '#ffffff' : (i % 3 === 0 ? C.light : E.light), rand(1, 2), rand(8, 16), 0.6, true);
    }
    // Sandstorm cleaver: tarik ke depan pedang (arah serang) saat kena
    if (key === 'ER' && !e.dead) {
      e.kx = (e.kx || 0) + Math.cos(ang) * 160;
      e.ky = (e.ky || 0) + Math.sin(ang) * 160;
    }
  }

  // Efek hit ke-3 khusus.
  const tipX = clamp(p.x + Math.cos(ang) * (reach * 0.8), ARENA.x + 10, ARENA.x + ARENA.w - 10);
  const tipY = clamp(p.y + Math.sin(ang) * (reach * 0.8), ARENA.y + 10, ARENA.y + ARENA.h - 10);
  if (step === 2) {
    if (edge === 'Q' || core === 'Q') {
      explode(tipX, tipY, 46, 8 * (p.meleeMul || 1), 'fire', { burn: 2, kb: 90 });
      burstParticles(tipX, tipY, 'lava', 10, 180);
    }
    if (edge === 'E' || core === 'E') {
      explode(tipX, tipY, key === 'QE' ? 60 : 54, (key === 'QE' ? 12 : 10) * (p.meleeMul || 1), 'earth', { kb: 240 });
      addCrackEffect(tipX, tipY, key === 'QE' ? 58 : 52, 0.5);
      addDecal('cracks', tipX, tipY, 30, 12);
      if (key === 'QE') meleeZone(tipX, tipY, 38, 'lava', 2.4, 4.5, { burn: 2.5, tick: 0.4 });
      G.shake = Math.max(G.shake, 7);
    }
    if (edge === 'W' || core === 'W') {
      shockRing(tipX, tipY, 48, E.light);
      for (let i = 0; i < 8; i++) {
        const a = rand(0, TAU);
        addStreak(tipX + Math.cos(a) * 10, tipY + Math.sin(a) * 10, a, rand(90, 180), rand(0.14, 0.26), pick(PARTICLE_COLORS.ice), rand(1.2, 2.2), rand(8, 16), 0.5, true);
      }
    }
    if (edge === 'R' || core === 'R') {
      shockRing(tipX, tipY, 60, E.light);
      for (const e of G.enemies) {
        if (e.dead || e.spawnT > 0) continue;
        if (dist(tipX, tipY, e.x, e.y) <= 64 + e.r) {
          const a = angleTo(e.x, e.y, p.x, p.y);
          e.kx = (e.kx || 0) + Math.cos(a) * 140;
          e.ky = (e.ky || 0) + Math.sin(a) * 140;
        }
      }
    }
    if (key === 'ER') {
      meleeZone(tipX, tipY, 40, 'sand', 1.6, 2.4, { slow: 0.3, pull: 28, tick: 0.35 });
    }
  }
  // Sandstorm selalu meninggalkan pusaran kecil saat mengenai/menebas.
  if (key === 'ER') {
    meleeZone(tipX, tipY, 28, 'sand', 1.2, 1.8, { slow: 0.2, pull: 20, tick: 0.35, vx: Math.cos(ang) * 10, vy: Math.sin(ang) * 10 });
  }
  // Frost Gale serpihan es berputar di sekitar musuh yang kena.
  if (key === 'WR') {
    for (const e of targets) {
      if (!e.dead) G.effects.push({ draw: 'orbit', life: 1.0, maxLife: 1.0, x: e.x, y: e.y, r: e.r + 16, col: '#a5d8ff', followId: e.id });
    }
  }

  G.effects.push({ draw: 'slash', life: step === 2 ? 0.2 : 0.16, maxLife: step === 2 ? 0.2 : 0.16, x: p.x, y: p.y - 8, ang, r: reach, step, col: E.light, col2: C.light, dual, half });
  if (hitCount > 0) {
    p.fury = Math.min(p.furyMax || 3, (p.fury || 0) + 1);
    if (p.fury >= (p.furyMax || 3)) {
      sfxFuryFull();
      floatText(p.x, p.y - 60, 'FURY PENUH! [F]', '#ffd166', 11, 0.9);
      shockRing(p.x, p.y - 4, 32, '#ffd166');
    }
    addHitStop(0.03);
    G.shake = Math.max(G.shake, 2 + step);
  }
  sfxSlash(step + 1);
  return true;
}

// Weapon Finisher (F / Klik Kiri saat Fury 3): putaran/hantaman besar per Core + ledakan reaksi bonus jika dual aktif.
export function weaponFinisher() {
  const p = G.player;
  if (!p || G.state !== 'playing' || p.classId !== 'spellblade') return false;
  if ((p.finisherCd || 0) > 0) return false;
  if ((p.fury || 0) < (p.furyMax || 3)) {
    floatText(p.x, p.y - 58, 'FURY ' + (p.fury || 0) + '/' + (p.furyMax || 3), '#ffd166', 10, 0.6);
    sfxDeny();
    return false;
  }
  ensureBladeState(p);
  const core = p.bladeCore, edge = p.bladeEdge;
  const info = bladeInfo(core, edge);
  const C = stanceOf(core), E = stanceOf(edge);
  const dual = core !== edge;
  const key = fusionKey(core, edge);
  const mul = p.meleeMul || 1;
  const ang = aimAngleFromPlayer(p);
  p.castAng = ang; p.fury = 0; p.finisherCd = 1.2; p.finisherFlash = 0.4; p.castAnim = 0.3; p.castKick = 1;
  p.comboIdx = 0; p.comboT = 0; p.attackCd = Math.max(p.attackCd || 0, 0.3);
  G.zoomPunch = Math.max(G.zoomPunch, 0.035);
  sfxFinisher(edge);
  const near = (x, y, r, e) => edgeDist({ x, y }, e) <= r;

  // Efek utama berdasarkan CORE (sesuai spec: "putaran/hantaman besar sesuai bladeCore")
  if (core === 'Q') {
    G.effects.push({ draw: 'slash', life: 0.28, maxLife: 0.28, x: p.x, y: p.y - 8, ang, r: 118, step: 2, col: E.light, col2: C.light, dual, half: Math.PI });
    G.effects.push({ draw: 'slash', life: 0.3, maxLife: 0.3, x: p.x, y: p.y - 8, ang: ang + Math.PI, r: 104, step: 2, col: C.light, col2: E.light, dual, half: Math.PI });
    G.effects.push({ draw: 'blast', x: p.x, y: p.y, r: 124, col: C.color, life: 0.3, maxLife: 0.3 });
    shockRing(p.x, p.y, 150, info.light);
    for (const e of G.enemies) { if (!e.dead && e.spawnT <= 0 && near(p.x, p.y, 124, e)) damageEnemy(e, 22 * mul, { kb: 170, kbAngle: angleTo(p.x, p.y, e.x, e.y), kind: 'fire', burn: 3, color: C.light }); }
    meleeZone(p.x, p.y, 72, 'lava', 3.2, 5, { burn: 2.5, tick: 0.4 });
    addDecal('scorch', p.x, p.y, 46, 14);
  } else if (core === 'W') {
    G.effects.push({ draw: 'slash', life: 0.3, maxLife: 0.3, x: p.x, y: p.y - 8, ang, r: 136, step: 2, col: E.light, col2: C.light, dual, half: Math.PI });
    G.effects.push({ draw: 'slash', life: 0.3, maxLife: 0.3, x: p.x, y: p.y - 8, ang: ang + Math.PI, r: 136, step: 2, col: C.light, col2: E.light, dual, half: Math.PI });
    G.effects.push({ draw: 'blast', x: p.x, y: p.y, r: 142, col: '#a5d8ff', life: 0.3, maxLife: 0.3 });
    shockRing(p.x, p.y, 172, '#a5d8ff'); shockRing(p.x, p.y, 108, '#ffffff');
    for (const e of G.enemies) {
      if (!e.dead && e.spawnT <= 0 && near(p.x, p.y, 142, e)) {
        e.chill = 0;
        damageEnemy(e, 16 * mul, { kb: 60, kbAngle: angleTo(p.x, p.y, e.x, e.y), kind: 'ice', freeze: 1.2, slow: 0.55, slowDur: 2.4, color: C.light });
      }
    }
    addDecal('frost', p.x, p.y, 62, 12);
  } else if (core === 'E') {
    p.hopT = 0.24;
    p.x = clamp(p.x + Math.cos(ang) * 34, ARENA.x + p.r, ARENA.x + ARENA.w - p.r);
    p.y = clamp(p.y + Math.sin(ang) * 34, ARENA.y + p.r, ARENA.y + ARENA.h - p.r);
    G.effects.push({ draw: 'blast', x: p.x, y: p.y, r: 132, col: C.color, life: 0.32, maxLife: 0.32 });
    shockRing(p.x, p.y, 176, C.light); shockRing(p.x, p.y, 112, '#ffffff'); shockRing(p.x, p.y, 60, C.color);
    addCrackEffect(p.x, p.y, 96, 0.6);
    addDecal('cracks', p.x, p.y, 58, 16);
    for (let i = 0; i < 18; i++) { const a = rand(0, TAU); addRock(p.x + Math.cos(a) * rand(8, 40), p.y + Math.sin(a) * rand(4, 20), Math.cos(a) * rand(80, 220), rand(-220, -60), rand(0.35, 0.65), pick(PARTICLE_COLORS.earth), randi(2, 4), 420); }
    for (const e of G.enemies) { if (!e.dead && e.spawnT <= 0 && near(p.x, p.y, 136, e)) damageEnemy(e, 24 * mul, { kb: 300, kbAngle: angleTo(p.x, p.y, e.x, e.y), kind: 'earth', stun: 0.5, color: C.light }); }
  } else {
    for (let i = 0; i < 4; i++) {
      const a = ang + i * Math.PI / 2;
      G.effects.push({ draw: 'slash', life: 0.26, maxLife: 0.26, x: p.x, y: p.y - 8, ang: a, r: 122, step: 2, col: i % 2 ? E.light : C.light, col2: i % 2 ? C.light : E.light, dual, half: 1.7 });
    }
    G.effects.push({ draw: 'blast', x: p.x, y: p.y, r: 128, col: C.color, life: 0.3, maxLife: 0.3 });
    shockRing(p.x, p.y, 164, info.light);
    for (const e of G.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      if (near(p.x, p.y, 160, e)) {
        const a = angleTo(e.x, e.y, p.x, p.y);
        const pull = Math.min(dist(e.x, e.y, p.x, p.y) * 0.55, 76);
        e.x = clamp(e.x + Math.cos(a) * pull, ARENA.x + e.r, ARENA.x + ARENA.w - e.r);
        e.y = clamp(e.y + Math.sin(a) * pull, ARENA.y + e.r, ARENA.y + ARENA.h - e.r);
      }
    }
    for (const e of G.enemies) { if (!e.dead && e.spawnT <= 0 && near(p.x, p.y, 126, e)) damageEnemy(e, 18 * mul, { kb: 210, kbAngle: angleTo(p.x, p.y, e.x, e.y), kind: 'wind', color: C.light }); }
  }

  // Bonus reaksi jika Dual-Infusion aktif.
  if (dual) {
    floatText(p.x, p.y - 70, info.name + '!', info.light, 13, 1.0);
    if (key === 'QW') { meleeZone(p.x, p.y, 62, 'steam', 1.8, 3.5, { slow: 0.45, burn: 1.5, tick: 0.35 }); burstParticles(p.x, p.y, 'steam', 18, 180); }
    if (key === 'QE') { meleeZone(p.x, p.y, 58, 'lava', 2.6, 5.5, { burn: 2.8, tick: 0.4 }); explode(p.x, p.y, 70, 10 * mul, 'fire', { burn: 2 }); }
    if (key === 'QR') {
      for (let i = 0; i < 6; i++) { const a = ang - 0.6 + i * 0.24; const tx = clamp(p.x + Math.cos(a) * 130, ARENA.x + 10, ARENA.x + ARENA.w - 10); const ty = clamp(p.y + Math.sin(a) * 130, ARENA.y + 10, ARENA.y + ARENA.h - 10); explode(tx, ty, 34, 6 * mul, 'fire', { burn: 1.6, kb: 50 }); }
    }
    if (key === 'WE') {
      for (const e of G.enemies) { if (!e.dead && e.spawnT <= 0 && near(p.x, p.y, 150, e) && e.st && e.st.freeze > 0) { iceShatter(e); e.st.freeze = 0; damageEnemy(e, 14 * mul, { noReact: true, kind: 'ice', color: '#ffd166', kb: 160, kbAngle: angleTo(p.x, p.y, e.x, e.y) }); floatText(e.x, e.y - e.r - 16, 'SHATTER!', '#ffd166', 14, 1.1); burstParticles(e.x, e.y, 'ice', 12, 170); } }
    }
    if (key === 'WR') {
      for (const e of G.enemies) { if (!e.dead && e.spawnT <= 0 && near(p.x, p.y, 150, e)) G.effects.push({ draw: 'orbit', life: 1.2, maxLife: 1.2, x: e.x, y: e.y, r: e.r + 18, col: '#a5d8ff', followId: e.id }); }
    }
    if (key === 'ER') { meleeZone(p.x, p.y, 72, 'sand', 2.0, 3.0, { slow: 0.35, pull: 36, tick: 0.35 }); }
    shockRing(p.x, p.y, 120, info.light);
    addHitStop(0.03);
  }

  for (let i = 0; i < 24; i++) {
    const a = rand(0, TAU), rr = rand(16, 100);
    const col = i % 2 ? C.col : E.col;
    addStreak(p.x + Math.cos(a) * rr * 0.5, p.y + Math.sin(a) * rr * 0.35, a + Math.PI / 2, rand(140, 280), rand(0.2, 0.42), pick(PARTICLE_COLORS[col] || PARTICLE_COLORS.fire), rand(1.4, 2.6), rand(10, 22), 0.6, true);
  }
  G.shake = Math.max(G.shake, 9); addHitStop(0.05);
  p.lastCastColor = info.light;
  return true;
}

// Dash-Strike Spellblade: terjang + tebas jalur + jejak Core+Edge, dengan i-frame.
function spellbladeDash() {
  const p = G.player;
  ensureBladeState(p);
  const core = p.bladeCore, edge = p.bladeEdge;
  const C = stanceOf(core), E = stanceOf(edge);
  const info = bladeInfo(core, edge);
  p.dashCd = 1.6 * (p.dashCdMul || 1);
  const a = aimAngleFromPlayer(p);
  p.castAng = a;
  const sx = p.x, sy = p.y;
  const dd = 122;
  p.x = clamp(sx + Math.cos(a) * dd, ARENA.x + p.r, ARENA.x + ARENA.w - p.r);
  p.y = clamp(sy + Math.sin(a) * dd, ARENA.y + p.r, ARENA.y + ARENA.h - p.r);
  p.invuln = Math.max(p.invuln, 0.34);
  p.moveTarget = null;
  p.castAnim = 0.16;
  p.dashTrail = [];
  for (let i = 0; i < 5; i++) {
    const k = i / 4;
    p.dashTrail.push({ x: lerp(sx, p.x, k), y: lerp(sy, p.y, k), life: 0.28, maxLife: 0.28, facing: p.facing, col: i < 2 ? C.light : E.light });
  }
  let hits = 0;
  const dmg = 8 * (p.meleeMul || 1);
  for (const e of G.enemies) {
    if (e.dead || e.spawnT > 0) continue;
    if (distToSegment(e.x, e.y, sx, sy, p.x, p.y) > 30 + e.r) continue;
    hits++;
    const o = { kb: edge === 'E' || core === 'E' ? 180 : edge === 'R' ? 0 : 80, kbAngle: a, kind: E.kind, color: E.light };
    if (edge === 'Q' || core === 'Q') o.burn = 2;
    if (edge === 'W' || core === 'W') { o.slow = 0.45; o.slowDur = 1.6; }
    damageEnemy(e, dmg, o);
    if ((edge === 'W' || core === 'W') && !e.dead) {
      e.chill = (e.chill || 0) + 1;
      if (e.chill >= 3) { e.chill = 0; applyStatus(e, { freeze: 1.2 }); floatText(e.x, e.y - e.r - 18, 'FROZEN!', '#a5d8ff', 14, 1.2); burstParticles(e.x, e.y, 'ice', 12, 140); shockRing(e.x, e.y, 28, '#a5d8ff'); }
    }
    if ((edge === 'R' || core === 'R') && !e.dead) { e.kx = (e.kx || 0) + Math.cos(a) * 90; e.ky = (e.ky || 0) + Math.sin(a) * 90; }
  }
  const decalKind = edge === 'Q' ? 'scorch' : edge === 'W' ? 'frost' : edge === 'E' ? 'cracks' : 'dust';
  for (let i = 1; i <= 3; i++) { const k = i / 4; addDecal(decalKind, lerp(sx, p.x, k), lerp(sy, p.y, k), edge === 'E' ? 16 : 13, 5); }
  for (let i = 0; i < 18; i++) {
    const k = Math.random();
    const col = i % 2 ? C.col : E.col;
    addStreak(lerp(sx, p.x, k) + rand(-6, 6), lerp(sy, p.y, k) + rand(-6, 6), a + Math.PI + rand(-0.3, 0.3),
      rand(90, 200), rand(0.18, 0.36), pick(PARTICLE_COLORS[col] || PARTICLE_COLORS.fire), rand(1.4, 2.4), rand(12, 24), 0.6, true);
  }
  G.effects.push({ draw: 'slash', life: 0.18, maxLife: 0.18, x: (sx + p.x) / 2, y: (sy + p.y) / 2 - 8, ang: a, r: dist(sx, sy, p.x, p.y) * 0.62 + 24, step: edge === 'E' ? 2 : 1, col: E.light, col2: C.light, dual: core !== edge, half: 0.85 });
  if (edge === 'Q' || core === 'Q') meleeZone((sx + p.x) / 2, (sy + p.y) / 2, 32, 'lava', 1.4, 2.5, { burn: 2, tick: 0.4 });
  if (typeof G.onMeleePass === 'function') { G.onMeleePass(sx, sy, E.kind); G.onMeleePass(p.x, p.y, E.kind); }
  if (hits) { addHitStop(0.025); G.shake = Math.max(G.shake, 4); }
  sfxSlash(2);
  tone(edge === 'R' ? 1100 : edge === 'E' ? 320 : 760, 0.12, edge === 'E' ? 'sawtooth' : 'triangle', 0.08, edge === 'R' ? 600 : 360);
}

export function tryDash() {
  const p0 = G.player;
  if (!p0 || G.state !== 'playing' || (p0.dashCd > 0 && !(G.training && G.trainingNoCd))) return;
  if (p0.classId === 'spellblade' && p0.melee) { spellbladeDash(); return; }
  G.player.dashCd = 2.4 * G.player.dashCdMul;
  const ax = clamp(mouse.x, ARENA.x, ARENA.x + ARENA.w);
  const ay = clamp(mouse.y, ARENA.y, ARENA.y + ARENA.h);
  const a = angleTo(G.player.x, G.player.y, ax, ay);
  const sx = G.player.x, sy = G.player.y;
  G.player.x = clamp(sx + Math.cos(a) * 115, ARENA.x + G.player.r, ARENA.x + ARENA.w - G.player.r);
  G.player.y = clamp(sy + Math.sin(a) * 115, ARENA.y + G.player.r, ARENA.y + ARENA.h - G.player.r);
  G.player.invuln = Math.max(G.player.invuln, 0.32);
  G.player.moveTarget = null;
  // Siluet jejak dash: 5 posisi di sepanjang lintasan, memudar 0,25 dtk.
  G.player.dashTrail = [];
  for (let i = 0; i < 5; i++) {
    const k = i / 4;
    G.player.dashTrail.push({ x: lerp(sx, G.player.x, k), y: lerp(sy, G.player.y, k), life: 0.25, maxLife: 0.25, facing: G.player.facing });
  }
  // Kartu upgrade dash: Jejak Es (ledakan es di awal & tujuan) dan Hembusan (lukai + dorong di jalur).
  if (G.player.upgrades.has('frostTrail')) {
    explode(sx, sy, 60, 10, 'ice', { freeze: 0.5, slow: 0.6 });
    explode(G.player.x, G.player.y, 60, 10, 'ice', { freeze: 0.5, slow: 0.6 });
  }
  if (G.player.upgrades.has('gustDash')) {
    for (const e of G.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      if (distToSegment(e.x, e.y, sx, sy, G.player.x, G.player.y) <= 26 + e.r) {
        damageEnemy(e, 6, { kb: 180, kbAngle: a, kind: 'wind' });
      }
    }
  }
  for (let i = 0; i < 16; i++) {
    addStreak(lerp(sx, G.player.x, Math.random()) + rand(-8, 8), lerp(sy, G.player.y, Math.random()) + rand(-8, 8),
      a + Math.PI + rand(-0.35, 0.35), rand(100, 220), rand(0.2, 0.4), pick(PARTICLE_COLORS.wind),
      rand(1.5, 2.4), rand(14, 28), 0.6, true);
  }
  tone(900, 0.12, 'triangle', 0.1, 320);
}
export function earthBurstDebris(x, y, n) {
  for (let i = 0; i < n; i++) addRock(x + rand(-3, 3), y + rand(-3, 3), rand(-130, 130), rand(-170, 30),
    rand(0.25, 0.5), pick(PARTICLE_COLORS.earth), randi(2, 5), 420, false);
}
export function windBurstDebris(x, y, ang, n) {
  for (let i = 0; i < n; i++) addStreak(x, y, ang + rand(-0.7, 0.7), rand(120, 240), rand(0.15, 0.28),
    pick(PARTICLE_COLORS.wind), rand(1.4, 2.2), rand(12, 22), 0.5, true);
}
export function hitSpark(x, y, kind, ang, power = 1) {
  const cols = PARTICLE_COLORS[kind] || PARTICLE_COLORS.fire;
  const n = Math.round(4 + power * 3);
  for (let i = 0; i < n; i++) {
    const a = kind === 'earth' ? rand(0, TAU) : ang + rand(-1.1, 1.1);
    addStreak(x, y, a, rand(160, 340) * (0.8 + power * 0.2), rand(0.12, 0.24), pick(cols),
      rand(1.3, 2.4), rand(8, 16), 0.5, true);
  }
  shockRing(x + Math.cos(ang) * 4, y + Math.sin(ang) * 4, 12 + power * 5, cols[0]);
}
// Steam Cloud (Q+W): cast dua elemen tepat QW (untuk efek khusus tanpa menyentuh spell lain).
function isSteamCloudCast() {
  const els = G.player && G.player.lastCastEls;
  return !!els && els.length === 2 && els.includes('Q') && els.includes('W');
}
export function explode(x, y, r, dmg, kind, opts = {}) {
  const col = opts.color || (PARTICLE_COLORS[kind] || ['#ffffff'])[0];
  const over = !!opts.overcharge || G.castTier >= 3 || r >= 110;
  const big2 = G.castTier >= 2 || r >= 70;
  // Volatile Flask: radius ledakan Overcharge +30%.
  const volK = (over && hasRelic('volatile')) ? 1.3 : 1;
  const rr = (over ? r * 1.2 : r) * volK; // Overcharge: +20% skala visual
  shockRing(x, y, rr, col);
  if (big2) shockRing(x, y, rr * 0.6, '#fffdf0');
  if (over) shockRing(x, y, rr * 0.35, col); // cincin shockwave ganda (melebar cepat)
  G.effects.push({ draw: 'blast', x, y, r: rr, col, life: over ? 0.34 : 0.28, maxLife: over ? 0.34 : 0.28, over: over ? 1 : 0 });
  // Ledakan sprite sheet untuk impact api besar (Big Fireball / Meteor / Overcharge):
  // kubah besar di lantai memakai sheet kedua, bukan sheet impact udara.
  const explScale = opts.explosion || ((kind === 'fire' || kind === 'lava') && over && r >= 40 ? (r >= 90 ? 2.2 : 1.9) : 0);
  if (explScale > 0) G.effects.push({ draw: 'explosion2', x, y, scale: explScale, life: 0.5, maxLife: 0.5 });
  // Steam Cloud (Q+W): hiss burst putih + 1 cincin tekanan + gumpalan uap mikro.
  if (kind === 'steam' && isSteamCloudCast()) {
    G.effects.push({ draw: 'steamBurst', x, y, r: rr, life: 0.35, maxLife: 0.35 });
    shockRing(x, y, rr * 0.85, '#e6f4ff');
    for (let i = 0; i < 5; i++) {
      const ang = rand(0, TAU), v = rand(30, 90);
      const lf = rand(0.3, 0.5);
      G.effects.push({
        draw: 'steamPuff', x: x + Math.cos(ang) * rand(0, 12), y: y + Math.sin(ang) * rand(0, 8),
        frame: randi(0, 7), k: rand(0.4, 0.6), flip: Math.random() < 0.5,
        vx: Math.cos(ang) * v * 0.4, vy: -rand(15, 45), everyFrame: true,
        fn: (ef2, dt2) => { ef2.x += ef2.vx * dt2; ef2.y += ef2.vy * dt2; ef2.vx *= Math.pow(0.2, dt2); },
        life: lf, maxLife: lf
      });
    }
  }
  // Ledakan air: cipratan + riak startup + duri air untuk ledakan besar.
  if (kind === 'water') {
    G.effects.push({ draw: 'waterStartUp', variant: r >= 90 ? 2 : 1, x, y: y + 6, scale: r >= 90 ? 1.1 : 0.7, life: 0.42, maxLife: 0.42 });
    G.effects.push({ draw: 'waterSplash', x, y: y + 10, scale: r >= 90 ? 1.4 : 0.8, life: 0.46, maxLife: 0.46 });
    if (r >= 90) G.effects.push({ draw: 'waterSpike', x, y: y + 12, scale: 1.15, life: 0.46, maxLife: 0.46 });
  }
  // Jejak di lantai: gosong (api), retak (tanah), embun beku (es), genangan (air/uap).
  const decalKind = kind === 'earth' ? 'cracks' : kind === 'ice' ? 'frost'
    : (kind === 'water' || kind === 'steam') ? 'puddle' : kind === 'wind' ? 'dust' : 'scorch';
  addDecal(decalKind, x, y, Math.min(80, Math.max(18, rr * 0.72)), decalKind === 'frost' ? 11 : decalKind === 'puddle' ? 10 : 14);
  // Kubah/pilar tanah menyembul untuk ledakan elemen tanah.
  if (kind === 'earth') G.effects.push({ draw: 'earthBump', x, y: y + rr * 0.2, scale: rr >= 90 ? 1.9 : 1.3, life: 0.55, maxLife: 0.55 });
  burstParticles(x, y, kind, over ? 24 : 14, over ? 260 : 200);
  // Partikel pecahan ekstra (campuran kecil/sedang/besar) agar ledakan dinamis.
  for (let i = 0; i < (over ? 10 : 4); i++) {
    const a = rand(0, TAU), sp = rand(80, over ? 260 : 170);
    addStreak(x, y, a, sp, rand(0.16, 0.32), pick(PARTICLE_COLORS[kind] || PARTICLE_COLORS.fire), over ? 2.6 : 1.8, rand(10, 20), 0.6, true);
  }
  for (const e of G.enemies) {
    if (e.dead || e.spawnT > 0) continue;
    const d = dist(x, y, e.x, e.y);
    const hitR = r * volK;
    if (d < hitR + e.r) {
      const fall = 1 - 0.3 * (d / (hitR + e.r));
      damageEnemy(e, dmg * fall, {
        kb: opts.kb || 0, kbAngle: angleTo(x, y, e.x, e.y), kind,
        burn: opts.burn, wet: opts.wet, slow: opts.slow, freeze: opts.freeze, stun: opts.stun,
        big: over || opts.big
      });
    }
  }
  G.shake = Math.max(G.shake, Math.min(over ? 16 : 10, rr / 14));
  // Heavy Impact Ducking: BGM turun ~0,18 dtk saat Overcharge meledak.
  if (over) duckMusic(0.28, 180);
  if (r >= 90 || over) addHitStop(over ? 0.055 : 0.03);
}
export function updatePlayer(dt) {
  const p = G.player;
  // gerak sepenuhnya dengan mouse: klik = jalan ke titik, tahan = ikuti kursor
  if (mouse.down && !elementButtonAt(mouse.x, mouse.y)) setMoveTarget(mouse.x, mouse.y);

  let mx = 0, my = 0;
  if (G.touchVec && (G.touchVec.x || G.touchVec.y)) {
    // Joystick mobile: vektor analog langsung ke gerak pemain.
    mx = G.touchVec.x; my = G.touchVec.y;
    p.moveTarget = null;
  } else if (p.moveTarget) {
    const dx = p.moveTarget.x - p.x, dy = p.moveTarget.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 5) p.moveTarget = null;
    else { mx = dx / d; my = dy / d; }
  }
  p.moving = mx !== 0 || my !== 0;
  // Zona beku Glacial Archon: berdiri di tambalan es memperlambat gerak pemain.
  const chillK = (p.chillT || 0) > 0 ? (p.chillMul || 0.55) : 1;
  if (p.moving) {
    p.x += mx * p.speed * p.speedMul * chillK * dt;
    p.y += my * p.speed * p.speedMul * chillK * dt;
    if (chillK < 1 && Math.random() < dt * 14) {
      addParticle(p.x + rand(-6, 6), p.y + 12, rand(-10, 10), rand(-24, -6), rand(0.2, 0.4), pick(['#a5d8ff', '#d6fbff', '#e8f7ff']), randi(1, 2), 10, true);
    }
    p.walkT += dt;
    if (Math.random() < dt * 12) {
      const stepCol = p.classId === 'spellblade' ? (STANCE_INFO[p.activeElement] || STANCE_INFO.Q).light : '#8a90a8';
      addParticle(p.x + rand(-6, 6), p.y + 12, rand(-14, 14), rand(-22, -6), rand(0.2, 0.45), stepCol, randi(1, 3), 10, p.classId === 'spellblade');
    }
  }
  // Arah hadap: Alchemist menghadap kursor mouse / lockedTarget (badan+tongkat).
  let aimX = mouse.x, aimY = mouse.y;
  if (G.touchAim && (G.touchAim.x || G.touchAim.y)) { aimX = p.x + G.touchAim.x * 120; aimY = p.y + G.touchAim.y * 120; }
  if (p.lockedTargetId != null) {
    const lt = G.enemies.find(e => e && e.id === p.lockedTargetId && !e.dead && e.spawnT <= 0);
    if (lt) { aimX = lt.x; aimY = lt.y; }
  }
  const faceA = angleTo(p.x, p.y, aimX, aimY);
  if (Math.abs(Math.cos(faceA)) > Math.abs(Math.sin(faceA))) p.facing = Math.cos(faceA) < 0 ? 'left' : 'right';
  else p.facing = Math.sin(faceA) < 0 ? 'up' : 'down';
  p.x = clamp(p.x, ARENA.x + p.r, ARENA.x + ARENA.w - p.r);
  p.y = clamp(p.y, ARENA.y + p.r, ARENA.y + ARENA.h - p.r);
  p.invuln = Math.max(0, p.invuln - dt);
  p.chillT = Math.max(0, (p.chillT || 0) - dt);
  p.boltRecoilT = Math.max(0, (p.boltRecoilT || 0) - dt);
  // Bar sisa damage pemain: tahan sebentar lalu menyusut ke HP sekarang.
  if (p.hpTrail === undefined || p.hpTrail < p.hp) p.hpTrail = p.hp;
  else if (p.hpTrail > p.hp) {
    p.hpTrailHold = Math.max(0, (p.hpTrailHold || 0) - dt);
    if (p.hpTrailHold <= 0) p.hpTrail = Math.max(p.hp, p.hpTrail - p.maxHp * 0.6 * dt);
  }
  p.castCd = Math.max(0, p.castCd - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.castAnim = Math.max(0, p.castAnim - dt);
  p.comboT = Math.max(0, (p.comboT || 0) - dt);
  p.attackCd = Math.max(0, (p.attackCd || 0) - dt);
  p.stanceCd = Math.max(0, (p.stanceCd || 0) - dt);
  p.finisherCd = Math.max(0, (p.finisherCd || 0) - dt);
  p.stanceFlash = Math.max(0, (p.stanceFlash || 0) - dt);
  p.finisherFlash = Math.max(0, (p.finisherFlash || 0) - dt);
  p.hopT = Math.max(0, (p.hopT || 0) - dt);
  // Isi ulang charge elemen: 1 stok per 1,5 dtk (kecepatan bisa di-upgrade).
  for (const el of ELEM_ORDER) {
    if (p.elemCharges[el] >= 3) { p.elemChargeT[el] = 0; continue; }
    p.elemChargeT[el] += dt * (p.elemRechargeMul || 1) * relicRechargeMul();
    while (p.elemChargeT[el] >= 1.5 && p.elemCharges[el] < 3) {
      p.elemChargeT[el] -= 1.5;
      p.elemCharges[el]++;
    }
    if (p.elemCharges[el] >= 3) p.elemChargeT[el] = 0;
  }
  p.castKick = Math.max(0, (p.castKick || 0) - dt / 0.16);
  for (let i = 0; i < 3; i++) p.pop[i] = Math.max(0, p.pop[i] - dt);
  p.flash = Math.max(0, p.flash - dt);
  p.spellNameT = Math.max(0, p.spellNameT - dt);
  if (p.dashTrail.length) {
    for (const g of p.dashTrail) g.life -= dt;
    p.dashTrail = p.dashTrail.filter(g => g.life > 0);
  }
}
export function doMeleeLunge(e) {
  const p = G.player;
  if (!p) return;
  const a = angleTo(e.x, e.y, p.x, p.y);
  // Lunge visual saja (tanpa dorongan posisi) agar hitbox & jarak kontak tetap.
  e.lungeT = 0.12;
  const slimeLike = e.type === 'slime' || e.type === 'mirrorSlime' || e.type === 'miniSlime';
  e.atkCd = slimeLike ? 0.9 : 0.75;
  e.attackT = 0.08;
  e.recoveryT = 0.18;
  burstParticles(e.x + Math.cos(a) * 8, e.y + Math.sin(a) * 8, e.type === 'mirrorSlime' ? 'ice' : slimeLike ? 'wind' : 'earth', 5, 90);
}
export function doSlam(e) {
  const r = e.boss ? 115 : 70;
  shockRing(e.x, e.y, r, e.boss ? '#ff4ad8' : '#ffb347');
  burstParticles(e.x, e.y, e.boss ? 'dark' : 'earth', 20, 220);
  G.shake = Math.max(G.shake, e.boss ? 12 : 6);
  // Efek hantam tambahan (visual saja; radius & damage tetap).
  const gy = e.y + e.r * 0.7;
  shockRing(e.x, gy, r * 0.62, e.boss ? '#ff6ad8' : '#f2d58a');
  const nStr = e.boss ? 16 : 10;
  for (let i = 0; i < nStr; i++) {
    addStreak(e.x, gy, rand(0, TAU), rand(220, 360), rand(0.2, 0.34),
      e.boss ? pick(['#ff4ad8', '#8a4ad8']) : pick(['#f2d58a', '#b8a68a']),
      rand(1.6, 2.8), rand(12, 24), 0.55, true);
  }
  if (e.boss) {
    for (let i = 0; i < 12; i++) {
      const a = rand(0, TAU), rr = rand(10, r * 0.8);
      addParticle(e.x + Math.cos(a) * rr, gy + Math.sin(a) * rr * 0.4, rand(-20, 20), rand(-50, -10),
        rand(0.3, 0.6), pick(['#ff4ad8', '#c85aff', '#8a4ad8']), randi(1, 3), 80, true);
    }
  } else {
    for (let i = 0; i < 8; i++) {
      const a = rand(0, TAU);
      addRock(e.x + Math.cos(a) * rand(4, 16), gy, Math.cos(a) * rand(60, 160), rand(-190, -80),
        rand(0.35, 0.6), pick(['#8a7a66', '#c9b28a']), randi(1, 3), 420);
    }
    const segs = [];
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6 + rand(-0.3, 0.3);
      const L = r * rand(0.55, 0.95);
      const pts = [[0, 0]];
      let cx = 0, cy = 0;
      for (let k = 1; k <= 4; k++) {
        cx += Math.cos(a + rand(-0.4, 0.4)) * (L / 4);
        cy += Math.sin(a + rand(-0.4, 0.4)) * (L / 4) * 0.55;
        pts.push([cx, cy]);
      }
      segs.push(pts);
    }
    G.effects.push({ draw: 'crack', life: 0.42, maxLife: 0.42, x: e.x, y: gy, segs });
  }
  addHitStop(e.boss ? 0.04 : 0.02);
  if (G.player && dist(G.player.x, G.player.y, e.x, e.y) < r + G.player.r) hitPlayer(e.slam || e.contact || 1);
  tone(80, 0.25, 'square', 0.2, 40);
  // FSM: fase serang lalu recovery.
  e.attackT = 0.08;
  e.recoveryT = e.boss ? 0.7 : 0.5;
}
export function startWindup(e, dur, type = 'slam') {
  e.windup = e.windupMax = dur;
  e.windupType = type;
  e.tgSeed = randi(0, 9999);
  e.tickT = 0.16;
}
export function updateBossAbilities(e, dt, d) {
  if (e.type !== 'boss') { updateUniqueBoss(e, dt, d); return; }
  const enraged = e.hp < e.maxHp * 0.5;
  if (enraged && !e.enraged) {
    e.enraged = true;
    G.banner = { title: 'BOSS MENGAMUK!', sub: 'Fase kedua dimulai...', t: 2.6 };
    G.shake = Math.max(G.shake, 14);
    burstParticles(e.x, e.y, 'dark', 30, 260);
    shockRing(e.x, e.y, 140, '#ff4ad8');
    sfxBoss();
  }
  const rate = enraged ? 1.5 : 1;
  if (e.ringT > 0) {
    const q0 = clamp(1 - e.ringT / (e.ringMax || 1), 0, 1);
    e.ringTick = (e.ringTick || 0) - dt;
    if (e.ringTick <= 0) {
      e.ringTick = 0.11;
      tone(260 + q0 * 360, 0.04, 'triangle', 0.055);
    }
    // Energi ditarik masuk dari tepi cincin.
    if (Math.random() < dt * 34) {
      const a = rand(0, TAU), rr = rand(54, 86);
      const sx0 = e.x + Math.cos(a) * rr, sy0 = e.y + Math.sin(a) * rr;
      addStreak(sx0, sy0, Math.atan2(e.y - sy0, e.x - sx0), rand(140, 240), rand(0.18, 0.3), pick(['#c85aff', '#ff6ad8', '#8a4ad8']), rand(1.2, 2.2), rand(10, 18), 0.2, true);
    }
    e.ringT -= dt;
    if (e.ringT <= 0) {
      e.ringT = 0;
      e.shootCd = 3.6;
      const n = enraged ? 16 : 12;
      for (let i = 0; i < n; i++) {
        const a = i * TAU / n + e.anim;
        spawnProjectile({ x: e.x, y: e.y, angle: a, speed: enraged ? 200 : 170, r: 6, life: 2.2, kind: 'dark', owner: 'enemy', damage: e.proj || 20 });
      }
      tone(120, 0.3, 'sawtooth', 0.14, 60);
      shockRing(e.x, e.y, 64, '#c85aff');
      for (let i = 0; i < 14; i++) {
        const a = i * TAU / 14 + rand(-0.1, 0.1);
        addStreak(e.x + Math.cos(a) * e.r * 0.8, e.y + Math.sin(a) * e.r * 0.6, a, rand(160, 300), rand(0.18, 0.3), pick(['#ff6ad8', '#c85aff']), rand(1.2, 2.4), rand(10, 20), 0.5, true);
      }
      e.ringKick = 1;
      // FSM: recovery setelah serangan ring.
      e.attackT = 0.08;
      e.recoveryT = 0.55;
    }
  } else {
    e.shootCd -= dt * rate;
    if (e.shootCd <= 0) {
      e.ringT = e.ringMax = 0.6;
      tone(80, 0.4, 'triangle', 0.1, 140);
    }
  }
  e.summonCd -= dt * rate;
  if (e.summonCd <= 0) {
    e.summonCd = 7;
    burstParticles(e.x, e.y, 'dark', 12, 140);
    for (let i = 0; i < 2; i++) {
      const a = rand(0, TAU);
      spawnEnemy('slime',
        clamp(e.x + Math.cos(a) * 60, ARENA.x + 20, ARENA.x + ARENA.w - 20),
        clamp(e.y + Math.sin(a) * 60, ARENA.y + 20, ARENA.y + ARENA.h - 20), G.wave, { spawnT: 0.9 });
    }
    tone(160, 0.25, 'triangle', 0.12, 80);
    e.attackT = 0.08;
    e.recoveryT = 0.45;
  }
  e.slamCd -= dt * rate;
  if (e.slamCd <= 0 && d < 260) { e.slamCd = 5.2; startWindup(e, 0.75, 'slam'); }
}
// ===== Boss unik multi-fase (1 per bioma): Ironwood Guardian, Magma Wyrm Lord, Glacial Archon =====
function updateUniqueBoss(e, dt, d) {
  const p = G.player;
  if (!p) return;
  const def = ENEMY_DEFS[e.type] || {};
  const kind = e.type;
  // --- Transisi Fase 2 (<50% HP): sekali, dengan banner + getar + SFX + kilau. ---
  if (!e.enraged && e.hp < e.maxHp * 0.5) {
    e.enraged = true;
    const col = bossFxColor(kind);
    G.banner = { title: def.phase2 || 'FASE KEDUA!', sub: e.name + ' · Fase 2', t: 2.8 };
    G.shake = Math.max(G.shake, 17);
    addHitStop(0.09);
    G.screenFlash = { color: col, t: 0.3, maxT: 0.3, strength: 0.28 };
    burstParticles(e.x, e.y, kind === 'ironwoodGuardian' ? 'heal' : kind === 'magmaWyrmLord' ? 'lava' : 'ice', 34, 300);
    burstParticles(e.x, e.y, kind === 'ironwoodGuardian' ? 'earth' : kind === 'magmaWyrmLord' ? 'fire' : 'ice', 22, 240);
    shockRing(e.x, e.y, 176, col);
    shockRing(e.x, e.y, 112, '#fff3c4');
    G.effects.push({ draw: 'blast', x: e.x, y: e.y, r: 130, col, life: 0.42, maxLife: 0.42, over: 1 });
    sfxBossPhase2(kind);
    e.attackT = 0.08; e.recoveryT = 0.45;
    e.chargeT = 0; e.chargeAimT = 0; e.novaAimT = 0; e.fanAimT = 0; e.spiralAim = 0; e.spiralT = 0; e.rockAimT = 0;
    e.rootCd = Math.min(e.rootCd, 1.2);
    e.pillarCd = Math.min(e.pillarCd, 1.4);
    e.summonCd = Math.min(e.summonCd, 2.4);
    e.tpCd = Math.min(e.tpCd, 2.2);
    e.freezeCd = Math.min(e.freezeCd, 2.6);
    e.novaCd = Math.min(e.novaCd, 1.4);
    e.spiralCd = Math.min(e.spiralCd, 2.2);
    return;
  }
  const rate = e.enraged ? 1.25 : 1;

  if (kind === 'ironwoodGuardian') {
    // P1: 3 akar/batu dengan lingkaran telegraph di sekitar pemain + batu lurus.
    // P2: batu diganti gelombang kejut mengembang + memanggil 2 goblin/slime.
    e.rootCd -= dt * rate;
    if (e.rootCd <= 0) {
      e.rootCd = e.enraged ? 2.7 : 3.4;
      const cx = clamp(p.x, ARENA.x + 46, ARENA.x + ARENA.w - 46);
      const cy = clamp(p.y + 8, ARENA.y + 46, ARENA.y + ARENA.h - 46);
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + i * TAU / 3 + rand(-0.25, 0.25);
        const rr = i === 0 ? rand(0, 10) : 46 + rand(-6, 8);
        const rx = clamp(cx + (i === 0 ? rand(-8, 8) : Math.cos(a) * rr), ARENA.x + 34, ARENA.x + ARENA.w - 34);
        const ry = clamp(cy + (i === 0 ? rand(-8, 8) : Math.sin(a) * rr * 0.72), ARENA.y + 34, ARENA.y + ARENA.h - 34);
        G.zones.push({
          kind: 'earth', telegraph: true, x: rx, y: ry, r: e.enraged ? 38 : 34,
          life: 0.8, maxLife: 0.8, col: e.enraged ? '#ffb347' : '#d9a441',
          blast: { dmg: e.enraged ? 18 : 16, kind: 'earth' }
        });
        burstParticles(rx, ry, 'earth', 3, 50);
      }
      sfxBossAttack(kind, 0.9);
      e.rootKick = 1; e.attackT = 0.1; e.recoveryT = 0.32;
      G.shake = Math.max(G.shake, 4);
    }

    if (e.rockAimT > 0) {
      e.rockAimT -= dt;
      if (Math.random() < dt * 26) {
        const hx = e.x + Math.cos(e.rockAimAng) * 26, hy = e.y - 18 + Math.sin(e.rockAimAng) * 26;
        addRock(hx + rand(-6, 6), hy + rand(-6, 6), rand(-12, 12), rand(-18, 6), rand(0.2, 0.4), pick(['#8a7a66', '#c9b28a', '#6a6a7a']), randi(2, 4), 280);
      }
      if (e.rockAimT <= 0) {
        e.rockAimT = 0;
        spawnProjectile({ x: e.x + Math.cos(e.rockAimAng) * 20, y: e.y - 10 + Math.sin(e.rockAimAng) * 20, angle: e.rockAimAng, speed: 240, r: 12, life: 2.4, kind: 'earth', owner: 'enemy', damage: e.proj || 20 });
        burstParticles(e.x + Math.cos(e.rockAimAng) * 24, e.y - 10 + Math.sin(e.rockAimAng) * 24, 'earth', 10, 150);
        tone(120, 0.16, 'square', 0.12, 60);
        sfxBossAttack(kind, 0.8);
        e.rockKick = 1; e.attackT = 0.08; e.recoveryT = 0.3;
      }
    } else {
      e.rockCd -= dt * rate;
      if (e.rockCd <= 0) {
        e.rockCd = e.enraged ? 3.6 : 4.4;
        if (e.enraged) {
          // Fase 2: gelombang kejut mengembang (hindari dengan Dash / lari).
          spawnBossShock(e.x, e.y + e.r * 0.4, 250, 18, '#ffb347', 260);
          spawnBossShock(e.x, e.y + e.r * 0.4, 188, 14, '#a8e64a', 260);
          burstParticles(e.x, e.y + e.r * 0.5, 'earth', 18, 210);
          burstParticles(e.x, e.y + e.r * 0.5, 'heal', 10, 160);
          G.shake = Math.max(G.shake, 9);
          sfxBossAttack(kind, 1);
          e.rockKick = 1; e.shockKick = 1; e.attackT = 0.08; e.recoveryT = 0.42;
        } else {
          e.rockAimT = e.rockAimMax = 0.35;
          e.rockAimAng = angleTo(e.x, e.y, p.x, p.y);
          tone(180, 0.14, 'square', 0.08, 120);
          e.attackT = 0.06; e.recoveryT = 0.2;
        }
      }
    }

    // P2: memanggil 2 goblin/slime kecil tiap beberapa detik.
    if (e.enraged) {
      e.summonCd -= dt * rate;
      if (e.summonCd <= 0) {
        e.summonCd = 9.5;
        burstParticles(e.x, e.y, 'heal', 14, 170);
        shockRing(e.x, e.y, 70, '#a8e64a');
        for (let i = 0; i < 2; i++) {
          const a = rand(0, TAU);
          const sx = clamp(e.x + Math.cos(a) * 74, ARENA.x + 24, ARENA.x + ARENA.w - 24);
          const sy = clamp(e.y + Math.sin(a) * 58, ARENA.y + 24, ARENA.y + ARENA.h - 24);
          spawnEnemy(i === 0 ? 'goblin' : 'slime', sx, sy, G.wave, { spawnT: 0.7, hpMul: 0.8 });
          burstParticles(sx, sy, 'earth', 6, 90);
        }
        tone(300, 0.2, 'triangle', 0.1, 420);
        e.attackT = 0.08; e.recoveryT = 0.3;
      }
    }
    return;
  }

  if (kind === 'magmaWyrmLord') {
    // P1: dash garis lurus (jalur peringatan 0,6 dtk) meninggalkan jejak lava.
    // P2: nova 8 proyektil api berkala + memanggil 1-2 Bomber Imp.
    if (e.chargeAimT > 0) {
      e.chargeAimT -= dt;
      if (Math.random() < dt * 26) {
        const along = rand(20, e.chargeLen || 240);
        const perp = rand(-e.r, e.r);
        addParticle(e.x + Math.cos(e.chargeAimAng) * along - Math.sin(e.chargeAimAng) * perp, e.y + Math.sin(e.chargeAimAng) * along + Math.cos(e.chargeAimAng) * perp, rand(-20, 20), rand(-40, -8), rand(0.2, 0.4), pick(['#ff8a3d', '#ffd166', '#ff4d1a']), randi(1, 3), -30, true);
      }
      if (e.chargeAimT <= 0) {
        e.chargeAimT = 0;
        e.chargeT = 0.36;
        e.chargeAng = e.chargeAimAng;
        e.chargeTick = 0; e.chargeTrailT = 0;
        sfxBossAttack(kind, 1);
        tone(90, 0.3, 'sawtooth', 0.16, 60);
        G.shake = Math.max(G.shake, 8);
      }
    } else if (e.chargeT > 0) {
      e.chargeT -= dt;
      e.x = clamp(e.x + Math.cos(e.chargeAng) * 560 * dt, ARENA.x + e.r, ARENA.x + ARENA.w - e.r);
      e.y = clamp(e.y + Math.sin(e.chargeAng) * 560 * dt, ARENA.y + e.r, ARENA.y + ARENA.h - e.r);
      e.chargeTrailT -= dt;
      if (e.chargeTrailT <= 0) {
        e.chargeTrailT = 0.07;
        G.zones.push({ kind: 'lava', x: e.x, y: e.y + e.r * 0.45, r: 24, life: 3.2, maxLife: 3.2, dps: 16, tick: 0.4, tickT: 0, hurtPlayer: true, noDamage: true, ang: e.chargeAng });
        addParticle(e.x + rand(-8, 8), e.y + e.r * 0.5, rand(-20, 20), rand(-40, -10), rand(0.25, 0.45), pick(['#ff8a3d', '#ffd166', '#ff4d1a']), randi(2, 3), -30, true);
      }
      if (Math.random() < dt * 32) addStreak(e.x, e.y, e.chargeAng + Math.PI + rand(-0.4, 0.4), rand(80, 180), rand(0.15, 0.3), pick(['#ff8a3d', '#ffd166']), rand(1.4, 2.4), rand(10, 20), 0.6, true);
      if (dist(e.x, e.y, p.x, p.y) < e.r + p.r + 4) hitPlayer(e.slam || 32);
      if (e.chargeT <= 0) {
        e.chargeT = 0;
        e.chargeCd = e.enraged ? 2.4 : 3.6;
        shockRing(e.x, e.y, 60, '#ff7a2a');
        e.recoveryT = 0.35; e.attackT = 0.06;
      }
    } else {
      e.chargeCd -= dt * rate;
      if (e.chargeCd <= 0) {
        e.chargeAimT = e.chargeAimMax = 0.6;
        e.chargeAimAng = angleTo(e.x, e.y, p.x, p.y);
        e.chargeLen = 260;
        tone(74, 0.4, 'sawtooth', 0.14, 120);
        e.attackT = 0.06; e.recoveryT = 0.25;
      }
    }

    // Nova 8 proyektil (Fase 2 saja).
    if (e.novaAimT > 0) {
      e.novaAimT -= dt;
      if (Math.random() < dt * 30) {
        const a = rand(0, TAU), rr = rand(30, 76);
        addParticle(e.x + Math.cos(a) * rr, e.y + Math.sin(a) * rr * 0.6, Math.cos(a) * -40, Math.sin(a) * -40, rand(0.2, 0.36), pick(['#ff8a3d', '#ffd166', '#ff4d1a']), randi(1, 3), -20, true);
      }
      if (e.novaAimT <= 0) {
        e.novaAimT = 0;
        for (let i = 0; i < 8; i++) {
          const a = i * TAU / 8 + e.anim * 0.6;
          spawnProjectile({ x: e.x, y: e.y, angle: a, speed: 175, r: 7, life: 2.6, kind: 'lava', owner: 'enemy', damage: e.proj || 18 });
        }
        burstParticles(e.x, e.y, 'lava', 18, 230);
        shockRing(e.x, e.y, 76, '#ff7a2a');
        sfxBossAttack(kind, 0.95);
        e.novaCd = 4.8;
        e.attackT = 0.08; e.recoveryT = 0.35;
      }
    } else if (e.enraged) {
      e.novaCd -= dt * rate;
      if (e.novaCd <= 0) {
        e.novaAimT = e.novaAimMax = 0.5;
        tone(150, 0.2, 'sawtooth', 0.1, 90);
        e.attackT = 0.06; e.recoveryT = 0.25;
      }
    }

    // P2: memanggil 1-2 Bomber Imp.
    if (e.enraged) {
      e.summonCd -= dt * rate;
      if (e.summonCd <= 0) {
        e.summonCd = 10.5;
        const nS = 1 + randi(0, 1);
        for (let i = 0; i < nS; i++) {
          const a = rand(0, TAU);
          const sx = clamp(e.x + Math.cos(a) * rand(76, 124), ARENA.x + 24, ARENA.x + ARENA.w - 24);
          const sy = clamp(e.y + Math.sin(a) * rand(60, 110) + 36, ARENA.y + 24, ARENA.y + ARENA.h - 24);
          spawnEnemy('bomberImp', sx, sy, G.wave, { spawnT: 0.8, hpMul: 0.8 });
          burstParticles(sx, sy, 'fire', 8, 120);
        }
        tone(220, 0.18, 'square', 0.09, 140);
        burstParticles(e.x, e.y, 'fire', 10, 140);
        e.attackT = 0.06; e.recoveryT = 0.3;
      }
    }
    return;
  }

  // ===== Glacial Archon =====
  // P1: kipas 3 kristal es + pilar es acak (telegraph 0,7 dtk lalu meledak).
  // P2: teleport sisi seberang (kilat cyan), spiral es berputar, tambalan es pembeku.
  if (e.fanAimT > 0) {
    e.fanAimT -= dt;
    if (Math.random() < dt * 26) {
      const a = e.fanAimAng;
      addParticle(e.x + Math.cos(a) * 26 + rand(-8, 8), e.y - 8 + Math.sin(a) * 26 + rand(-8, 8), rand(-14, 14), rand(-30, -4), rand(0.2, 0.36), pick(['#a5d8ff', '#d6fbff', '#e8f7ff']), randi(1, 3), -12, true);
    }
    if (e.fanAimT <= 0) {
      e.fanAimT = 0;
      for (let i = -1; i <= 1; i++) {
        const a = e.fanAimAng + i * 0.24;
        spawnProjectile({ x: e.x + Math.cos(a) * 16, y: e.y - 6 + Math.sin(a) * 16, angle: a, speed: 215, r: 7, life: 2.6, kind: 'ice', owner: 'enemy', damage: e.proj || 16 });
      }
      burstParticles(e.x + Math.cos(e.fanAimAng) * 20, e.y - 6 + Math.sin(e.fanAimAng) * 20, 'ice', 10, 160);
      shockRing(e.x, e.y, 44, '#a5d8ff');
      sfxBossAttack(kind, 0.85);
      e.fanKick = 1; e.fanCd = e.enraged ? 2.4 : 2.8;
      e.attackT = 0.08; e.recoveryT = 0.3;
    }
  } else {
    e.fanCd -= dt * rate;
    if (e.fanCd <= 0) {
      e.fanAimT = e.fanAimMax = 0.4;
      e.fanAimAng = angleTo(e.x, e.y, p.x, p.y);
      tone(980, 0.12, 'triangle', 0.07, 1400);
      e.attackT = 0.06; e.recoveryT = 0.2;
    }
  }

  e.pillarCd -= dt * rate;
  if (e.pillarCd <= 0) {
    e.pillarCd = e.enraged ? 3.8 : 4.8;
    const nP = e.enraged ? 3 : 2;
    for (let i = 0; i < nP; i++) {
      let px = clamp(p.x + (i === 0 ? rand(-18, 18) : rand(-110, 110)), ARENA.x + 36, ARENA.x + ARENA.w - 36);
      let py = clamp(p.y + (i === 0 ? rand(-8, 8) : rand(-70, 70)), ARENA.y + 36, ARENA.y + ARENA.h - 36);
      if (dist(px, py, e.x, e.y) < 80) { px = clamp(px + 100, ARENA.x + 36, ARENA.x + ARENA.w - 36); }
      G.zones.push({ kind: 'ice', telegraph: true, x: px, y: py, r: 34, life: 0.7, maxLife: 0.7, col: '#a5d8ff', blast: { dmg: 17, kind: 'ice' } });
      burstParticles(px, py, 'ice', 3, 50);
    }
    sfxBossAttack(kind, 0.8);
    e.pillarKick = 1; e.attackT = 0.08; e.recoveryT = 0.3;
    G.shake = Math.max(G.shake, 4);
  }

  // Fase 2: teleport ke sisi seberang arena dengan kilatan cyan.
  if (e.enraged) {
    e.tpCd -= dt * rate;
    if (e.tpCd <= 0) {
      e.tpCd = 4.6;
      const ox = e.x, oy = e.y;
      const tx = clamp(ARENA.x + ARENA.w - p.x, ARENA.x + 72, ARENA.x + ARENA.w - 72);
      const ty = clamp(ARENA.y + ARENA.h - p.y, ARENA.y + 72, ARENA.y + ARENA.h - 72);
      G.screenFlash = { color: '#7fe3ff', t: 0.32, maxT: 0.32, strength: 0.32 };
      burstParticles(ox, oy, 'ice', 20, 210);
      shockRing(ox, oy, 74, '#7fe3ff');
      e.x = tx; e.y = ty; e.tpFx = 0.35;
      burstParticles(tx, ty, 'ice', 20, 210);
      shockRing(tx, ty, 92, '#d6fbff');
      tone(1046, 0.16, 'triangle', 0.11, 1568);
      tone(1568, 0.2, 'triangle', 0.08, 2093, 0.06);
      e.tpKick = 1; e.attackT = 0.06; e.recoveryT = 0.25;
    }

    // Spiral es berputar (2 proyektil berlawanan tiap tick).
    if (e.spiralT > 0) {
      e.spiralT -= dt;
      e.spiralTick -= dt;
      if (e.spiralTick <= 0) {
        e.spiralTick = 0.12;
        for (let k = 0; k < 2; k++) {
          const a = e.spiralAng + k * Math.PI;
          spawnProjectile({ x: e.x + Math.cos(a) * 14, y: e.y - 4 + Math.sin(a) * 14, angle: a, speed: 150, r: 6, life: 2.6, kind: 'ice', owner: 'enemy', damage: Math.max(8, Math.round((e.proj || 16) * 0.75)) });
        }
        e.spiralAng += 0.42;
        tone(1320 + Math.sin(e.spiralAng) * 220, 0.03, 'triangle', 0.04);
      }
      if (e.spiralT <= 0) {
        e.spiralT = 0;
        e.spiralCd = 5.2;
      }
    } else if (e.spiralAim > 0) {
      e.spiralAim -= dt;
      if (e.spiralAim <= 0) {
        e.spiralAim = 0;
        e.spiralT = 1.5;
        e.spiralTick = 0;
        e.spiralAng = rand(0, TAU);
        sfxBossAttack(kind, 0.9);
      }
    } else {
      e.spiralCd -= dt * rate;
      if (e.spiralCd <= 0) {
        e.spiralAim = e.spiralAimMax = 0.35;
        tone(1180, 0.12, 'triangle', 0.07, 880);
        e.attackT = 0.06; e.recoveryT = 0.2;
      }
    }

    // Tambalan es di lantai: pemain yang berdiri di atasnya melambat.
    e.freezeCd -= dt * rate;
    if (e.freezeCd <= 0) {
      e.freezeCd = 5.4;
      for (let i = 0; i < 2; i++) {
        const fx = clamp(i === 0 ? p.x + rand(-12, 12) : p.x + rand(-120, 120), ARENA.x + 36, ARENA.x + ARENA.w - 36);
        const fy = clamp(i === 0 ? p.y + rand(-10, 10) : p.y + rand(-80, 80), ARENA.y + 36, ARENA.y + ARENA.h - 36);
        G.zones.push({ kind: 'ice', x: fx, y: fy, r: 46, life: 4.5, maxLife: 4.5, tick: 0.2, tickT: 0, dps: 0, noDamage: true, chill: true, chillMul: 0.5 });
        burstParticles(fx, fy, 'ice', 8, 90);
        shockRing(fx, fy, 40, '#a5d8ff');
      }
      tone(760, 0.16, 'triangle', 0.07, 520);
      e.attackT = 0.06; e.recoveryT = 0.25;
    }
  }
}
export function updateEnemyFSM(enemy, dt, player) {
  const e = enemy;
  if (e.dead) return;
  // Spawn / idle awal.
  if (e.spawnT > 0) {
    e.state = 'IDLE';
    e.stateTimer = e.spawnT;
    return;
  }
  const st = e.st;
  const frozen = st.freeze > 0;
  const stunned = st.stun > 0;
  if (frozen || stunned) {
    e.state = frozen ? 'FROZEN' : 'STUNNED';
    e.stateTimer = Math.max(st.freeze, st.stun);
    return;
  }
  // Telegraph: ancang-ancang (windup slam / aim tembak / ring boss).
  if (e.windup > 0 || e.aimT > 0 || e.ringT > 0) {
    // Suara peringatan rendah sekali saat boss MASUK telegraph.
    if (e.type === 'boss' && e.state !== 'TELEGRAPH') sfxBossTelegraph();
    e.state = 'TELEGRAPH';
    e.stateTimer = Math.max(e.windup || 0, e.aimT || 0, e.ringT || 0);
    return;
  }
  // Serangan aktif (jendela singkat).
  if (e.attackT > 0) {
    e.state = 'ATTACK';
    e.stateTimer = e.attackT;
    e.attackT = Math.max(0, e.attackT - dt);
    return;
  }
  // Recovery setelah serangan.
  if (e.recoveryT > 0) {
    e.state = 'RECOVERY';
    e.stateTimer = e.recoveryT;
    e.recoveryT = Math.max(0, e.recoveryT - dt);
    return;
  }
  // Default: kejar pemain.
  e.state = 'CHASE';
  e.stateTimer = 0;
}
export function updateEnemies(dt) {
  const p = G.player;
  for (const e of G.enemies) {
    if (e.dead) continue;
    if (e.spawnT > 0) {
      e.spawnT = Math.max(0, e.spawnT - dt);
      if (e.spawnT === 0) e.squash = 0.18;
      continue;
    }
    e.squash = Math.max(0, e.squash - dt);
    e.anim += dt;
    e.flash = Math.max(0, e.flash - dt);
    e.moving = false;
    e.hurtT = Math.max(0, (e.hurtT || 0) - dt);
    // Bar sisa damage (trailing) menyusul HP setelah jeda singkat.
    if (e.hpTrail === undefined || e.hpTrail < e.hp) e.hpTrail = e.hp;
    else if (e.hpTrail > e.hp) {
      e.hpTrailHold = Math.max(0, (e.hpTrailHold || 0) - dt);
      if (e.hpTrailHold <= 0) e.hpTrail = Math.max(e.hp, e.hpTrail - e.maxHp * 0.7 * dt);
    }
    e.aimKick = Math.max(0, (e.aimKick || 0) - dt / 0.18);
    e.ringKick = Math.max(0, (e.ringKick || 0) - dt / 0.22);
    // Kick visual boss unik (fase serang) + kilau teleport Archon.
    for (const k of ['rootKick', 'rockKick', 'shockKick', 'fanKick', 'pillarKick', 'tpKick']) {
      if (e[k] > 0) e[k] = Math.max(0, e[k] - dt / 0.24);
    }
    if (e.tpFx > 0) e.tpFx = Math.max(0, e.tpFx - dt);
    // Timer visual beku (encasing 0,1 dtk + kilatan 2 frame) - bukan durasi freeze.
    if (e.freezeAnimT > 0) e.freezeAnimT = Math.max(0, e.freezeAnimT - dt);
    if (e.freezeFlashT > 0) e.freezeFlashT = Math.max(0, e.freezeFlashT - dt);
    const st = e.st;
    if (st.burn > 0) {
      st.burn -= dt;
      e.hp -= st.burnDps * dt;
      e.dotAcc = (e.dotAcc || 0) + st.burnDps * dt;
      if (e.dotAcc > 8) { floatText(e.x, e.y - e.r - 6, Math.round(e.dotAcc), '#ff9a4a', 9); e.dotAcc = 0; }
      if (Math.random() < dt * 10) addParticle(e.x + rand(-6, 6), e.y + rand(-10, 6), rand(-15, 15), rand(-50, -15), rand(0.2, 0.5), pick(PARTICLE_COLORS.fire), randi(1, 3), 0, true);
      if (e.hp <= 0) {
        if (e.dummy) refillDummy(e);
        else { killEnemy(e); continue; }
      }
    }
    if (st.wet > 0) st.wet -= dt;
    if (st.freeze > 0) {
      st.freeze -= dt;
      if (st.freeze <= 0) { st.freeze = 0; iceShatter(e); }
    }
    if (st.stun > 0) st.stun -= dt;
    let slowK = 0;
    if (st.slow > 0) { st.slow -= dt; slowK = st.slowMul; if (st.slow <= 0) st.slowMul = 0; }
    // Kabut Dingin: musuh non-boss dalam radius 70 melambat 18%.
    if (!e.boss && G.player && G.player.upgrades.has('coldAura') && dist(e.x, e.y, G.player.x, G.player.y) < 70) {
      slowK = Math.max(slowK, 0.18);
    }
    // Recovery FSM: musuh melambat sebentar setelah menyerang.
    if (e.recoveryT > 0) slowK = Math.max(slowK, 0.45);

    const frozen = st.freeze > 0 || st.stun > 0;
    e.atkCd = Math.max(0, (e.atkCd || 0) - dt);
    e.lungeT = Math.max(0, (e.lungeT || 0) - dt);
    e.x += (e.kx || 0) * dt;
    e.y += (e.ky || 0) * dt;
    const damp = Math.pow(0.02, dt);
    e.kx = (e.kx || 0) * damp;
    e.ky = (e.ky || 0) * damp;

    // Target dummy Training: tidak menyerang, tidak mengejar; hanya kembali ke posisi asal.
    if (e.dummy) {
      e.moving = false;
      if (!frozen && e.homeX !== null && e.homeY !== null) {
        const hdx = e.homeX - e.x, hdy = e.homeY - e.y;
        const hd = Math.hypot(hdx, hdy);
        if (hd > 3) {
          const hk = Math.min(1, 110 * dt / hd);
          e.x += hdx * hk; e.y += hdy * hk;
          e.moving = hd > 8;
        }
      }
      continue;
    }

    if (e.windup > 0) {
      const wq = clamp(1 - e.windup / (e.windupMax || 1), 0, 1);
      e.windup -= dt;
      // Tick makin cepat mendekati hantaman (suara saja, tidak mengubah timing).
      e.tickT = (e.tickT || 0) - dt;
      if (e.tickT <= 0 && e.windup > 0) {
        e.tickT = lerp(0.16, 0.055, wq);
        tone(e.boss ? 150 + wq * 220 : 320 + wq * 420, 0.035, 'square', 0.05);
      }
      // Pecahan/debu terangkat selama ancang-ancang.
      if (Math.random() < dt * 26) {
        e.windFx = (e.windFx || 0) + 1;
        const a = rand(0, TAU);
        if (e.boss) {
          const rr = rand(0.4, 1.9) * e.r;
          addParticle(e.x + Math.cos(a) * rr, e.y + Math.sin(a) * rr * 0.6, rand(-10, 10), rand(-70, -30), rand(0.25, 0.45), pick(['#ff6ad8', '#c85aff', '#f2d0ff']), randi(1, 3), -40, true);
        } else {
          const rr = rand(0.4, 1.4) * e.r;
          addRock(e.x + Math.cos(a) * rr, e.y + Math.sin(a) * rr * 0.5, rand(-12, 12), rand(-60, -20), rand(0.3, 0.5), pick(['#8a7a66', '#c9b28a']), randi(1, 3), -160);
          if (Math.random() < 0.4) addParticle(e.x + Math.cos(a) * rr, e.y + Math.sin(a) * rr * 0.5, rand(-8, 8), rand(-40, -14), rand(0.2, 0.4), pick(['#8a7a66', '#c9b28a']), randi(1, 2), -60);
        }
      }
      if (e.windup <= 0) {
        if (e.windupType === 'melee') doMeleeLunge(e);
        else doSlam(e);
      }
    }

    const d = dist(e.x, e.y, p.x, p.y);

    if (!frozen && e.windup <= 0) {
      const sp = e.speed * (1 - slowK);
      let mx = 0, my = 0;
      if (d > e.r + p.r) { mx = (p.x - e.x) / d; my = (p.y - e.y) / d; }
      if (e.type === 'imp') {
        if (d < 150) { mx = -(p.x - e.x) / d; my = -(p.y - e.y) / d; }
        else if (d < 215) { mx *= 0.15; my *= 0.15; }
      }
      // AI musuh variasi baru.
      if (e.type === 'bomberImp') {
        if (e.fusing) { mx = 0; my = 0; }
      } else if (e.type === 'galeArcher') {
        if (e.aimT > 0) { mx = 0; my = 0; }
        else {
          const ax = (p.x - e.x) / (d || 1), ay = (p.y - e.y) / (d || 1);
          if (d < 165) { mx = -ax; my = -ay; }
          else if (d > 250) { mx = ax; my = ay; }
          else {
            e.strafeT -= dt;
            if (e.strafeT <= 0) { e.strafeT = rand(1.2, 2.4); e.strafeDir = -(e.strafeDir || 1); }
            mx = -ay * (e.strafeDir || 1) * 0.8; my = ax * (e.strafeDir || 1) * 0.8;
          }
        }
      } else if (e.type === 'leechShaman') {
        if (e.healCastT > 0) { mx = 0; my = 0; }
        else {
          const ax = (p.x - e.x) / (d || 1), ay = (p.y - e.y) / (d || 1);
          if (d < 165) { mx = -ax; my = -ay; }
          else if (d > 250) { mx = ax * 0.7; my = ay * 0.7; }
          else {
            e.strafeT -= dt;
            if (e.strafeT <= 0) { e.strafeT = rand(1.2, 2.4); e.strafeDir = -(e.strafeDir || 1); }
            mx = -ay * (e.strafeDir || 1) * 0.4; my = ax * (e.strafeDir || 1) * 0.4;
          }
        }
      }
      if (e.boss) {
        // Magma Wyrm Lord saat dash memakai gerak sendiri (updateUniqueBoss).
        if (e.type === 'magmaWyrmLord' && e.chargeT > 0) { mx = 0; my = 0; }
        else { mx *= 0.7; my *= 0.7; }
      }
      e.x += mx * sp * dt;
      e.y += my * sp * dt;
      e.moving = mx !== 0 || my !== 0;
      if (e.type === 'goblin') e.face = (Math.abs(mx) > 0.15 ? mx : (p.x - e.x)) < 0 ? -1 : 1;
      else if (e.type === 'imp') e.face = p.x < e.x ? -1 : 1;
      else e.face = (Math.abs(mx) > 0.08 ? mx : (p.x - e.x)) < 0 ? -1 : 1;

      // Melee kecil (Goblin/Slime): telegraph 0.25s tepat saat kontak (tidak mengubah jarak berhenti).
      if ((e.type === 'goblin' || e.type === 'slime' || e.type === 'mirrorSlime' || e.type === 'miniSlime') && e.atkCd <= 0 && e.windup <= 0 && d <= e.r + p.r + 0.5) {
        startWindup(e, 0.25, 'melee');
        e.face = p.x < e.x ? -1 : 1;
      }
      if (e.type === 'imp') {
        if (e.aimT > 0) {
          const q0 = clamp(1 - e.aimT / (e.aimMax || 0.45), 0, 1);
          e.aimTick = (e.aimTick || 0) - dt;
          if (e.aimTick <= 0) {
            e.aimTick = 0.15;
            tone(500 + q0 * 500, 0.045, 'triangle', 0.055);
          }
          // Percikan ember melayang ke tangan yang makin menyala.
          if (Math.random() < dt * 28) {
            const h0 = impHandPos(e, q0);
            addParticle(h0.x + rand(-4, 4), h0.y + rand(-4, 4), rand(-10, 10), rand(-16, 4), rand(0.15, 0.3), pick(['#ffd166', '#ff8a3d', '#ffe08a']), randi(1, 2), -12, true);
          }
          e.aimT -= dt;
          if (e.aimT <= 0) {
            e.aimT = 0;
            spawnProjectile({ x: e.x, y: e.y, angle: angleTo(e.x, e.y, p.x, p.y), speed: 185, r: 6, life: 1.8, kind: 'fire', owner: 'enemy', damage: e.proj || 16 });
            e.shootCd = rand(2.4, 3.4);
            tone(300, 0.1, 'sawtooth', 0.08, 160);
            const hand = impHandPos(e, 1);
            e.aimKick = 1;
            e.aimTick = 0;
            shockRing(hand.x, hand.y, 18, '#ff8a3d');
            const aimAng = angleTo(e.x, e.y, p.x, p.y);
            for (let i = 0; i < 7; i++) {
              addStreak(hand.x, hand.y, aimAng + rand(-0.35, 0.35), rand(120, 240), rand(0.14, 0.26), pick(['#ffd166', '#ff8a3d']), rand(1, 2.2), rand(10, 20), 0.5, true);
            }
            // FSM: fase serang lalu recovery.
            e.attackT = 0.08;
            e.recoveryT = 0.45;
          }
        } else {
          e.shootCd -= dt;
          if (e.shootCd <= 0 && d < 380) {
            e.aimT = e.aimMax = 0.45;
            tone(420, 0.07, 'triangle', 0.06, 640);
          }
        }
      }
      // Bomber Imp: menyulut sumbu saat dekat pemain, berkedip 0,6 dtk lalu meledak.
      if (e.type === 'bomberImp') {
        if (!e.fusing && d < e.r + p.r + 22) {
          igniteBomber(e, e.fuseMax || 0.6);
          tone(620, 0.07, 'square', 0.06, 880);
        }
        if (e.fusing) {
          e.fuseT -= dt;
          e.blinkT += dt;
          if (Math.random() < dt * 30) addParticle(e.x + rand(-6, 6), e.y - rand(4, 14), rand(-14, 14), rand(-40, -10), rand(0.18, 0.34), pick(['#ff4d1a', '#ffd166', '#fff3c4']), randi(1, 3), -20, true);
          if (e.fuseT <= 0) {
            e.fuseT = 0;
            e.hp = 0;
            killEnemy(e);
            continue;
          }
        }
      }
      // Gale Archer: garis bidik 0,5 dtk lalu proyektil angin cepat.
      if (e.type === 'galeArcher') {
        if (e.aimT > 0) {
          e.aimAng = angleTo(e.x, e.y - 8, p.x, p.y);
          e.aimT -= dt;
          const q = clamp(1 - e.aimT / (e.aimMax || 0.5), 0, 1);
          if (Math.random() < dt * 28) {
            const hx = e.x + 14 * (e.face || 1), hy = e.y - 12;
            addParticle(hx + rand(-4, 4), hy + rand(-4, 4), rand(-28, 28), rand(-24, 8), rand(0.12, 0.24), pick(['#7ee34a', '#d6ff9e', '#f0ffe0']), randi(1, 2), -10, true);
          }
          if (e.aimT <= 0) {
            e.aimT = 0;
            const a = e.aimAng;
            spawnProjectile({ x: e.x + Math.cos(a) * 12, y: e.y - 8 + Math.sin(a) * 12, angle: a, speed: 340, r: 5, life: 1.6, kind: 'wind', owner: 'enemy', damage: e.proj || 12 });
            e.shootCd = rand(1.8, 2.6);
            e.aimKick = 1;
            e.face = Math.cos(a) < 0 ? -1 : 1;
            tone(520, 0.1, 'triangle', 0.08, 260);
            burstParticles(e.x + Math.cos(a) * 14, e.y - 8 + Math.sin(a) * 14, 'wind', 6, 120);
            for (let i = 0; i < 5; i++) addStreak(e.x + Math.cos(a) * 12, e.y - 8 + Math.sin(a) * 12, a + rand(-0.18, 0.18), rand(160, 280), rand(0.12, 0.22), pick(['#7ee34a', '#d6ff9e', '#f0ffe0']), rand(1, 2), rand(8, 16), 0.5, true);
            e.attackT = 0.07; e.recoveryT = 0.28;
          }
        } else {
          e.shootCd -= dt;
          if (e.shootCd <= 0 && d < 420) {
            e.aimT = e.aimMax = 0.5;
            e.aimAng = angleTo(e.x, e.y - 8, p.x, p.y);
            tone(560, 0.07, 'triangle', 0.055, 840);
          }
        }
      }
      // Leech Shaman: tidak agresif; tiap 3,5 dtk memancarkan gelombang hijau penyembuh.
      if (e.type === 'leechShaman') {
        const hd = ENEMY_DEFS.leechShaman;
        const healEvery = hd.healEvery || 3.5, healR = hd.healR || 132, healPct = hd.healPct || 0.06;
        if (e.healCastT > 0) {
          e.healCastT -= dt;
          if (Math.random() < dt * 32) {
            const a = rand(0, TAU), rr = rand(10, healR * 0.55);
            addParticle(e.x + Math.cos(a) * rr, e.y + Math.sin(a) * rr * 0.6, Math.cos(a) * 20, -rand(20, 60), rand(0.25, 0.5), pick(['#7ef0d0', '#a8f0c0', '#e0ffe8']), randi(1, 3), -20, true);
          }
          if (e.healCastT <= 0) {
            e.healCastT = 0;
            e.healCd = healEvery;
            let healed = 0;
            for (const o of G.enemies) {
              if (o === e || o.dead || o.spawnT > 0 || o.boss) continue;
              if (o.hp >= o.maxHp) continue;
              if (dist(e.x, e.y, o.x, o.y) > healR + o.r) continue;
              const amount = o.maxHp * healPct;
              o.hp = Math.min(o.maxHp, o.hp + amount);
              floatText(o.x, o.y - o.r - 8, '+' + Math.max(1, Math.round(amount)), '#7ef0d0', 10, 0.8);
              burstParticles(o.x, o.y, 'heal', 5, 70);
              healed++;
            }
            shockRing(e.x, e.y, healR, '#7ef0d0');
            G.effects.push({ draw: 'healWave', x: e.x, y: e.y - 4, r: healR, life: 0.45, maxLife: 0.45, col: '#7ef0d0' });
            burstParticles(e.x, e.y, 'heal', healed > 0 ? 12 : 4, 120);
            tone(healed > 0 ? 640 : 300, 0.14, 'triangle', 0.06, healed > 0 ? 960 : 420);
            e.attackT = 0.06; e.recoveryT = 0.2;
          }
        } else {
          e.healCd -= dt;
          if (e.healCd <= 0) {
            e.healCastT = e.healCastMax = 0.35;
            tone(480, 0.07, 'triangle', 0.05, 620);
          }
        }
      }
      if (e.type === 'golem') {
        e.slamCd -= dt;
        if (e.slamCd <= 0 && d < 80) { e.slamCd = 3.6; startWindup(e, 0.55, 'slam'); }
      }
      if (e.boss) updateBossAbilities(e, dt, d);
    }

    // Debu/percikan langkah khas per tipe (visual saja).
    if (e.moving) {
      e.stepT += dt;
      const stepIv = e.type === 'golem' || e.type === 'ironwoodGuardian' ? 0.42 : (e.type === 'boss' || e.type === 'magmaWyrmLord' || e.type === 'glacialArchon') ? 0.5 : e.type === 'slime' || e.type === 'mirrorSlime' || e.type === 'miniSlime' ? 0.34 : e.type === 'goblin' || e.type === 'bomberImp' ? 0.2 : 0.3;
      if (e.stepT >= stepIv) {
        e.stepT = 0;
        e.stepCount++;
        const fx = e.x + rand(-e.r * 0.5, e.r * 0.5), fy = e.y + e.r * 0.72;
        if (e.type === 'imp' || e.type === 'bomberImp') {
          addParticle(fx, fy, rand(-12, 12), rand(-18, 2), rand(0.2, 0.4), pick(['#ff8a3d', '#ffd166', '#c23a3a']), randi(1, 3), -10, true);
        } else if (e.type === 'slime') {
          addParticle(fx, fy, rand(-16, 16), rand(-10, 6), rand(0.25, 0.5), pick(['#6fdc77', '#45b352', '#b8f7b0']), randi(1, 3), 40);
        } else if (e.type === 'mirrorSlime') {
          addParticle(fx, fy, rand(-16, 16), rand(-12, 4), rand(0.25, 0.5), pick(['#a5d8ff', '#d6fbff', '#7ee3e0']), randi(1, 3), 30, true);
        } else if (e.type === 'miniSlime') {
          addParticle(fx, fy, rand(-12, 12), rand(-8, 4), rand(0.2, 0.4), pick(['#a5d8ff', '#b8f7b0']), randi(1, 2), 40);
        } else if (e.type === 'galeArcher') {
          addStreak(fx, fy, rand(-Math.PI, 0), rand(40, 90), rand(0.16, 0.26), pick(['#7ee34a', '#d6ff9e']), rand(1, 2), rand(8, 14), 0.6, true);
        } else if (e.type === 'leechShaman') {
          addParticle(fx, fy, rand(-10, 10), rand(-26, -8), rand(0.3, 0.5), pick(['#7ef0d0', '#a8f0c0', '#e0ffe8']), randi(1, 2), -18, true);
        } else if (e.type === 'boss') {
          addParticle(fx, fy, rand(-14, 14), rand(-20, 2), rand(0.3, 0.6), pick(['#2e2148', '#4a3568', '#6b3f92']), randi(2, 4), 0);
          if (Math.random() < 0.6) addStreak(fx, fy, rand(-Math.PI, 0), rand(40, 90), rand(0.2, 0.3), '#c85aff', rand(1, 2), rand(8, 14), 0.6, true);
        } else if (e.type === 'ironwoodGuardian') {
          addParticle(fx, fy, rand(-16, 16), rand(-18, 2), rand(0.3, 0.55), pick(['#8b5e34', '#d9a441', '#6fdc77']), randi(2, 4), 20);
          if (Math.random() < 0.5) addParticle(fx, fy, rand(-20, 20), rand(-26, -6), rand(0.3, 0.5), pick(['#a8e64a', '#d6ff9e']), randi(1, 2), -12, true);
        } else if (e.type === 'magmaWyrmLord') {
          addParticle(fx, fy, rand(-16, 16), rand(-26, -4), rand(0.28, 0.5), pick(['#ff4d1a', '#ff8a3d', '#ffd166']), randi(2, 4), -14, true);
          if (Math.random() < 0.5) addStreak(fx, fy, rand(-Math.PI, 0), rand(40, 90), rand(0.2, 0.3), '#ff8a3d', rand(1, 2), rand(8, 14), 0.6, true);
        } else if (e.type === 'glacialArchon') {
          addParticle(fx, fy, rand(-16, 16), rand(-22, -2), rand(0.3, 0.55), pick(['#a5d8ff', '#d6fbff', '#7fe3ff']), randi(2, 3), 16, true);
          if (Math.random() < 0.5) addStreak(fx, fy, rand(-Math.PI, 0), rand(40, 90), rand(0.2, 0.3), '#d6fbff', rand(1, 2), rand(8, 14), 0.6, true);
        } else if (e.type === 'goblin') {
          addParticle(fx, fy, rand(-14, 14), rand(-12, 2), rand(0.18, 0.35), pick(['#8a6a3a', '#b89060']), randi(1, 2), 10);
        } else {
          addParticle(fx, fy, rand(-14, 14), rand(-14, 0), rand(0.2, 0.45), pick(['#8a7a66', '#c9b28a', '#6a6a7a']), randi(1, 3), 10);
          addStreak(fx, fy, rand(-Math.PI, 0), rand(40, 90), rand(0.16, 0.26), '#c9b28a', rand(1, 2), rand(8, 14), 0.6, false);
        }
        // Lumpur/pasir menempel: debu khas saat musuh lambat melangkah.
        if (e.st && e.st.slow > 0) {
          addParticle(fx, fy, rand(-10, 10), rand(-14, 2), rand(0.25, 0.5),
            pick(e.st.wet > 0 ? ['#4dabf7', '#a5d8ff'] : ['#8b6a3a', '#5a3a1a', '#c9a227']), randi(1, 3), 20);
        }
      }
    } else e.stepT = 0;

    // FSM: transisi state musuh (IDLE/CHASE/TELEGRAPH/ATTACK/RECOVERY/STUNNED/FROZEN).
    updateEnemyFSM(e, dt, p);
    // Recovery: musuh melambat sebentar setelah menyerang.
    if (e.state === 'RECOVERY') {
      const dampR = Math.pow(0.02, dt);
      e.x -= (e.x - clamp(e.x, ARENA.x + e.r, ARENA.x + ARENA.w - e.r)) * 0; // no-op
      // perlambatan tambahan diterapkan via kecepatan gerak di frame berikutnya (state sudah RECOVERY)
    }

    e.x = clamp(e.x, ARENA.x + e.r, ARENA.x + ARENA.w - e.r);
    e.y = clamp(e.y, ARENA.y + e.r, ARENA.y + ARENA.h - e.r);
    collideWalls(e);

    if (dist(e.x, e.y, p.x, p.y) < e.r + p.r) hitPlayer(e.contact);
  }

  // pemisahan musuh agar tidak menumpuk
  for (let i = 0; i < G.enemies.length; i++) {
    const a = G.enemies[i];
    if (a.dead || a.spawnT > 0) continue;
    for (let j = i + 1; j < G.enemies.length; j++) {
      const b = G.enemies[j];
      if (b.dead || b.spawnT > 0) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dd = Math.hypot(dx, dy);
      const min = a.r + b.r;
      if (dd > 0 && dd < min) {
        const push = (min - dd) * 0.5;
        const nx = dx / dd, ny = dy / dd;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}
export function collideWalls(e) {
  for (const w of G.spellWalls) {
    const cx = clamp(e.x, w.x, w.x + w.w);
    const cy = clamp(e.y, w.y, w.y + w.h);
    const dx = e.x - cx, dy = e.y - cy;
    const d = Math.hypot(dx, dy);
    if (d < e.r) {
      if (d === 0) {
        const overL = e.x + e.r - w.x, overR = w.x + w.w - (e.x - e.r);
        const overT = e.y + e.r - w.y, overB = w.y + w.h - (e.y - e.r);
        const m = Math.min(overL, overR, overT, overB);
        if (m === overL) e.x = w.x - e.r;
        else if (m === overR) e.x = w.x + w.w + e.r;
        else if (m === overT) e.y = w.y - e.r;
        else e.y = w.y + w.h + e.r;
      } else {
        const push = (e.r - d) / d;
        e.x += dx * push;
        e.y += dy * push;
      }
    }
  }
}
// Fire Bolt (Q): proyektil api tier-1 dari cast satu elemen Q.
function isFireBolt(pr) {
  return !!pr && pr.owner === 'player' && pr.kind === 'fire' && (pr.tier || 1) === 1
    && !!pr.els && pr.els.length === 1 && pr.els[0] === 'Q';
}
// Water Jet (W): proyektil air tier-1 dari cast satu elemen W.
function isWaterJet(pr) {
  return !!pr && pr.owner === 'player' && pr.kind === 'water' && (pr.tier || 1) === 1
    && !!pr.els && pr.els.length === 1 && pr.els[0] === 'W';
}
// Rock Throw (E): proyektil batu tier-1 dari cast satu elemen E.
function isRockThrow(pr) {
  return !!pr && pr.owner === 'player' && pr.kind === 'earth' && (pr.tier || 1) === 1
    && !!pr.els && pr.els.length === 1 && pr.els[0] === 'E';
}
// Big Fireball (QQ): proyektil api tier-2 dari cast dua elemen Q.
function isBigFireball(pr) {
  return !!pr && pr.owner === 'player' && pr.kind === 'fire' && (pr.tier || 1) === 2
    && !!pr.els && pr.els.length === 2 && pr.els.every(el => el === 'Q');
}
// Impact juice Fire Bolt: starburst 2 frame + percikan bara + bekas hangus ~2 dtk.
function fireBoltImpact(x, y) {
  G.effects.push({ draw: 'star', x, y, ang: rand(0, TAU), color: '#fff7c0', tier: 2, life: 0.05, maxLife: 0.05 });
  // Ledakan sprite sheet (fallback prosedural bila belum/gagal load).
  G.effects.push({ draw: 'explosion', x, y, z: 6, scale: 1.2, life: 0.42, maxLife: 0.42 });
  G.effects.push({ draw: 'blast', x, y, r: 16, col: '#ffb347', life: 0.12, maxLife: 0.12, over: 0 });
  for (let i = 0; i < 6; i++) {
    const a = rand(0, TAU), sp = rand(60, 190);
    addParticle(x + rand(-2, 2), y + rand(-2, 2), Math.cos(a) * sp, Math.sin(a) * sp - 20,
      rand(0.2, 0.4), i % 2 ? '#facc15' : '#fb923c', 2, 120, true);
  }
  addDecal('scorch', x, y + 6, 18, 2); // memudar halus ~2 dtk; decal cap 80 menjaga FPS
}
export function updateProjectiles(dt) {
  for (const pr of G.projectiles) {
    if (pr.dead) continue;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    pr.life -= dt;
    pr.trailT -= dt;
    if (pr.kind === 'earth') pr.rot += 7 * dt; // bongkahan batu berputar terus (visual)
    else if (pr.kind === 'ice') pr.rot += pr.spin * dt;
    if (pr.kind !== 'dark' && pr.kind !== 'poison') {
      pr.trail.push(pr.x, pr.y);
      const maxPts = 16; // 8 posisi terakhir untuk pita ekor yang mulus
      if (pr.trail.length > maxPts) pr.trail.splice(0, pr.trail.length - maxPts);
    }
    if (pr.trailT <= 0) {
      pr.trailT = pr.kind === 'wind' ? 0.03 : 0.04;
      const ang = Math.atan2(pr.vy, pr.vx);
      if (pr.kind === 'wind') {
        const perp = ang + Math.PI / 2;
        const off = rand(-pr.r * 0.7, pr.r * 0.7);
        // Potongan garis angin pendek yang langsung memudar (tanpa tentakel panjang).
        addStreak(pr.x - Math.cos(ang) * 4 + Math.cos(perp) * off, pr.y - Math.sin(ang) * 4 + Math.sin(perp) * off,
          ang + rand(-0.14, 0.14), rand(40, 110), rand(0.12, 0.22), pick(PARTICLE_COLORS.wind),
          rand(1.5, 2.4), rand(7, 13), 0.65, true);
        if (Math.random() < 0.4) addParticle(pr.x + Math.cos(perp) * off, pr.y + Math.sin(perp) * off,
          rand(-25, 25), rand(-25, 25), rand(0.18, 0.34), pick(PARTICLE_COLORS.wind), randi(1, 2), 0, true);
      } else if (pr.kind === 'earth') {
        // Remah kerikil & debu cokelat yang jatuh/tertinggal di belakang.
        addParticle(pr.x - Math.cos(ang) * 6 + rand(-4, 4), pr.y + pr.r * 0.7 + rand(-3, 3), rand(-30, 10), rand(-16, 4), rand(0.25, 0.5),
          pick(['#b8a68a', '#8b6a2a', '#d8cfae']), randi(2, 4), 34, false);
        if (Math.random() < 0.5) addRock(pr.x, pr.y, rand(-30, 30), rand(-20, 30), rand(0.25, 0.45),
          pick(PARTICLE_COLORS.earth), randi(2, 4), 260, false);
        // Rock Throw: kerikil 1-2px tambahan yang rontok di sepanjang jalur.
        if (isRockThrow(pr)) {
          addParticle(pr.x - Math.cos(ang) * rand(2, 8), pr.y - Math.sin(ang) * rand(2, 8),
            rand(-24, 24), rand(-10, 30), rand(0.18, 0.36), Math.random() < 0.5 ? '#8b6a2a' : '#d8cfae', 1, 180, false);
        }
      } else if (pr.kind === 'ice') {
        // Serpihan kristal es 2px yang rontok (bukan garis melambai).
        addParticle(pr.x - Math.cos(ang) * 7 + rand(-2, 2), pr.y - Math.sin(ang) * 7 + rand(-2, 2),
          rand(-20, 20) - Math.cos(ang) * 15, rand(-20, 20) - Math.sin(ang) * 15,
          rand(0.18, 0.34), pick(['#e0f2fe', '#7dd3fc', '#38bdf8']), 2, 70, true);
        if (Math.random() < 0.5) addParticle(pr.x - Math.cos(ang) * 4, pr.y - Math.sin(ang) * 4,
          rand(-14, 14), rand(-16, 6), rand(0.14, 0.26), pick(['#ffffff', '#d6fbff']), 2, 40, true);
      } else if (pr.kind === 'water') {
        // Tetesan percikan air kecil yang tertinggal.
        addParticle(pr.x - Math.cos(ang) * 5 + rand(-2, 2), pr.y - Math.sin(ang) * 5 + rand(-2, 2),
          rand(-25, 25), rand(-30, 5), rand(0.2, 0.38), pick(PARTICLE_COLORS.water), randi(1, 2), 120, true);
        // Water Jet: buih putih tipis + tetesan 1-2px yang jatuh ke lantai.
        if (isWaterJet(pr) && Math.random() < 0.7) {
          addParticle(pr.x - Math.cos(ang) * rand(4, 11), pr.y - Math.sin(ang) * rand(4, 11) + rand(0, 3),
            rand(-18, 18), rand(-6, 26), rand(0.2, 0.4), Math.random() < 0.5 ? '#f0f9ff' : '#a5d8ff', 1, 170, true);
        }
      } else if (pr.kind === 'fire' || pr.kind === 'lava') {
        addParticle(pr.x - Math.cos(ang) * 3, pr.y - Math.sin(ang) * 3, rand(-25, 25), rand(-40, -5),
          rand(0.18, 0.36), pick(PARTICLE_COLORS[pr.kind] || PARTICLE_COLORS.fire), randi(2, 3), -20, true);
        if (Math.random() < 0.45) addParticle(pr.x - Math.cos(ang) * 6, pr.y - Math.sin(ang) * 6, rand(-16, 16), rand(-30, -4),
          rand(0.2, 0.42), pick(PARTICLE_COLORS[pr.kind] || PARTICLE_COLORS.fire), randi(1, 2), -10, true);
        // Fire Bolt: bara 2px rontok acak + asap abu gelap super tipis di belakang.
        if (isFireBolt(pr)) {
          if (Math.random() < 0.85) addParticle(
            pr.x - Math.cos(ang) * rand(2, 9) + rand(-3, 3), pr.y - Math.sin(ang) * rand(2, 9) + rand(-3, 3),
            rand(-22, 22), rand(-28, 2), rand(0.18, 0.34), Math.random() < 0.5 ? '#facc15' : '#fb923c', 2, 40, true);
          if (Math.random() < 0.22) addParticle(
            pr.x - Math.cos(ang) * 11, pr.y - Math.sin(ang) * 11 + rand(-2, 2),
            rand(-10, 10), rand(-16, -2), rand(0.25, 0.45), '#3a3440', randi(2, 3), -6, false);
        }
        // Big Fireball: percikan bara mikro + asap tipis dari SteamPuff.
        if (isBigFireball(pr)) {
          addParticle(pr.x - Math.cos(ang) * rand(6, 16) + rand(-3, 3), pr.y - Math.sin(ang) * rand(6, 16) + rand(-3, 3),
            rand(-20, 20), rand(-24, 4), rand(0.16, 0.32), Math.random() < 0.5 ? '#ffd166' : '#ff8a3d', 1, 60, true);
          if (Math.random() < 0.25) {
            const lf = rand(0.24, 0.36);
            G.effects.push({
              draw: 'steamPuff', x: pr.x - Math.cos(ang) * rand(10, 20), y: pr.y - Math.sin(ang) * rand(10, 20) + rand(-2, 2),
              frame: randi(0, 7), k: rand(0.4, 0.55), flip: Math.random() < 0.5, life: lf, maxLife: lf
            });
          }
        }
      } else {
        addParticle(pr.x, pr.y, rand(-20, 20), rand(-20, 20), rand(0.15, 0.35), pr.color, randi(1, 3), 0, true);
      }
    }
    if (pr.life <= 0 || pr.x < ARENA.x - 40 || pr.x > ARENA.x + ARENA.w + 40 || pr.y < ARENA.y - 40 || pr.y > ARENA.y + ARENA.h + 40) {
      const outOfBounds = pr.x < ARENA.x - 40 || pr.x > ARENA.x + ARENA.w + 40 || pr.y < ARENA.y - 40 || pr.y > ARENA.y + ARENA.h + 40;
      const ix = clamp(pr.x, ARENA.x + 4, ARENA.x + ARENA.w - 4);
      const iy = clamp(pr.y, ARENA.y + 4, ARENA.y + ARENA.h - 4);
      // Fire Bolt yang menabrak batas arena tetap memberi impact juice.
      if (outOfBounds && isFireBolt(pr)) fireBoltImpact(ix, iy);
      // Water Jet yang menabrak dinding/batas arena: splash + genangan tipis.
      if (outOfBounds && isWaterJet(pr)) {
        G.effects.push({ draw: 'waterSplash', x: ix, y: iy + 6, scale: 0.7, life: 0.44, maxLife: 0.44 });
        addDecal('puddle', ix, iy + 6, 20, 2);
      }
      // Rock Throw yang menabrak dinding/batas arena: bump + retakan + kerikil.
      if (outOfBounds && isRockThrow(pr)) {
        G.effects.push({ draw: 'earthBump', x: ix, y: iy + 6, scale: 1.3, life: 0.55, maxLife: 0.55 });
        addDecal('cracks', ix, iy + 6, 20, 2.5);
        G.shake = Math.max(G.shake, 3);
        for (let i = 0; i < 5; i++) addRock(ix, iy, rand(-120, 120), rand(-140, -30), rand(0.3, 0.5), pick(PARTICLE_COLORS.earth), randi(2, 3), 420, false);
      }
      pr.dead = true;
      continue;
    }
    if (pr.owner === 'player') {
      for (const e of G.enemies) {
        if (e.dead || e.spawnT > 0 || pr.hitSet.has(e.id)) continue;
        if (dist(pr.x, pr.y, e.x, e.y) < pr.r + e.r) {
          pr.hitSet.add(e.id);
          damageEnemy(e, pr.damage, {
            kb: pr.kb, kbAngle: Math.atan2(pr.vy, pr.vx), kind: pr.kind,
            burn: pr.burn, wet: pr.wet, slow: pr.slow, freeze: pr.freeze, stun: pr.stun
          });
          const hitAng = Math.atan2(pr.vy, pr.vx);
          if (pr.kind === 'earth') {
            earthBurstDebris(pr.x, pr.y, 5);
            G.effects.push({ draw: 'earthBump', x: pr.x, y: pr.y + pr.r * 0.7, scale: isRockThrow(pr) ? 1.5 : 1.3, life: 0.55, maxLife: 0.55 });
            if (isRockThrow(pr)) {
              // Micro screen shake + 5-6 serpihan kerikil terpental lalu jatuh.
              G.shake = Math.max(G.shake, 3.2);
              for (let i = 0; i < 6; i++) {
                const a2 = rand(0, TAU), sp2 = rand(60, 170);
                addRock(pr.x, pr.y + pr.r * 0.4, Math.cos(a2) * sp2, Math.sin(a2) * sp2 - 60,
                  rand(0.3, 0.55), pick(PARTICLE_COLORS.earth), randi(2, 4), 420, false);
              }
            }
          }
          else if (pr.kind === 'wind') {
            windBurstDebris(pr.x, pr.y, hitAng, 4);
            G.effects.push({ draw: 'airBurst', x: pr.x, y: pr.y, ang: hitAng, scale: 0.65, life: 0.35, maxLife: 0.35 });
            // WP3: hit/air/petir visual (visual-only).
            G.effects.push({ draw: 'lightningHit', x: pr.x, y: pr.y - 6, r: 16, scale: 0.8, life: 0.18, maxLife: 0.18 });
          }
          else if (pr.kind === 'water' || pr.kind === 'ice') {
            burstParticles(pr.x, pr.y, pr.kind, 5, 110);
            if (pr.kind === 'water' && pr.owner === 'player') {
              G.effects.push({ draw: 'waterStartUp', variant: 1, x: pr.x, y: pr.y + 6, scale: 0.55, life: 0.4, maxLife: 0.4 });
              G.effects.push({ draw: 'waterSplash', x: pr.x, y: pr.y + 8, scale: 0.7, life: 0.44, maxLife: 0.44 });
            }
            // WP3: hit air/water spark (visual-only).
            G.effects.push({ draw: 'hitSparkFx', x: pr.x, y: pr.y, r: 14, ang: hitAng, color: pr.kind === 'ice' ? '#d8f4ff' : '#bfefff', scale: 0.75, life: 0.16, maxLife: 0.16 });
          }
          if (pr.kind === 'earth') { G.effects.push({ draw: 'erupt', life: 0.4, maxLife: 0.4, x: pr.x, y: pr.y + pr.r }); addDecal('cracks', pr.x, pr.y + pr.r * 0.6, isRockThrow(pr) ? 24 : 20, isRockThrow(pr) ? 2.5 : 12); }
          else if (pr.kind === 'ice') addDecal('frost', pr.x, pr.y + pr.r * 0.6, 18, 10);
          else if (pr.kind === 'fire' || pr.kind === 'lava') addDecal('scorch', pr.x, pr.y + pr.r * 0.6, 16, 10);
          else if (pr.kind === 'water' || pr.kind === 'steam') addDecal('puddle', pr.x, pr.y + pr.r * 0.6, isWaterJet(pr) ? 22 : 15, isWaterJet(pr) ? 2 : 10);
          else if (pr.kind === 'ice') {
            // Kristal es membeku di kaki musuh.
            G.effects.push({ draw: 'frost', life: 0.7, maxLife: 0.7, x: e.x, y: e.y + e.r * 0.7 });
            for (let i = 0; i < 5; i++) {
              addStreak(e.x + rand(-9, 9), e.y + e.r * 0.7, -Math.PI / 2 + rand(-0.7, 0.7), rand(40, 90), rand(0.2, 0.4), pick(PARTICLE_COLORS.ice), rand(1.2, 2), rand(6, 12), 0.5, true);
            }
          }
          hitSpark(pr.x, pr.y, pr.kind, hitAng, pr.aoe > 0 ? 1.6 : 1);
          if (isFireBolt(pr)) fireBoltImpact(pr.x, pr.y);
          if (pr.aoe > 0) {
            // Big Fireball: impact khusus (sprite 21-35, cincin, bara, shake, gosong tipis).
            if (isBigFireball(pr)) {
              G.effects.push({ draw: 'fireballBoom', x: pr.x, y: pr.y, scale: 0.9, life: 0.45, maxLife: 0.45 });
              shockRing(pr.x, pr.y + pr.r * 0.5, pr.aoe || 60, '#ffb347');
              G.shake = Math.max(G.shake, 4.5);
              addDecal('scorch', pr.x, pr.y + pr.r * 0.6, 24, 2.5);
              for (let i = 0; i < 6; i++) {
                const a = rand(0, TAU), sp = rand(80, 220);
                addParticle(pr.x, pr.y, Math.cos(a) * sp, Math.sin(a) * sp - 40, rand(0.2, 0.4), i % 2 ? '#facc15' : '#fb923c', 2, 140, true);
              }
            }
            explode(pr.x, pr.y, pr.aoe, pr.aoeDmg, pr.kind, { burn: pr.aoeBurn, kb: 90, explosion: isBigFireball(pr) ? 0 : (pr.kind === 'fire' ? 2.2 : 0) });
          }
          if (pr.pierce > 0) pr.pierce--;
          else { pr.dead = true; break; }
        }
      }
    } else {
      for (const w of G.spellWalls) {
        if (pr.x > w.x && pr.x < w.x + w.w && pr.y > w.y && pr.y < w.y + w.h) {
          if (isFireBolt(pr)) fireBoltImpact(pr.x, pr.y);
          pr.dead = true;
          burstParticles(pr.x, pr.y, 'earth', 4, 60);
          break;
        }
      }
      if (pr.dead) continue;
      if (G.player && dist(pr.x, pr.y, G.player.x, G.player.y) < pr.r + G.player.r) {
        pr.dead = true;
        hitPlayer(pr.damage || 1);
        burstParticles(pr.x, pr.y, pr.kind, 8, 100);
      }
    }
  }
}
// Titik acak di dalam siluet zona (partikel mengikuti bentuk, bukan lingkaran buta).
function zonePoint(z) {
  const g = zoneGeom(z);
  const a = rand(0, TAU);
  if (g.shape === 'ring') {
    const rr = rand(g.inner, Math.max(g.inner + 1, g.R));
    return [z.x + Math.cos(a) * rr, z.y + Math.sin(a) * rr * ZONE_PERSP];
  }
  if (g.shape === 'line') {
    const lx = rand(-g.len, g.len), ly = rand(-g.w, g.w);
    const c = Math.cos(g.ang), s = Math.sin(g.ang);
    return [z.x + lx * c - ly * s, z.y + (lx * s + ly * c) * ZONE_PERSP];
  }
  if (g.shape === 'cone') {
    const aa = rand(-g.half, g.half), rr = Math.sqrt(Math.random()) * g.len;
    return [z.x + Math.cos(g.ang + aa) * rr, z.y + Math.sin(g.ang + aa) * rr * ZONE_PERSP];
  }
  if (g.shape === 'cluster') {
    const b = pick(clusterBlobs(z));
    const aa = rand(0, TAU), rr = Math.sqrt(Math.random()) * b.r;
    const lx = b.ox + Math.cos(aa) * rr, ly = b.oy + Math.sin(aa) * rr;
    const c = Math.cos(g.ang), s = Math.sin(g.ang);
    return [z.x + lx * c - ly * s, z.y + (lx * s + ly * c) * ZONE_PERSP];
  }
  const rr = Math.sqrt(Math.random()) * g.R;
  return [z.x + Math.cos(a) * rr, z.y + Math.sin(a) * rr * ZONE_PERSP];
}
export function updateZones(dt) {
  for (const z of G.zones) {
    if (z.dead) continue;
    // Normalisasi bentuk AoE (sekali per zona): shape, arah, seed organik.
    if (!z.telegraph && z.shape === undefined) {
      z.shape = defaultZoneShape(z);
      z.ang = z.ang !== undefined ? z.ang : (Math.abs(z.vx || 0) + Math.abs(z.vy || 0) > 1
        ? Math.atan2(z.vy, z.vx)
        : (G.player ? Math.atan2(z.y - G.player.y, z.x - G.player.x) : 0));
      z.seed = (Math.abs(Math.sin(z.x * 12.9898 + z.y * 78.233)) % 1) * TAU;
    }
    z.life -= dt;
    if (z.vx || z.vy) {
      z.x = clamp(z.x + z.vx * dt, ARENA.x + 20, ARENA.x + ARENA.w - 20);
      z.y = clamp(z.y + z.vy * dt, ARENA.y + 20, ARENA.y + ARENA.h - 20);
    }
    // Zona beku Glacial Archon: pemain yang berdiri di tambalan es melambat.
    if (z.chill && G.player) {
      if (zoneContains(z, G.player.x, G.player.y, G.player.r * 0.35)) {
        G.player.chillT = Math.max(G.player.chillT || 0, 0.14);
        G.player.chillMul = z.chillMul || 0.5;
      }
    }
    if (z.tickT !== undefined) {
      z.tickT -= dt;
      if (z.tickT <= 0) {
        z.tickT += z.tick || 0.4;
        if (!z.noDamage) {
          for (const e of G.enemies) {
            if (e.dead || e.spawnT > 0) continue;
            if (zoneContains(z, e.x, e.y, e.r)) {
              damageEnemy(e, z.dps * z.tick, { dot: true, kind: z.kind, slow: z.slow, slowDur: 0.9, burn: z.burn, wet: z.wet });
              // Percikan kontak sesuai elemen tepat di posisi musuh.
              burstParticles(e.x, e.y - e.r * 0.4, z.kind === 'mud' ? 'earth' : z.kind, 3, 60);
              if (z.pull > 0) {
                const a = angleTo(e.x, e.y, z.x, z.y);
                e.x += Math.cos(a) * z.pull * z.tick;
                e.y += Math.sin(a) * z.pull * z.tick;
              }
            }
          }
        }
        // Zona bahaya bagi pemain (mis. jejak lava Magma Wyrm Lord).
        if (z.hurtPlayer && G.player && zoneContains(z, G.player.x, G.player.y, G.player.r * 0.3)) {
          hitPlayer(z.pDmg || Math.max(2, Math.round((z.dps || 10) * (z.tick || 0.4))));
        }
      }
    }
    if (z.freezeEvery > 0) {
      z.freezeT -= dt;
      if (z.freezeT <= 0) {
        z.freezeT = z.freezeEvery;
        for (const e of G.enemies) if (!e.dead && e.spawnT <= 0 && zoneContains(z, e.x, e.y, e.r)) applyStatus(e, { freeze: z.freezeDur });
      }
    }
    // Animasi sprite angin untuk vortex: startup -> ledakan pusaran -> tarikan berkala.
    if (z.kind === 'wind' || (z.pull > 0 && z.kind === 'sand')) {
      if (z.airT === undefined) {
        z.airT = 0; z.airPullT = 0.4;
        if (z.kind === 'wind') {
          G.effects.push({ draw: 'airPreparing', x: z.x, y: z.y - 10, scale: 1.2, life: 0.4, maxLife: 0.4 });
          G.effects.push({ draw: 'airStartup', x: z.x, y: z.y, scale: 1.8, life: 0.4, maxLife: 0.4 });
          G.effects.push({ draw: 'airExplosion', x: z.x, y: z.y, scale: 1.9, life: 0.42, maxLife: 0.42 });
        }
      } else {
        z.airT += dt;
        z.airPullT -= dt;
        if (z.pull > 0 && z.airPullT <= 0) {
          z.airPullT = 0.9;
          G.effects.push({ draw: 'airPullIn', x: z.x, y: z.y, scale: 1.3, life: 0.4, maxLife: 0.4 });
        }
      }
    }
    if (Math.random() < dt * (z.kind === 'wind' || z.kind === 'sand' ? 30 : 18)) {
      const [zx, zy] = zonePoint(z);
      if (z.kind === 'wind' || z.kind === 'sand') {
        // Pusaran melingkar: arah tangensial terhadap pusat zona (vortex, bukan cone).
        const pa = Math.atan2((zy - z.y) / ZONE_PERSP, zx - z.x);
        addStreak(zx, zy, pa + Math.PI / 2, rand(90, 180),
          rand(0.25, 0.45), pick(PARTICLE_COLORS[z.kind]), rand(1.4, 2.2), rand(14, 26), 0.7, true);
      } else {
        addParticle(zx, zy, rand(-15, 15), rand(-40, -8),
          rand(0.3, 0.7), pick(PARTICLE_COLORS[z.kind] || PARTICLE_COLORS.steam), randi(1, 3), 0, true);
      }
    }
    // DYING 0,6 dtk terakhir: zona mengecil/berkedip dan menyisakan asap.
    if (z.life < 0.6 && z.life > 0 && Math.random() < dt * 40) {
      const [zx2, zy2] = zonePoint(z);
      addParticle(zx2, zy2, rand(-10, 10), rand(-45, -12),
        rand(0.3, 0.7), pick(z.explodeAtEnd ? PARTICLE_COLORS.lava : PARTICLE_COLORS.steam), randi(1, 3), -6, true);
    }
    if (z.life <= 0) {
      z.dead = true;
      // Noda lembap tipis setelah awan uap kecil hilang (decal dibatasi maks 80).
      if (z.kind === 'steam' && z.r <= 80) addDecal('puddle', z.x, z.y, Math.min(60, z.r * 0.6), 4);
      // Zona ancang-ancang (akar batu Ironwood / pilar es Archon): meledak di akhir telegraph.
      if (z.telegraph && z.blast) {
        hazardBlast(z.x, z.y, z.r + 6, z.blast.dmg || 14, z.blast.kind || z.kind || 'earth');
        continue;
      }
      // Aftermath decal (bekas lantai) agar area terasa "terpakai".
      const dk = z.kind === 'lava' || z.kind === 'fire' ? 'scorch' : z.kind === 'ice' ? 'frost'
        : (z.kind === 'water' || z.kind === 'steam') ? 'puddle' : (z.kind === 'earth' || z.kind === 'mud' || z.kind === 'sand') ? 'cracks' : 'dust';
      addDecal(dk, z.x, z.y, Math.min(80, Math.max(18, z.r * 0.75)), z.kind === 'ice' ? 12 : 14);
      if (z.kind === 'ice') shockRing(z.x, z.y, z.r * 0.8, '#d6fbff');
      if (z.explodeAtEnd) explode(z.x, z.y, z.explodeAtEnd.r, z.explodeAtEnd.dmg, 'fire', { kb: 160, overcharge: true });
    }
  }
}
export function updateWalls(dt) {
  let newIdx = 0;
  for (const w of G.spellWalls) {
    if (!w.earthFx) {
      w.earthFx = true;
      // Stagger 0,04 dtk antar pilar agar muncul berurutan seperti ombak batu.
      w.fxDelay = newIdx * 0.04;
      newIdx++;
      // Hitbox presisi mengikuti badan pilar (bukan kotak transparan 30x30).
      const cx0 = w.x + w.w / 2, baseY = w.y + w.h;
      w.w = 24; w.h = 18;
      w.x = cx0 - w.w / 2; w.y = baseY - w.h;
      G.shake = Math.max(G.shake, 2.5);
      burstParticles(cx0, baseY, 'earth', 10, 90);
      for (let i = 0; i < 6; i++) {
        addParticle(cx0 + rand(-14, 14), baseY + rand(-4, 4), rand(-40, 40), rand(-30, -6),
          rand(0.25, 0.5), pick(['#b8a68a', '#d8cfae', '#8b6a2a']), randi(2, 4), 40, false);
      }
    }
    w.life -= dt;
    if (w.life <= 0) { w.dead = true; burstParticles(w.x + w.w / 2, w.y + w.h, 'earth', 8, 120); }
  }
}
export function updateSummons(dt) {
  for (const s of G.summons) {
    if (s.dead) continue;
    s.life -= dt;
    s.anim += dt;
    if (s.life <= 0) { s.dead = true; burstParticles(s.x, s.y, 'lava', 12, 140); continue; }
    let target = null, bd = 1e9;
    for (const e of G.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      const d = dist(s.x, s.y, e.x, e.y);
      if (d < bd) { bd = d; target = e; }
    }
    if (target) {
      if (bd > s.r + target.r + 6) {
        const a = angleTo(s.x, s.y, target.x, target.y);
        s.x += Math.cos(a) * 90 * dt;
        s.y += Math.sin(a) * 90 * dt;
      }
      s.atkCd -= dt;
      if (s.atkCd <= 0 && bd < 70) { s.atkCd = 0.9; explode(s.x, s.y, 46, 14, 'lava', { kb: 80, burn: 2 }); }
    }
    if (Math.random() < dt * 10) addParticle(s.x + rand(-10, 10), s.y + rand(-16, 6), rand(-20, 20), rand(-60, -20), rand(0.3, 0.6), pick(PARTICLE_COLORS.lava), randi(2, 4), 0, true);
    s.x = clamp(s.x, ARENA.x + 20, ARENA.x + ARENA.w - 20);
    s.y = clamp(s.y, ARENA.y + 20, ARENA.y + ARENA.h - 20);
  }
}
export function updateEffects(dt) {
  const n = G.effects.length;
  for (let i = 0; i < n; i++) {
    const ef = G.effects[i];
    if (ef.dead) continue;
    // Gelombang kejut boss mengembang: bahaya cincin yang menyapu pemain sekali.
    if (ef.draw === 'bossShock') {
      const prevR = ef.r;
      ef.r = Math.min(ef.maxR || 250, ef.r + (ef.speed || 260) * dt);
      ef.life -= dt;
      if (G.player && !ef.hit) {
        const d = dist(ef.x, ef.y, G.player.x, G.player.y);
        if (d + G.player.r * 0.5 >= prevR - 8 && d - G.player.r * 0.5 <= ef.r + 6) {
          ef.hit = true;
          hitPlayer(ef.dmg || 16);
        }
      }
      if (ef.life <= 0 || ef.r >= (ef.maxR || 250)) ef.dead = true;
      continue;
    }
    ef.life -= dt;
    if (ef.everyFrame) ef.fn(ef, dt);
    else {
      ef.tick -= dt;
      if (ef.tick <= 0) { ef.tick += ef.interval; ef.fn(ef); }
    }
    if (ef.life <= 0) ef.dead = true;
  }
}
export function gainXP(v) {
  G.player.xp += v * G.player.xpMul;
  while (G.player.xp >= G.player.xpNext) {
    G.player.xp -= G.player.xpNext;
    G.player.level++;
    G.player.xpNext = Math.round(G.player.xpNext * 1.32 + 3);
    G.pendingLevels++;
  }
  if (G.pendingLevels > 0 && G.state === 'playing') openLevelUp();
}
export function updateCrystals(dt) {
  for (const c of G.crystals) {
    if (c.dead) continue;
    c.t += dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    const damp = Math.pow(0.05, dt);
    c.vx *= damp; c.vy *= damp;
    const d = dist(c.x, c.y, G.player.x, G.player.y);
    // setelah sejenak, kristal selalu tertarik ke pemain agar XP tidak hilang di kejauhan
    if (d < G.player.pickup || c.t > 1.5) {
      const a = angleTo(c.x, c.y, G.player.x, G.player.y);
      const pull = c.t > 1.5 ? 1100 : 700;
      c.vx += Math.cos(a) * pull * dt;
      c.vy += Math.sin(a) * pull * dt;
    }
    if (d < 16) { c.dead = true; gainXP(c.value); sfxPickup(); burstParticles(c.x, c.y, 'xp', 4, 60); }
  }
}
// Kartu progresi dinamis: hanya muncul selama elemen/slot masih terkunci.
export function progressionUpgrades(p) {
  const cards = [];
  if (p.classId === 'spellblade') {
    // Spellblade tidak memakai Kuali: progresi = buka stance + upgrade pedang.
    for (const el of ['W', 'E', 'R']) {
      if (p.unlockedElements.has(el)) continue;
      const I = STANCE_INFO[el];
      cards.push({
        id: 'unlock' + el, name: 'Buka Stance ' + I.name + ' [' + el + ']',
        desc: I.sub + ' — lapisi pedang dengan elemen ini',
        color: I.color, icon: el, prog: true,
        apply: pp => { pp.unlockedElements.add(el); }
      });
    }
    cards.push({
      id: 'bladeEdge', name: 'Bilah Tajam', desc: '+15% damage tebasan & finisher',
      color: '#ffb347', icon: '/', prog: true,
      apply: pp => { pp.meleeMul = (pp.meleeMul || 1) * 1.15; }
    });
    cards.push({
      id: 'bladeFlow', name: 'Aliran Fury', desc: '-20% cooldown Dash & ganti stance',
      color: '#7ee34a', icon: '>', prog: true,
      apply: pp => { pp.dashCdMul *= 0.8; pp.stanceCdMax = Math.max(0.25, (pp.stanceCdMax || 0.6) * 0.8); }
    });
    return cards;
  }
  for (const el of ['W', 'E', 'R']) {
    if (p.unlockedElements.has(el)) continue;
    const E = ELEMENTS[el];
    cards.push({
      id: 'unlock' + el, name: 'Buka ' + E.name + ' [' + el + ']',
      desc: 'Elemen ' + E.name + ' bisa dimasukkan ke Kuali',
      color: E.color, icon: el, prog: true,
      apply: pp => { pp.unlockedElements.add(el); }
    });
  }
  if (p.maxSlots < 2) {
    cards.push({
      id: 'slot2', name: 'Kapasitas Kuali +1', desc: 'Slot 1 → 2 · membuka sihir 2-elemen',
      color: '#e0b34c', icon: '⚗', prog: true,
      apply: pp => { pp.maxSlots = Math.max(pp.maxSlots, 2); }
    });
  } else if (p.maxSlots < 3) {
    cards.push({
      id: 'slot3', name: 'Kapasitas Kuali +1', desc: 'Slot 2 → 3 · membuka Overcharge (3-elemen)',
      color: '#e0b34c', icon: '⚗', prog: true,
      apply: pp => { pp.maxSlots = Math.max(pp.maxSlots, 3); }
    });
  }
  cards.push({
    id: 'cdCast', name: 'Efisiensi Ramuan', desc: '-15% cooldown cast sihir',
    color: '#e8c46a', icon: '⏱',
    apply: pp => { pp.castCdMul *= 0.85; }
  });
  cards.push({
    id: 'cdElem', name: 'Isi Ulang Cepat', desc: '+35% kecepatan isi ulang elemen',
    color: '#66e0ff', icon: '↻',
    apply: pp => { pp.elemRechargeMul *= 1.35; }
  });
  return cards;
}
export function openLevelUp() {
  G.pendingLevels--;
  const prog = progressionUpgrades(G.player);
  // Spellblade tidak memakai Kuali: kartu khusus sihir/dash Alchemist tidak ditawarkan.
  const classPool = G.player.classId === 'spellblade'
    ? UPGRADES.filter(u => !['fire', 'water', 'earth', 'wind', 'cast', 'echo', 'frostTrail', 'gustDash'].includes(u.id))
    : UPGRADES;
  // Kartu `once` yang sudah dimiliki tidak ditawarkan lagi; bila habis, pakai semua kartu biasa.
  let pool = classPool.filter(u => !(u.once && G.player.upgrades.has(u.id))).concat(prog);
  if (pool.length < 3) pool = classPool.filter(u => !u.once);
  G.upgradeChoices = [];
  // Prioritas wave awal: satu kartu progresi dijamin tampil.
  if (G.wave <= 4 && prog.length) {
    const forced = prog[randi(0, prog.length - 1)];
    G.upgradeChoices.push(forced);
    pool = pool.filter(u => u.id !== forced.id);
  }
  while (G.upgradeChoices.length < 3 && pool.length) {
    const i = randi(0, pool.length - 1);
    const u = pool.splice(i, 1)[0];
    if (G.upgradeChoices.some(c => c.id === u.id)) continue;
    G.upgradeChoices.push(u);
  }
  G.uiCards = [];
  const cw = 220, ch = 250, gap = 26;
  const total = G.upgradeChoices.length * cw + (G.upgradeChoices.length - 1) * gap;
  const sx = (W - total) / 2, sy = 180;
  G.upgradeChoices.forEach((u, i) => G.uiCards.push({ x: sx + i * (cw + gap), y: sy, w: cw, h: ch, upgrade: u }));
  G.state = 'levelup';
  markOverlayOpened(); // grace period 500ms + bersihkan input tertahan
  duckMusic(0.4, 300);
  sfxLevel();
}
export function ambientDust(dt) {
  const bm = BIOMES[G.biome] || BIOMES.moss_dungeon;
  if (bm.ambient === 'snow') {
    // Kuil Es: salju/kristal tipis melayang turun.
    if (Math.random() < dt * 9) {
      addParticle(rand(ARENA.x, ARENA.x + ARENA.w), rand(ARENA.y, ARENA.y + ARENA.h), rand(-8, 8), rand(8, 22), rand(2.5, 5),
        pick(['#eaf7ff', '#a5d8ff', '#d6fbff']), randi(1, 2), 0, false);
    }
    return;
  }
  // Debu halus (lebih sedikit di kawah magma).
  if (Math.random() < dt * (bm.ambient === 'ember' ? 3 : 5)) {
    addParticle(rand(ARENA.x, ARENA.x + ARENA.w), rand(ARENA.y, ARENA.y + ARENA.h), rand(-8, 8), rand(-10, 4), rand(2, 4),
      pick(['#b8b2a6', '#d8cfae', '#9aa3b8']), randi(1, 2), 0, false);
  }
}
export function ambientEmbers(dt) {
  const bm = BIOMES[G.biome] || BIOMES.moss_dungeon;
  const rate = bm.ambient === 'ember' ? 14 : bm.ambient === 'snow' ? 3 : 4;
  if (Math.random() < dt * rate) {
    const t = pick(TORCHES);
    const snow = bm.ambient === 'snow';
    const ember = bm.ambient === 'ember';
    addParticle(t.x + rand(-5, 5), t.y - 4, rand(-8, 8), snow ? rand(4, 16) : rand(-34, -12), rand(0.4, 1.1),
      pick(snow ? ['#a5d8ff', '#d6fbff', '#ffffff'] : ember ? ['#ffb347', '#ff6b35', '#ffe08a'] : ['#ffb347', '#ffe08a', '#d8cfae']),
      randi(1, 2), -10, ember);
  }
}
export function updateParticles(dt) {
  const arr = G.particles;
  for (let i = arr.length - 1; i >= 0; i--) {
    const p = arr[i];
    p.life -= dt;
    if (p.life <= 0) {
      // Kembalikan ke pool (bukan dibuang ke GC).
      arr.splice(i, 1);
      if (particlePool.length < PARTICLE_CAP) particlePool.push(p);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const damp = Math.pow(p.drag || 0.2, dt);
    p.vx *= damp;
    p.vy = p.vy * damp + p.gravity * dt;
    if (p.shape === 'rock') p.rot += p.vrot * dt;
    // Ketinggian mini 2.5D: melompat lalu memantul di lantai sebelum mengecil.
    if (p.z !== undefined && p.z !== 0 || p.vz) {
      p.vz -= 620 * dt;
      p.z += p.vz * dt;
      if (p.z <= 0) {
        p.z = 0;
        p.vz = Math.abs(p.vz) > 30 ? -p.vz * 0.42 : 0;
      }
    }
  }
}
export function updateGhosts(dt) {
  for (const g of G.ghosts) g.life -= dt;
  G.ghosts = G.ghosts.filter(g => g.life > 0);
}
export function updateNumbers(dt) {
  for (const n of G.numbers) {
    n.life -= dt;
    n.y += n.vy * dt;
    n.vy *= Math.pow(0.1, dt);
  }
  G.numbers = G.numbers.filter(n => n.life > 0);
}
let _lastCoinSfx = -1;
const COIN_POP_T = 0.5;   // jeda pop fisik (~0,5 dtk) sebelum homing otomatis
const COIN_SNAP_R = 28;   // snap pickup: tidak pernah orbiting/nyangkut
function collectCoin(c, p) {
  if (c.dead) return;
  c.dead = true;
  G.gold += c.value || 0;
  // Chime dengan pitch escalation (sfxPickup menaikkan nada beruntun).
  if (G.time - _lastCoinSfx > 0.05) { _lastCoinSfx = G.time; sfxPickup(); }
  addParticle(c.x, c.y - 4, rand(-20, 20), rand(-40, -10), rand(0.2, 0.35), '#ffd166', 2, 0, true);
  floatText(p.x + rand(-8, 8), p.y - 46 + rand(-6, 6), '+' + (Math.round((c.value || 0) * 10) / 10) + ' G', '#ffd166', 9, 0.55);
}
// Tarik semua koin (dipakai saat wave clear): kecepatan tinggi dari jarak berapa pun.
export function magnetizeCoins(speed = 2400) {
  for (const c of G.coins) {
    if (c.dead) continue;
    c.homing = true;
    c.forceSpeed = Math.max(c.forceSpeed || 0, speed);
    c.life = Math.max(c.life, 3); // jangan sempat hilang sebelum sampai ke pemain
  }
}
export function updateCoins(dt) {
  const p = G.player;
  if (!p) return;
  for (const c of G.coins) {
    if (c.dead) continue;
    c.life -= dt; c.t += dt;
    c.age = (c.age || 0) + dt;
    const homing = c.homing || c.age >= COIN_POP_T;
    if (homing) {
      if (!c.homing) { c.homing = true; c.homingT = 0; }
      c.homingT = (c.homingT || 0) + dt;
      // Tarik makin cepat: selalu di atas kecepatan lari/dash Alchemist.
      const sp = c.forceSpeed || Math.min(1400, 460 + c.homingT * 1200);
      const dx = p.x - c.x, dy = p.y - c.y;
      const d0 = Math.hypot(dx, dy) || 1;
      // Snap sebelum melewati pemain: langkah besar tidak pernah membuatnya berosilasi.
      if (d0 <= sp * dt + COIN_SNAP_R) {
        c.x = p.x; c.y = p.y;
        collectCoin(c, p);
        continue;
      }
      c.vx = dx / d0 * sp;
      c.vy = dy / d0 * sp;
      c.z = Math.max(0, (c.z || 0) - 40 * dt);
    } else {
      // Pop fisik: terpental keluar lalu jatuh; belum tertarik ke pemain.
      c.vy += 320 * dt;
      const fr = Math.pow(0.12, dt);
      c.vx *= fr; c.vy *= fr;
      c.z = Math.max(0, (c.z || 0) - 26 * dt);
    }
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    if (!homing && dist(c.x, c.y, p.x, p.y) < 14) { collectCoin(c, p); continue; }
    if (c.life <= 0) c.dead = true;
  }
  G.coins = G.coins.filter(c => !c.dead);
}
export function updateShockwaves(dt) {
  for (const s of G.shockwaves) {
    s.life -= dt;
    s.r = lerp(8, s.maxR, 1 - s.life / s.maxLife);
  }
  G.shockwaves = G.shockwaves.filter(s => s.life > 0);
}

