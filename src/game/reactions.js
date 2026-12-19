// Elemental Alchemy - reactions.js
// Reaksi lingkungan (Interactive Ground) & objek arena interaktif.
// Logika dipisah dari game loop agar engine tetap bersih.
import { ARENA, ELEMENTS, PARTICLE_COLORS, TAU, clamp, dist, pick, rand, randi } from './constants.js';
import { addDecal, addRock, addStreak, applyStatus, burstParticles, explode, floatText, floorReactionFx, shockRing } from './entities.js';
import { noiseF, tone } from './audio.js';
import { G, addHitStop } from './state.js';

const PROP_TYPES = ['barrel', 'crystal', 'pillar'];
// Mode debug suite tidak mengaktifkan sistem ini agar deterministik;
// hook __arena(true) menyalakannya untuk verifikasi.
export function arenaEnabled() {
  const p = G.player;
  return !p || !p.demoProgress || G.arenaForce === true;
}

// ---------------------------------------------------------------- objek arena
export function spawnArenaProps() {
  if (!arenaEnabled()) return;
  G.props.length = 0;
  const n = randi(3, 5);
  // Pastikan tiap wave punya variasi: minimal satu tong, kristal, dan pilar bila cukup.
  const bag = ['barrel', 'crystal', 'pillar'];
  while (bag.length < n) bag.push(pick(PROP_TYPES));
  for (let bi = bag.length - 1; bi > 0; bi--) { const bj = randi(0, bi); const tmp = bag[bi]; bag[bi] = bag[bj]; bag[bj] = tmp; }
  for (let i = 0; i < n; i++) {
    let x = ARENA.x + ARENA.w / 2, y = ARENA.y + ARENA.h / 2, ok = false;
    for (let k = 0; k < 40 && !ok; k++) {
      x = rand(ARENA.x + 80, ARENA.x + ARENA.w - 80);
      y = rand(ARENA.y + 80, ARENA.y + ARENA.h - 80);
      ok = (!G.player || dist(x, y, G.player.x, G.player.y) > 110)
        && G.enemies.every(e => e.dead || dist(x, y, e.x, e.y) > 90)
        && G.props.every(o => dist(x, y, o.x, o.y) > 70);
    }
    if (!ok) continue;
    const type = bag[i];
    G.props.push({
      id: G.idCounter++, type, x, y,
      r: type === 'pillar' ? 13 : 10,
      hp: type === 'pillar' ? 70 : type === 'barrel' ? 26 : 18,
      maxHp: type === 'pillar' ? 70 : type === 'barrel' ? 26 : 18,
      el: type === 'crystal' ? pick(['Q', 'W', 'E', 'R']) : null,
      fuse: 0, dying: false, dead: false, flash: 0, bob: rand(0, TAU)
    });
  }
}
function pushOut(ent, px, py, minDist) {
  const dx = ent.x - px, dy = ent.y - py;
  const d = Math.hypot(dx, dy);
  if (d >= minDist || d === 0) return;
  const nx = dx / d, ny = dy / d;
  ent.x = px + nx * minDist;
  ent.y = py + ny * minDist;
  if (ent === G.player || ent.r !== undefined) {
    ent.x = clamp(ent.x, ARENA.x + (ent.r || 11), ARENA.x + ARENA.w - (ent.r || 11));
    ent.y = clamp(ent.y, ARENA.y + (ent.r || 11), ARENA.y + ARENA.h - (ent.r || 11));
  }
}
function damageProp(o, dmg, kind) {
  if (o.dead || o.dying) return;
  o.hp -= dmg;
  o.flash = 0.1;
  if (o.type === 'barrel' && (kind === 'fire' || kind === 'lava') && o.fuse <= 0) o.fuse = 0.2;
  if (o.hp <= 0) {
    if (o.type === 'barrel') {
      o.dying = true;
      if (o.fuse <= 0 || o.fuse > 0.12) o.fuse = 0.12;
    } else if (o.type === 'crystal') {
      shatterCrystal(o);
    } else {
      collapsePillar(o);
    }
  }
}
function explodeBarrel(o) {
  if (o.dead) return;
  o.dead = true;
  explode(o.x, o.y, 110, 35, 'fire', { kb: 260, burn: 2 });
  G.shake = Math.max(G.shake, 9);
  addDecal('scorch', o.x, o.y, 46, 14);
  addDecal('cracks', o.x + 12, o.y + 6, 26, 12);
  shockRing(o.x, o.y, 124, '#ffb347');
  burstParticles(o.x, o.y, 'fire', 26, 280);
  tone(90, 0.3, 'square', 0.18, 40);
  noiseF(0.3, 0.16, 'lowpass', 500, 0.7);
  addHitStop(0.03);
}
function shatterCrystal(o) {
  o.dead = true;
  const el = o.el;
  const kind = el === 'Q' ? 'fire' : el === 'W' ? 'water' : el === 'E' ? 'earth' : 'wind';
  explode(o.x, o.y, 64, 8, kind, {
    kb: 80, burn: el === 'Q' ? 1 : 0, wet: el === 'W' ? 2 : 0,
    slow: el === 'E' ? 0.4 : 0, stun: el === 'E' ? 0.2 : 0
  });
  burstParticles(o.x, o.y, kind, 18, 220);
  shockRing(o.x, o.y, 70, ELEMENTS[el].color);
  const p = G.player;
  if (p) {
    if (p.unlockedElements.has(el)) {
      p.elemCharges[el] = Math.min(3, (p.elemCharges[el] || 0) + 1);
      floatText(o.x, o.y - 26, '+1 ' + ELEMENTS[el].name.toUpperCase(), ELEMENTS[el].light, 12);
    } else {
      floatText(o.x, o.y - 26, ELEMENTS[el].name.toUpperCase() + ' TERKUNCI', 'rgba(160,170,195,0.85)', 10);
    }
  }
  tone(900, 0.16, 'triangle', 0.1, 1400);
  noiseF(0.12, 0.07, 'highpass', 3200, 0.9);
}
function collapsePillar(o) {
  o.dead = true;
  burstParticles(o.x, o.y - 10, 'earth', 20, 220);
  for (let i = 0; i < 8; i++) {
    addRock(o.x + rand(-6, 6), o.y - rand(0, 20), rand(-90, 90), rand(-120, -20), rand(0.3, 0.6), pick(PARTICLE_COLORS.earth), randi(2, 5), 420);
  }
  addDecal('cracks', o.x, o.y, 30, 12);
  shockRing(o.x, o.y, 44, '#c9b28a');
  tone(120, 0.2, 'square', 0.12, 60);
  noiseF(0.2, 0.12, 'lowpass', 400, 0.8);
}

