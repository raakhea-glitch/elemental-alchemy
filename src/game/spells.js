// Elemental Alchemy 16-bit - spells.js
// 34 resep sihir kanonik dan resolusi cast.
// Dipecah dari index.backup.html (migrasi Vite); perilaku tidak diubah.
import { sfxCast, sfxDeny, sfxDiscover, tone } from './audio.js';
import { ARENA, ELEMENTS, ELEM_ORDER, PARTICLE_COLORS, STAFF_TIP, TAU, angleTo, clamp, dist, pick, rand, randi } from './constants.js';
import { addEffect, addParticle, addRock, addStreak, burstParticles, comboImpactFx, damageEnemy, explode, floatText, normAngle, shockRing, spawnProjectile } from './entities.js';
import { G, addHitStop, mouse, HITSTOP_MAX } from './state.js';
import { hasRelic } from './relics.js';

export function canonicalKey(els) {
  return els.slice().sort((a, b) => ELEM_ORDER.indexOf(a) - ELEM_ORDER.indexOf(b)).join('');
}
export function countElements(key) {
  const c = { Q: 0, W: 0, E: 0, R: 0 };
  for (const ch of key) c[ch]++;
  return c;
}
export function elemMix(key) {
  const c = countElements(key);
  let r = 0, g = 0, b = 0, n = 0;
  for (const el of ELEM_ORDER) {
    if (!c[el]) continue;
    r += ELEMENTS[el].rgb[0] * c[el];
    g += ELEMENTS[el].rgb[1] * c[el];
    b += ELEMENTS[el].rgb[2] * c[el];
    n += c[el];
  }
  return `rgb(${Math.round(r / n)},${Math.round(g / n)},${Math.round(b / n)})`;
}
export const ALL_KEYS = [];
for (let n = 1; n <= 3; n++) {
  const rec = (start, arr) => {
    if (arr.length === n) { ALL_KEYS.push(arr.join('')); return; }
    for (let i = start; i < 4; i++) rec(i, arr.concat(ELEM_ORDER[i]));
  };
  rec(0, []);
}
export const SPELLS = {};
export function defSpell(key, name, desc, parts) {
  SPELLS[key] = { key, name, desc, parts, color: elemMix(key) };
}
defSpell('Q', 'Fire Bolt', 'Bola api cepat yang membakar musuh.', [
  { t: 'bolt', kind: 'fire', dmg: 12, speed: 430, r: 5, life: 1.3, kb: 50, burn: 2.5 }
]);
defSpell('W', 'Water Jet', 'Semburan air pendek yang mendorong musuh.', [
  { t: 'bolt', kind: 'water', dmg: 6, speed: 520, r: 5, life: 0.85, kb: 110, wet: 3, n: 3, spread: 0.16 }
]);
defSpell('E', 'Rock Throw', 'Batu berat, lambat, tapi menyakitkan.', [
  { t: 'bolt', kind: 'earth', dmg: 20, speed: 320, r: 8, life: 1.6, kb: 130, stun: 0.25 }
]);
defSpell('R', 'Wind Slash', 'Sabetan angin cepat yang menembus beberapa musuh.', [
  { t: 'bolt', kind: 'wind', dmg: 7, speed: 620, r: 7, life: 0.9, pierce: 3, kb: 70 }
]);
defSpell('QQ', 'Big Fireball', 'Bola api raksasa yang meledak besar.', [
  { t: 'bolt', kind: 'fire', dmg: 18, speed: 330, r: 10, life: 1.8, burn: 3, aoe: 70, aoeDmg: 12, aoeBurn: 2 }
]);
defSpell('QW', 'Steam Cloud', 'Awan uap panas yang melukiskan area dan memperlambat.', [
  { t: 'burst', kind: 'steam', r: 40, dmg: 6, kb: 40 },
  { t: 'zone', kind: 'steam', r: 75, dur: 6, dps: 7, slow: 0.25, tick: 0.45 }
]);
defSpell('QE', 'Lava Pool', 'Genangan lava di lantai yang membakar terus-menerus.', [
  { t: 'zone', kind: 'lava', r: 62, dur: 8, dps: 8, tick: 0.5, burn: 1.5 }
]);
defSpell('QR', 'Flamethrower', 'Semburan api jarak dekat berbentuk kerucut.', [
  { t: 'cone', kind: 'fire', len: 150, half: 0.5, dur: 0.7, dps: 55, burn: 2 }
]);
defSpell('WW', 'Tidal Wave', 'Gelombang air besar yang menyapu dan mendorong musuh.', [
  { t: 'wave', kind: 'water', r: 210, dmg: 12, kb: 280, wet: 4, slow: 0.15 }
]);
defSpell('WE', 'Mud Trap', 'Lumpur pekat: area lambat berat.', [
  { t: 'zone', kind: 'mud', r: 82, dur: 7, dps: 3, slow: 0.55, tick: 0.6 }
]);
defSpell('WR', 'Ice Shard', 'Pecahan es yang membekukan musuh.', [
  { t: 'bolt', kind: 'ice', dmg: 14, speed: 480, r: 6, life: 1.3, freeze: 1.6, slow: 2, kb: 40 }
]);
defSpell('EE', 'Stone Wall', 'Dinding batu sementara yang menghalangi musuh.', [
  { t: 'wall' }
]);
defSpell('ER', 'Sandstorm', 'Pusaran pasir yang menggesek dan memperlambat.', [
  { t: 'zone', kind: 'sand', r: 88, dur: 5, dps: 5, slow: 0.35, tick: 0.4 }
]);
defSpell('RR', 'Wind Dash', 'Melesat ke arah kursor, menabrak musuh di jalan.', [
  { t: 'dash', dist: 230, dmg: 10, kb: 140 }
]);
defSpell('QQQ', 'Inferno Nova', 'Ledakan api besar dari tubuhmu, diikuti cincin bara.', [
  { t: 'burst', at: 'self', kind: 'fire', r: 170, dmg: 26, kb: 200, burn: 3 },
  { t: 'ring', kind: 'fire', n: 10, dmg: 10, speed: 380, r: 6, life: 0.8, burn: 2 }
]);
defSpell('QQW', 'Steam Burst', 'Ledakan uap mendidih yang menyisakan kabut.', [
  { t: 'burst', kind: 'steam', r: 95, dmg: 20, kb: 160 },
  { t: 'zone', kind: 'steam', r: 85, dur: 6, dps: 8, slow: 0.3, tick: 0.45 }
]);
defSpell('QQE', 'Volcano Eruption', 'Gunung api mini meletus di titik bidik.', [
  { t: 'rain', kind: 'fire', area: 110, count: 6, duration: 1.8, dmg: 16, r: 45, burn: 2, burstKind: 'lava' },
  { t: 'zone', kind: 'lava', r: 70, dur: 5, dps: 6, tick: 0.5 }
]);
defSpell('QQR', 'Firestorm', 'Pusaran api yang bergerak dan menyedot musuh.', [
  { t: 'vortex', kind: 'fire', r: 62, dur: 4, dps: 12, pull: 40, speed: 55, burn: 2, tick: 0.4 }
]);
defSpell('QWW', 'Scalding Mist', 'Kabut super panas berukuran besar.', [
  { t: 'zone', kind: 'steam', r: 120, dur: 7, dps: 9, slow: 0.3, tick: 0.45 }
]);
defSpell('QWE', 'Boiling Geyser', 'Mata air panas yang menyembur tiga kali.', [
  { t: 'geyser', count: 3, area: 60, dmg: 18, kb: 220, burn: 1.5, wet: 3 }
]);
defSpell('QWR', 'Scalding Typhoon', 'Topan mendidih yang menarik dan membakar musuh.', [
  { t: 'vortex', kind: 'steam', r: 95, dur: 5, dps: 9, pull: 70, speed: 40, burn: 1.5, wet: 2, tick: 0.4 }
]);
defSpell('QEE', 'Magma Golem Summon', 'Memanggil golem magma yang menabrak musuh untukmu.', [
  { t: 'summon', type: 'magmaGolem', dur: 10 }
]);
defSpell('QER', 'Meteor Shower', 'Hujan meteor di area luas.', [
  { t: 'rain', kind: 'fire', area: 140, count: 9, duration: 2.6, dmg: 20, r: 42, burn: 3, meteor: true }
]);
defSpell('QRR', 'Ember Vortex', 'Pusaran bara yang meledak saat habis.', [
  { t: 'vortex', kind: 'fire', r: 70, dur: 3.2, dps: 14, pull: 90, tick: 0.35, burn: 2, explodeAtEnd: { r: 110, dmg: 25 } }
]);
defSpell('WWW', 'Tsunami', 'Dinding air raksasa melintasi arena.', [
  { t: 'tsunami', kind: 'water', dmg: 28, kb: 450, wet: 5 }
]);
defSpell('WWE', 'Frozen Bog', 'Rawa beku yang menjebak dan membekukan berkala.', [
  { t: 'zone', kind: 'ice', r: 110, dur: 8, dps: 4, slow: 0.6, freezeEvery: 1.6, freezeDur: 0.7, tick: 0.5 }
]);
defSpell('WWR', 'Frost Nova', 'Ledakan es dari tubuhmu membekukan sekitar.', [
  { t: 'burst', at: 'self', kind: 'ice', r: 160, dmg: 16, freeze: 1.4, slow: 3, kb: 80 },
  { t: 'zone', kind: 'ice', r: 100, dur: 4, dps: 2, slow: 0.5, tick: 0.6 }
]);
defSpell('WEE', 'Quicksand', 'Pasir hisap yang menahan dan menarik musuh.', [
  { t: 'zone', kind: 'mud', r: 95, dur: 8, dps: 4, slow: 0.7, pull: 35, tick: 0.5 }
]);
defSpell('WER', 'Blizzard', 'Badai salju bergerak yang membekukan berkala.', [
  { t: 'vortex', kind: 'ice', r: 125, dur: 6, dps: 6, pull: 25, speed: 35, slow: 0.5, freezeEvery: 1.4, freezeDur: 0.5, tick: 0.4 }
]);
defSpell('WRR', 'Hailstorm', 'Hujan es di area luas.', [
  { t: 'rain', kind: 'ice', area: 130, count: 14, duration: 2.5, dmg: 7, r: 28, slow: 2 }
]);
defSpell('EEE', 'Earthquake', 'Guncangan dahsyat yang menghentakkan arena.', [
  { t: 'burst', at: 'self', kind: 'earth', r: 220, dmg: 28, kb: 280, stun: 1 },
  { t: 'ring', kind: 'earth', n: 12, dmg: 12, speed: 300, r: 7, life: 0.7, stun: 0.3 }
]);
defSpell('EER', 'Dust Devil', 'Angin puyuh debu yang berputar dan menyeret.', [
  { t: 'vortex', kind: 'sand', r: 75, dur: 5, dps: 7, pull: 50, speed: 50, tick: 0.4, slow: 0.35 }
]);
defSpell('ERR', 'Gale Quake', 'Hentakan badai: gelombang angin dan batu.', [
  { t: 'burst', at: 'self', kind: 'wind', r: 180, dmg: 18, kb: 300 },
  { t: 'ring', kind: 'wind', n: 10, dmg: 8, speed: 500, r: 6, life: 0.6, pierce: 2, kb: 60 }
]);
defSpell('RRR', 'Hurricane', 'Topan raksasa yang menyedot semua musuh.', [
  { t: 'vortex', kind: 'wind', r: 150, dur: 6, dps: 11, pull: 150, tick: 0.35 }
]);
for (const k of ALL_KEYS) {
  if (!SPELLS[k]) console.warn('Resep belum didefinisikan:', k);
}
export function spellPower(els) {
  const c = countElements(canonicalKey(els));
  let sum = 0, n = 0;
  for (const el of ELEM_ORDER) if (c[el]) { sum += G.player.elemMul[el] * c[el]; n += c[el]; }
  return n ? sum / n : 1;
}
export function isBigSpell(spell) {
  return spell.parts.some(p => (p.t === 'burst' && p.at === 'self' && p.r >= 110) || p.t === 'rain' || p.t === 'tsunami' || p.t === 'vortex');
}
export function flashScreen(colorHex, dur = 0.25, strength = 0.24) {
  G.screenFlash = { color: colorHex, t: dur, maxT: dur, strength };
}
export function castImpact(els, angle, spell) {
  if (!G.player) return;
  const tier = els.length;
  const lightCol = ELEMENTS[els[0]].light;
  const big = isBigSpell(spell);
  const hsBase = tier >= 3 ? 0.045 : tier === 2 ? 0.028 : 0.015;
  addHitStop(Math.min(HITSTOP_MAX, hsBase + (big ? 0.02 : 0)));
  G.shake = Math.max(G.shake, tier * 2.2 + (big ? 4 : 0));
  const kick = 3.2 + tier * 1.5 + (big ? 2.2 : 0);
  G.camKickX = -Math.cos(angle) * kick;
  G.camKickY = -Math.sin(angle) * kick;
  // Micro-zoom: 1.03x singkat untuk sihir 3-elemen, lebih kecil untuk 1-2 elemen.
  G.zoomPunch = Math.max(G.zoomPunch, tier >= 3 ? 0.03 : 0.010 + tier * 0.005 + (big ? 0.012 : 0));
  const tip = STAFF_TIP[G.player.facing] || STAFF_TIP.down;
  const tx = G.player.x + tip[0], ty = G.player.y + tip[1];
  // Anticipation/release flash di ujung tongkat (lebih kuat untuk 2-3 elemen).
  G.effects.push({ draw: 'star', life: 0.15, maxLife: 0.15, x: tx, y: ty, ang: angle, color: lightCol, tier });
  if (tier >= 2) {
    G.effects.push({ draw: 'star', life: 0.06, maxLife: 0.06, x: tx, y: ty, ang: angle, color: '#fffdf0', tier: tier + 1 });
    G.effects.push({ draw: 'blast', x: tx, y: ty, r: 18 + tier * 6, col: lightCol, life: 0.1, maxLife: 0.1, over: tier >= 3 ? 1 : 0 });
  }
  G.effects.push({ draw: 'burstlines', life: 0.22, maxLife: 0.22, x: G.player.x, y: G.player.y - 12, ang: angle, color: lightCol, tier });
  shockRing(G.player.x, G.player.y + 8, 24 + tier * 6 + (big ? 10 : 0), lightCol);
  if (tier >= 2) shockRing(tx, ty, 18 + tier * 5, '#fffdf0');
  // Telegraph/anticipation visual untuk ultimate 3-elemen (tanpa delay mekanik).
  if (tier >= 3) {
    G.effects.push({ draw: 'telegraph', x: G.player.x, y: G.player.y + 6, r: 70 + (big ? 40 : 10), color: lightCol, life: 0.18, maxLife: 0.18, crack: !!spell.parts.find(p=>p.kind==='earth'||p.kind==='lava'||p.kind==='mud') });
    shockRing(G.player.x, G.player.y + 8, 44 + (big ? 18 : 0), '#fffdf0');
  }
  if (big) flashScreen(lightCol, 0.3, 0.32);
  for (let i = 0; i < 6 + tier * 3; i++) {
    const a = angle + rand(-1.05, 1.05);
    addStreak(tx + Math.cos(angle) * 6 + rand(-3, 3), ty + Math.sin(angle) * 6 + rand(-3, 3), a, rand(160, 340), rand(0.12, 0.24),
      i % 3 === 0 ? '#ffffff' : lightCol, rand(1.4, 2.4), rand(8, 18), 0.5, true);
  }
}
export function spawnCastLaunch(els, angle) {
  if (!G.player) return;
  const c = countElements(canonicalKey(els));
  const tip = STAFF_TIP[G.player.facing] || STAFF_TIP.down;
  const tx = G.player.x + tip[0], ty = G.player.y + tip[1];
  const tier = els.length;
  if (c.Q) castLaunchFire(tx, ty, angle, c.Q, tier);
  if (c.W) castLaunchWater(tx, ty, angle, c.W, tier);
  if (c.E) castLaunchEarth(G.player.x, G.player.y, angle, c.E, tier);
  if (c.R) castLaunchWind(tx, ty, angle, c.R, tier);
}
export function castLaunchWind(tx, ty, ang, n, tier = 1) {
  G.effects.push({ draw: 'gust', life: 0.32, maxLife: 0.32, x: tx, y: ty, ang, n });
  for (let i = 0; i < 9 + n * 3 + tier * 2; i++) {
    const a = ang + rand(-0.36, 0.36);
    addStreak(tx + rand(-4, 4), ty + rand(-4, 4), a, rand(300, 600), rand(0.16, 0.3),
      pick(PARTICLE_COLORS.wind), rand(1.5, 2.6), rand(16, 34), 0.45, true);
  }
  for (let i = 0; i < 3 + tier; i++) {
    const a = ang + rand(-0.8, 0.8);
    addParticle(tx + rand(-6, 6), ty + rand(-6, 6), Math.cos(a) * rand(40, 140), Math.sin(a) * rand(40, 140),
      rand(0.25, 0.45), pick(['#d6ff9e', '#f0ffe0']), randi(2, 3), 0, true);
  }
}
export function castLaunchEarth(px, py, ang, n, tier = 1) {
  const k = 4 + Math.min(3, n) + (tier >= 3 ? 1 : 0);
  const segs = [];
  for (let i = 0; i < k; i++) {
    const a = ang + (i - (k - 1) / 2) * 0.34 + rand(-0.08, 0.08);
    const L = rand(26, 52) + n * 4;
    const pts = [[0, 0]];
    let cx = 0, cy = 0;
    for (let j = 1; j <= 4; j++) {
      cx += Math.cos(a + rand(-0.4, 0.4)) * (L / 4);
      cy += Math.sin(a + rand(-0.4, 0.4)) * (L / 4) * 0.8;
      pts.push([cx, cy]);
    }
    segs.push(pts);
  }
  G.effects.push({ draw: 'crack', life: 0.4, maxLife: 0.4, x: px, y: py + 10, segs });
  for (let i = 0; i < 7 + n * 3 + tier; i++) {
    const a = ang + rand(-0.85, 0.85);
    addRock(px + rand(-9, 9), py + 8 + rand(-4, 4), Math.cos(a) * rand(130, 320), Math.sin(a) * rand(110, 230) - 110,
      rand(0.34, 0.6), pick(PARTICLE_COLORS.earth), rand(3, 6), 430, false);
  }
  for (let i = 0; i < 10 + tier * 2; i++) {
    addParticle(px + rand(-12, 12), py + 10 + rand(-4, 4), rand(-70, 70) + Math.cos(ang) * 40, rand(-40, -8),
      rand(0.3, 0.58), pick(['#b8a68a', '#d8cfae', '#8b6a2a']), randi(2, 4), -18, false);
  }
  G.shake = Math.max(G.shake, 3 + Math.min(3, n) + (tier >= 3 ? 1 : 0));
  shockRing(px, py + 8, 26 + n * 7 + tier * 4, '#e6c35c');
}
export function castLaunchFire(tx, ty, ang, n, tier = 1) {
  G.effects.push({ draw: 'flare', life: 0.16, maxLife: 0.16, x: tx, y: ty, ang, n });
  for (let i = 0; i < 14 + n * 4 + tier * 3; i++) {
    const a = ang + rand(-0.42, 0.42);
    addStreak(tx + rand(-3, 3), ty + rand(-3, 3), a, rand(260, 540), rand(0.14, 0.26),
      pick(PARTICLE_COLORS.fire), rand(2, 3.4), rand(12, 24), 0.35, true);
  }
  for (let i = 0; i < 7 + n * 2; i++) {
    const a = ang + rand(-0.6, 0.6);
    addParticle(tx + rand(-3, 3), ty + rand(-3, 3), Math.cos(a) * rand(80, 230), Math.sin(a) * rand(80, 230), rand(0.2, 0.42),
      pick(PARTICLE_COLORS.fire), randi(2, 4), -46, true);
  }
  // asap tipis mengepul naik biar kontras dengan api
  for (let i = 0; i < 4 + n; i++) {
    addParticle(tx + rand(-5, 5), ty + rand(-5, 5), Math.cos(ang) * rand(20, 70) + rand(-22, 22), Math.sin(ang) * rand(20, 70) - rand(12, 34),
      rand(0.35, 0.7), pick(['#3a2118', '#5a3322', '#6b4423']), randi(3, 5), -34, false);
  }
}
export function castLaunchWater(tx, ty, ang, n, tier = 1) {
  G.effects.push({ draw: 'jet', life: 0.2, maxLife: 0.2, x: tx, y: ty, ang, n });
  for (let i = 0; i < 14 + n * 3 + tier * 2; i++) {
    const a = ang + rand(-0.28, 0.28);
    addStreak(tx + rand(-3, 3), ty + rand(-3, 3), a, rand(280, 520), rand(0.16, 0.28),
      pick(PARTICLE_COLORS.water), rand(1.5, 2.4), rand(10, 20), 0.4, true);
  }
  for (let i = 0; i < 5 + tier; i++) {
    const a = ang + rand(-0.5, 0.5);
    addParticle(tx, ty, Math.cos(a) * rand(60, 160), Math.sin(a) * rand(60, 160), rand(0.22, 0.4),
      pick(PARTICLE_COLORS.water), randi(2, 3), 40, true);
  }
  // butiran air melengkung jatuh ke bawah
  for (let i = 0; i < 6 + n * 2; i++) {
    const a = ang + rand(-0.55, 0.55);
    addParticle(tx, ty, Math.cos(a) * rand(70, 200), Math.sin(a) * rand(70, 200) - rand(40, 110), rand(0.32, 0.58),
      pick(PARTICLE_COLORS.water), randi(2, 3), 260, true);
  }
  G.effects.push({ draw: 'ripple', life: 0.36, maxLife: 0.36, x: G.player.x, y: G.player.y + 12, color: '#4dabf7', r: 26 + tier * 6 });
}
// ---------------------------------------------------------------- buku alkimia
// Statistik buku disimpan lintas-run di localStorage (kunci ea_book).
export function saveBook() {
  try { localStorage.setItem('ea_book', JSON.stringify({ uses: G.bookUses, found: Array.from(G.bookFound), celebrated: G.bookCelebrated })); } catch (e) { /* abaikan */ }
}
export function noteRecipeUse(key) {
  G.bookUses[key] = (G.bookUses[key] || 0) + 1;
  if (!G.bookFound.has(key)) {
    G.bookFound.add(key);
    if (G.bookFound.size >= ALL_KEYS.length && !G.bookCelebrated) {
      G.bookCelebrated = true;
      G.banner = { title: 'SEMUA RESEP LENGKAP!', sub: 'Koleksi alkemis 34 / 34', t: 4 };
      sfxDiscover();
    }
  }
  saveBook();
}
// 3 resep paling sering dipakai (seri dipecah menurut urutan ALL_KEYS).
export function topRecipes(n) {
  return ALL_KEYS.filter(k => (G.bookUses[k] || 0) > 0)
    .sort((a, b) => (G.bookUses[b] - G.bookUses[a]) || (ALL_KEYS.indexOf(a) - ALL_KEYS.indexOf(b)))
    .slice(0, n);
}