// ---------------------------------------------------------------- reaksi permukaan
const REACT_CD = 0.8;
function classify(zoneKind, prKind) {
  const prFire = prKind === 'fire' || prKind === 'lava';
  const prWater = prKind === 'water';
  const prIce = prKind === 'ice';
  const prWind = prKind === 'wind';
  const zFire = zoneKind === 'lava' || zoneKind === 'fire';
  const zWater = zoneKind === 'ice' || zoneKind === 'steam';
  const zDirt = zoneKind === 'mud' || zoneKind === 'sand';
  if (prFire && zWater) return 'steam';
  if ((prWater || prIce) && zFire) return 'steam';
  if (prFire && zDirt) return 'combust';
  if (prWind && zFire) return 'flare';
  if (prIce && (zWater || zoneKind === 'mud')) return 'freeze';
  return null;
}
const reactionLog = [];
export function reactionStats() {
  const counts = {};
  for (const k of reactionLog) counts[k] = (counts[k] || 0) + 1;
  return { counts, last: reactionLog.slice(-6) };
}
function triggerReaction(kind, x, y, zone) {
  reactionLog.push(kind);
  if (reactionLog.length > 50) reactionLog.shift();
  floorReactionFx(kind, x, y);
  if (kind === 'steam') {
    explode(x, y, 70, 12, 'steam', { slow: 0.35, kb: 60 });
    for (let i = 0; i < 18; i++) {
      addStreak(x, y, rand(0, TAU), rand(60, 180), rand(0.25, 0.5), pick(PARTICLE_COLORS.steam), rand(1.5, 3), rand(10, 22), 0.6, true);
    }
    floatText(x, y - 30, 'STEAM!', '#e6f4ff', 12);
    tone(1200, 0.18, 'triangle', 0.05, 300);
    noiseF(0.25, 0.1, 'highpass', 1800, 0.8);
  } else if (kind === 'combust') {
    explode(x, y, 80, 16, 'fire', { burn: 1.5, kb: 120 });
    // Kubah ledakan besar di lantai untuk reaksi COMBUST!.
    G.effects.push({ draw: 'explosion2', x, y, scale: 1.9, life: 0.5, maxLife: 0.5 });
    addDecal('scorch', x, y, 34, 12);
    floatText(x, y - 30, 'COMBUST!', '#ffb347', 12);
    tone(180, 0.2, 'sawtooth', 0.12, 70);
    noiseF(0.2, 0.1, 'bandpass', 700, 1);
  } else if (kind === 'flare') {
    if (zone) zone.flareT = 0.5;
    const ang = G.player ? Math.atan2(y - G.player.y, x - G.player.x) : rand(0, TAU);
    for (let i = 0; i < 14; i++) {
      addStreak(x, y, ang + rand(-0.5, 0.5), rand(160, 320), rand(0.25, 0.5), pick(PARTICLE_COLORS.fire), rand(1.5, 3), rand(12, 26), 0.5, true);
    }
    burstParticles(x, y, 'fire', 12, 220);
    floatText(x, y - 30, 'FLARE!', '#ffd166', 12);
    tone(300, 0.25, 'sawtooth', 0.1, 900);
    noiseF(0.2, 0.08, 'highpass', 2000, 0.7);
  } else if (kind === 'freeze') {
    for (const e of G.enemies) {
      if (!e.dead && e.spawnT <= 0 && dist(x, y, e.x, e.y) < 80 + e.r) applyStatus(e, { freeze: 1.2 });
    }
    addDecal('frost', x, y, 40, 10);
    G.effects.push({ draw: 'frost', life: 0.7, maxLife: 0.7, x, y });
    shockRing(x, y, 80, '#a5d8ff');
    floatText(x, y - 30, 'FREEZE!', '#a5d8ff', 12);
    tone(1800, 0.15, 'triangle', 0.08, 900);
    noiseF(0.15, 0.06, 'highpass', 3000, 0.9);
  }
  addHitStop(0.025);
}
// Dipanggil dari tebasan melee Spellblade (spells.js).
export function checkMeleeReaction(x, y, prKind) {
  if (!arenaEnabled()) return;
  for (const z of G.zones) {
    if (z.dead || (z.reactCd || 0) > 0) continue;
    if (dist(x, y, z.x, z.y) > z.r * 0.85) continue;
    const r = classify(z.kind, prKind);
    if (!r) continue;
    z.reactCd = REACT_CD;
    triggerReaction(r, x, y, z);
    return;
  }
}
function checkReactions() {
  for (const pr of G.projectiles) {
    if (pr.dead) continue;
    for (const z of G.zones) {
      if (z.dead || (z.reactCd || 0) > 0) continue;
      if (dist(pr.x, pr.y, z.x, z.y) > z.r * 0.85) continue;
      const r = classify(z.kind, pr.kind);
      if (!r) continue;
      z.reactCd = REACT_CD;
      triggerReaction(r, pr.x, pr.y, z);
      break;
    }
    if (pr.kind === 'ice') {
      for (const d of G.decals) {
        if (d.kind !== 'puddle' || (d.reactCd || 0) > 0) continue;
        if (dist(pr.x, pr.y, d.x, d.y) > d.r) continue;
        d.reactCd = REACT_CD;
        triggerReaction('freeze', d.x, d.y, null);
        break;
      }
    }
  }
}

// ---------------------------------------------------------------- update utama
export function updateProps(dt) {
  // Timer reaksi & flare tetap berjalan agar visual konsisten.
  for (const z of G.zones) {
    if (z.reactCd) z.reactCd = Math.max(0, z.reactCd - dt);
    if (z.flareT) z.flareT = Math.max(0, z.flareT - dt);
  }
  for (const d of G.decals) if (d.reactCd) d.reactCd = Math.max(0, d.reactCd - dt);
  if (!arenaEnabled()) return;

  for (const o of G.props) {
    if (o.dead) continue;
    o.flash = Math.max(0, o.flash - dt);
    o.bob = (o.bob || 0) + dt * 3;
    if (o.fuse > 0) {
      o.fuse -= dt;
      if (o.fuse <= 0) explodeBarrel(o);
      continue;
    }
    // Api/lava di lantai ikut menyalakan tong.
    if (o.type === 'barrel') {
      for (const z of G.zones) {
        if ((z.kind === 'lava' || z.kind === 'fire') && dist(o.x, o.y, z.x, z.y) < z.r) { o.fuse = 0.2; break; }
      }
    }
    // Pilar = penghalang fisik: dorong pemain & musuh keluar.
    if (o.type === 'pillar') {
      if (G.player) pushOut(G.player, o.x, o.y, o.r + G.player.r);
      for (const e of G.enemies) if (!e.dead && e.spawnT <= 0) pushOut(e, o.x, o.y, o.r + e.r);
    }
  }
  // Proyektil vs objek.
  for (const pr of G.projectiles) {
    if (pr.dead) continue;
    for (const o of G.props) {
      if (o.dead || o.dying) continue;
      if (dist(pr.x, pr.y, o.x, o.y) > pr.r + o.r) continue;
      if (o.type === 'pillar') {
        if (pr.owner === 'enemy') {
          pr.dead = true;
          damageProp(o, 4, pr.kind);
          burstParticles(pr.x, pr.y, 'earth', 4, 60);
        } else {
          damageProp(o, pr.damage * 0.6, pr.kind);
          pr.dead = true;
        }
      } else {
        damageProp(o, pr.damage, pr.kind);
        if (pr.pierce > 0) pr.pierce--;
        else pr.dead = true;
      }
      break;
    }
  }
  G.props = G.props.filter(o => !o.dead);
  checkReactions();
}