export function castSpell() {
  if (!G.player || G.state !== 'playing' || G.player.castCd > 0) return;
  if (G.player.queue.length === 0) { sfxDeny(); return; }
  const els = G.player.queue.slice();
  const key = canonicalKey(els);
  const spell = SPELLS[key];
  if (!spell) return;
  G.player.queue.length = 0;
  G.castSeq++;
  G.castTier = els.length;
  G.comboN = 0;
  G.comboT = 0.8;
  G.comboPop = 0;
  // Cast cooldown per tier: 1 el 0,35 dtk · 2 el 1,2 dtk · 3 el (Overcharge) 3,2 dtk.
  const tierCd = els.length >= 3 ? 3.2 : els.length === 2 ? 1.2 : 0.35;
  G.player.castCd = G.player.castCdMax = (G.player.demoProgress ? 0.34 : tierCd) * G.player.castCdMul;
  G.player.castAnim = 0.28;
  G.player.castKick = 1;
  G.player.lastCastEls = els.slice();
  G.player.lastCastColor = ELEMENTS[els[0]].light;
  const ax = clamp(mouse.x, ARENA.x, ARENA.x + ARENA.w);
  const ay = clamp(mouse.y, ARENA.y, ARENA.y + ARENA.h);
  const angle = Math.atan2(ay - G.player.y, ax - G.player.x);
  G.player.castAng = angle;
  const isNew = !G.found.has(key);
  G.found.add(key);
  G.player.spellName = spell.name;
  G.player.spellNameT = 2.3;
  G.player.spellColor = spell.color;
  // Training Arena: catat cast terakhir untuk panel statistik.
  if (G.training) G.trainingLastCast = { name: spell.name, els: els.slice(), key };
  G.stats.casts++;
  // Alchemist: Kuali & 34 resep tidak diubah. Spellblade punya jalur melee sendiri (entities.js).
  sfxCast(els);
  spawnCastLaunch(els, angle);
  castImpact(els, angle, spell);
  applySpell(spell, els, { ax, ay, angle });
  if (G.player.echo > 0 && Math.random() < G.player.echo) {
    applySpell(spell, els, { ax: ax + rand(-24, 24), ay: ay + rand(-24, 24), angle: angle + rand(-0.2, 0.2), echo: true });
    floatText(G.player.x, G.player.y - 62, 'GEMA!', '#a78bfa', 11);
  }
  // Echo Ring: 25% retrigger 0,25 dtk kemudian tanpa memakai charge.
  if (hasRelic('echo') && Math.random() < 0.25) {
    addEffect({
      life: 0.25, maxLife: 0.25, tick: 0.25, interval: 0.25,
      fn: () => {
        applySpell(spell, els, { ax: ax + rand(-18, 18), ay: ay + rand(-18, 18), angle: angle + rand(-0.16, 0.16), echo: true });
        floatText(G.player.x, G.player.y - 66, 'ECHO!', '#a78bfa', 13);
        tone(880, 0.08, 'triangle', 0.06, 1320);
      }
    });
  }
  // Fresh Brew Mug: resep berbeda dari cast sebelumnya -> buff damage & recharge.
  if (hasRelic('brew') && G.lastRecipeKey && key !== G.lastRecipeKey) {
    G.brewBuffT = 5;
    floatText(G.player.x, G.player.y - 58, 'RESEP BARU! +15', '#d2a24a', 11);
  }
  G.lastRecipeKey = key;
  if (isNew) {
    G.banner = { title: 'RESEP BARU DITEMUKAN!', sub: spell.name, t: 3.2 };
    sfxDiscover();
  }
  noteRecipeUse(key);
}
export function applySpell(spell, els, aim) {
  const mul = spellPower(els);
  // Lapisan visual hybrid untuk kombo 2 elemen & overcharge 3 elemen.
  comboImpactFx(els, aim.ax, aim.ay, aim.angle);
  for (const part of spell.parts) applyPart(part, mul, aim);
}
export function applyPart(part, mul, aim) {
  const angle = aim.angle;
  const ax = aim.ax, ay = aim.ay;
  const p = G.player;
  const ox = p.x + Math.cos(angle) * 12;
  const oy = p.y + Math.sin(angle) * 12;

  switch (part.t) {
    case 'bolt': {
      let n = part.n || 1;
      let spread = part.spread || 0.15;
      let boltR = part.r;
      // Twin Vial: proyektil 1-elemen jadi 2 (lebih kecil, spread tipis).
      if (hasRelic('twin') && (G.castTier || 1) === 1 && n === 1) { n = 2; spread = 0.06; boltR = Math.max(2, part.r * 0.8); }
      for (let i = 0; i < n; i++) {
        const off = n > 1 ? (i - (n - 1) / 2) * spread : 0;
        spawnProjectile({
          x: ox, y: oy, angle: angle + off, speed: part.speed, r: boltR, life: part.life,
          kind: part.kind, damage: part.dmg * mul, pierce: part.pierce, kb: part.kb,
          burn: part.burn, wet: part.wet, slow: part.slow, freeze: part.freeze, stun: part.stun,
          aoe: part.aoe, aoeDmg: (part.aoeDmg || 0) * mul, aoeBurn: part.aoeBurn
        });
      }
      break;
    }
    case 'burst': {
      const bx = part.at === 'self' ? p.x : ax;
      const by = part.at === 'self' ? p.y : ay;
      explode(bx, by, part.r, part.dmg * mul, part.kind, {
        kb: part.kb, burn: part.burn, wet: part.wet, slow: part.slow, freeze: part.freeze, stun: part.stun
      });
      break;
    }
    case 'zone': {
      G.zones.push({
        x: ax, y: ay, r: part.r, life: part.dur, maxLife: part.dur, kind: part.kind,
        dps: part.dps * mul, tick: part.tick || 0.5, tickT: 0,
        slow: part.slow || 0, pull: part.pull || 0, burn: part.burn || 0, wet: part.wet || 0,
        freezeEvery: part.freezeEvery || 0, freezeT: 0, freezeDur: part.freezeDur || 0,
        vx: 0, vy: 0, explodeAtEnd: part.explodeAtEnd
      });
      break;
    }
    case 'cone': {
      const ang = angle, len = part.len, half = part.half;
      addEffect({
        life: part.dur, maxLife: part.dur, tick: 0, interval: 0.07,
        fn: () => {
          for (const e of G.enemies) {
            if (e.dead) continue;
            const d = dist(p.x, p.y, e.x, e.y);
            if (d < len + e.r) {
              const da = Math.abs(normAngle(angleTo(p.x, p.y, e.x, e.y) - ang));
              if (da < half) damageEnemy(e, part.dps * 0.07 * mul, { dot: true, burn: part.burn, kind: part.kind, color: '#ffb347' });
            }
          }
          for (let i = 0; i < 5; i++) {
            const a = ang + rand(-half, half), d = rand(20, len);
            // Gale/Fire Wind: pita api-putih ganda (streak melengkung cepat) + bara.
            const col = i % 3 === 0 ? '#fffdf0' : pick(PARTICLE_COLORS.fire);
            addStreak(p.x + Math.cos(a) * d * 0.4, p.y + Math.sin(a) * d * 0.4, a + rand(-0.2,0.2), rand(260, 520), rand(0.12, 0.22),
              col, rand(1.6, 2.6), rand(14, 28), 0.35, true);
            addParticle(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d,
              Math.cos(a) * rand(120, 320), Math.sin(a) * rand(120, 320) - 40,
              rand(0.2, 0.45), pick(PARTICLE_COLORS.fire), i % 2 ? 4 : 2, -30, true);
          }
        }
      });
      break;
    }
    case 'wave': {
      explode(p.x, p.y, part.r, part.dmg * mul, part.kind, { kb: part.kb, wet: part.wet, slow: part.slow });
      shockRing(p.x, p.y, part.r, '#4dabf7');
      for (let i = 0; i < 24; i++) {
        const a = rand(0, TAU);
        addParticle(p.x, p.y, Math.cos(a) * rand(150, 400), Math.sin(a) * rand(150, 400),
          rand(0.3, 0.7), pick(PARTICLE_COLORS.water), randi(2, 5), 20, true);
      }
      G.shake = Math.max(G.shake, 7);
      break;
    }
    case 'wall': {
      const perp = angle + Math.PI / 2;
      for (let i = -1; i <= 1; i++) {
        const cx = ax + Math.cos(perp) * i * 30;
        const cy = ay + Math.sin(perp) * i * 30;
        G.spellWalls.push({ x: cx - 15, y: cy - 15, w: 30, h: 30, life: 8, maxLife: 8, seed: Math.random() * 10 });
      }
      burstParticles(ax, ay, 'earth', 20, 180);
      tone(90, 0.2, 'square', 0.16, 50);
      break;
    }
    case 'dash': {
      const d = part.dist;
      const hit = new Set();
      const sx = p.x, sy = p.y;
      const steps = 26;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const x = clamp(sx + Math.cos(angle) * d * t, ARENA.x + 12, ARENA.x + ARENA.w - 12);
        const y = clamp(sy + Math.sin(angle) * d * t, ARENA.y + 12, ARENA.y + ARENA.h - 12);
        for (const e of G.enemies) {
          if (!e.dead && !hit.has(e.id) && dist(x, y, e.x, e.y) < 26 + e.r) {
            hit.add(e.id);
            damageEnemy(e, part.dmg * mul, { kb: part.kb, kbAngle: angle, kind: 'wind' });
          }
        }
        if (i % 3 === 0) addStreak(x + rand(-8, 8), y + rand(-8, 8), angle + rand(-0.2, 0.2), rand(120, 240), rand(0.2, 0.4), pick(PARTICLE_COLORS.wind), rand(1.5, 2.4), rand(18, 30), 0.7, true);
      }
      p.x = clamp(sx + Math.cos(angle) * d, ARENA.x + 12, ARENA.x + ARENA.w - 12);
      p.y = clamp(sy + Math.sin(angle) * d, ARENA.y + 12, ARENA.y + ARENA.h - 12);
      p.invuln = Math.max(p.invuln, 0.45);
      break;
    }
    case 'ring': {
      for (let i = 0; i < part.n; i++) {
        const a = angle + i * TAU / part.n;
        spawnProjectile({
          x: p.x, y: p.y, angle: a, speed: part.speed, r: part.r, life: part.life,
          kind: part.kind, damage: part.dmg * mul, pierce: part.pierce || 0,
          kb: part.kb || 0, burn: part.burn || 0, stun: part.stun || 0
        });
      }
      break;
    }
    case 'rain': {
      addEffect({
        life: part.duration, maxLife: part.duration, tick: 0, interval: part.duration / part.count,
        fn: () => {
          const a = rand(0, TAU), rr = Math.sqrt(Math.random()) * part.area;
          const tx = clamp(ax + Math.cos(a) * rr, ARENA.x, ARENA.x + ARENA.w);
          const ty = clamp(ay + Math.sin(a) * rr, ARENA.y, ARENA.y + ARENA.h);
          // Telegraph/anticipation untuk ultimate feel (meteor/hujan besar)
          const tele = part.meteor || (part.count >= 6) || (part.r >= 45);
          if (tele) {
            const teleCol = part.meteor ? '#ffb347' : (part.kind === 'ice' ? '#a5d8ff' : part.kind === 'water' ? '#7fd4ff' : '#ffd166');
            // Fase 1 (telegraph): warning area. Timing damage tetap sama (delay 0.18s).
            G.effects.push({ draw: 'telegraph', kind: part.meteor ? 'meteor' : 'generic', x: tx, y: ty, r: part.r * 0.9, color: teleCol, life: 0.2, maxLife: 0.2, crack: !!part.meteor || part.burstKind === 'earth' || part.kind === 'earth' });
          }
          const doHit = () => {
            // Fase 2 (impact): meteor streak + ledakan.
            if (part.meteor) {
              for (let i = 0; i < 8; i++) addParticle(tx + rand(-10, 10), ty - rand(20, 110), rand(-40, 40), rand(180, 320), rand(0.18, 0.35), pick(PARTICLE_COLORS.fire), randi(2, 4), 0, true);
              addParticle(tx, ty - 18, rand(-20, 20), rand(-120, -40), 0.22, '#fff3bf', 3, 20, true);
              // Signature Meteor: ring benturan + retakan (visual-only).
              shockRing(tx, ty, Math.max(28, part.r * 0.7), '#ffcc7a');
              G.effects.push({ draw: 'crack', x: tx, y: ty, r: part.r * 0.55, life: 0.28, maxLife: 0.28,
                segs: Array.from({ length: 5 }, (_, i) => { const a0 = i * TAU / 5 + rand(-0.2, 0.2); const len = part.r * rand(0.35, 0.6); return [[0,0],[Math.cos(a0)*len*0.45, Math.sin(a0)*len*0.25],[Math.cos(a0+0.2)*len, Math.sin(a0+0.12)*len*0.55]]; }) });
            }
            explode(tx, ty, part.r, part.dmg * mul, part.burstKind || part.kind, { burn: part.burn, slow: part.slow, freeze: part.freeze, kb: 60, kbAngle: rand(0, TAU), overcharge: !!part.meteor || G.castTier >= 3 });
            // Fase 3 (dissipate): sisa panas/asap singkat (visual-only).
            if (part.meteor) {
              for (let i = 0; i < 5; i++) addParticle(tx + rand(-18, 18), ty + rand(-10, 10), rand(-20, 20), rand(-55, -20), rand(0.25, 0.5), pick(['#5a3a2a', '#7a4a2a', '#8c5a3a']), randi(2, 4), 30, true);
            }
          };
          if (tele) addEffect({ life: 0.18, maxLife: 0.18, tick: 0.18, interval: 0.18, fn: () => doHit() });
          else doHit();
        }
      });
      break;
    }
    case 'vortex': {
      G.zones.push({
        x: ax, y: ay, r: part.r, life: part.dur, maxLife: part.dur, kind: part.kind,
        dps: part.dps * mul, tick: part.tick || 0.4, tickT: 0,
        slow: part.slow || 0, pull: part.pull || 0, burn: part.burn || 0, wet: part.wet || 0,
        freezeEvery: part.freezeEvery || 0, freezeT: 0, freezeDur: part.freezeDur || 0,
        vx: Math.cos(angle) * (part.speed || 0), vy: Math.sin(angle) * (part.speed || 0),
        explodeAtEnd: part.explodeAtEnd, spin: true
      });
      break;
    }
    case 'geyser': {
      addEffect({
        life: part.count * 0.42 + 0.1, maxLife: part.count * 0.42 + 0.1, tick: 0, interval: 0.42,
        fn: () => {
          const a = rand(0, TAU), rr = Math.sqrt(Math.random()) * part.area;
          const gx = clamp(ax + Math.cos(a) * rr, ARENA.x, ARENA.x + ARENA.w);
          const gy = clamp(ay + Math.sin(a) * rr, ARENA.y, ARENA.y + ARENA.h);
          // Fase 1 (telegraph/warning): riak peringatan di titik sembur (visual-only, timing damage tidak berubah).
          G.effects.push({ draw: 'telegraph', kind: 'geyser', x: gx, y: gy, r: 34, color: '#9be7ff', life: 0.28, maxLife: 0.28, crack: false });
          // Fase 2 (impact): semburan panas.
          explode(gx, gy, 54, part.dmg * mul, 'steam', { kb: part.kb, kbAngle: -Math.PI / 2 + rand(-0.5, 0.5), burn: part.burn, wet: part.wet });
          for (let i = 0; i < 14; i++) addParticle(gx + rand(-10, 10), gy + rand(-6, 6), rand(-60, 60), rand(-280, -120), rand(0.35, 0.8), pick(PARTICLE_COLORS.steam), randi(2, 5), 260, true);
          // Signature ult: kolom geyser (visual-only).
          G.effects.push({ draw: 'geyserColumn', x: gx, y: gy, life: 0.32, maxLife: 0.32 });
          // Fase 3 (dissipate): uap sisa memudar (visual-only).
          for (let i = 0; i < 4; i++) addParticle(gx + rand(-12, 12), gy + rand(-8, 4), rand(-18, 18), rand(-40, -15), rand(0.3, 0.6), pick(['#d8f5ff', '#bfefff', '#eafcff']), randi(2, 4), 24, true);
        }
      });
      break;
    }
    case 'tsunami': {
      const waveObj = { x: p.x, y: p.y, dir: angle, hit: new Set(), t: 0 };
      // Ultimate feel: double shockwave + anticipation splash
      shockRing(p.x, p.y, 90, '#4dabf7');
      shockRing(p.x, p.y, 140, '#d6fbff');
      G.effects.push({ draw:'telegraph', x:p.x + Math.cos(angle)*90, y:p.y + Math.sin(angle)*90, r:80, color:'#a5d8ff', life:0.18, maxLife:0.18, crack:false });
      addEffect({
        life: 1.35, maxLife: 1.35, everyFrame: true, draw: 'tsunami',
        fn: (ef, dt) => {
          const sp = 360;
          waveObj.x += Math.cos(waveObj.dir) * sp * dt;
          waveObj.y += Math.sin(waveObj.dir) * sp * dt;
          waveObj.t += dt;
          ef.waveObj = waveObj;
          const perp = waveObj.dir + Math.PI / 2;
          for (const e of G.enemies) {
            if (e.dead || waveObj.hit.has(e.id)) continue;
            if (dist(e.x, e.y, waveObj.x, waveObj.y) < 95 + e.r) {
              waveObj.hit.add(e.id);
              damageEnemy(e, part.dmg * mul, { kb: part.kb, kbAngle: waveObj.dir, wet: part.wet, kind: 'water' });
            }
          }
          for (let i = 0; i < 6; i++) {
            const o = rand(-80, 80);
            addParticle(waveObj.x + Math.cos(perp) * o, waveObj.y + Math.sin(perp) * o, rand(-50, 50), rand(-50, 50), rand(0.25, 0.6), pick(PARTICLE_COLORS.water), randi(2, 5), 60, true);
          }
          G.shake = Math.max(G.shake, 4);
        }
      });
      break;
    }
    case 'summon': {
      G.summons.push({ type: part.type, x: p.x + rand(-30, 30), y: p.y + rand(-30, 30), r: 16, life: part.dur, maxLife: part.dur, atkCd: 0, anim: 0, dead: false });
      burstParticles(p.x, p.y, 'lava', 24, 220);
      shockRing(p.x, p.y, 70, '#ff8a3d');
      tone(80, 0.4, 'sawtooth', 0.18, 40);
      break;
    }
  }
}
