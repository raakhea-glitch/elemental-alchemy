// Elemental Alchemy 16-bit - renderer.js
// Seluruh gambar pixel art 16-bit, lighting, dan kamera layar.
// Dipecah dari index.backup.html (migrasi Vite); perilaku tidak diubah.
import { ELEMENTS, ENEMY_DEFS, H, HURT_VIGNETTE_T, PARTICLE_COLORS, STAFF_TIP, TAU, TORCHES, W, ZONE_PERSP, clamp, clusterBlobs, lerp, rand, zoneGeom } from './constants.js';
import { G } from './state.js';
import { BIOMES } from './biomes.js';

// Konteks canvas diinisialisasi main.js lewat initRenderer (live binding).
export let ctx = null;
export function initRenderer(c) {
  ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
}

// Sprite VFX (Pixelbolt) - fallback ke prosedural bila gagal load.
const _vfx = {};
function loadVfx(name, src) {
  if (typeof Image === 'undefined') return null;
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => { _vfx[name] = img; };
  img.onerror = () => { _vfx[name] = null; };
  img.src = src;
  return img;
}
loadVfx('blast', '/vfx/fire-explosion.png');
const BLAST_FRAMES = { cols: 8, rows: 3, fw: 96, fh: 96, count: 19 };
loadVfx('iceShatter', '/vfx/ice-shatter.png');
const ICE_SHATTER_FRAMES = { cols: 7, rows: 13, fw: 224, fh: 112, count: 85 };
// Sprite sheet ledakan api (4x4, frame 64x64) - path relatif agar aman di GitHub Pages.
loadVfx('explosion', './assets/ExplosionSpriteSheet.png');
const EXPLOSION_FRAMES = { cols: 4, rows: 4, first: 1, last: 13 };
// Sprite sheet ledakan tanah kedua (1 baris x 18 frame) untuk kubah ledakan besar di lantai.
loadVfx('explosion2', './assets/Explosion2SpriteSheet.png');
const EXPLOSION2_FRAMES = { cols: 18, rows: 1, first: 6, last: 16 };
// Sprite sheet elemen air (grid 5x4 dan strip vertikal 1x11).
loadVfx('waterSplash', './assets/WaterSplash.png');
const WATERSPLASH_FRAMES = { cols: 5, rows: 4, last: 16 };
loadVfx('waterSpike', './assets/WaterSpike.png');
const WATERSPIKE_FRAMES = { cols: 5, rows: 4, last: 16 };
loadVfx('waterStartUp1', './assets/WaterStartUp1.png');
loadVfx('waterStartUp2', './assets/WaterStartUp2.png');
const WATERSTARTUP_FRAMES = { cols: 1, rows: 11 };
// Sprite sheet elemen angin (grid 3x3 / 4x3).
loadVfx('airBurst', './assets/AirBurst.png');
const AIRBURST_FRAMES = { cols: 3, rows: 3, last: 6 };
loadVfx('airExplosion', './assets/AirExplosion.png');
const AIREXPLOSION_FRAMES = { cols: 4, rows: 3, last: 8 };
loadVfx('airStartup', './assets/AirExplosionStartup.png');
const AIRSTARTUP_FRAMES = { cols: 3, rows: 3, last: 7 };
loadVfx('airPreparing', './assets/AirPreparingBurst.png');
const AIRPREPARING_FRAMES = { cols: 4, rows: 3, last: 9 };
loadVfx('airPullIn', './assets/AirPullIn.png');
const AIRPULLIN_FRAMES = { cols: 3, rows: 3, last: 7 };
// Sprite sheet elemen tanah (4x4, frame 0 kosong).
loadVfx('earthWall', './assets/EarthWall.png');
const EARTHWALL_FRAMES = { cols: 4, rows: 4, first: 1, last: 13 };
loadVfx('earthBump', './assets/EarthBump.png');
const EARTHBUMP_FRAMES = { cols: 4, rows: 4, first: 1, last: 12 };
// Gumpalan uap (1 baris x 8 frame, 32x32).
loadVfx('steamPuff', './assets/SteamPuff.png');
const STEAMPUFF_FRAMES = { cols: 8, rows: 1, last: 7 };
// Awan uap Steam Cloud (4x4, 16 frame): burst 0-3, aktif 4-9, dissipate 10-15.
loadVfx('steamCloud', './assets/SteamCloud.png');
const STEAMCLOUD_FRAMES = { cols: 4, rows: 4, last: 15 };
// Big Fireball QQ (6x6, 36 frame): 6-20 terbang, 21-35 impact.
loadVfx('fireballQQ', './assets/FireballQQ.png');
const FIREBALLQQ_FRAMES = { cols: 6, rows: 6, last: 35 };
// Lava Pool QE (4x4, 16 frame): 0-3 muncul, 4-11 aktif, 12-15 mendingin.
loadVfx('lavaPool', './assets/LavaPool.png');
const LAVAPOOL_FRAMES = { cols: 4, rows: 4, last: 15 };
// Slot opsional Pixelbolt/pixelfx untuk hit/petir (fallback prosedural bila file belum ada).
loadVfx('lightningHit', '/vfx/lightning-hit.png');
const LIGHTNING_HIT_FRAMES = { cols: 4, rows: 4, first: 0, last: 15 };
loadVfx('hitSpark', '/vfx/hit-spark.png');
const HIT_SPARK_FRAMES = { cols: 4, rows: 4, first: 0, last: 15 };
// === Ikon pixel (Free Fantasy Icons, Marvyra) dengan fallback ikon prosedural ===
const _icons = {};
export function loadIcon(name) {
  if (!name) return null;
  if (name in _icons) return _icons[name];
  if (typeof Image === 'undefined') { _icons[name] = null; return null; }
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => { _icons[name] = img; };
  img.onerror = () => { _icons[name] = null; };
  img.src = './assets/icons/' + name + '.png';
  _icons[name] = img;
  return img;
}
export function drawIcon(name, cx, cy, size) {
  if (!name) return false;
  const img = loadIcon(name);
  if (!img || !img.complete || !img.naturalWidth) return false;
  ctx.imageSmoothingEnabled = false;
  const s = Math.floor(size);
  ctx.drawImage(img, Math.floor(cx - s / 2), Math.floor(cy - s / 2), s, s);
  return true;
}

export function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export function offCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  return { c, g };
}
export function px(g, x, y, w, h, color) { g.fillStyle = color; g.fillRect(x | 0, y | 0, w | 0, h | 0); }
export function makeSprite(w, h, draw) { const { c, g } = offCanvas(w, h); draw(g); return c; }
export function whiteVersion(src) {
  const { c, g } = offCanvas(src.width, src.height);
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height);
  return c;
}
export function flipH(src) {
  const { c, g } = offCanvas(src.width, src.height);
  g.translate(src.width, 0); g.scale(-1, 1); g.drawImage(src, 0, 0);
  return c;
}
// Siluet sprite berwarna (outline & flash) dengan cache per sprite+warna.
const _tintCache = new WeakMap();
export function tintSprite(src, color) {
  let byCol = _tintCache.get(src);
  if (!byCol) { byCol = new Map(); _tintCache.set(src, byCol); }
  let c = byCol.get(color);
  if (c) return c;
  const oc = offCanvas(src.width, src.height);
  oc.g.drawImage(src, 0, 0);
  oc.g.globalCompositeOperation = 'source-in';
  oc.g.fillStyle = color;
  oc.g.fillRect(0, 0, oc.c.width, oc.c.height);
  byCol.set(color, oc.c);
  return oc.c;
}
export const PAL = {
  hat: '#4b2a6b', hatD: '#2f1a45', hatL: '#6b3f92',
  robe: '#2f6f8a', robeL: '#4692ad', robeD: '#1d4a60',
  trim: '#e0b34c', trimD: '#a87c25',
  skin: '#e8b98a', skinD: '#c08a5f', beard: '#d9d4c8', eye: '#241826',
  boot: '#5a3a24', wood: '#7a4a24', orb: '#66e0ff', orbL: '#d6fbff',
  // Spellblade: mantel pendek crimson + armor baja + bilah pedang.
  coat: '#7a2a3a', coatL: '#a84a5a', coatD: '#4a1622',
  armor: '#8a93a8', armorL: '#c9d2e4', armorD: '#565f74',
  blade: '#d8e4f0', bladeD: '#8fa1b3', hilt: '#e0b34c', hair: '#3a2a24'
};
export function wizHat(g, bob, trimShift = 0) {
  const y = bob;
  px(g, 4, 5 + y, 12, 2, PAL.hatD);
  px(g, 3, 6 + y, 2, 1, PAL.hatD); px(g, 15, 6 + y, 2, 1, PAL.hatD);
  px(g, 6, 4 + y, 7, 2, PAL.hat);
  px(g, 8, 3 + y, 5, 1, PAL.hat);
  px(g, 10, 2 + y, 4, 1, PAL.hat);
  px(g, 12, 1 + y, 3, 1, PAL.hat);
  px(g, 14, 0 + y, 2, 1, PAL.hatL);
  px(g, 7, 4 + y, 5, 1, PAL.trim);
  px(g, 7, 3 + y, 2, 1, PAL.hatL);
}
export function wizStaff(g, x, y) {
  px(g, x, y + 3, 2, 13, PAL.wood);
  px(g, x, y + 3, 1, 13, '#5a3318');
  px(g, x - 1, y + 1, 4, 3, '#2f7f9a');
  px(g, x - 1, y + 2, 4, 1, PAL.orb);
  px(g, x, y, 2, 2, PAL.orb);
  px(g, x, y + 1, 1, 1, PAL.orbL);
  px(g, x + 1, y + 2, 1, 1, PAL.orbL);
}
export function wizDown(g, f) {
  const bob = f === 1 ? -1 : 0;
  wizStaff(g, 17, 4 + bob);
  wizHat(g, bob);
  px(g, 6, 7, 6, 3, PAL.skin);
  px(g, 6, 9, 6, 1, PAL.skinD);
  px(g, 7, 8, 1, 1, PAL.eye); px(g, 10, 8, 1, 1, PAL.eye);
  px(g, 6, 10, 6, 2, PAL.beard);
  px(g, 7, 12, 4, 1, PAL.beard);
  px(g, 6, 12, 8, 2, PAL.robeL);
  px(g, 5, 14, 10, 6, PAL.robe);
  px(g, 4, 18, 12, 4, PAL.robe);
  px(g, 3, 20, 14, 2, PAL.robe);
  px(g, 12, 14, 3, 8, PAL.robeD);
  px(g, 5, 14, 1, 8, PAL.robeD);
  px(g, 4, 20, 12, 2, PAL.trimD);
  px(g, 5, 21, 10, 1, PAL.trim);
  px(g, 9, 13, 2, 8, PAL.trimD);
  px(g, 5, 16, 10, 2, PAL.trimD);
  px(g, 8, 16, 3, 2, PAL.trim);
  px(g, 3, 13, 3, 5, PAL.robeD);
  px(g, 14, 13, 3, 5, PAL.robeD);
  px(g, 2, 16, 2, 2, PAL.skin);
  px(g, 16, 16, 2, 2, PAL.skin);
  if (f === 1) { px(g, 5, 22, 3, 2, PAL.boot); px(g, 11, 22, 3, 1, PAL.boot); }
  else if (f === 2) { px(g, 6, 22, 3, 1, PAL.boot); px(g, 10, 22, 3, 2, PAL.boot); }
  else { px(g, 6, 22, 3, 2, PAL.boot); px(g, 11, 22, 3, 2, PAL.boot); }
}
export function wizUp(g, f) {
  const bob = f === 2 ? -1 : 0;
  wizStaff(g, 16, 4 + bob);
  wizHat(g, bob);
  px(g, 6, 8, 6, 3, PAL.beard);
  px(g, 7, 11, 4, 1, PAL.beard);
  px(g, 6, 12, 8, 2, PAL.robeL);
  px(g, 5, 14, 10, 6, PAL.robe);
  px(g, 4, 18, 12, 4, PAL.robe);
  px(g, 3, 20, 14, 2, PAL.robe);
  px(g, 12, 14, 3, 8, PAL.robeD);
  px(g, 5, 14, 1, 8, PAL.robeD);
  px(g, 4, 20, 12, 2, PAL.trimD);
  px(g, 5, 21, 10, 1, PAL.trim);
  px(g, 9, 14, 2, 7, PAL.trimD);
  px(g, 5, 16, 10, 2, PAL.trimD);
  px(g, 3, 13, 3, 5, PAL.robeD);
  px(g, 14, 13, 3, 5, PAL.robeD);
  if (f === 1) { px(g, 5, 22, 3, 2, PAL.boot); px(g, 11, 22, 3, 1, PAL.boot); }
  else if (f === 2) { px(g, 6, 22, 3, 1, PAL.boot); px(g, 10, 22, 3, 2, PAL.boot); }
  else { px(g, 6, 22, 3, 2, PAL.boot); px(g, 11, 22, 3, 2, PAL.boot); }
}
export function wizLeft(g, f) {
  wizStaff(g, 15, 4);
  px(g, 3, 5, 12, 2, PAL.hatD);
  px(g, 2, 6, 2, 1, PAL.hatD); px(g, 14, 6, 2, 1, PAL.hatD);
  px(g, 5, 4, 6, 2, PAL.hat);
  px(g, 3, 3, 4, 1, PAL.hat);
  px(g, 2, 2, 3, 1, PAL.hat);
  px(g, 1, 1, 2, 1, PAL.hatL);
  px(g, 6, 4, 4, 1, PAL.trim);
  px(g, 4, 7, 5, 3, PAL.skin);
  px(g, 3, 8, 2, 2, PAL.skin);
  px(g, 5, 8, 1, 1, PAL.eye);
  px(g, 4, 10, 5, 2, PAL.beard);
  px(g, 5, 12, 3, 1, PAL.beard);
  px(g, 6, 12, 6, 2, PAL.robeL);
  px(g, 5, 14, 8, 7, PAL.robe);
  px(g, 5, 20, 9, 3, PAL.robe);
  px(g, 5, 22, 9, 1, PAL.trim);
  px(g, 11, 14, 2, 8, PAL.robeD);
  px(g, 4, 14, 2, 4, PAL.robeD);
  px(g, 3, 17, 2, 2, PAL.skin);
  if (f === 1) { px(g, 5, 22, 3, 2, PAL.boot); px(g, 9, 22, 3, 1, PAL.boot); }
  else if (f === 2) { px(g, 6, 22, 3, 1, PAL.boot); px(g, 10, 22, 3, 2, PAL.boot); }
  else { px(g, 6, 22, 3, 2, PAL.boot); px(g, 10, 22, 3, 2, PAL.boot); }
}
// --- Sprite Spellblade: mantel pendek, pauldron baja, pedang di tangan ---
export function bladeSword(g, x, y, f) {
  const bob = f === 1 ? -1 : 0;
  px(g, x, y + 4 + bob, 2, 12, PAL.blade);
  px(g, x, y + 4 + bob, 1, 12, PAL.bladeD);
  px(g, x - 1, y + 16 + bob, 4, 2, PAL.hilt);
  px(g, x, y + 18 + bob, 2, 3, PAL.wood);
  px(g, x, y + 3 + bob, 2, 1, '#ffffff');
}
export function bladeDown(g, f) {
  const bob = f === 1 ? -1 : 0;
  bladeSword(g, 17, 4 + bob, f);
  // kepala + rambut
  px(g, 6, 5 + bob, 6, 2, PAL.hair);
  px(g, 5, 6 + bob, 8, 1, PAL.hair);
  px(g, 6, 7 + bob, 6, 3, PAL.skin);
  px(g, 6, 9 + bob, 6, 1, PAL.skinD);
  px(g, 7, 8 + bob, 1, 1, PAL.eye); px(g, 10, 8 + bob, 1, 1, PAL.eye);
  px(g, 6, 10 + bob, 6, 1, PAL.coatL);
  // pauldron armor
  px(g, 4, 11 + bob, 12, 2, PAL.armor);
  px(g, 4, 11 + bob, 2, 3, PAL.armorD); px(g, 14, 11 + bob, 2, 3, PAL.armorD);
  px(g, 5, 11 + bob, 3, 1, PAL.armorL); px(g, 12, 11 + bob, 3, 1, PAL.armorL);
  // mantel pendek
  px(g, 6, 13 + bob, 8, 5, PAL.coat);
  px(g, 5, 16 + bob, 10, 3, PAL.coat);
  px(g, 12, 13 + bob, 2, 6, PAL.coatD);
  px(g, 6, 13 + bob, 1, 6, PAL.coatD);
  px(g, 9, 13 + bob, 2, 5, PAL.hilt);
  px(g, 5, 18 + bob, 10, 1, PAL.coatD);
  // lengan
  px(g, 3, 13 + bob, 3, 4, PAL.coatD);
  px(g, 14, 13 + bob, 2, 4, PAL.skin);
  // kaki
  px(g, 7, 19 + bob, 2, 3, PAL.armorD);
  px(g, 11, 19 + bob, 2, 3, PAL.armorD);
  if (f === 1) { px(g, 6, 22, 3, 2, PAL.boot); px(g, 11, 22, 3, 1, PAL.boot); }
  else if (f === 2) { px(g, 7, 22, 3, 1, PAL.boot); px(g, 10, 22, 3, 2, PAL.boot); }
  else { px(g, 7, 22, 3, 2, PAL.boot); px(g, 11, 22, 3, 2, PAL.boot); }
}
export function bladeUp(g, f) {
  const bob = f === 2 ? -1 : 0;
  bladeSword(g, 16, 4 + bob, f);
  px(g, 6, 5 + bob, 6, 2, PAL.hair);
  px(g, 5, 6 + bob, 8, 1, PAL.hair);
  px(g, 6, 7 + bob, 6, 2, PAL.hair);
  px(g, 4, 11 + bob, 12, 2, PAL.armor);
  px(g, 4, 11 + bob, 2, 3, PAL.armorD); px(g, 14, 11 + bob, 2, 3, PAL.armorD);
  px(g, 6, 13 + bob, 8, 5, PAL.coat);
  px(g, 5, 16 + bob, 10, 3, PAL.coat);
  px(g, 12, 13 + bob, 2, 6, PAL.coatD);
  px(g, 9, 14 + bob, 2, 4, PAL.hilt);
  px(g, 5, 18 + bob, 10, 1, PAL.coatD);
  px(g, 7, 19 + bob, 2, 3, PAL.armorD);
  px(g, 11, 19 + bob, 2, 3, PAL.armorD);
  if (f === 1) { px(g, 6, 22, 3, 2, PAL.boot); px(g, 11, 22, 3, 1, PAL.boot); }
  else if (f === 2) { px(g, 7, 22, 3, 1, PAL.boot); px(g, 10, 22, 3, 2, PAL.boot); }
  else { px(g, 7, 22, 3, 2, PAL.boot); px(g, 11, 22, 3, 2, PAL.boot); }
}
export function bladeLeft(g, f) {
  const bob = f === 1 ? -1 : 0;
  // pedang di depan (kiri)
  px(g, 1, 8 + bob, 10, 2, PAL.blade);
  px(g, 1, 8 + bob, 10, 1, PAL.bladeD);
  px(g, 11, 7 + bob, 2, 4, PAL.hilt);
  px(g, 13, 8 + bob, 3, 2, PAL.wood);
  px(g, 0, 8 + bob, 1, 2, '#ffffff');
  // kepala profil
  px(g, 5, 5 + bob, 6, 2, PAL.hair);
  px(g, 4, 6 + bob, 8, 1, PAL.hair);
  px(g, 5, 7 + bob, 5, 3, PAL.skin);
  px(g, 4, 8 + bob, 2, 2, PAL.skin);
  px(g, 5, 8 + bob, 1, 1, PAL.eye);
  // pauldron & mantel
  px(g, 5, 11 + bob, 8, 2, PAL.armor);
  px(g, 5, 11 + bob, 2, 3, PAL.armorD); px(g, 12, 11 + bob, 2, 3, PAL.armorD);
  px(g, 7, 11 + bob, 4, 1, PAL.armorL);
  px(g, 7, 13 + bob, 6, 5, PAL.coat);
  px(g, 7, 16 + bob, 7, 3, PAL.coat);
  px(g, 11, 13 + bob, 2, 6, PAL.coatD);
  px(g, 6, 14 + bob, 2, 4, PAL.coatD);
  px(g, 7, 18 + bob, 7, 1, PAL.coatD);
  px(g, 6, 17 + bob, 2, 2, PAL.skin);
  px(g, 8, 19 + bob, 2, 3, PAL.armorD);
  px(g, 11, 19 + bob, 2, 3, PAL.armorD);
  if (f === 1) { px(g, 6, 22, 3, 2, PAL.boot); px(g, 11, 22, 3, 1, PAL.boot); }
  else if (f === 2) { px(g, 7, 22, 3, 1, PAL.boot); px(g, 10, 22, 3, 2, PAL.boot); }
  else { px(g, 7, 22, 3, 2, PAL.boot); px(g, 11, 22, 3, 2, PAL.boot); }
}
export const SPRITES = { wizard: { down: [], up: [], left: [], right: [] }, blade: { down: [], up: [], left: [], right: [] }, enemy: {} };
for (let f = 0; f < 3; f++) {
  SPRITES.wizard.down.push(makeSprite(20, 26, g => wizDown(g, f)));
  SPRITES.wizard.up.push(makeSprite(20, 26, g => wizUp(g, f)));
  SPRITES.wizard.left.push(makeSprite(20, 26, g => wizLeft(g, f)));
  SPRITES.wizard.right.push(flipH(SPRITES.wizard.left[f]));
  SPRITES.blade.down.push(makeSprite(20, 26, g => bladeDown(g, f)));
  SPRITES.blade.up.push(makeSprite(20, 26, g => bladeUp(g, f)));
  SPRITES.blade.left.push(makeSprite(20, 26, g => bladeLeft(g, f)));
  SPRITES.blade.right.push(flipH(SPRITES.blade.left[f]));
}
export function slimeSprite(f) {
  return makeSprite(18, 14, g => {
    const squash = f === 1;
    const top = squash ? 5 : 3, bottom = 12;
    const x0 = squash ? 0 : 2, x1 = squash ? 18 : 16;
    px(g, x0 + 2, top, x1 - x0 - 4, 1, '#173f22');
    for (let y = top + 1; y < bottom; y++) {
      const t = (y - top) / (bottom - top);
      const inset = Math.round(2 * (1 - t));
      px(g, x0 + inset, y, x1 - x0 - inset * 2, 1, y < top + 3 ? '#6fdc77' : (y > bottom - 3 ? '#2f8a3e' : '#45b352'));
    }
    px(g, x0 + 2, bottom, x1 - x0 - 4, 1, '#173f22');
    px(g, x0 + 4, top + 2, 3, 2, '#b8f7b0');
    const ey = squash ? 8 : 7;
    px(g, 5, ey, 2, 2, '#ffffff'); px(g, 11, ey, 2, 2, '#ffffff');
    px(g, 6, ey + 1, 1, 1, '#10240f'); px(g, 12, ey + 1, 1, 1, '#10240f');
    px(g, 8, ey + 3, 3, 1, '#173f22');
  });
}
export function goblinSprite(f) {
  return makeSprite(16, 20, g => {
    const leg = f === 1 ? 1 : 0;
    px(g, 0, 5, 4, 2, '#5a9e3c'); px(g, 1, 4, 2, 1, '#5a9e3c');
    px(g, 12, 5, 4, 2, '#5a9e3c'); px(g, 13, 4, 2, 1, '#5a9e3c');
    px(g, 4, 3, 8, 7, '#6fbf4a'); px(g, 4, 3, 8, 1, '#8fe06a');
    px(g, 4, 9, 8, 1, '#3f7a2a');
    px(g, 5, 6, 2, 2, '#ffdf6b'); px(g, 9, 6, 2, 2, '#ffdf6b');
    px(g, 6, 7, 1, 1, '#c02020'); px(g, 10, 7, 1, 1, '#c02020');
    px(g, 6, 9, 4, 1, '#2a1a10');
    px(g, 7, 9, 1, 1, '#ffffff');
    px(g, 5, 10, 6, 5, '#8a5a2b'); px(g, 5, 10, 6, 1, '#a9743c');
    px(g, 5, 13, 6, 1, '#3a2410'); px(g, 7, 13, 2, 1, '#d9b04a');
    px(g, 3, 10, 2, 4, '#6fbf4a'); px(g, 11, 10, 2, 4, '#6fbf4a');
    px(g, 13, 9, 1, 5, '#c9d2dd'); px(g, 13, 14, 2, 1, '#7a4a24');
    px(g, 5, 15 + leg, 2, 4, '#3f7a2a'); px(g, 9, 15 + (1 - leg), 2, 4, '#3f7a2a');
    px(g, 4, 18 + leg, 3, 1, '#2a1a10'); px(g, 9, 18 + (1 - leg), 3, 1, '#2a1a10');
  });
}
export function golemSprite(f) {
  return makeSprite(24, 28, g => {
    const sh = f === 1 ? 1 : 0;
    px(g, 6, 21, 4, 6, '#5a5a68'); px(g, 14, 21, 4, 6, '#4a4a58');
    px(g, 5, 26, 5, 2, '#3a3a48'); px(g, 14, 26, 5, 2, '#3a3a48');
    px(g, 5, 8, 14, 14, '#6a6a7a'); px(g, 5, 8, 14, 2, '#8a8a9c'); px(g, 5, 20, 14, 2, '#4a4a58');
    px(g, 10, 12, 1, 4, '#ff8a4a'); px(g, 11, 15, 3, 1, '#ff8a4a'); px(g, 15, 18, 1, 3, '#ff8a4a');
    px(g, 8, 2, 8, 7, '#7a7a8c'); px(g, 8, 2, 8, 1, '#9a9aac');
    px(g, 10, 5, 2, 2, '#ffb347'); px(g, 14, 5, 2, 2, '#ffb347');
    px(g, 1, 9 + sh, 5, 10, '#5a5a68'); px(g, 18, 9 - sh, 5, 10, '#5a5a68');
    px(g, 0, 18 + sh, 6, 4, '#6a6a7a'); px(g, 18, 18 - sh, 6, 4, '#6a6a7a');
    px(g, 6, 10, 2, 2, '#3f6a3a'); px(g, 16, 7, 2, 1, '#3f6a3a');
  });
}
export function frostBruteSprite(f) {
  return makeSprite(22, 26, g => {
    const bob = f === 1 ? 1 : 0;
    // kaki
    px(g, 5, 21, 5, 5, '#2a4a6a'); px(g, 12, 21, 5, 5, '#223e5a');
    px(g, 4, 25, 6, 1, '#16283c'); px(g, 12, 25, 6, 1, '#16283c');
    // badan besar
    px(g, 4, 8, 14, 14, '#5a8fb8'); px(g, 4, 8, 14, 3, '#8fc8e8'); px(g, 4, 19, 14, 3, '#35648a');
    // outline putih-cyan
    px(g, 3, 7, 16, 1, '#eaf7ff'); px(g, 3, 7, 1, 15, '#d6fbff'); px(g, 18, 7, 1, 15, '#d6fbff');
    // duri kristal
    px(g, 0, 10, 3, 2, '#a5d8ff'); px(g, 0, 10, 1, 1, '#ffffff');
    px(g, 19, 12, 3, 2, '#a5d8ff'); px(g, 21, 12, 1, 1, '#ffffff');
    px(g, 9, 2, 2, 6, '#a5d8ff'); px(g, 9, 2, 1, 2, '#ffffff');
    // kepala
    px(g, 6, 1 + bob, 10, 8, '#7fb8dc'); px(g, 6, 1 + bob, 10, 1, '#d6fbff');
    px(g, 8, 4 + bob, 2, 2, '#0b1a2a'); px(g, 12, 4 + bob, 2, 2, '#0b1a2a');
    px(g, 8, 4 + bob, 1, 1, '#ffffff'); px(g, 12, 4 + bob, 1, 1, '#ffffff');
    // tangan
    px(g, 0, 13, 4, 8, '#4a7fa8'); px(g, 18, 13, 4, 8, '#4a7fa8');
    px(g, 1, 12, 2, 1, '#d6fbff'); px(g, 19, 12, 2, 1, '#d6fbff');
  });
}
export function cinderShieldSprite(f) {
  return makeSprite(20, 24, g => {
    const b = f === 1 ? 1 : 0;
    // kaki
    px(g, 4, 19, 4, 5, '#5a1a10'); px(g, 11, 19, 4, 5, '#4a140c');
    // badan
    px(g, 4, 8, 11, 12, '#a03020'); px(g, 4, 8, 11, 2, '#d85a30');
    px(g, 4, 18, 11, 2, '#6a1c10');
    // kepala
    px(g, 5, 1 + b, 8, 7, '#c23a2a'); px(g, 5, 1 + b, 8, 1, '#f06a4a');
    px(g, 7, 3 + b, 2, 2, '#ffe066'); px(g, 10, 3 + b, 2, 2, '#ffe066');
    px(g, 7, 3 + b, 1, 1, '#401010'); px(g, 10, 3 + b, 1, 1, '#401010');
    // perisai membara
    px(g, 12, 6, 7, 13, '#3a1206');
    px(g, 13, 7, 5, 11, '#ff6b35');
    px(g, 14, 8, 3, 3, '#ffd166'); px(g, 14, 13, 3, 2, '#ffe08a');
    px(g, 13, 7, 5, 1, '#ffb347');
    // bara
    px(g, 2, 5, 1, 1, '#ffd166'); px(g, 17, 3, 1, 1, '#ff8a3d');
    px(g, 1, 10, 1, 2, '#ff6b35'); px(g, 18, 9, 1, 2, '#ff6b35');
  });
}
export function impSprite(f) {
  return makeSprite(16, 18, g => {
    const w = f === 1;
    px(g, 0, 6, 4, 5, '#8a2a4a'); px(g, 12, 6, 4, 5, '#8a2a4a');
    if (w) { px(g, 0, 4, 3, 3, '#b03a5a'); px(g, 13, 4, 3, 3, '#b03a5a'); }
    px(g, 13, 14, 2, 2, '#a03040'); px(g, 15, 12, 1, 2, '#a03040');
    px(g, 5, 7, 6, 8, '#c23a3a'); px(g, 5, 7, 6, 1, '#e85a4a');
    px(g, 4, 2, 8, 6, '#d94a3a'); px(g, 4, 2, 8, 1, '#f06a4a');
    px(g, 4, 0, 2, 2, '#f0d0a0'); px(g, 10, 0, 2, 2, '#f0d0a0');
    px(g, 5, 4, 2, 2, '#ffe066'); px(g, 9, 4, 2, 2, '#ffe066');
    px(g, 6, 5, 1, 1, '#401010'); px(g, 10, 5, 1, 1, '#401010');
    px(g, 5, 15, 2, 3, '#a03030'); px(g, 9, 15, 2, 3, '#a03030');
  });
}
export function bossSprite(f) {
  return makeSprite(40, 48, g => {
    const bob = f === 1 ? 1 : 0;
    // shadowy robe
    px(g, 10, 28, 20, 18, '#241a3a');
    px(g, 8, 34, 24, 12, '#2e2148');
    px(g, 6, 42, 28, 4, '#1a1228');
    px(g, 12, 30, 16, 2, '#4a3568');
    // shoulders / armor
    px(g, 8, 20, 24, 10, '#3a2a58');
    px(g, 8, 20, 24, 2, '#5a4480');
    px(g, 12, 24, 16, 6, '#4a3568');
    px(g, 16, 26, 8, 3, '#7a5aa8');
    // arms
    px(g, 2, 24 + bob, 7, 12, '#3a2a58');
    px(g, 31, 24 - bob, 7, 12, '#3a2a58');
    px(g, 2, 34 + bob, 6, 5, '#8a6a5a');
    px(g, 32, 34 - bob, 6, 5, '#8a6a5a');
    px(g, 1, 36 + bob, 2, 4, '#d9c8a8'); px(g, 36, 36 - bob, 2, 4, '#d9c8a8');
    // head
    px(g, 14, 6 + bob, 12, 12, '#c9b8a0');
    px(g, 14, 6 + bob, 12, 2, '#e8dcc8');
    px(g, 16, 12 + bob, 3, 3, '#ff4ad8');
    px(g, 22, 12 + bob, 3, 3, '#ff4ad8');
    px(g, 17, 18 + bob, 7, 2, '#2a1a24');
    // horns
    px(g, 10, 4 + bob, 4, 8, '#7a5a3a'); px(g, 8, 2 + bob, 3, 4, '#a07850');
    px(g, 26, 4 + bob, 4, 8, '#7a5a3a'); px(g, 29, 2 + bob, 3, 4, '#a07850');
    // crown
    px(g, 15, 3 + bob, 10, 2, '#e0b34c');
    px(g, 16, 1 + bob, 2, 2, '#e0b34c'); px(g, 19, 0 + bob, 2, 3, '#e0b34c'); px(g, 22, 1 + bob, 2, 2, '#e0b34c');
    // gems
    px(g, 19, 26 + bob, 3, 3, '#66e0ff');
    px(g, 7, 26 + bob, 3, 3, '#ff8a4a'); px(g, 31, 26 - bob, 3, 3, '#ff8a4a');
    // magic cracks
    px(g, 20, 30, 1, 6, '#ff4ad8'); px(g, 18, 36, 4, 1, '#ff4ad8');
  });
}
// ===== Sprite musuh variasi baru (Bomber Imp, Gale Archer, Leech Shaman, Mirror/Mini Slime) =====
export function bomberImpSprite(f) {
  return makeSprite(18, 18, g => {
    const w = f === 1;
    // sayap kelelawar kecil
    px(g, 0, 5 + (w ? 1 : 0), 4, 5, '#7a2a3a'); px(g, 14, 5 + (w ? 1 : 0), 4, 5, '#7a2a3a');
    if (w) { px(g, 1, 3, 3, 3, '#b03a4a'); px(g, 14, 3, 3, 3, '#b03a4a'); }
    else { px(g, 0, 8, 3, 3, '#b03a4a'); px(g, 15, 8, 3, 3, '#b03a4a'); }
    // kaki
    px(g, 5, 15, 2, 3, '#5a1c24'); px(g, 11, 15, 2, 3, '#5a1c24');
    // badan
    px(g, 5, 7, 8, 9, '#c23a3a'); px(g, 5, 7, 8, 1, '#e85a4a'); px(g, 6, 13, 6, 2, '#ff9a3d');
    // kepala
    px(g, 4, 2, 10, 7, '#d94a3a'); px(g, 4, 2, 10, 1, '#f06a4a');
    // tanduk
    px(g, 3, 0, 2, 3, '#f0d0a0'); px(g, 13, 0, 2, 3, '#f0d0a0');
    // mata
    px(g, 6, 4, 2, 2, '#ffe066'); px(g, 10, 4, 2, 2, '#ffe066');
    px(g, 7, 5, 1, 1, '#401010'); px(g, 11, 5, 1, 1, '#401010');
    // bom di tangan kanan
    px(g, 12, 10, 6, 6, '#2a2030'); px(g, 13, 9, 4, 1, '#4a4058'); px(g, 14, 11, 2, 2, '#6a5a78');
    // sumbu menyala
    px(g, 16, 7 + (w ? 0 : 1), 2, 2, w ? '#fff3a0' : '#ffd166'); px(g, 17, 6 + (w ? 0 : 1), 1, 1, '#ff8a3d');
  });
}
export function galeArcherSprite(f) {
  return makeSprite(20, 24, g => {
    const b = f === 1 ? 1 : 0;
    // jubah hijau
    px(g, 6, 9, 8, 10, '#2f6a2a'); px(g, 6, 9, 8, 2, '#5a9e3c');
    // sabuk
    px(g, 6, 16, 8, 2, '#8a5a2b'); px(g, 9, 16, 2, 2, '#e0b34c');
    // hood
    px(g, 6, 2 + b, 8, 8, '#3f8a2e'); px(g, 6, 2 + b, 8, 2, '#6fbf4a');
    px(g, 8, 5 + b, 5, 4, '#d9c8a8');
    px(g, 10, 6 + b, 1, 1, '#10240f'); px(g, 12, 6 + b, 1, 1, '#10240f');
    // bulu topi
    px(g, 13, 1 + b, 3, 2, '#d6ff9e'); px(g, 15, 0 + b, 2, 2, '#7ee34a');
    // kaki
    px(g, 7, 19, 2, 5, '#3a2a1a'); px(g, 11, 19, 2, 5, '#3a2a1a');
    px(g, 6, 23, 3, 1, '#1f160c'); px(g, 11, 23, 3, 1, '#1f160c');
    // busur
    px(g, 15, 5 + b, 2, 14, '#c9a227');
    px(g, 16, 4 + b, 2, 2, '#e0c25a'); px(g, 16, 18 + b, 2, 2, '#e0c25a');
    px(g, 14, 11, 3, 2, '#8a5a2b');
    // tali & panah
    if (f === 1) { px(g, 12, 11, 5, 1, '#f0ffe0'); px(g, 16, 10, 2, 3, '#7ee34a'); }
    else { px(g, 15, 6 + b, 1, 12, 'rgba(240,255,224,0.6)'); }
  });
}
export function leechShamanSprite(f) {
  return makeSprite(22, 26, g => {
    const b = f === 1 ? 1 : 0;
    // jubah hijau-teal
    px(g, 5, 12, 12, 12, '#1f5a52'); px(g, 5, 12, 12, 2, '#3f9a88');
    px(g, 4, 22, 14, 3, '#143c36');
    px(g, 7, 25, 2, 1, '#7ef0d0'); px(g, 13, 25, 2, 1, '#7ef0d0');
    // selempang
    px(g, 8, 16, 6, 2, '#7ef0d0'); px(g, 10, 16, 2, 2, '#e0ffe8');
    // lengan
    px(g, 2, 14 + b, 3, 7, '#2a7a6a'); px(g, 17, 14 - b, 3, 7, '#2a7a6a');
    // hood & topeng
    px(g, 6, 4 + b, 10, 9, '#2f8a78'); px(g, 6, 4 + b, 10, 2, '#5fd0b0');
    px(g, 8, 7 + b, 6, 5, '#e8dcc0');
    px(g, 9, 9 + b, 1, 2, '#143c36'); px(g, 12, 9 + b, 1, 2, '#143c36');
    // hiasan kepala
    px(g, 5, 2 + b, 2, 4, '#d9b04a'); px(g, 15, 2 + b, 2, 4, '#d9b04a');
    px(g, 10, 1 + b, 2, 2, '#7ef0d0');
    // tongkat dengan bola lintah
    px(g, 19, 6 + b, 2, 17, '#6a4a2a');
    px(g, 18, 4 + b, 4, 4, '#2f8a3e');
    px(g, 19, 5 + b, 2, 2, f === 1 ? '#b8ffd0' : '#7ef0d0');
    // spora melayang
    px(g, 1, 6 + (f ? 1 : 0), 2, 2, '#7ef0d0'); px(g, 3, 3, 1, 1, '#e0ffe8');
  });
}
export function mirrorSlimeSprite(f) {
  return makeSprite(22, 16, g => {
    const sq = f === 1;
    const top = sq ? 6 : 4, bottom = 14;
    const x0 = sq ? 0 : 2, x1 = sq ? 22 : 20;
    px(g, x0 + 2, top, x1 - x0 - 4, 1, '#1c4a5a');
    for (let y = top + 1; y < bottom; y++) {
      const t = (y - top) / (bottom - top);
      const inset = Math.round(2 * (1 - t));
      const col = y < top + 3 ? '#d6fbff' : y > bottom - 3 ? '#4a9ab8' : (y % 3 === 0 ? '#7ee3e0' : '#9fd8e8');
      px(g, x0 + inset, y, x1 - x0 - inset * 2, 1, col);
    }
    px(g, x0 + 2, bottom, x1 - x0 - 4, 1, '#1c4a5a');
    // kilau kaca
    px(g, x0 + 4, top + 2, 3, 2, '#ffffff'); px(g, x0 + 8, top + 2, 1, 5, 'rgba(255,255,255,0.6)');
    px(g, x1 - 7, top + 4, 2, 4, 'rgba(214,251,255,0.8)');
    // pecahan cermin di atas
    px(g, 9, 0, 4, 5, '#7ee3e0'); px(g, 10, 0, 2, 3, '#ffffff'); px(g, 9, 0, 1, 2, '#d6fbff');
    // mata
    const ey = sq ? 8 : 7;
    px(g, 7, ey, 2, 2, '#1c4a5a'); px(g, 13, ey, 2, 2, '#1c4a5a');
    px(g, 7, ey, 1, 1, '#ffffff'); px(g, 13, ey, 1, 1, '#ffffff');
    px(g, 10, ey + 3, 2, 1, '#1c4a5a');
  });
}
export function miniSlimeSprite(f) {
  return makeSprite(14, 10, g => {
    const sq = f === 1;
    const top = sq ? 4 : 2, bottom = 8;
    const x0 = sq ? 0 : 2, x1 = sq ? 14 : 12;
    px(g, x0 + 2, top, x1 - x0 - 4, 1, '#1c4a5a');
    for (let y = top + 1; y < bottom; y++) {
      const t = (y - top) / (bottom - top);
      const inset = Math.round(1.5 * (1 - t));
      px(g, x0 + inset, y, x1 - x0 - inset * 2, 1, y < top + 2 ? '#d6fbff' : '#8fd8e8');
    }
    px(g, x0 + 2, bottom, x1 - x0 - 4, 1, '#1c4a5a');
    px(g, x0 + 3, top + 1, 2, 1, '#ffffff');
    const ey = sq ? 6 : 5;
    px(g, 4, ey, 1, 1, '#1c4a5a'); px(g, 8, ey, 1, 1, '#1c4a5a');
    // pecahan mini
    px(g, 6, 0, 2, 3, '#7ee3e0'); px(g, 6, 0, 1, 1, '#ffffff');
  });
}
// ===== Sprite 3 boss unik multi-fase =====
export function ironwoodGuardianSprite(f) {
  return makeSprite(48, 54, g => {
    const b = f === 1 ? 1 : 0;
    // kaki & akar
    px(g, 12, 44, 9, 10, '#4a3a22'); px(g, 27, 44, 9, 10, '#3f301c');
    px(g, 9, 50, 14, 3, '#2e2414'); px(g, 26, 50, 14, 3, '#2e2414');
    px(g, 7, 52, 6, 2, '#3f301c'); px(g, 35, 52, 6, 2, '#3f301c');
    // badan kayu
    px(g, 12, 18, 24, 28, '#6a5638'); px(g, 12, 18, 24, 3, '#8a7048');
    px(g, 12, 40, 24, 6, '#4a3a22');
    // pelat batu dada
    px(g, 15, 22, 18, 14, '#6a6a78'); px(g, 15, 22, 18, 2, '#8a8a9c'); px(g, 15, 34, 18, 2, '#4a4a58');
    // lumut
    px(g, 13, 20, 6, 3, '#4f9a3a'); px(g, 14, 23, 3, 2, '#6fbf4a');
    px(g, 30, 28, 5, 4, '#3f8a2e'); px(g, 28, 18 + b, 6, 3, '#6fbf4a');
    px(g, 20, 38, 8, 3, '#4f9a3a');
    // retakan urat (menyala saat fase 2 lewat overlay)
    px(g, 22, 26, 2, 6, '#7a5a2a'); px(g, 26, 28, 3, 2, '#7a5a2a'); px(g, 18, 30, 3, 2, '#7a5a2a');
    // bahu batu
    px(g, 3, 18 + b, 11, 12, '#5a5a68'); px(g, 3, 18 + b, 11, 2, '#7a7a8c');
    px(g, 34, 18 - b, 11, 12, '#5a5a68'); px(g, 34, 18 - b, 11, 2, '#7a7a8c');
    px(g, 5, 20 + b, 4, 3, '#6fbf4a'); px(g, 39, 21 - b, 4, 3, '#4f9a3a');
    // lengan besar
    px(g, 1, 28 + b, 8, 16, '#5a4628'); px(g, 39, 28 - b, 8, 16, '#5a4628');
    px(g, 0, 40 + b, 10, 8, '#6a6a78'); px(g, 38, 40 - b, 10, 8, '#6a6a78');
    px(g, 2, 42 + b, 3, 2, '#8a8a9c'); px(g, 43, 42 - b, 3, 2, '#8a8a9c');
    // kepala batu
    px(g, 16, 4 + b, 16, 15, '#6a5638'); px(g, 16, 4 + b, 16, 2, '#8a7048');
    px(g, 18, 8 + b, 12, 8, '#6a6a78'); px(g, 18, 8 + b, 12, 1, '#8a8a9c');
    px(g, 20, 11 + b, 3, 3, '#c9a227'); px(g, 25, 11 + b, 3, 3, '#c9a227');
    px(g, 21, 12 + b, 1, 1, '#fff3c4'); px(g, 26, 12 + b, 1, 1, '#fff3c4');
    px(g, 21, 16 + b, 6, 2, '#2e2414');
    // tanduk dahan
    px(g, 14, 2 + b, 3, 6, '#4a3a22'); px(g, 11, 0 + b, 4, 2, '#4a3a22');
    px(g, 31, 2 + b, 3, 6, '#4a3a22'); px(g, 33, 0 + b, 4, 2, '#4a3a22');
    px(g, 17, 0 + b, 3, 5, '#4a3a22'); px(g, 28, 0 + b, 3, 5, '#4a3a22');
    px(g, 10, 0 + b, 2, 2, '#6fbf4a'); px(g, 36, 0 + b, 2, 2, '#6fbf4a');
  });
}
export function magmaWyrmLordSprite(f) {
  return makeSprite(48, 54, g => {
    const b = f === 1 ? 1 : 0;
    // kaki & ekor
    px(g, 12, 44, 10, 10, '#2e2228'); px(g, 26, 44, 10, 10, '#241a20');
    px(g, 10, 50, 14, 3, '#3a2a2e'); px(g, 26, 50, 14, 3, '#3a2a2e');
    px(g, 36, 42, 10, 5, '#3a2a2e'); px(g, 42, 38 - b, 5, 5, '#ff4d1a'); px(g, 44, 36 - b, 3, 3, '#ffd166');
    // badan basal
    px(g, 13, 20, 22, 26, '#3a2a2e'); px(g, 13, 20, 22, 3, '#5a3e40');
    px(g, 13, 40, 22, 6, '#241a20');
    // retakan lava
    px(g, 22, 24, 2, 8, '#ff7a2a'); px(g, 18, 30, 5, 2, '#ff7a2a'); px(g, 24, 34, 5, 2, '#ffb347');
    px(g, 28, 24, 2, 4, '#ffd166'); px(g, 16, 36, 3, 2, '#ff4d1a'); px(g, 30, 38, 3, 2, '#ff4d1a');
    // inti magma
    px(g, 21, 30, 6, 6, '#ff8a3d'); px(g, 22, 31, 4, 4, '#ffe08a'); px(g, 23, 32, 2, 2, '#fffbe6');
    // bahu berduri
    px(g, 4, 18 + b, 11, 12, '#2a2026'); px(g, 4, 18 + b, 11, 2, '#6a4a4a');
    px(g, 33, 18 - b, 11, 12, '#2a2026'); px(g, 33, 18 - b, 11, 2, '#6a4a4a');
    px(g, 6, 15 + b, 3, 4, '#ff4d1a'); px(g, 39, 15 - b, 3, 4, '#ff4d1a');
    px(g, 9, 16 + b, 2, 3, '#ffb347'); px(g, 36, 16 - b, 2, 3, '#ffb347');
    // lengan kiri: perisai bara
    px(g, 38, 28 - b, 8, 12, '#3a2a2e');
    px(g, 36, 25 - b, 12, 18, '#5a1a10');
    px(g, 38, 27 - b, 8, 14, '#c23a1a'); px(g, 39, 28 - b, 6, 12, '#ff6b35');
    px(g, 41, 30 - b, 2, 8, '#ffd166'); px(g, 39, 33 - b, 6, 2, '#ffe08a');
    // lengan kanan: cakar
    px(g, 2, 28 + b, 8, 14, '#3a2a2e'); px(g, 1, 40 + b, 9, 7, '#ff7a2a'); px(g, 2, 41 + b, 7, 5, '#ffb347');
    px(g, 2, 45 + b, 2, 2, '#fff3c4'); px(g, 6, 45 + b, 2, 2, '#fff3c4');
    // kepala raja bara
    px(g, 16, 5 + b, 16, 15, '#4a3034'); px(g, 16, 5 + b, 16, 2, '#7a4a44');
    px(g, 18, 9 + b, 12, 8, '#2a1c20');
    px(g, 20, 11 + b, 3, 2, '#ffd166'); px(g, 25, 11 + b, 3, 2, '#ffd166');
    px(g, 20, 11 + b, 3, 1, '#fffbe6'); px(g, 25, 11 + b, 3, 1, '#fffbe6');
    px(g, 20, 15 + b, 8, 2, '#ff4d1a'); px(g, 21, 17 + b, 1, 2, '#ffe08a'); px(g, 26, 17 + b, 1, 2, '#ffe08a');
    // tanduk melengkung
    px(g, 12, 2 + b, 4, 8, '#d9a441'); px(g, 10, 0 + b, 4, 3, '#ffe08a');
    px(g, 32, 2 + b, 4, 8, '#d9a441'); px(g, 34, 0 + b, 4, 3, '#ffe08a');
    // mahkota api
    px(g, 19, 2 + b, 2, 4, '#ff8a3d'); px(g, 23, 1 + b, 2, 5, '#ffd166'); px(g, 27, 2 + b, 2, 4, '#ff8a3d');
    px(g, 23, 0 + b, 2, 1, '#fffbe6');
  });
}
export function glacialArchonSprite(f) {
  return makeSprite(42, 50, g => {
    const b = f === 1 ? 1 : 0;
    // jubah es melayang
    px(g, 12, 20 + b, 18, 22, '#2a5a8a'); px(g, 12, 20 + b, 18, 3, '#4a8ab8');
    px(g, 10, 38, 22, 6, '#1c3f66');
    // ujung jubah kristal
    px(g, 10, 44, 4, 5, '#a5d8ff'); px(g, 16, 44, 4, 6, '#d6fbff'); px(g, 22, 44, 4, 5, '#a5d8ff'); px(g, 28, 44, 4, 6, '#d6fbff');
    px(g, 15, 43, 1, 2, '#ffffff'); px(g, 21, 43, 1, 2, '#ffffff'); px(g, 29, 43, 1, 2, '#ffffff');
    // trim cyan
    px(g, 14, 30, 14, 2, '#7fe3ff'); px(g, 12, 38, 18, 1, '#7fe3ff');
    // rune dada
    px(g, 19, 24 + b, 4, 4, '#7fe3ff'); px(g, 20, 25 + b, 2, 2, '#e8f7ff');
    px(g, 14, 24 + b, 3, 2, '#a5d8ff'); px(g, 25, 24 + b, 3, 2, '#a5d8ff');
    // lengan & tangan kristal
    px(g, 3, 22 + b, 10, 6, '#3a7ab0'); px(g, 4, 27 + b, 6, 5, '#4a8ab8');
    px(g, 29, 22 - b, 10, 6, '#3a7ab0'); px(g, 32, 27 - b, 6, 5, '#4a8ab8');
    px(g, 2, 21 + b, 4, 4, '#d6fbff'); px(g, 36, 21 - b, 4, 4, '#d6fbff');
    // hood
    px(g, 12, 4 + b, 18, 17, '#2a4a7a'); px(g, 12, 4 + b, 18, 3, '#4a7ab8');
    px(g, 15, 8 + b, 12, 10, '#0f2238');
    px(g, 17, 11 + b, 3, 3, '#7fe3ff'); px(g, 22, 11 + b, 3, 3, '#7fe3ff');
    px(g, 18, 12 + b, 1, 1, '#ffffff'); px(g, 23, 12 + b, 1, 1, '#ffffff');
    // janggut es
    px(g, 18, 17 + b, 2, 4, '#a5d8ff'); px(g, 21, 18 + b, 2, 5, '#d6fbff'); px(g, 24, 17 + b, 2, 4, '#a5d8ff');
    // mahkota kristal
    px(g, 15, 1 + b, 3, 6, '#a5d8ff'); px(g, 15, 1 + b, 1, 3, '#ffffff');
    px(g, 20, 0 + b, 4, 7, '#d6fbff'); px(g, 21, 0 + b, 2, 4, '#ffffff');
    px(g, 26, 1 + b, 3, 6, '#a5d8ff'); px(g, 26, 1 + b, 1, 3, '#ffffff');
    // tongkat kristal
    px(g, 37, 10 - b, 2, 34, '#8a6a3a');
    px(g, 35, 7 - b, 6, 6, '#4ab8e8'); px(g, 36, 8 - b, 4, 4, '#d6fbff'); px(g, 37, 9 - b, 2, 2, '#ffffff');
    // pecahan es mengorbit
    px(g, 1, 14 + (f ? 1 : 0), 3, 3, '#7fe3ff'); px(g, 0, 16 + (f ? 1 : 0), 1, 1, '#ffffff');
    px(g, 39, 12 - (f ? 1 : 0), 2, 3, '#a5d8ff');
  });
}
// Target dummy Training Arena: tiang kayu + kepala jerami + papan target.
export function dummySprite(f, pal) {
  const b = f === 1 ? 1 : 0;
  return makeSprite(20, 26, g => {
    // kaki & tiang
    px(g, 5, 24, 10, 2, '#2a1a10');
    px(g, 9, 12, 2, 12, pal.post); px(g, 9, 12, 1, 12, pal.postHi);
    // palang bahu
    px(g, 3, 11 + b, 14, 2, pal.post); px(g, 3, 11 + b, 14, 1, pal.postHi);
    // kepala jerami + ikat
    px(g, 6, 2, 8, 8, pal.straw); px(g, 6, 2, 8, 1, pal.strawHi); px(g, 6, 8, 8, 2, pal.strawDk);
    px(g, 6, 6, 8, 1, '#7a4a1a');
    // papan target di badan
    px(g, 6, 14, 8, 8, pal.straw); px(g, 6, 14, 8, 1, pal.strawDk);
    px(g, 8, 16, 4, 4, pal.ring); px(g, 9, 17, 2, 2, '#fffdf0');
    // mata
    px(g, 7, 4, 1, 2, '#2a1a10'); px(g, 12, 4, 1, 2, '#2a1a10');
  });
}
export const ENEMY_SPRITES = {
  slime: [slimeSprite(0), slimeSprite(1)],
  goblin: [goblinSprite(0), goblinSprite(1)],
  golem: [golemSprite(0), golemSprite(1)],
  imp: [impSprite(0), impSprite(1)],
  frostBrute: [frostBruteSprite(0), frostBruteSprite(1)],
  cinderShield: [cinderShieldSprite(0), cinderShieldSprite(1)],
  boss: [bossSprite(0), bossSprite(1)],
  bomberImp: [bomberImpSprite(0), bomberImpSprite(1)],
  galeArcher: [galeArcherSprite(0), galeArcherSprite(1)],
  leechShaman: [leechShamanSprite(0), leechShamanSprite(1)],
  mirrorSlime: [mirrorSlimeSprite(0), mirrorSlimeSprite(1)],
  miniSlime: [miniSlimeSprite(0), miniSlimeSprite(1)],
  dummy: [dummySprite(0, { post: '#6a4a2a', postHi: '#8a6a3a', straw: '#d9c27a', strawDk: '#a88a4a', strawHi: '#f0e0a8', ring: '#c23a3a' }), dummySprite(1, { post: '#6a4a2a', postHi: '#8a6a3a', straw: '#d9c27a', strawDk: '#a88a4a', strawHi: '#f0e0a8', ring: '#c23a3a' })],
  dummyFrost: [dummySprite(0, { post: '#3a4a6a', postHi: '#5a6a8a', straw: '#bfe4ff', strawDk: '#7fb0d0', strawHi: '#e8f7ff', ring: '#38bdf8' }), dummySprite(1, { post: '#3a4a6a', postHi: '#5a6a8a', straw: '#bfe4ff', strawDk: '#7fb0d0', strawHi: '#e8f7ff', ring: '#38bdf8' })],
  dummyCinder: [dummySprite(0, { post: '#4a2a24', postHi: '#6a3a30', straw: '#d98a5a', strawDk: '#a05a34', strawHi: '#ffb347', ring: '#ff6b35' }), dummySprite(1, { post: '#4a2a24', postHi: '#6a3a30', straw: '#d98a5a', strawDk: '#a05a34', strawHi: '#ffb347', ring: '#ff6b35' })],
  ironwoodGuardian: [ironwoodGuardianSprite(0), ironwoodGuardianSprite(1)],
  magmaWyrmLord: [magmaWyrmLordSprite(0), magmaWyrmLordSprite(1)],
  glacialArchon: [glacialArchonSprite(0), glacialArchonSprite(1)]
};
for (const type in ENEMY_SPRITES) {
  SPRITES.enemy[type] = {
    frames: ENEMY_SPRITES[type],
    white: ENEMY_SPRITES[type].map(whiteVersion)
  };
}
export function impHandPos(e, q) {
  const f = e.face || 1;
  return { x: e.x + f * (8 + q * 5), y: e.y - 6 - q * 2 };
}
export function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
export const floorCanvas = offCanvas(W, H);
export const prevFloorCanvas = offCanvas(W, H);
export function setBiome(id, instant = false) {
  if (!BIOMES[id]) id = 'moss_dungeon';
  if (G.biome === id && !instant) return;
  if (!instant && G.biome && G.biome !== id) {
    // Crossfade halus: simpan lantai lama, bangun lantai baru.
    prevFloorCanvas.g.clearRect(0, 0, W, H);
    prevFloorCanvas.g.drawImage(floorCanvas.c, 0, 0);
    G.biomeFadeT = 1;
  } else {
    G.biomeFadeT = 0;
  }
  G.biome = id;
  buildFloor();
}
export function buildFloor() {
  const bm = BIOMES[G.biome] || BIOMES.moss_dungeon;
  const P = bm.floor;
  const g = floorCanvas.g;
  const rng = mulberry32(20251217);
  g.fillStyle = P.base; g.fillRect(0, 0, W, H);
  const x0 = 40, y0 = 40, x1 = W - 40, y1 = H - 40;
  for (let y = y0; y < y1; y += 32) {
    for (let x = x0; x < x1; x += 32) {
      const v = rng();
      const sh = 34 + Math.floor(v * 11);
      const rr = Math.max(0, sh + P.tint[0]), gg = Math.max(0, sh + P.tint[1]), bb = Math.max(0, sh + P.tint[2]);
      g.fillStyle = `rgb(${rr},${gg},${bb})`;
      g.fillRect(x, y, 32, 32);
      g.fillStyle = P.grout;
      g.fillRect(x, y, 32, 1); g.fillRect(x, y, 1, 32);
      g.fillStyle = P.highlight;
      g.fillRect(x + 1, y + 1, 30, 1);
      if (v > 0.76) {
        g.strokeStyle = P.crack; g.lineWidth = 1;
        const cx = x + 8 + Math.floor(rng() * 16), cy = y + 8 + Math.floor(rng() * 16);
        g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 4, cy + 5); g.lineTo(cx + 2, cy + 9); g.stroke();
      }
      if (v < P.detailChance) {
        const dx = x + 2 + (rng() * 10 | 0), dy2 = y + 20 + (rng() * 6 | 0);
        if (P.detailMode === 'moss') {
          g.fillStyle = P.detail;
          g.fillRect(dx, dy2, 3 + (rng() * 4 | 0), 2);
        } else if (P.detailMode === 'ember') {
          g.fillStyle = P.detail;
          g.fillRect(dx, dy2, 4 + (rng() * 5 | 0), 2);
          g.fillStyle = 'rgba(255,180,90,0.45)';
          g.fillRect(dx + 1, dy2, 2, 1);
        } else {
          g.fillStyle = P.detail;
          g.fillRect(dx, dy2, 2, 3 + (rng() * 3 | 0));
          g.fillStyle = 'rgba(255,255,255,0.35)';
          g.fillRect(dx, dy2, 1, 1);
        }
      }
      if (P.emberVein && v > 0.9) {
        g.fillStyle = P.emberVein;
        g.fillRect(x + 6 + (rng() * 18 | 0), y + 8 + (rng() * 18 | 0), 3 + (rng() * 6 | 0), 1);
      }
      if (P.frostRim && v > 0.55) {
        g.fillStyle = P.frostRim;
        g.fillRect(x + 1, y + 1, 30, 1);
        g.fillRect(x + 1, y + 1, 1, 30);
      }
    }
  }
  // lingkaran rune di tengah arena
  const cx = W / 2, cy = H / 2;
  g.save();
  g.strokeStyle = P.rune;
  g.lineWidth = 2;
  g.beginPath(); g.arc(cx, cy, 150, 0, TAU); g.stroke();
  g.beginPath(); g.arc(cx, cy, 130, 0, TAU); g.stroke();
  g.lineWidth = 1;
  g.beginPath(); g.arc(cx, cy, 110, 0, TAU); g.stroke();
  for (let i = 0; i < 16; i++) {
    const a = i * TAU / 16;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * 132, cy + Math.sin(a) * 132);
    g.lineTo(cx + Math.cos(a + 0.1) * 148, cy + Math.sin(a + 0.1) * 148);
    g.stroke();
  }
  g.strokeStyle = P.runeInner;
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + i * TAU * 2 / 6;
    const x = cx + Math.cos(a) * 100, y = cy + Math.sin(a) * 100;
    if (i) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.closePath(); g.stroke();
  g.restore();

  // dinding batu keliling
  g.fillStyle = P.wallBase;
  g.fillRect(0, 0, W, 40); g.fillRect(0, H - 40, W, 40);
  g.fillRect(0, 0, 40, H); g.fillRect(W - 40, 0, 40, H);
  const wt = P.wallTint;
  const block = (x, y, w, h) => {
    const v = rng();
    g.fillStyle = `rgb(${22 + (v * 8 | 0) + wt[0]},${22 + (v * 8 | 0) + wt[1]},${34 + (v * 10 | 0) + wt[2]})`;
    g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(255,255,255,0.05)';
    g.fillRect(x + 1, y + 1, w - 2, 1);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(x, y + h - 1, w, 1);
  };
  for (let x = 0; x < W; x += 48) {
    block(x + 2, 2, 44, 17); block(x + 2, 21, 44, 17);
    block(x + 2, H - 38, 44, 17); block(x + 2, H - 19, 44, 17);
  }
  for (let y = 40; y < H - 40; y += 40) {
    block(2, y + 2, 17, 36); block(21, y + 2, 17, 36);
    block(W - 38, y + 2, 17, 36); block(W - 19, y + 2, 17, 36);
  }
  g.fillStyle = 'rgba(140,160,220,0.10)';
  g.fillRect(40, 40, W - 80, 2); g.fillRect(40, H - 42, W - 80, 2);
  g.fillRect(40, 40, 2, H - 80); g.fillRect(W - 42, 40, 2, H - 80);
  const grd = g.createLinearGradient(0, 40, 0, 90);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(40, 40, W - 80, 50);
  const grd2 = g.createLinearGradient(0, H - 40, 0, H - 90);
  grd2.addColorStop(0, 'rgba(0,0,0,0.45)'); grd2.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd2; g.fillRect(40, H - 90, W - 80, 50);

  // pilar rusak dekoratif
  const pil = P.pillar;
  const pillar = (x, y) => {
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath(); g.ellipse(x, y + 26, 24, 8, 0, 0, TAU); g.fill();
    g.fillStyle = pil[0]; g.fillRect(x - 15, y - 46, 30, 72);
    g.fillStyle = pil[1]; g.fillRect(x - 15, y - 46, 30, 4);
    g.fillStyle = pil[2]; g.fillRect(x + 8, y - 46, 7, 72);
    g.fillStyle = pil[3]; g.fillRect(x - 19, y - 50, 38, 6); g.fillRect(x - 19, y + 20, 38, 8);
    g.fillStyle = P.vine; g.fillRect(x - 12, y - 20, 6, 10); g.fillRect(x + 4, y + 4, 5, 7);
    g.strokeStyle = 'rgba(10,10,18,0.7)';
    g.beginPath(); g.moveTo(x - 6, y - 30); g.lineTo(x - 2, y - 18); g.lineTo(x - 8, y - 8); g.stroke();
  };
  pillar(95, 300);
  pillar(W - 95, 300);
  // aksen sudut (tanaman rambat / retakan / es)
  g.strokeStyle = P.vine; g.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.moveTo(40, 120 + i * 12);
    g.quadraticCurveTo(60 + i * 3, 140 + i * 14, 52 + i * 2, 175 + i * 12);
    g.stroke();
  }
}
buildFloor();
buildFloor();
export function drawTorches() {
  const tc = (BIOMES[G.biome] || BIOMES.moss_dungeon).torch;
  for (const t of TORCHES) {
    ctx.fillStyle = '#2a1c12';
    ctx.fillRect(t.x - 3, t.y, 6, 18);
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(t.x - 6, t.y + 14, 12, 4);
    ctx.fillStyle = '#3a2414';
    ctx.fillRect(t.x - 6, t.y + 17, 12, 2);
    const fl = Math.sin(G.time * 14 + t.seed) * 2;
    const fl2 = Math.sin(G.time * 20 + t.seed * 2) * 1.5;
    ctx.fillStyle = tc.outer;
    ctx.fillRect(t.x - 7, t.y - 12 + fl * 0.4, 14, 14);
    ctx.fillStyle = tc.mid;
    ctx.fillRect(t.x - 5, t.y - 16 + fl2 * 0.5, 10, 14);
    ctx.fillStyle = tc.core;
    ctx.fillRect(t.x - 3, t.y - 13 + fl, 6, 10);
    ctx.fillStyle = tc.white;
    ctx.fillRect(t.x - 1, t.y - 8 + fl2, 2, 5);
  }
}
export const lightCanvas = offCanvas(W, H);
export function renderLighting() {
  const l = lightCanvas.g;
  l.globalCompositeOperation = 'source-over';
  l.clearRect(0, 0, W, H);
  l.fillStyle = 'rgba(5,6,16,0.46)';
  l.fillRect(0, 0, W, H);
  l.globalCompositeOperation = 'destination-out';
  for (const t of TORCHES) {
    const fl = 1 + Math.sin(G.time * 9 + t.seed) * 0.06;
    const rad = 150 * fl;
    const grd = l.createRadialGradient(t.x, t.y - 6, 4, t.x, t.y - 6, rad);
    grd.addColorStop(0, 'rgba(0,0,0,1)');
    grd.addColorStop(0.55, 'rgba(0,0,0,0.7)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    l.fillStyle = grd;
    l.beginPath(); l.arc(t.x, t.y - 6, rad, 0, TAU); l.fill();
  }
  if (G.player) {
    const grd = l.createRadialGradient(G.player.x, G.player.y, 6, G.player.x, G.player.y, 185);
    grd.addColorStop(0, 'rgba(0,0,0,1)');
    grd.addColorStop(0.6, 'rgba(0,0,0,0.65)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    l.fillStyle = grd;
    l.beginPath(); l.arc(G.player.x, G.player.y, 185, 0, TAU); l.fill();
  }
  for (const z of G.zones) {
    const grd = l.createRadialGradient(z.x, z.y, 4, z.x, z.y, z.r);
    grd.addColorStop(0, 'rgba(0,0,0,0.9)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    l.fillStyle = grd;
    l.beginPath(); l.arc(z.x, z.y, z.r, 0, TAU); l.fill();
  }
  l.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightCanvas.c, 0, 0);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const tglow = (BIOMES[G.biome] || BIOMES.moss_dungeon).torch.glow;
  for (const t of TORCHES) {
    const grd = ctx.createRadialGradient(t.x, t.y - 4, 2, t.x, t.y - 4, 100);
    grd.addColorStop(0, 'rgba(' + tglow + ',0.16)');
    grd.addColorStop(1, 'rgba(' + tglow + ',0)');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(t.x, t.y - 4, 100, 0, TAU); ctx.fill();
  }
  for (const z of G.zones) {
    const cols = PARTICLE_COLORS[z.kind] || PARTICLE_COLORS.steam;
    const grd = ctx.createRadialGradient(z.x, z.y, 2, z.x, z.y, z.r);
    grd.addColorStop(0, rgba(cols[0], 0.12));
    grd.addColorStop(1, rgba(cols[0], 0));
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.fill();
  }
  // Proyektil: lantai di sekitarnya ikut berpendar sesuai elemen.
  for (const pr of G.projectiles) {
    const cols = PARTICLE_COLORS[pr.kind] || PARTICLE_COLORS.fire;
    const rad = 26 + pr.r * 2.2;
    const grd = ctx.createRadialGradient(pr.x, pr.y, 1, pr.x, pr.y, rad);
    grd.addColorStop(0, rgba(cols[0], 0.15));
    grd.addColorStop(0.55, rgba(cols[1] || cols[0], 0.07));
    grd.addColorStop(1, rgba(cols[0], 0));
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(pr.x, pr.y, rad, 0, TAU); ctx.fill();
  }
  // Orb Q/W/E/R di atas karakter.
  if (G.player) {
    const p = G.player;
    for (let i = 0; i < Math.min(3, p.queue.length); i++) {
      const E = ELEMENTS[p.queue[i]];
      if (!E) continue;
      const a = G.time * 2 + i * TAU / 3 - Math.PI / 2;
      const ox = p.x + Math.cos(a) * 26, oy = p.y - 30 + Math.sin(a) * 8;
      const grd = ctx.createRadialGradient(ox, oy, 0.5, ox, oy, 12);
      grd.addColorStop(0, rgba(E.light, 0.28));
      grd.addColorStop(1, rgba(E.color, 0));
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(ox, oy, 12, 0, TAU); ctx.fill();
    }
  }
  // Ledakan: pendaran lantai mengikuti radius.
  for (const ef of G.effects) {
    if (ef.draw !== 'blast') continue;
    const R = ef.r || 60;
    const k = clamp(ef.life / ef.maxLife, 0, 1);
    const grd = ctx.createRadialGradient(ef.x, ef.y, 2, ef.x, ef.y, R * 1.1);
    grd.addColorStop(0, rgba(ef.col || '#ffd166', 0.22 * k));
    grd.addColorStop(1, rgba(ef.col || '#ffd166', 0));
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(ef.x, ef.y, R * 1.1, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
// ---------------------------------------------------------------- ikon elemen
// Grid pixel art 8x8: o=outline gelap, b=body, l=light, w=highlight, d=shadow.
const ELEMENT_ICONS = {
  Q: [
    '....o...',
    '...obo..',
    '...obo..',
    '..obbo..',
    '..obbo..',
    '.obwbbo.',
    'obwwbbo.',
    '.ooooo..'
  ],
  W: [
    '...oo...',
    '..obbo..',
    '..obbo..',
    '.obbbbo.',
    '.obwbbo.',
    'obbbwbo.',
    '.obbbbo.',
    '..oooo..'
  ],
  E: [
    '........',
    '..oooo..',
    '.olllbo.',
    'olllbbbo',
    'olllbbbo',
    'obbbbddo',
    '.obbddo.',
    '..oooo..'
  ],
  R: [
    '..oooo..',
    '.obbbo..',
    'obo.obo.',
    '.o...obo',
    '..oooobo',
    '.obbbo..',
    'obo.....',
    '.o......'
  ]
};
const ICON_PAL = {
  Q: { o: '#3a1206', b: '#ff6b35', l: '#ffb347', w: '#fffdf0' },
  W: { o: '#0b1a2a', b: '#4dabf7', l: '#a5d8ff', w: '#ffffff' },
  E: { o: '#1a1008', b: '#8b5e34', l: '#f2d58a', d: '#3b2512' },
  R: { o: '#0f2a1a', b: '#7ee34a', l: '#d6ff9e', w: '#f0ffe0' }
};
function drawIconGrid(grid, pal, cx, cy, size) {
  const n = grid.length;
  const cell = size / n;
  const x0 = cx - size / 2, y0 = cy - size / 2;
  for (let ry = 0; ry < n; ry++) {
    const row = grid[ry];
    for (let cxi = 0; cxi < row.length; cxi++) {
      const ch = row[cxi];
      if (ch === '.') continue;
      ctx.fillStyle = pal[ch] || pal.b;
      ctx.fillRect(Math.floor(x0 + cxi * cell), Math.floor(y0 + ry * cell), Math.ceil(cell), Math.ceil(cell));
    }
  }
}
export function drawElementIcon(el, cx, cy, size) {
  // Ikon pixel dari assets; fallback ke ikon prosedural lama bila belum/gagal load.
  const iconName = el === 'Q' ? 'fire1' : el === 'W' ? 'water1' : el === 'E' ? 'earth1' : el === 'R' ? 'attack1' : null;
  if (drawIcon(iconName, cx, cy, size * 1.15)) return;
  const grid = ELEMENT_ICONS[el];
  if (!grid) return;
  drawIconGrid(grid, ICON_PAL[el], cx, cy, size);
}
const COMBO_ICONS = {
  QW: { grid: [
    '........',
    '...ooo..',
    '..obbbo.',
    '.obbbbbo',
    'obbbbbbo',
    'obbbbbbo',
    '.ossssso',
    '........'
  ], pal: { o: '#5a6a7a', b: '#e6edf5', s: '#aab8c8' } },
  WR: { grid: [
    '...o....',
    '..owo...',
    '.owwbo..',
    'owwbbbo.',
    '.owbbo..',
    '..obo...',
    '...o....',
    '........'
  ], pal: { o: '#0b1a2a', w: '#ffffff', b: '#7fd4ff' } },
  WWW: { grid: [
    '........',
    '..oo....',
    '.obbo...',
    'obbbbo..',
    'owbbbbo.',
    '.ooobbo.',
    '...oooo.',
    '........'
  ], pal: { o: '#0b1a2a', b: '#4dabf7', w: '#d6fbff' } },
  QER: { grid: [
    '....oo..',
    '...obbo.',
    '..obbbbo',
    '.obbbbo.',
    'obbbbo..',
    '.obbo...',
    '..oo....',
    '........'
  ], pal: { o: '#3a1206', b: '#ff8a3d', w: '#ffe08a' } }
};
function drawTypeBadge(badge, x, y) {
  if (badge === 'aoe') {
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(x, y, 2.5, 0, TAU); ctx.fill();
  } else if (badge === 'splash') {
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, 2.5, 0, TAU); ctx.stroke();
  } else {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x - 3, y, 7, 1); ctx.fillRect(x, y - 3, 1, 7);
  }
}
// Ikon mini spell: 1-elemen = ikon dasar; 2/3-elemen = ikon gabungan + badge tipe.
export function drawSpellIcon(els, cx, cy, size, badge = 'single') {
  const order = ['Q', 'W', 'E', 'R'];
  const uniq = Array.from(new Set(els)).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const key = uniq.join('');
  const combo = COMBO_ICONS[key];
  if (combo) {
    drawIconGrid(combo.grid, combo.pal, cx, cy, size);
  } else if (key === 'QE') {
    drawElementIcon('E', cx, cy, size);
    // retakan lava menyala
    ctx.fillStyle = '#ff8a3d';
    const u = size / 8;
    ctx.fillRect(Math.floor(cx - u * 1.5), Math.floor(cy), Math.max(1, Math.ceil(u)), Math.max(1, Math.ceil(u)));
    ctx.fillRect(Math.floor(cx + u * 0.5), Math.floor(cy + u), Math.max(1, Math.ceil(u)), Math.max(1, Math.ceil(u)));
    ctx.fillStyle = '#ffe08a';
    ctx.fillRect(Math.floor(cx - u * 0.5), Math.floor(cy + u * 0.5), Math.max(1, Math.ceil(u * 0.6)), Math.max(1, Math.ceil(u * 0.6)));
  } else {
    drawElementIcon(uniq[0] || 'Q', cx, cy, size);
    // Titik elemen kedua/ketiga di sudut kanan bawah.
    for (let i = 1; i < uniq.length; i++) {
      const E = ELEMENTS[uniq[i]];
      const px2 = Math.round(cx + size * 0.28 + (i - 1) * 4);
      const py2 = Math.round(cy + size * 0.28);
      ctx.fillStyle = '#0f0a14';
      ctx.fillRect(px2 - 1, py2 - 1, 4, 4);
      ctx.fillStyle = E ? E.color : '#ffffff';
      ctx.fillRect(px2, py2, 2, 2);
    }
  }
  drawTypeBadge(badge, cx + size * 0.42, cy + size * 0.42);
}
export function drawOrb(x, y, el, r) {
  if (el) {
    const E = ELEMENTS[el];
    const grd = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r + 2);
    grd.addColorStop(0, E.light);
    grd.addColorStop(0.55, E.color);
    grd.addColorStop(1, rgba(E.color, 0.25));
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(x, y, r + 2, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(Math.round(x - r * 0.4), Math.round(y - r * 0.5), 2, 2);
  } else {
    ctx.fillStyle = 'rgba(12,12,22,0.75)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(120,140,180,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  }
}
export function drawMoveMarker() {
  if (!G.player || !G.player.moveTarget || G.state !== 'playing') return;
  const t = G.player.moveTarget;
  const a = 0.4 + Math.sin(G.time * 8) * 0.2;
  ctx.strokeStyle = `rgba(126,240,208,${a})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(t.x, t.y, 8 + Math.sin(G.time * 5) * 2, 0, TAU); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(t.x - 5, t.y); ctx.lineTo(t.x + 5, t.y);
  ctx.moveTo(t.x, t.y - 5); ctx.lineTo(t.x, t.y + 5);
  ctx.stroke();
}
const BLADE_TIP = { right: [17, -5], left: [-17, -5], down: [14, 6], up: [6, -19] };
export function drawPlayer() {
  const p = G.player;
  const s = 2;
  const frames = (p.classId === 'spellblade' ? SPRITES.blade : SPRITES.wizard)[p.facing];
  const fi = p.moving ? [0, 1, 2, 1][Math.floor(p.walkT * 9) % 4] : 0;
  const spr = frames[fi];
  const w = spr.width * s, h = spr.height * s;

  // Siluet jejak dash: paling pudar di titik awal, memudar 0,25 dtk.
  for (let i = 0; i < p.dashTrail.length; i++) {
    const g = p.dashTrail[i];
    const tspr = (p.classId === 'spellblade' ? SPRITES.blade : SPRITES.wizard)[g.facing][0];
    const tw = tspr.width * s, th = tspr.height * s;
    ctx.globalAlpha = (0.12 + 0.28 * (i / Math.max(1, p.dashTrail.length - 1))) * (g.life / g.maxLife);
    ctx.drawImage(tspr, Math.round(g.x - tw / 2), Math.round(g.y - th + 15), tw, th);
  }
  ctx.globalAlpha = 1;

  // Kabut Dingin: lingkaran aura tipis di sekitar pemain.
  if (p.upgrades.has('coldAura')) {
    ctx.strokeStyle = 'rgba(165,216,255,' + (0.14 + Math.sin(G.time * 2) * 0.04) + ')';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(p.x, p.y, 70, 0, TAU); ctx.stroke();
  }

  // Bayangan oval semi-transparan di bawah kaki saja (bukan kotak).
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(Math.floor(p.x), Math.floor(p.y + 13), 14, 5, 0, 0, TAU); ctx.fill();

  // Hentakan balik badan saat melepas sihir (hanya visual).
  const kick = p.castKick || 0;
  const recoilK = clamp((p.boltRecoilT || 0) / 0.1, 0, 1);
  const rAng = p.boltRecoilAng !== undefined ? p.boltRecoilAng : (p.castAng || 0);
  const kx = -Math.cos(p.castAng || 0) * 4 * kick - Math.cos(rAng) * (p.muzzleKind === 'earth' ? 2 : p.muzzleKind === 'fireball' ? 2.6 : 1.8) * recoilK;
  const ky = -Math.sin(p.castAng || 0) * 2.4 * kick - Math.sin(rAng) * (p.muzzleKind === 'earth' ? 1.4 : p.muzzleKind === 'fireball' ? 1.8 : 1.2) * recoilK;
  // Earth Splitter: lompatan singkat (visual).
  const hop = (p.hopT || 0) > 0 ? Math.sin(Math.min(1, 1 - p.hopT / 0.24) * Math.PI) * 16 : 0;
  ctx.globalAlpha = (p.invuln > 0 && Math.floor(G.time * 20) % 2 === 0) ? 0.4 : 1;
  // Idle breathing + walk bobbing + recoil cast (visual only, hitbox tetap di kaki).
  const walkBob = p.moving ? Math.abs(Math.sin(p.walkT * 9)) : 0;
  const idleBob = p.moving ? 0 : Math.sin(G.time * 2.6) * 1.2;
  const breathe = p.moving ? 0 : Math.sin(G.time * 2.6) * 0.012;
  const ssy = 1 + walkBob * 0.04 + breathe + (p.castKick || 0) * 0.08;
  const ssx = 1 - (ssy - 1) * 0.62;
  // Dark outline 1px mengikuti bentuk sprite (bukan bounding box).
  if (p.classId !== 'spellblade') {
    const sil = tintSprite(spr, '#120b18');
    ctx.save();
    ctx.globalAlpha = (p.invuln > 0 && Math.floor(G.time * 20) % 2 === 0) ? 0.25 : 0.85;
    ctx.translate(Math.round(p.x + kx), Math.round(p.y + 15 + ky - hop - idleBob));
    if (p.moving) { const tilt = Math.sin(p.walkT * 9) * 0.045 * (p.facing === 'left' ? -1 : p.facing === 'right' ? 1 : 0.35); ctx.rotate(tilt); }
    ctx.scale(ssx, ssy);
    for (const o of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]]) {
      ctx.drawImage(sil, Math.floor(-w / 2 + o[0]), Math.floor(-h + o[1]), w, h);
    }
    ctx.restore();
  }
  ctx.save();
  ctx.translate(Math.round(p.x + kx), Math.round(p.y + 15 + ky - hop - idleBob));
  if (p.moving) { const tilt = Math.sin(p.walkT * 9) * 0.045 * (p.facing === 'left' ? -1 : p.facing === 'right' ? 1 : 0.35); ctx.rotate(tilt); }
  ctx.scale(ssx, ssy);
  ctx.drawImage(spr, -w / 2, -h, w, h);
  // Hit flash putih penuh (2 frame) saat kena damage - hanya di piksel sprite.
  if ((p.flash || 0) > 0) {
    const prevA = ctx.globalAlpha;
    ctx.globalAlpha = Math.min(1, (p.flash || 0) / 0.05) * 0.95;
    ctx.drawImage(tintSprite(spr, '#ffffff'), -w / 2, -h, w, h);
    ctx.globalAlpha = prevA;
  }
  ctx.restore();
  // Jubah: potongan kain yang tertinggal di belakang arah lari (secondary motion).
  if (p.moving && p.classId !== 'spellblade') {
    const sway = Math.sin(p.walkT * 9) * 2;
    const back = p.facing === 'right' ? -1 : p.facing === 'left' ? 1 : 0;
    const rbx = Math.round(p.x + back * (w * 0.28) + sway);
    const rby = Math.round(p.y + 15 - h * 0.28);
    ctx.fillStyle = 'rgba(70,60,140,0.85)';
    ctx.fillRect(rbx, rby, 3, 8);
    ctx.fillStyle = 'rgba(120,110,190,0.7)';
    ctx.fillRect(rbx - back * 2, rby + 6, 2, 5);
  }
  ctx.globalAlpha = 1;

  // Aksen Alchemist kecil (botol ramuan di pinggang + glint topi) - visual only.
  if (p.classId !== 'spellblade') {
    const idleBob2 = p.moving ? 0 : Math.sin(G.time * 2.6) * 1.2;
    const by = Math.round(p.y - hop - idleBob2);
    const qLast = p.queue.length ? p.queue[p.queue.length - 1] : null;
    // botol ramuan
    ctx.fillStyle = '#2a1a12'; ctx.fillRect(Math.round(p.x+7), by-2, 4, 6);
    ctx.fillStyle = qLast ? ELEMENTS[qLast].color : '#57e6b0'; ctx.fillRect(Math.round(p.x+8), by, 2, 3);
    ctx.fillStyle = '#d8cfae'; ctx.fillRect(Math.round(p.x+8), by-3, 2, 1);
    // glint topi
    ctx.fillStyle = 'rgba(255,253,240,0.65)'; ctx.fillRect(Math.round(p.x-2), by-40, 2, 2);
  }
  // Bilah Spellblade menyala mengikuti Core+Edge (dual-infusion).
  if (p.classId === 'spellblade') {
    const core = (p.bladeCore && ELEMENTS[p.bladeCore]) ? p.bladeCore : ((p.activeElement && ELEMENTS[p.activeElement]) ? p.activeElement : 'Q');
    const edge = (p.bladeEdge && ELEMENTS[p.bladeEdge]) ? p.bladeEdge : core;
    const C = ELEMENTS[core], E = ELEMENTS[edge];
    const dual = core !== edge;
    const tip = BLADE_TIP[p.facing] || BLADE_TIP.down;
    const gx = p.x + tip[0], gy = p.y + tip[1];
    const flash = Math.max(p.stanceFlash || 0, p.finisherFlash || 0) / 0.28;
    const pu = 0.6 + Math.sin(G.time * 8) * 0.4;
    const rad = 10 + pu * 3 + flash * 10;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const grd = ctx.createRadialGradient(gx, gy, 0.5, gx, gy, rad);
    grd.addColorStop(0, rgba(E.light, Math.min(1, 0.55 + pu * 0.25 + flash * 0.3)));
    grd.addColorStop(0.5, rgba((dual ? C : E).color, 0.35 + flash * 0.2));
    grd.addColorStop(1, rgba(C.color, 0));
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(gx, gy, rad, 0, TAU); ctx.fill();
    // Kilau bilah: core di pangkal/tengah, edge di ujung tajam.
    const hx = p.x + tip[0] * 0.35, hy = p.y + tip[1] * 0.35;
    const mx = lerp(hx, gx, 0.55), my = lerp(hy, gy, 0.55);
    ctx.strokeStyle = rgba(C.light, 0.55 + flash * 0.25);
    ctx.lineWidth = 2 + (dual ? 0 : flash);
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(mx, my); ctx.stroke();
    ctx.strokeStyle = rgba(E.light, 0.72 + flash * 0.35);
    ctx.lineWidth = 2.2 + flash;
    ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(gx, gy); ctx.stroke();
    ctx.strokeStyle = rgba('#ffffff', 0.35 + flash * 0.4);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(lerp(mx, gx, 0.2), lerp(my, gy, 0.2)); ctx.lineTo(gx, gy); ctx.stroke();
    // Percikan elemen di ujung bilah (campur core/edge).
    if (Math.random() < 0.35 + flash * 0.5) {
      ctx.fillStyle = rgba(Math.random() < 0.35 ? '#ffffff' : (Math.random() < 0.5 ? E.light : C.light), 0.75);
      ctx.fillRect(Math.round(gx + rand(-5, 5)), Math.round(gy + rand(-5, 5)), 2, 2);
    }
    ctx.restore();
  }
  // Fury 3 bar di atas kepala Spellblade (berlian).
  if (p.classId === 'spellblade') {
    const core = (p.bladeCore && ELEMENTS[p.bladeCore]) ? p.bladeCore : ((p.activeElement && ELEMENTS[p.activeElement]) ? p.activeElement : 'Q');
    const edge = (p.bladeEdge && ELEMENTS[p.bladeEdge]) ? p.bladeEdge : core;
    const I = ELEMENTS[edge] || ELEMENTS.Q;
    const fy = p.y - 46 - hop;
    const maxF = p.furyMax || 3;
    for (let i = 0; i < maxF; i++) {
      const on = i < (p.fury || 0);
      const dx = p.x + (i - (maxF - 1) / 2) * 10;
      const full = (p.fury || 0) >= maxF;
      ctx.save();
      ctx.translate(Math.round(dx), Math.round(fy));
      ctx.rotate(Math.PI / 4);
      if (on) {
        ctx.fillStyle = full ? '#ffe08a' : I.light;
        ctx.fillRect(-3, -3, 6, 6);
        if (full) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = rgba('#ffd166', 0.25 + 0.2 * Math.sin(G.time * 10));
          ctx.fillRect(-5, -5, 10, 10);
        }
      } else {
        ctx.fillStyle = 'rgba(8,8,16,0.75)';
        ctx.fillRect(-3, -3, 6, 6);
        ctx.strokeStyle = 'rgba(200,210,240,0.45)';
        ctx.lineWidth = 1;
        ctx.strokeRect(-3, -3, 6, 6);
      }
      ctx.restore();
    }
  }
  if (p.classId !== 'spellblade') {
    for (let i = 0; i < 3; i++) {
      const a = G.time * 2 + i * TAU / 3 - Math.PI / 2;
      drawOrb(p.x + Math.cos(a) * 26, p.y - 30 + Math.sin(a) * 8, i < p.queue.length ? p.queue[i] : null, 6 * (1 + 0.35 * Math.max(0, (p.pop[i] || 0)) / 0.18));
    }
  }
  // Aura tipis saat 3 slot penuh: tanda sihir siap tanpa melihat HUD. (Alchemist)
  if (p.classId !== 'spellblade' && p.queue.length >= 3) {
    const pu = 0.6 + Math.sin(G.time * 6) * 0.4;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba('#ffe9a8', 0.25 + pu * 0.2);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(p.x, p.y - 6, 26 + pu * 4, 0, TAU); ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = G.time * 3 + i * TAU / 4;
      ctx.fillStyle = i % 2 ? '#ffe9a8' : '#e8c46a';
      ctx.fillRect(Math.round(p.x + Math.cos(a) * (30 + pu * 4)), Math.round(p.y - 6 + Math.sin(a) * 14), 2, 2);
    }
    ctx.restore();
  }
  // Counter combo saat satu sihir mengenai banyak musuh.
  if (G.comboN >= 3 && G.comboT > 0) {
    const k = Math.min(1, G.comboPop);
    label('COMBO x' + G.comboN, p.x, p.y - 58 - k * 6, 10 + Math.round(k * 3), '#ffd166', 'center');
  }
  if (p.shield > 0) {
    ctx.strokeStyle = 'rgba(126,240,208,' + (0.45 + Math.sin(G.time * 4) * 0.2) + ')';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, 22, 0, TAU); ctx.stroke();
  }
  if (p.classId === 'spellblade' && (p.stanceFlash || 0) > 0) {
    // Kilau ganti stance: cincin elemen mekar cepat dari pedang.
    const k = clamp(1 - (p.stanceFlash || 0) / 0.28, 0, 1);
    const E = ELEMENTS[p.activeElement] || ELEMENTS.Q;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(E.light, (1 - k) * 0.8);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y - 4, 12 + k * 30, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgba('#ffffff', (1 - k) * 0.4);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(p.x, p.y - 4, 8 + k * 20, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  if (p.classId !== 'spellblade') {
    // Ujung kristal tongkat menyala mengikuti elemen terakhir di Kuali.
    const tip0 = STAFF_TIP[p.facing] || STAFF_TIP.down;
    const tx0 = Math.round(p.x + tip0[0] + (p.castKick ? -Math.cos(p.castAng||0)*4*p.castKick : 0));
    const ty0 = Math.round(p.y + tip0[1] + (p.castKick ? -Math.sin(p.castAng||0)*2.4*p.castKick : 0));
    const lastEl = p.queue.length ? p.queue[p.queue.length - 1] : null;
    const tipCol = lastEl ? ELEMENTS[lastEl].light : 'rgba(210,215,235,0.55)';
    const pu = 0.5 + Math.sin(G.time * 6) * 0.5;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const rg = ctx.createRadialGradient(tx0,ty0,0,tx0,ty0,8+pu*3);
    rg.addColorStop(0, lastEl ? '#fffdf0' : 'rgba(255,255,255,0.35)');
    rg.addColorStop(0.45, tipCol);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(tx0,ty0,8+pu*3,0,TAU); ctx.fill();
    ctx.fillStyle = tipCol; ctx.fillRect(tx0-1, ty0-1, 2, 2);
    ctx.restore();
    // 3 elemen penuh (Overcharge siap): kilauan tipis di topi/tongkat.
    if (p.queue.length >= 3) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = rgba('#fffdf0', 0.2 + pu*0.25);
      ctx.fillRect(Math.round(p.x)-10, Math.round(p.y - 44 - hop), 2, 2);
      ctx.fillRect(Math.round(p.x)+10, Math.round(p.y - 40 - hop), 2, 2);
      ctx.fillRect(Math.round(p.x)-1, Math.round(p.y - 48 - hop), 2, 2);
      ctx.strokeStyle = rgba(p.lastCastColor || '#ffe9a8', 0.22 + pu*0.2);
      ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(tx0,ty0,10+pu*4,0,TAU); ctx.stroke();
      ctx.restore();
    }
  }
  if (p.castAnim > 0 && p.classId !== 'spellblade') {
    // Pose cast: cincin ganda mekar dari ujung tongkat, bola elemen berkumpul cepat, lalu kilau silang.
    const t = clamp(1 - p.castAnim / 0.28, 0, 1);
    const ease = 1 - Math.pow(1 - t, 3);
    const tip = STAFF_TIP[p.facing] || STAFF_TIP.down;
    const tx = p.x + tip[0], ty = p.y + tip[1];
    const els = p.lastCastEls || [];
    const n = Math.max(1, els.length);
    const col = p.lastCastColor;
    const env = 1 - t;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // Kilatan cahaya singkat di ujung tongkat (~0.08s awal) - lebih besar untuk 2/3 elemen.
    if (p.castAnim > 0.20) {
      const fk = clamp((p.castAnim - 0.20) / 0.08, 0, 1);
      const fr = (10 + n * 8) * (0.6 + (1-fk)*0.6);
      const fg = ctx.createRadialGradient(tx,ty,0,tx,ty,fr);
      fg.addColorStop(0,'#fffdf0'); fg.addColorStop(0.35, col); fg.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(tx,ty,fr,0,TAU); ctx.fill();
    }
    ctx.lineWidth = 2;
    ctx.strokeStyle = rgba(col, 0.8 * env * env);
    ctx.beginPath(); ctx.arc(tx, ty, 6 + ease * (16 + n * 4), 0, TAU); ctx.stroke();
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba('#ffffff', 0.35 * env * env);
    ctx.beginPath(); ctx.arc(tx, ty, 4 + ease * (9 + n * 2), 0, TAU); ctx.stroke();
    ctx.restore();
    els.forEach((el, i) => {
      const a = i * TAU / n - Math.PI / 2;
      const ox = p.x + Math.cos(a) * 24, oy = p.y - 30 + Math.sin(a) * 8;
      const k = Math.min(1, t / 0.42);
      const kk = 1 - Math.pow(1 - k, 2);
      if (k < 1) drawOrb(lerp(ox, tx, kk), lerp(oy, ty, kk), el, 4);
    });
    if (t > 0.35) {
      const g = (t - 0.35) / 0.65;
      const r = 4 + g * (12 + n * 4);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.max(0, 1 - g) * 0.4;
      const grd = ctx.createRadialGradient(tx, ty, 0.5, tx, ty, r + 2);
      grd.addColorStop(0, col);
      grd.addColorStop(0.5, col);
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(tx, ty, r + 2, 0, TAU); ctx.fill();
      // kilau silang 4 arah
      ctx.strokeStyle = rgba('#ffffff', (1 - g) * 0.55);
      ctx.lineWidth = 1.3;
      const L = 6 + g * (12 + n * 3);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(tx + Math.cos(a) * L * 0.4, ty + Math.sin(a) * L * 0.4);
        ctx.lineTo(tx + Math.cos(a) * L, ty + Math.sin(a) * L);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  if (p.spellNameT > 0) {
    // Nama sihir muncul dengan lompatan kecil (pop) lalu memudar.
    const age = 2.3 - p.spellNameT;
    let sc = 1;
    if (age < 0.12) sc = 0.5 + 0.68 * (1 - Math.pow(1 - age / 0.12, 2));
    else if (age < 0.26) sc = 1.18 - 0.18 * ((age - 0.12) / 0.14);
    const rise = age < 0.16 ? (1 - age / 0.16) * 8 : 0;
    ctx.save();
    ctx.globalAlpha = clamp(p.spellNameT / 0.6, 0, 1);
    ctx.translate(p.x, p.y - 50 - rise);
    ctx.scale(sc, sc);
    ctx.font = 'bold 15px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0a0a12';
    ctx.fillText(p.spellName, 1, 1);
    ctx.fillStyle = p.spellColor;
    ctx.fillText(p.spellName, 0, 0);
    ctx.restore();
  }
  // Muzzle flash Fire Bolt di ujung tongkat (0,1 dtk) + recoil ringan 1-2px.
  if ((p.boltRecoilT || 0) > 0) {
    const k = clamp(p.boltRecoilT / 0.1, 0, 1);
    const ang = p.boltRecoilAng !== undefined ? p.boltRecoilAng : (p.castAng || 0);
    const mx = Math.floor(p.x + Math.cos(ang) * 16);
    const my = Math.floor(p.y - 4 + Math.sin(ang) * 14);
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(ang);
    if (p.muzzleKind === 'fireball') {
      // Muzzle Big Fireball: kilatan bara putih-oranye lebih besar.
      ctx.fillStyle = rgba('#3a1206', 0.55 * k);
      ctx.beginPath(); ctx.ellipse(0, 0, 12, 8, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#f97316', 0.9 * k);
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(0, 4.5); ctx.lineTo(-8, 0); ctx.lineTo(0, -4.5); ctx.closePath(); ctx.fill();
      ctx.fillRect(-1.5, -12, 3, 24);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = rgba('#fff7c0', 0.95 * k);
      ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(0, 2.2); ctx.lineTo(-2, 0); ctx.lineTo(0, -2.2); ctx.closePath(); ctx.fill();
      ctx.fillRect(-0.7, -8, 1.4, 16);
      ctx.fillStyle = rgba('#ffffff', 0.9 * k);
      ctx.fillRect(-1, -2, 2, 4);
      ctx.globalCompositeOperation = 'source-over';
    } else if (p.muzzleKind === 'earth') {
      // Muzzle Rock Throw: kepulan debu cokelat-krem.
      ctx.fillStyle = rgba('#3a2412', 0.5 * k);
      ctx.beginPath(); ctx.ellipse(0, 0, 8, 5, 0, 0, TAU); ctx.fill();
      for (let i = 0; i < 4; i++) {
        const a = -0.7 + i * 0.45;
        ctx.fillStyle = rgba(i % 2 ? '#b8a68a' : '#d8cfae', 0.85 * k);
        ctx.fillRect(Math.floor(4 + Math.cos(a) * (4 + k * 6)), Math.floor(Math.sin(a) * (4 + k * 6)), 2, 2);
      }
    } else if (p.muzzleKind === 'water') {
      // Muzzle Water Jet: cincin buih cyan-putih + percikan tetes.
      ctx.strokeStyle = rgba('#0b1a2a', 0.5 * k);
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(2, 0, 6 + k * 7, -1.1, 1.1); ctx.stroke();
      ctx.strokeStyle = rgba('#7fd4ff', 0.9 * k);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(2, 0, 6 + k * 7, -1.1, 1.1); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba('#f0f9ff', 0.95 * k);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(3, 0, 5 + k * 5, -0.95, 0.95); ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = -0.6 + i * 0.4;
        ctx.fillStyle = rgba(i % 2 ? '#d6fbff' : '#ffffff', 0.9 * k);
        ctx.fillRect(Math.floor(6 + Math.cos(a) * (5 + k * 8)), Math.floor(Math.sin(a) * (5 + k * 8)), 2, 2);
      }
      ctx.globalCompositeOperation = 'source-over';
    } else {
      // outline gelap
      ctx.fillStyle = rgba('#3a1206', 0.5 * k);
      ctx.beginPath(); ctx.ellipse(0, 0, 10, 6, 0, 0, TAU); ctx.fill();
      // kilatan silang kuning
      ctx.fillStyle = rgba('#ffd166', 0.85 * k);
      ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(0, 3); ctx.lineTo(-6, 0); ctx.lineTo(0, -3); ctx.closePath(); ctx.fill();
      ctx.fillRect(-1, -9, 2, 18);
      // inti putih (additive)
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = rgba('#fffdf0', 0.95 * k);
      ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(0, 1.6); ctx.lineTo(-1, 0); ctx.lineTo(0, -1.6); ctx.closePath(); ctx.fill();
      ctx.fillRect(-0.5, -6, 1, 12);
    }
    ctx.restore();
  }
}
export function drawPortal(e) {
  const p = 1 - clamp(e.spawnT / e.maxSpawnT, 0, 1);
  const col = e.type === 'boss' ? '#ff4ad8' : '#66e0ff';
  const cx = e.x, cy = e.y + e.r * 0.7;
  const rr = e.r * (2.0 - p * 0.8);
  ctx.fillStyle = `rgba(10,10,24,${0.35 + p * 0.3})`;
  ctx.beginPath(); ctx.ellipse(cx, cy, rr, rr * 0.42, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = rgba(col, 0.10 + p * 0.14);
  ctx.beginPath(); ctx.ellipse(cx, cy, rr, rr * 0.42, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = rgba(col, 0.35 + p * 0.5);
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(cx, cy, rr, rr * 0.42, 0, 0, TAU); ctx.stroke();
  ctx.fillStyle = rgba(col, 0.6 + p * 0.3);
  for (let i = 0; i < 4; i++) {
    const a = G.time * 2 + i * TAU / 4;
    ctx.fillRect(Math.round(cx + Math.cos(a) * rr) - 1, Math.round(cy + Math.sin(a) * rr * 0.42) - 1, 2, 2);
  }
}
export function tgRand(seed, i) {
  const v = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
  return v - Math.floor(v);
}
// Warna khas efek boss unik (dipakai aura fase 2, proyektil, dan telegraph).
export function bossFxCol(type) {
  return type === 'ironwoodGuardian' ? '#ffb347' : type === 'magmaWyrmLord' ? '#ff7a2a' : type === 'glacialArchon' ? '#7fe3ff' : '#ff4ad8';
}
export function drawWindupTelegraph(e) {
  // TELEGRAPH: indikator peringatan serangan (FSM state = TELEGRAPH).
  if (e.windup > 0 && (e.windupType === 'melee' || (e.type !== 'golem' && !e.boss && e.type !== 'imp'))) {
    const q = clamp(1 - e.windup / (e.windupMax || 0.25), 0, 1);
    ctx.save();
    // lingkaran kecil oranye-merah tipis + isi perlahan
    const r = e.r + 10;
    ctx.strokeStyle = rgba('#ff8a5a', 0.35 + q * 0.45);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(e.x, e.y + e.r * 0.5, r, -Math.PI/2, -Math.PI/2 + TAU * q); ctx.stroke();
    ctx.fillStyle = rgba('#ff6b4a', 0.06 + q * 0.08);
    ctx.beginPath(); ctx.arc(e.x, e.y + e.r * 0.5, r * 0.9, 0, TAU); ctx.fill();
    // tanda seru kecil
    const blink = 0.4 + Math.sin(G.time * 28) * 0.6;
    ctx.fillStyle = rgba('#ffd166', 0.35 + blink * 0.5);
    ctx.fillRect(Math.round(e.x) - 1, Math.round(e.y - e.r - 16), 2, 5);
    ctx.fillRect(Math.round(e.x) - 1, Math.round(e.y - e.r - 9), 2, 2);
    ctx.restore();
    return;
  }
  if (e.windup > 0 && (e.boss || e.type === 'golem')) {
    const r = e.boss ? 115 : 70;
    const q = clamp(1 - e.windup / (e.windupMax || 1), 0, 1);
    const pulse = 0.75 + Math.sin(G.time * (10 + q * 22)) * 0.25;
    ctx.save();
    if (e.type === 'boss') {
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(e.x, e.y, r * 0.2, e.x, e.y, r);
      g.addColorStop(0, rgba('#4a1a5e', 0.10 + q * 0.16));
      g.addColorStop(1, rgba('#ff4ad8', 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, TAU); ctx.fill();
      // Lingkaran peringatan merah tipis yang terisi perlahan (0.6-0.8s).
      ctx.strokeStyle = rgba('#ff5a5a', 0.55 + q * 0.25);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, TAU); ctx.stroke();
      ctx.fillStyle = rgba('#ff4a4a', 0.06 + q * 0.10);
      ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.arc(e.x, e.y, r * 0.98, -Math.PI/2, -Math.PI/2 + TAU * q); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgba('#ff4ad8', 0.55 + q * 0.35);
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 6; i++) {
        const a0 = G.time * 2.2 + i * TAU / 6;
        ctx.beginPath(); ctx.arc(e.x, e.y, r, a0, a0 + TAU / 6 * 0.62); ctx.stroke();
      }
      ctx.strokeStyle = rgba('#c85aff', 0.4 + q * 0.35);
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 4; i++) {
        const a0 = -G.time * 3.1 + i * TAU / 4;
        ctx.beginPath(); ctx.arc(e.x, e.y, r * 0.82, a0, a0 + TAU / 4 * 0.55); ctx.stroke();
      }
      ctx.strokeStyle = rgba('#ff6ad8', 0.18 + q * 0.25);
      ctx.lineWidth = 1;
      for (let i = 0; i < 12; i++) {
        const a = i * TAU / 12 + G.time * 0.7;
        ctx.beginPath();
        ctx.moveTo(e.x + Math.cos(a) * r * 0.66, e.y + Math.sin(a) * r * 0.66);
        ctx.lineTo(e.x + Math.cos(a) * r * 0.95, e.y + Math.sin(a) * r * 0.95);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba('#f2d0ff', 0.3 + q * 0.4);
      ctx.lineWidth = 1.4;
      for (let k = 0; k < 2; k++) {
        const rot = k * Math.PI + G.time * 0.9;
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = rot + i * TAU / 3;
          const px = e.x + Math.cos(a) * r * 0.62, py = e.y + Math.sin(a) * r * 0.62;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.stroke();
      }
      ctx.fillStyle = rgba('#e68cff', 0.5 + q * 0.5);
      for (let i = 0; i < 8; i++) {
        const a = -G.time * 1.6 + i * TAU / 8;
        ctx.fillRect(Math.round(e.x + Math.cos(a) * (r - 3)) - 1, Math.round(e.y + Math.sin(a) * (r - 3)) - 2, 3, 4);
      }
      ctx.strokeStyle = rgba('#ffe0fa', 0.5 + q * 0.4);
      ctx.lineWidth = 2.4 + q * 2;
      ctx.beginPath(); ctx.arc(e.x, e.y, Math.max(0.5, r * (1 - q)), 0, TAU); ctx.stroke();
      if (q > 0.55) {
        const kf = (q - 0.55) / 0.45;
        ctx.strokeStyle = rgba('#ffffff', kf * 0.5 * (0.6 + Math.sin(G.time * 30) * 0.4));
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, TAU); ctx.stroke();
      }
    } else {
      // Golem: area hantaman.
      ctx.fillStyle = rgba('#ffb347', 0.07 + q * 0.12);
      ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, TAU); ctx.fill();
      // Lingkaran peringatan merah tipis yang terisi perlahan.
      ctx.strokeStyle = rgba('#ff5a4a', 0.6);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, TAU); ctx.stroke();
      ctx.fillStyle = rgba('#ff4a3a', 0.08 + q * 0.12);
      ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.arc(e.x, e.y, r * 0.98, -Math.PI/2, -Math.PI/2 + TAU * q); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgba('#ffb347', 0.55 + q * 0.35);
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, TAU); ctx.stroke();
      ctx.strokeStyle = rgba('#ffb347', 0.22 + q * 0.2);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(e.x, e.y, r + 11, 0, TAU); ctx.stroke();
      ctx.strokeStyle = rgba('#ffe9b0', 0.4 + q * 0.4);
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 8; i++) {
        const a = i * TAU / 8 + Math.PI / 8;
        const c0 = Math.cos(a), s0 = Math.sin(a);
        ctx.beginPath();
        ctx.moveTo(e.x + c0 * (r - 4), e.y + s0 * (r - 4));
        ctx.lineTo(e.x + c0 * (r + 4), e.y + s0 * (r + 4));
        ctx.stroke();
      }
      const seed = e.tgSeed || 7;
      for (let i = 0; i < 9; i++) {
        const a = tgRand(seed, i) * TAU;
        const L = r * (0.5 + tgRand(seed, i + 40) * 0.55);
        ctx.strokeStyle = i % 2 ? rgba('#241408', (0.35 + q * 0.5) * pulse) : rgba('#ffd76a', (0.35 + q * 0.5) * pulse);
        ctx.lineWidth = i % 2 ? 3.2 : 1.5;
        ctx.beginPath();
        ctx.moveTo(e.x + Math.cos(a) * r * 0.12, e.y + Math.sin(a) * r * 0.12);
        let ang = a;
        for (let k = 1; k <= 4; k++) {
          ang += (tgRand(seed, i * 7 + k) - 0.5) * 0.8;
          const dd = r * 0.12 + L * k / 4;
          ctx.lineTo(e.x + Math.cos(a) * dd + Math.cos(ang) * 4, e.y + Math.sin(a) * dd * 0.7 + Math.sin(ang) * 3);
        }
        ctx.stroke();
      }
      for (let i = 0; i < 6; i++) {
        const a = tgRand(seed, i + 90) * TAU;
        const rr = r * (0.25 + tgRand(seed, i + 120) * 0.6);
        const lift = q * (6 + tgRand(seed, i + 150) * 10);
        const sz = 2 + Math.round(tgRand(seed, i + 180) * 2);
        ctx.fillStyle = i % 2 ? '#8a7a66' : '#c9b28a';
        ctx.fillRect(Math.round(e.x + Math.cos(a) * rr) - sz / 2, Math.round(e.y + Math.sin(a) * rr * 0.6 - lift), sz, sz);
      }
      ctx.strokeStyle = rgba('#ffe9b0', 0.5 + q * 0.45);
      ctx.lineWidth = 2 + q * 2;
      ctx.beginPath(); ctx.arc(e.x, e.y, Math.max(0.5, r * (1 - q)), 0, TAU); ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // Boss ring charge (telegraph tembakan cincin) - khusus boss legacy ungu.
  if (e.ringT > 0 && e.type === 'boss') {
    const q = clamp(1 - e.ringT / (e.ringMax || 0.6), 0, 1);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba('#ff6ad8', 0.35 + q * 0.4);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(e.x, e.y, 56 + (1 - q) * 20, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgba('#ffe0fa', 0.25 + q * 0.35);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(e.x, e.y, 36 + (1 - q) * 10, 0, TAU); ctx.stroke();
    // garis arah bahaya radial
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12 + G.time * 0.8;
      ctx.strokeStyle = rgba('#ff4ad8', 0.12 + q * 0.2);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(e.x + Math.cos(a) * 20, e.y + Math.sin(a) * 20);
      ctx.lineTo(e.x + Math.cos(a) * 78, e.y + Math.sin(a) * 78);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // Bomber Imp: lingkaran radius ledakan berkedip selama sumbu menyala.
  if (e.type === 'bomberImp' && e.fusing) {
    const k = clamp(1 - (e.fuseT || 0) / (e.fuseMax || 0.6), 0, 1);
    const R = e.blastR || 62;
    const blink = Math.sin(G.time * (16 + k * 34)) > 0 ? 1 : 0.35;
    ctx.save();
    ctx.fillStyle = rgba('#ff3b1a', (0.10 + k * 0.18) * blink);
    ctx.beginPath(); ctx.ellipse(e.x, e.y + e.r * 0.5, R, R * 0.72, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba('#ff5a2a', 0.55 + k * 0.4);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(e.x, e.y + e.r * 0.5, R, R * 0.72, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgba('#ffe08a', 0.6 + k * 0.4);
    ctx.lineWidth = 1.5 + k * 1.5;
    ctx.beginPath(); ctx.arc(e.x, e.y + e.r * 0.5, Math.max(2, R * (1 - k)), 0, TAU); ctx.stroke();
    if (blink > 0.5) {
      const ex = Math.round(e.x), ey = Math.round(e.y - e.r - 24);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(ex - 2, ey - 8, 4, 6);
      ctx.fillRect(ex - 2, ey + 1, 4, 2);
    }
    ctx.restore();
    return;
  }

  // Gale Archer: garis bidik hijau tipis 0,5 dtk sebelum panah angin dilepas.
  if (e.type === 'galeArcher' && e.aimT > 0) {
    const q = clamp(1 - e.aimT / (e.aimMax || 0.5), 0, 1);
    const ang = e.aimAng || Math.atan2((G.player ? G.player.y : e.y) - e.y, (G.player ? G.player.x : e.x) - e.x);
    const len = 420;
    ctx.save();
    ctx.strokeStyle = rgba('#7ee34a', 0.35 + q * 0.45);
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(e.x, e.y + e.r * 0.5, 10 + q * 6, 0, TAU); ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba('#d6ff9e', 0.25 + q * 0.5);
    ctx.lineWidth = 1.2 + q * 0.8;
    ctx.setLineDash([6, 6]);
    ctx.lineDashOffset = -G.time * 60;
    ctx.beginPath();
    ctx.moveTo(e.x + Math.cos(ang) * 10, e.y + Math.sin(ang) * 10);
    ctx.lineTo(e.x + Math.cos(ang) * len, e.y + Math.sin(ang) * len);
    ctx.stroke();
    ctx.setLineDash([]);
    const tx = e.x + Math.cos(ang) * len, ty = e.y + Math.sin(ang) * len;
    ctx.fillStyle = rgba('#f0ffe0', 0.45 + q * 0.45);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx - Math.cos(ang - 0.32) * 12, ty - Math.sin(ang - 0.32) * 12);
    ctx.lineTo(tx - Math.cos(ang + 0.32) * 12, ty - Math.sin(ang + 0.32) * 12);
    ctx.closePath(); ctx.fill();
    if (G.player) {
      ctx.strokeStyle = rgba('#d6ff9e', 0.35 + q * 0.5);
      ctx.lineWidth = 1.2;
      const rr = 6 + q * 5, ra = G.time * 2.4;
      for (let i = 0; i < 4; i++) {
        const a = ra + i * TAU / 4;
        ctx.beginPath(); ctx.arc(G.player.x, G.player.y, rr, a, a + 0.5); ctx.stroke();
      }
    }
    ctx.fillStyle = rgba('#7ee34a', 0.6 + q * 0.4);
    ctx.beginPath(); ctx.arc(e.x + Math.cos(ang) * 18, e.y - 8 + Math.sin(ang) * 18, 2.5 + q * 2, 0, TAU); ctx.fill();
    ctx.restore();
    return;
  }

  // Leech Shaman: lingkaran hijau lembut saat merapal gelombang penyembuh.
  if (e.type === 'leechShaman' && (e.healCastT || 0) > 0) {
    const q = clamp(1 - e.healCastT / (e.healCastMax || 0.35), 0, 1);
    const R = 132;
    const pulse = 0.5 + 0.5 * Math.sin(G.time * 10);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(e.x, e.y, R * 0.2, e.x, e.y, R);
    g.addColorStop(0, rgba('#7ef0d0', 0.05 + q * 0.08));
    g.addColorStop(0.85, rgba('#7ef0d0', 0.10 + q * 0.14));
    g.addColorStop(1, rgba('#7ef0d0', 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(e.x, e.y, R, R * 0.72, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba('#7ef0d0', 0.35 + q * 0.45);
    ctx.lineWidth = 1.5 + pulse;
    ctx.beginPath(); ctx.ellipse(e.x, e.y, R * (0.35 + q * 0.65), R * 0.72 * (0.35 + q * 0.65), 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgba('#e0ffe8', 0.25 + q * 0.4);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(e.x, e.y, R * 0.92, R * 0.66, 0, 0, TAU); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8 + G.time * 1.2;
      const rr = R * (0.25 + q * 0.6);
      const px2 = Math.round(e.x + Math.cos(a) * rr), py2 = Math.round(e.y + Math.sin(a) * rr * 0.72 - q * 10);
      ctx.fillStyle = rgba('#e0ffe8', 0.5 + q * 0.5);
      ctx.fillRect(px2 - 2, py2, 4, 1);
      ctx.fillRect(px2, py2 - 2, 1, 5);
    }
    ctx.restore();
    return;
  }

  // Ironwood Guardian: garis lemparan batu lurus + batu di tangan.
  if (e.type === 'ironwoodGuardian' && (e.rockAimT || 0) > 0) {
    const q = clamp(1 - e.rockAimT / (e.rockAimMax || 0.35), 0, 1);
    const ang = e.rockAimAng || 0;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba('#ffb347', 0.22 + q * 0.45);
    ctx.lineWidth = 2 + q * 2;
    ctx.setLineDash([10, 7]);
    ctx.lineDashOffset = -G.time * 80;
    ctx.beginPath();
    ctx.moveTo(e.x + Math.cos(ang) * 20, e.y - 10 + Math.sin(ang) * 20);
    ctx.lineTo(e.x + Math.cos(ang) * 320, e.y - 10 + Math.sin(ang) * 320);
    ctx.stroke();
    ctx.setLineDash([]);
    const hx = e.x + Math.cos(ang) * 26, hy = e.y - 18 + Math.sin(ang) * 26;
    ctx.fillStyle = rgba('#8a7a66', 0.75 + q * 0.25);
    ctx.beginPath(); ctx.arc(hx, hy, 5 + q * 6, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba('#c9b28a', 0.8);
    ctx.fillRect(Math.round(hx) - 2, Math.round(hy) - 2, 4, 4);
    ctx.restore();
  }

  // Magma Wyrm Lord: jalur dash merah panjang (0,6 dtk) sebelum menerjang.
  if (e.type === 'magmaWyrmLord' && (e.chargeAimT || 0) > 0) {
    const q = clamp(1 - e.chargeAimT / (e.chargeAimMax || 0.6), 0, 1);
    const ang = e.chargeAimAng || 0;
    const len = e.chargeLen || 260;
    const wid = e.r * 1.35;
    const blink = 0.55 + 0.45 * Math.sin(G.time * (10 + q * 26));
    ctx.save();
    ctx.translate(e.x, e.y + e.r * 0.3);
    ctx.rotate(ang);
    ctx.fillStyle = rgba('#ff2a1a', (0.10 + q * 0.20) * blink);
    ctx.fillRect(0, -wid / 2, len, wid);
    ctx.strokeStyle = rgba('#ff5a2a', 0.55 + q * 0.4);
    ctx.lineWidth = 2;
    ctx.strokeRect(0, -wid / 2, len, wid);
    for (let i = 0; i < 6; i++) {
      const ph = (G.time * 1.6 + i / 6) % 1;
      const cx2 = ph * len;
      ctx.strokeStyle = rgba(i % 2 ? '#ffd166' : '#ff8a3d', (0.25 + q * 0.5) * (1 - ph * 0.6));
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx2 - 10, -wid * 0.28);
      ctx.lineTo(cx2, 0);
      ctx.lineTo(cx2 - 10, wid * 0.28);
      ctx.stroke();
    }
    ctx.strokeStyle = rgba('#ffe08a', 0.35 + q * 0.4);
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 8]);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, 0); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = rgba('#ffe08a', 0.5 + q * 0.5);
    ctx.beginPath(); ctx.moveTo(len + 12, 0); ctx.lineTo(len - 2, -wid * 0.34); ctx.lineTo(len - 2, wid * 0.34); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // Magma Wyrm Lord: cincin nova 8 proyektil.
  if (e.type === 'magmaWyrmLord' && (e.novaAimT || 0) > 0) {
    const q = clamp(1 - e.novaAimT / (e.novaAimMax || 0.5), 0, 1);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba('#ff7a2a', 0.35 + q * 0.45);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(e.x, e.y, 44 + q * 26, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgba('#ffd166', 0.3 + q * 0.45);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(e.x, e.y, 28 + q * 16, 0, TAU); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8 + G.time * 1.4;
      ctx.strokeStyle = rgba(i % 2 ? '#ffd166' : '#ff8a3d', 0.25 + q * 0.5);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(e.x + Math.cos(a) * 34, e.y + Math.sin(a) * 34);
      ctx.lineTo(e.x + Math.cos(a) * (72 + q * 26), e.y + Math.sin(a) * (72 + q * 26));
      ctx.stroke();
    }
    ctx.restore();
  }

  // Glacial Archon: kipas 3 kristal es.
  if (e.type === 'glacialArchon' && (e.fanAimT || 0) > 0) {
    const q = clamp(1 - e.fanAimT / (e.fanAimMax || 0.4), 0, 1);
    const base = e.fanAimAng || 0;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = -1; i <= 1; i++) {
      const a = base + i * 0.24;
      ctx.strokeStyle = rgba(i === 0 ? '#e8f7ff' : '#7fe3ff', 0.25 + q * 0.5);
      ctx.lineWidth = i === 0 ? 2 : 1.3;
      ctx.setLineDash([8, 7]);
      ctx.lineDashOffset = -G.time * 70;
      ctx.beginPath();
      ctx.moveTo(e.x + Math.cos(a) * 14, e.y - 4 + Math.sin(a) * 14);
      ctx.lineTo(e.x + Math.cos(a) * 300, e.y - 4 + Math.sin(a) * 300);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.fillStyle = rgba('#d6fbff', 0.55 + q * 0.4);
    ctx.beginPath(); ctx.arc(e.x + Math.cos(base) * 20, e.y - 6 + Math.sin(base) * 20, 2.5 + q * 2, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // Glacial Archon: rune spiral es berputar.
  if (e.type === 'glacialArchon' && (e.spiralAim || 0) > 0) {
    const q = clamp(1 - e.spiralAim / (e.spiralAimMax || 0.35), 0, 1);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba('#7fe3ff', 0.3 + q * 0.45);
    ctx.lineWidth = 2;
    for (let arm = 0; arm < 2; arm++) {
      ctx.beginPath();
      for (let i = 0; i <= 20; i++) {
        const ph = i / 20;
        const a = arm * Math.PI + ph * 4.2 + G.time * 4;
        const rr = e.r + 8 + ph * 34;
        const px2 = e.x + Math.cos(a) * rr, py2 = e.y + Math.sin(a) * rr * 0.8;
        if (i) ctx.lineTo(px2, py2); else ctx.moveTo(px2, py2);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba('#d6fbff', 0.4 + q * 0.4);
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 16 + q * 10, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  // Imp aim (telegraph tembakan jarak jauh): garis merah ke pemain + lingkaran kaki.
  if (e.aimT > 0 && e.type === 'imp') {
    const q = clamp(1 - e.aimT / (e.aimMax || 0.45), 0, 1);
    const p = G.player;
    if (!p) return;
    const ang = Math.atan2(p.y - e.y, p.x - e.x);
    const len = 70 + q * 40;
    ctx.save();
    // lingkaran peringatan di kaki musuh
    ctx.strokeStyle = rgba('#ff6b5a', 0.35 + q * 0.45);
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(e.x, e.y + e.r * 0.5, 10 + q * 6, 0, TAU); ctx.stroke();
    // garis bidik transparan
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba('#ff8a6a', 0.18 + q * 0.35);
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(e.x + Math.cos(ang) * 10, e.y + Math.sin(ang) * 10);
    ctx.lineTo(e.x + Math.cos(ang) * len, e.y + Math.sin(ang) * len);
    ctx.stroke();
    ctx.setLineDash([]);
    // titik target di ujung
    ctx.fillStyle = rgba('#ffcf6a', 0.4 + q * 0.5);
    ctx.beginPath(); ctx.arc(e.x + Math.cos(ang) * len, e.y + Math.sin(ang) * len, 3 + q * 2, 0, TAU); ctx.fill();
    // flash kuning di badan (indikator)
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = rgba('#ffd166', 0.08 + q * 0.18);
    ctx.beginPath(); ctx.arc(e.x, e.y - 2, e.r + 4, 0, TAU); ctx.fill();
    // tanda seru / titik cahaya di depan mulut/tangan
    const hx = e.x + Math.cos(ang) * (e.r + 6);
    const hy = e.y + Math.sin(ang) * (e.r + 2) - 2;
    ctx.fillStyle = rgba('#fffdf0', 0.7 + q * 0.3);
    ctx.beginPath(); ctx.arc(hx, hy, 2.2 + q * 1.2, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba('#ff6b5a', 0.85);
    ctx.fillRect(Math.round(hx) - 1, Math.round(hy - 10), 2, 5);
    ctx.fillRect(Math.round(hx) - 1, Math.round(hy - 3), 2, 2);
    ctx.restore();
    return;
  }
}
export function drawStatusIcons(e, topY) {
  const defs = [
    ['freeze', '#a5d8ff', e.st.freeze],
    ['stun', '#ffd166', e.st.stun],
    ['burn', '#ff6b35', e.st.burn],
    ['wet', '#4dabf7', e.st.wet],
    ['slow', '#b39ddb', e.st.slow]
  ].filter(d => d[2] > 0).slice(0, 3);
  const n = defs.length;
  if (!n) return;
  const y = Math.round(topY - 8);
  for (let i = 0; i < n; i++) {
    const x = Math.round(e.x - (n * 10 - 2) / 2 + i * 10);
    const [kind, col] = defs[i];
    ctx.fillStyle = 'rgba(8,8,16,0.7)';
    ctx.fillRect(x - 1, y - 1, 10, 10);
    ctx.fillStyle = col;
    if (kind === 'freeze') { ctx.fillRect(x + 3, y, 2, 2); ctx.fillRect(x + 1, y + 2, 6, 4); ctx.fillRect(x + 3, y + 6, 2, 2); }
    else if (kind === 'stun') { ctx.fillRect(x + 3, y + 1, 2, 6); ctx.fillRect(x + 1, y + 3, 6, 2); }
    else if (kind === 'burn') { ctx.fillRect(x + 3, y, 2, 3); ctx.fillRect(x + 2, y + 3, 4, 3); ctx.fillRect(x + 1, y + 6, 6, 2); }
    else if (kind === 'wet') { ctx.fillRect(x + 3, y, 2, 2); ctx.fillRect(x + 2, y + 2, 4, 2); ctx.fillRect(x + 1, y + 4, 6, 4); }
    else { ctx.fillRect(x, y + 2, 6, 2); ctx.fillRect(x + 2, y + 5, 6, 2); }
  }
}
export function drawBossRingRune(e) {
  const q = clamp(1 - e.ringT / (e.ringMax || 1), 0, 1);
  const R1 = e.r + 16 + q * 26;
  const R2 = e.r + 6 + q * 14;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const grd = ctx.createRadialGradient(e.x, e.y, 2, e.x, e.y, R1);
  grd.addColorStop(0, rgba('#c85aff', 0.16 + q * 0.26));
  grd.addColorStop(1, rgba('#c85aff', 0));
  ctx.fillStyle = grd;
  ctx.beginPath(); ctx.arc(e.x, e.y, R1, 0, TAU); ctx.fill();
  ctx.strokeStyle = rgba('#c85aff', 0.5 + q * 0.4);
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const a0 = G.time * 2.6 + i * TAU / 4;
    ctx.beginPath(); ctx.arc(e.x, e.y, R1, a0, a0 + TAU / 4 * 0.6); ctx.stroke();
  }
  ctx.strokeStyle = rgba('#ff6ad8', 0.4 + q * 0.4);
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) {
    const a0 = -G.time * 3.4 + i * TAU / 3;
    ctx.beginPath(); ctx.arc(e.x, e.y, R2, a0, a0 + TAU / 3 * 0.55); ctx.stroke();
  }
  ctx.strokeStyle = rgba('#f2d0ff', 0.28 + q * 0.3);
  ctx.lineWidth = 1;
  for (let k = 0; k < 2; k++) {
    const rot = k * Math.PI + G.time * 1.4;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = rot + i * TAU / 3;
      const px = e.x + Math.cos(a) * R2 * 0.92, py = e.y + Math.sin(a) * R2 * 0.92;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.stroke();
  }
  ctx.fillStyle = rgba('#e68cff', 0.5 + q * 0.5);
  for (let i = 0; i < 8; i++) {
    const a = G.time * 2.6 + i * TAU / 8;
    ctx.fillRect(Math.round(e.x + Math.cos(a) * (R1 + 4)) - 1, Math.round(e.y + Math.sin(a) * (R1 + 4)) - 1, 2, 2);
  }
  ctx.restore();
}
// Balok es kristal multi-facet untuk musuh FROZEN (bukan kotak polos yang kaku).
function drawIcePrism(e) {
  const t = G.time;
  const R = e.r + (e.boss ? 14 : 6);
  const H = e.r * (e.boss ? 3.0 : 2.4) + (e.boss ? 20 : 14);
  const bx = Math.floor(e.x);
  const by = Math.floor(e.y + e.r * 0.85);
  const crack = (e.st && e.st.freeze < 0.8) || e.flash > 0 || (e.hurtT || 0) > 0;
  const shake = crack ? (Math.sin(t * 74 + (e.id || 0) * 1.7) > 0 ? 1 : -1) : 0;
  const seed = (e.freezeSeed || 0) + (e.id || 0) * 3.7;
  // Siluet heksagon bergerigi (koordinat lokal: dasar y=0, puncak y=-H).
  const P = [
    [-0.62, 0], [-0.98, -0.16], [-0.86, -0.42], [-0.95, -0.58],
    [-0.58, -0.80], [-0.30, -0.94], [0.04, -1.0], [0.34, -0.92],
    [0.62, -0.78], [0.92, -0.56], [0.84, -0.34], [0.98, -0.12], [0.60, 0]
  ].map(([x, y], i) => [Math.floor(x * R + (tgRand(seed, i) - 0.5) * 3), Math.floor(y * H)]);
  const path = () => {
    ctx.beginPath();
    P.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
  };
  ctx.save();
  ctx.translate(bx + shake, by);
  // Encasing 0,1 dtk: es tumbuh dari kaki ke kepala.
  const enc = e.freezeAnimT > 0 ? 1 - clamp(e.freezeAnimT / 0.1, 0, 1) : 1;
  if (enc < 1) { ctx.beginPath(); ctx.rect(-R * 1.3, -H * enc, R * 2.6, H * enc + 2); ctx.clip(); }

  // Isi es: cyan semi-transparan, sisi bawah lebih gelap supaya berdimensi.
  path();
  const grd = ctx.createLinearGradient(0, -H, 0, 0);
  grd.addColorStop(0, 'rgba(224,242,254,0.34)');
  grd.addColorStop(0.45, 'rgba(56,189,248,0.42)');
  grd.addColorStop(0.82, 'rgba(14,165,233,0.46)');
  grd.addColorStop(1, 'rgba(2,132,199,0.58)');
  ctx.fillStyle = grd;
  ctx.fill();

  ctx.save();
  path();
  ctx.clip();
  // Facet: sisi kiri lebih gelap, puncak kanan lebih terang.
  ctx.fillStyle = 'rgba(2,132,199,0.30)';
  ctx.beginPath(); ctx.moveTo(-R, 0); ctx.lineTo(-R, -H); ctx.lineTo(-R * 0.1, -H); ctx.lineTo(-R * 0.35, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(224,242,254,0.22)';
  ctx.beginPath(); ctx.moveTo(R * 0.15, 0); ctx.lineTo(R * 0.4, -H); ctx.lineTo(R, -H); ctx.lineTo(R, 0); ctx.closePath(); ctx.fill();
  // Specular glint: 2 garis diagonal putih yang berkilau sesekali.
  const shim = 0.35 + 0.65 * Math.max(0, Math.sin(t * 2.2 + seed));
  ctx.strokeStyle = rgba('#ffffff', 0.30 + shim * 0.45);
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(-R * 0.55, -H * 0.18); ctx.lineTo(R * 0.15, -H * 0.66); ctx.stroke();
  ctx.strokeStyle = rgba('#ffffff', 0.22 + shim * 0.3);
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(-R * 0.2, -H * 0.3); ctx.lineTo(R * 0.45, -H * 0.78); ctx.stroke();
  // Retakan putih tajam bercabang saat <0,8 dtk atau saat dipukul.
  if (crack) {
    ctx.strokeStyle = rgba('#ffffff', 0.55 + 0.45 * Math.abs(Math.sin(t * 16)));
    ctx.lineWidth = 1.2;
    const crackAt = (x0, y0, ang, len, steps) => {
      ctx.beginPath(); ctx.moveTo(x0, y0);
      let x = x0, y = y0, a = ang;
      for (let i = 0; i < steps; i++) {
        a += (tgRand(seed + i, 11) - 0.5) * 1.1;
        x += Math.cos(a) * len; y += Math.sin(a) * len;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
      return [x, y, a];
    };
    const [ex, ey, ea] = crackAt(R * 0.1, -H * 0.75, 1.4, H * 0.16, 4);
    crackAt(ex, ey, ea - 0.8, H * 0.12, 3);
    crackAt(ex, ey, ea + 0.7, H * 0.10, 3);
    crackAt(-R * 0.4, -H * 0.4, 1.9, H * 0.14, 3);
  }
  // Kilatan putih-cyan 2 frame saat mulai beku (mengikuti siluet kristal).
  if (e.freezeFlashT > 0) { path(); ctx.fillStyle = 'rgba(224,242,254,0.62)'; ctx.fill(); }
  ctx.restore();

  // Outline luar tajam (putih-biru) + garis dalam biru.
  path();
  ctx.strokeStyle = rgba('#e0f2fe', 0.95);
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.save();
  ctx.scale(0.93, 0.95);
  path();
  ctx.strokeStyle = rgba('#38bdf8', 0.7);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  // Duri kristal di dasar (kiri-kanan bawah kaki, di atas lantai).
  const spikes = [[-R * 0.85, 6], [R * 0.9, 8], [R * 0.45, 4]];
  for (const [sx0, sh] of spikes) {
    ctx.fillStyle = 'rgba(56,189,248,0.55)';
    ctx.beginPath(); ctx.moveTo(sx0 - 3, 0); ctx.lineTo(sx0, -sh); ctx.lineTo(sx0 + 3, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba('#e0f2fe', 0.8);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(sx0 - 3, 0); ctx.lineTo(sx0, -sh); ctx.lineTo(sx0 + 3, 0); ctx.stroke();
  }
  ctx.restore();
}
export function drawEnemy(e) {
  const set = SPRITES.enemy[e.type];
  // Terkunci kaku seperti patung es: frame & pose berhenti total saat FROZEN.
  const frozenNow = !!(e.st && e.st.freeze > 0);
  const fi = frozenNow ? 0 : e.boss ? (Math.floor(e.anim * 3) % 2)
    : e.type === 'goblin' ? (Math.floor(e.anim * (e.moving ? 11 : 6)) % 2)
    : (Math.floor(e.anim * 6) % 2);
  const spr = e.flash > 0 ? set.white[fi] : set.frames[fi];
  const s = 2;
  const w = spr.width * s, h = spr.height * s;
  const dy = e.y + e.r + 4 - h;

  if (e.spawnT > 0) {
    drawPortal(e);
    const p = 1 - clamp(e.spawnT / e.maxSpawnT, 0, 1);
    // Pop-in: muncul membesar dari titik energi dengan overshoot kecil.
    const sc = 0.3 + 0.7 * (1 - Math.pow(1 - p, 3)) + Math.sin(p * Math.PI) * 0.12;
    ctx.globalAlpha = 0.25 + p * 0.75;
    ctx.save();
    ctx.translate(Math.round(e.x), Math.round(dy + h));
    ctx.scale(sc, sc);
    ctx.drawImage(spr, -w / 2, -h + (1 - p) * 12, w, h);
    ctx.restore();
    ctx.globalAlpha = 1;
    return;
  }
  const bob = frozenNow || e.boss || e.dummy ? 0 : Math.round(Math.sin(e.anim * 8) * 1.2);

  // Bayangan oval tipis gelap (terikat ke lantai, tidak ikut bobbing).
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(Math.floor(e.x), Math.floor(e.y + e.r * 0.7), e.r * 1.05, Math.max(2, e.r * 0.28), 0, 0, TAU); ctx.fill();

  // Pose prosedural 16-bit: squash-stretch, condong, melayang, napas.
  const t = e.anim;
  const baseY = e.y + e.r * 0.7;
  let face = (e.type === 'boss') ? 1 : (e.face || 1);
  // Saat menerjang, Wyrm menghadap arah dash (bukan arah jalan biasa).
  if (e.type === 'magmaWyrmLord' && (e.chargeT || 0) > 0) face = Math.cos(e.chargeAng || 0) < 0 ? -1 : 1;
  let ox = 0, oy = 0, rot = 0, sx = 1, sy = 1;
  if (frozenNow) {
    // Beku total: tidak ada bobbing/squash/condong.
  } else if (e.type === 'slime' || e.type === 'mirrorSlime' || e.type === 'miniSlime') {
    if (e.moving) {
      const hop = Math.abs(Math.sin(t * 7));
      oy -= hop * 9;
      sx *= 1 + (1 - hop) * 0.14;
      sy *= 1 - (1 - hop) * 0.12;
    } else {
      const br = Math.sin(t * 3.2);
      sx *= 1 - br * 0.035;
      sy *= 1 + br * 0.035;
    }
  } else if (e.type === 'goblin') {
    if (e.moving) {
      const run = Math.abs(Math.sin(t * 13));
      rot += face * (0.10 + run * 0.05);
      oy -= run * 2.5;
      sy *= 1 + run * 0.03;
    } else {
      sy *= 1 + Math.sin(t * 4) * 0.02;
    }
  } else if (e.type === 'imp') {
    const flt = Math.sin(t * 5);
    oy -= 3 + flt * 2.5;
    rot += Math.sin(t * 2.6) * 0.05;
    sy *= 1 + flt * 0.02;
  } else if (e.type === 'golem') {
    if (e.moving) {
      const step = Math.sin(t * 7.5);
      rot += step * 0.045;
      oy -= Math.abs(step) * 2.5;
    } else {
      sy *= 1 + Math.sin(t * 2.4) * 0.018;
    }
  } else if (e.type === 'bomberImp') {
    const flt = Math.sin(t * 6);
    oy -= 3 + flt * 2;
    rot += Math.sin(t * 3.1) * 0.06;
    if (e.fusing) {
      const k = 1 - clamp((e.fuseT || 0) / (e.fuseMax || 0.6), 0, 1);
      ox += Math.sin(G.time * 60 + e.id) * (0.8 + k * 2.2);
      oy -= 2 + k * 3;
      sx *= 1 + k * 0.10 + Math.sin(G.time * 44) * 0.03;
      sy *= 1 + k * 0.10 - Math.sin(G.time * 44) * 0.03;
    } else if (e.moving) {
      rot += Math.sin(t * 12) * 0.05;
    }
  } else if (e.type === 'galeArcher') {
    if (e.aimT > 0) {
      const q = clamp(1 - e.aimT / (e.aimMax || 0.5), 0, 1);
      ox -= face * (1 - q) * 1.5;
      rot -= face * 0.04 * q;
      sy *= 1 + Math.sin(G.time * 30) * 0.012 * q;
    } else if (e.moving) {
      const run = Math.abs(Math.sin(t * 10));
      oy -= run * 1.6;
      rot += face * Math.sin(t * 10) * 0.035;
    } else {
      sy *= 1 + Math.sin(t * 3.5) * 0.02;
    }
  } else if (e.type === 'leechShaman') {
    const flt = Math.sin(t * 2.6);
    oy -= 1.5 + flt * 1.5;
    if ((e.healCastT || 0) > 0) {
      const k = clamp(1 - e.healCastT / (e.healCastMax || 0.35), 0, 1);
      oy -= 2 + k * 4;
      sy *= 1 + Math.sin(G.time * 38) * 0.03;
      rot -= face * 0.05 * k;
    } else if (e.moving) {
      rot += Math.sin(t * 6) * 0.05;
    } else {
      sx *= 1 + flt * 0.025;
      sy *= 1 - flt * 0.02;
    }
  } else if (e.type === 'ironwoodGuardian') {
    const br = Math.sin(G.time * 2.0);
    oy -= 1 + br * 1.2;
    sx *= 1 + br * 0.014;
    sy *= 1 - br * 0.012;
    if (e.moving) {
      const st = Math.abs(Math.sin(t * 5));
      oy -= st * 2.5;
      rot += Math.sin(t * 5) * 0.03;
    }
    if ((e.rootKick || 0) > 0) { oy -= 4 * e.rootKick; sy *= 1 + e.rootKick * 0.05; }
    if ((e.rockKick || 0) > 0) { ox += face * 5 * e.rockKick; rot += face * 0.07 * e.rockKick; sx *= 1 + e.rockKick * 0.06; }
    if ((e.shockKick || 0) > 0) { oy += 3 * e.shockKick; sy *= 1 - e.shockKick * 0.08; sx *= 1 + e.shockKick * 0.08; }
    if ((e.rockAimT || 0) > 0) {
      const q = clamp(1 - e.rockAimT / (e.rockAimMax || 0.35), 0, 1);
      ox -= face * q * 3;
      rot -= face * q * 0.05;
      sy *= 1 + q * 0.04;
    }
  } else if (e.type === 'magmaWyrmLord') {
    const br = Math.sin(G.time * 2.6);
    oy -= 1.5 + br * 1.5;
    sx *= 1 + br * 0.014;
    sy *= 1 - br * 0.01;
    if ((e.chargeAimT || 0) > 0) {
      const q = clamp(1 - e.chargeAimT / (e.chargeAimMax || 0.6), 0, 1);
      ox -= face * q * 5;
      sx *= 1 + q * 0.08;
      sy *= 1 - q * 0.10;
      rot -= face * q * 0.06;
    } else if ((e.chargeT || 0) > 0) {
      const ang = e.chargeAng || 0;
      ox += Math.cos(ang) * 5;
      oy += Math.sin(ang) * 4;
      rot += clamp(Math.sin(ang), -1, 1) * 0.16;
      sx *= 1.12;
      sy *= 0.94;
    }
    if ((e.novaAimT || 0) > 0) {
      const q = clamp(1 - e.novaAimT / (e.novaAimMax || 0.5), 0, 1);
      oy -= 2 + q * 4;
      sx *= 1 + q * 0.05;
      sy *= 1 + q * 0.05;
    }
    if ((e.rockKick || 0) > 0) { ox += face * 4 * e.rockKick; rot += face * 0.06 * e.rockKick; }
  } else if (e.type === 'glacialArchon') {
    const flt = Math.sin(t * 2.8);
    oy -= 4 + flt * 2.5;
    rot += Math.sin(t * 1.7) * 0.02;
    if ((e.fanAimT || 0) > 0) {
      const q = clamp(1 - e.fanAimT / (e.fanAimMax || 0.4), 0, 1);
      oy -= 2 + q * 3;
      sy *= 1 + q * 0.04;
    }
    if ((e.spiralAim || 0) > 0) {
      const q = clamp(1 - e.spiralAim / (e.spiralAimMax || 0.35), 0, 1);
      sx *= 1 + Math.sin(G.time * 40) * 0.02 * q;
      sy *= 1 + Math.sin(G.time * 40) * 0.02 * q;
    }
    if ((e.fanKick || 0) > 0) { ox += face * 4 * e.fanKick; sx *= 1 + e.fanKick * 0.06; }
    if ((e.pillarKick || 0) > 0) { oy -= 3 * e.pillarKick; }
    if ((e.spiralT || 0) > 0) { rot += Math.sin(G.time * 24) * 0.035; }
    if ((e.tpKick || 0) > 0) { sy *= 1 + 0.08 * e.tpKick; }
    if ((e.tpFx || 0) > 0) {
      const k = clamp(e.tpFx / 0.35, 0, 1);
      sy *= 1 + k * 0.12;
      sx *= 1 - k * 0.06;
    }
  } else if (e.boss) {
    const br = Math.sin(G.time * 2.2);
    oy -= 1.5 + br * 1.5;
    sx *= 1 + br * 0.018;
    sy *= 1 - br * 0.014;
    rot += Math.sin(t * 1.3) * 0.012;
  }
  // Pose serang: angkat badan lalu hantam, isi rune, tembak imp.
  if ((e.type === 'golem' || e.boss) && e.windup > 0) {
    const q = clamp(1 - e.windup / (e.windupMax || 1), 0, 1);
    oy -= (e.boss ? 9 : 6) * (0.4 + q * 0.6);
    sx *= 1 - q * 0.05;
    sy *= 1 + q * 0.09;
    rot += Math.sin(G.time * 46 + e.id) * 0.035 * q;
  }
  if (e.boss && e.ringT > 0) {
    const q = clamp(1 - e.ringT / (e.ringMax || 1), 0, 1);
    oy -= 2 + q * 5 + Math.sin(G.time * 38) * 1.2 * q;
    sx *= 1 + q * 0.03;
    sy *= 1 + q * 0.03;
  }
  if (e.boss && (e.ringKick || 0) > 0) {
    const k = e.ringKick;
    sy *= 1 - k * 0.09;
    sx *= 1 + k * 0.05;
  }
  if (e.type === 'imp' && e.aimT > 0) {
    const q = clamp(1 - e.aimT / (e.aimMax || 0.45), 0, 1);
    ox -= face * q * 3;
    rot -= face * q * 0.12;
  }
  if (e.type === 'imp' && (e.aimKick || 0) > 0) {
    const k = e.aimKick;
    ox += face * k * 5;
    rot += face * k * 0.2;
    sx *= 1 + k * 0.07;
    sy *= 1 - k * 0.05;
  }
  // Lunge visual setelah telegraph (posisi logika tidak berubah).
  if (!frozenNow && (e.lungeT || 0) > 0) {
    const k = Math.min(1, e.lungeT / 0.12);
    ox += face * k * 4;
    sx *= 1 + k * 0.06;
    sy *= 1 - k * 0.05;
  }
  // Telegraph melee kecil: tarik badan ke belakang + memipih sebelum menerjang.
  if (!frozenNow && e.windup > 0 && e.windupType === 'melee' && (e.type === 'goblin' || e.type === 'slime')) {
    const q = clamp(1 - e.windup / (e.windupMax || 0.25), 0, 1);
    ox -= face * q * 4;
    sx *= 1 + q * 0.12;
    sy *= 1 - q * 0.12;
    rot -= face * q * 0.08;
  }
  if (!frozenNow && (e.hurtT || 0) > 0) {
    const k = e.hurtT / 0.14;
    ox += (e.hurtDir || 1) * 4 * k;
    rot += (e.hurtDir || 1) * 0.16 * k;
    sy *= 1 - 0.08 * k;
  }
  if (!frozenNow && e.squash > 0) {
    const k = Math.min(1, e.squash / 0.18);
    sx *= 1 + k * 0.18;
    sy *= 1 - k * 0.22;
  }
  ctx.save();
  ctx.translate(e.x + ox, baseY);
  ctx.rotate(rot);
  ctx.scale(sx * face, sy);
  ctx.drawImage(spr, -w / 2, dy + oy - baseY, w, h);
  // CHILL/WET (melambat atau basah, belum beku): tint biru muda tipis pada sprite.
  if (!frozenNow && e.st && (e.st.slow > 0 || e.st.wet > 0)) {
    const chillA = e.st.slow > 0
      ? 0.12 + Math.min(0.16, (e.st.slowMul || 0) * 0.22) + Math.sin(G.time * 4 + e.id) * 0.03
      : 0.10 + Math.sin(G.time * 5 + e.id) * 0.03;
    ctx.globalAlpha = chillA;
    ctx.drawImage(tintSprite(spr, '#7dd3fc'), -w / 2, dy + oy - baseY, w, h);
    ctx.globalAlpha = 1;
  }
  // Kedipan oranye-merah tipis saat telegraph melee (hanya piksel sprite).
  if (e.windup > 0 && e.windupType === 'melee' && (e.type === 'goblin' || e.type === 'slime' || e.type === 'mirrorSlime' || e.type === 'miniSlime')) {
    const q = clamp(1 - e.windup / (e.windupMax || 0.25), 0, 1);
    const blink = 0.25 + 0.75 * (Math.sin(G.time * 26) > 0 ? 1 : 0);
    ctx.globalAlpha = 0.12 + q * 0.22 * blink;
    ctx.drawImage(tintSprite(spr, '#ff5a28'), -w / 2, dy + oy - baseY, w, h);
    ctx.globalAlpha = 1;
  }
  // === Overlay khusus variasi musuh & boss unik (mengikuti transform sprite) ===
  const s2 = 2;
  const ov = (x, y, ww, hh, col) => { ctx.fillStyle = col; ctx.fillRect(-w / 2 + x * s2, dy + oy - baseY + y * s2, ww * s2, hh * s2); };
  if (e.type === 'bomberImp' && e.fusing) {
    const k = 1 - clamp((e.fuseT || 0) / (e.fuseMax || 0.6), 0, 1);
    if (Math.sin(G.time * (18 + k * 30)) > 0) {
      ctx.globalAlpha = 0.35 + k * 0.45;
      ctx.drawImage(tintSprite(spr, '#ff5a28'), -w / 2, dy + oy - baseY, w, h);
      ctx.globalAlpha = 1;
    }
  }
  if (e.type === 'galeArcher' && e.aimT > 0) {
    const q = clamp(1 - e.aimT / (e.aimMax || 0.5), 0, 1);
    ctx.globalAlpha = 0.22 + q * 0.4;
    ctx.drawImage(tintSprite(spr, '#d6ff9e'), -w / 2, dy + oy - baseY, w, h);
    ctx.globalAlpha = 1;
  }
  if (e.type === 'leechShaman' && (e.healCastT || 0) > 0) {
    const q = clamp(1 - e.healCastT / (e.healCastMax || 0.35), 0, 1);
    ctx.globalAlpha = 0.22 + q * 0.45;
    ctx.drawImage(tintSprite(spr, '#7ef0d0'), -w / 2, dy + oy - baseY, w, h);
    ctx.globalAlpha = 1;
  }
  if (e.type === 'ironwoodGuardian') {
    const gl = e.enraged ? (0.65 + 0.35 * Math.sin(G.time * 9)) : 0.25;
    if (e.enraged) {
      // Mata membara oranye + lumut/urat hijau menyala + bara di bahu.
      ov(20, 11, 3, 3, `rgba(255,179,71,${gl})`); ov(25, 11, 3, 3, `rgba(255,179,71,${gl})`);
      ov(21, 12, 2, 2, `rgba(255,243,196,${gl})`); ov(26, 12, 2, 2, `rgba(255,243,196,${gl})`);
      ov(22, 26, 2, 6, `rgba(255,138,61,${gl})`); ov(26, 28, 3, 2, `rgba(168,230,74,${gl})`); ov(18, 30, 3, 2, `rgba(168,230,74,${gl})`);
      ov(20, 38, 8, 3, `rgba(168,230,74,${gl * 0.8})`);
      ov(31, 22, 4, 4, `rgba(255,138,61,${gl * 0.7})`); ov(5, 20, 4, 3, `rgba(255,138,61,${gl * 0.6})`);
    } else {
      ov(22, 27, 2, 4, `rgba(255,138,61,${gl * 0.7})`);
    }
  } else if (e.type === 'magmaWyrmLord') {
    const gl = e.enraged ? (0.7 + 0.3 * Math.sin(G.time * 11)) : (0.3 + 0.15 * Math.sin(G.time * 5));
    ov(21, 30, 6, 6, `rgba(255,138,61,${gl * 0.55})`);
    ov(22, 31, 4, 4, `rgba(255,224,138,${gl * 0.8})`);
    ov(23, 32, 2, 2, `rgba(255,251,230,${gl})`);
    if (e.enraged) {
      ov(20, 11, 3, 2, `rgba(255,209,102,${gl})`); ov(25, 11, 3, 2, `rgba(255,209,102,${gl})`);
      ov(22, 24, 2, 8, `rgba(255,224,138,${gl * 0.85})`); ov(18, 30, 5, 2, `rgba(255,179,71,${gl * 0.85})`);
      ov(24, 34, 5, 2, `rgba(255,224,138,${gl * 0.85})`); ov(28, 24, 2, 4, `rgba(255,209,102,${gl})`);
      ov(39, 28, 4, 8, `rgba(255,77,26,${gl * 0.75})`); ov(16, 36, 3, 2, `rgba(255,138,61,${gl * 0.8})`);
      ov(23, 1, 2, 4, `rgba(255,224,138,${gl})`);
    }
  } else if (e.type === 'glacialArchon') {
    const gl = e.enraged ? (0.65 + 0.35 * Math.sin(G.time * 8)) : (0.3 + 0.15 * Math.sin(G.time * 4));
    ov(19, 24, 4, 4, `rgba(214,251,255,${gl * 0.6})`); ov(20, 25, 2, 2, `rgba(232,247,255,${gl})`);
    ov(17, 11, 3, 3, `rgba(127,227,255,${e.enraged ? gl : gl * 0.6})`); ov(22, 11, 3, 3, `rgba(127,227,255,${e.enraged ? gl : gl * 0.6})`);
    if (e.enraged) {
      ov(18, 12, 1, 1, `rgba(255,255,255,${gl})`); ov(23, 12, 1, 1, `rgba(255,255,255,${gl})`);
      ov(14, 30, 14, 2, `rgba(127,227,255,${gl * 0.85})`);
      ov(21, 0, 2, 4, `rgba(255,255,255,${gl})`);
      ov(12, 20, 2, 8, `rgba(165,216,255,${gl * 0.8})`); ov(28, 20, 2, 8, `rgba(165,216,255,${gl * 0.8})`);
      ov(36, 8, 4, 4, `rgba(255,255,255,${gl * 0.8})`);
    }
  }
  ctx.restore();

  // === Balok es FROZEN / aura salju CHILL ===
  if (frozenNow) {
    drawIcePrism(e);
  } else if (e.st && (e.st.slow > 0 || e.st.wet > 0)) {
    // Butiran es turun pelan di sekitar badan (bedakan CHILL dari FROZEN).
    for (let i = 0; i < 5; i++) {
      const ph = (G.time * 0.4 + i * 0.23 + (e.id % 7) * 0.11) % 1;
      const sway = Math.sin(G.time * 1.8 + i * 2.1 + e.id) * 4;
      const gx = Math.round(e.x + sway + (i - 2) * e.r * 0.4);
      const gy = Math.round(e.y - e.r - 6 + ph * (e.r * 2 + 8));
      ctx.fillStyle = rgba(i % 2 ? '#bfe4ff' : '#e0f2fe', (1 - ph) * 0.55);
      ctx.fillRect(gx, gy, 2, 2);
    }
    // Tetesan air kecil jatuh dari tubuh ke lantai (status WET/CHILL).
    for (let i = 0; i < 3; i++) {
      const ph = (G.time * 0.8 + i * 0.33 + e.id * 0.07) % 1;
      const ddx = Math.floor(e.x + Math.sin(e.id + i * 2.1) * e.r * 0.7);
      const ddy = Math.floor(e.y - e.r * 0.5 + ph * (e.r * 1.5 + 10));
      ctx.fillStyle = rgba(i % 2 ? '#a5d8ff' : '#d6fbff', (1 - ph) * 0.6);
      ctx.fillRect(ddx, ddy, 1, 2);
    }
  }

  // === Efek dunia khusus (teleport Archon & kabut dash Wyrm) ===
  if (e.type === 'glacialArchon' && (e.tpFx || 0) > 0) {
    const k = clamp(e.tpFx / 0.35, 0, 1);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba('#7fe3ff', 0.65 * k);
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 10 + (1 - k) * 34, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgba('#d6fbff', 0.5 * k);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 0.7 + (1 - k) * 20, 0, TAU); ctx.stroke();
    ctx.fillStyle = rgba('#d6fbff', 0.45 * k);
    ctx.fillRect(Math.round(e.x) - 2, Math.round(e.y - 90 - (1 - k) * 40), 4, 100);
    ctx.restore();
  }
  if (e.type === 'magmaWyrmLord' && (e.chargeT || 0) > 0) {
    const a = e.chargeAng || 0;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(e.x, e.y, e.x - Math.cos(a) * 96, e.y - Math.sin(a) * 96);
    g.addColorStop(0, rgba('#ffd166', 0.6));
    g.addColorStop(0.5, rgba('#ff7a2a', 0.35));
    g.addColorStop(1, rgba('#ff4d1a', 0));
    ctx.strokeStyle = g;
    ctx.lineWidth = 20;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    ctx.lineTo(e.x - Math.cos(a) * 92, e.y - Math.sin(a) * 92);
    ctx.stroke();
    ctx.restore();
  }

  // === Status visual di badan musuh (selama efek menempel) ===
  const stt = e.st;
  if (stt) {
    if (stt.burn > 0) {
      // BURNING: 2 lidah api kecil menari di sisi/atas tubuh + flicker glow di kaki.
      const fg = 0.5 + 0.5 * Math.sin(G.time * 18 + e.id);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gg = ctx.createRadialGradient(e.x, e.y + e.r * 0.5, 1, e.x, e.y + e.r * 0.5, e.r * 1.7);
      gg.addColorStop(0, rgba('#ff8a3d', 0.26 + fg * 0.16));
      gg.addColorStop(1, rgba('#ff6b35', 0));
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.ellipse(e.x, e.y + e.r * 0.5, e.r * 1.7, e.r * 0.62, 0, 0, TAU); ctx.fill();
      ctx.restore();
      for (let i = 0; i < 2; i++) {
        const fl = Math.sin(G.time * 18 + e.id * 1.7 + i * 2.1);
        const fh = 4 + Math.abs(fl) * 5;
        const bx = Math.round(e.x + (i === 0 ? -1 : 1) * (3 + i * 3));
        const by = Math.round(dy + h * 0.42 - i * 3);
        ctx.fillStyle = i === 0 ? '#ff8a3d' : '#ffd166';
        ctx.fillRect(bx, by - Math.round(fh), 2, Math.round(fh));
        ctx.fillStyle = 'rgba(255,253,240,0.85)';
        ctx.fillRect(bx, by - Math.round(fh) + 1, 1, 1);
      }
    }
    if (stt.freeze > 0) {
      // CHILL/FROZEN: lapisan kristal cyan transparan + outline putih tajam.
      ctx.fillStyle = 'rgba(120,210,255,0.18)';
      ctx.fillRect(Math.round(e.x - w * 0.34), Math.round(dy + 2), Math.round(w * 0.68), Math.round(h - 4));
      ctx.strokeStyle = 'rgba(255,253,240,0.85)';
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(e.x - w * 0.34) + 0.5, Math.round(dy + 2) + 0.5, Math.round(w * 0.68) - 1, Math.round(h - 4) - 1);
      ctx.strokeStyle = 'rgba(165,216,255,0.75)';
      ctx.strokeRect(Math.round(e.x - w * 0.34) + 1.5, Math.round(dy + 3) + 0.5, Math.round(w * 0.68) - 3, Math.round(h - 6) - 1);
      for (let i = 0; i < 3; i++) {
        const cx2 = e.x + (i - 1) * 7;
        ctx.fillStyle = i % 2 ? '#d6fbff' : '#a5d8ff';
        ctx.fillRect(Math.round(cx2), Math.round(e.y + e.r * 0.45 - i), 2, 5);
      }
    } else if (stt.slow > 0) {
      // Lumpur/pasir/basah menempel di kaki.
      const col = stt.wet > 0 ? '#4dabf7' : '#8b6a3a';
      for (let i = 0; i < 3; i++) {
        const ph = Math.sin(G.time * 6 + i * 2.1 + e.id) * 0.5 + 0.5;
        ctx.fillStyle = rgba(col, 0.35 + ph * 0.4);
        ctx.fillRect(Math.round(e.x + (i - 1) * 6), Math.round(e.y + e.r * 0.55 + ph * 3), 2, 2);
      }
    }
    if (stt.stun > 0) {
      // STUNNED: bintang/titik kuning berputar kecil di atas kepala.
      const cy = Math.round(dy - 6);
      for (let i = 0; i < 3; i++) {
        const a = G.time * 6 + i * TAU / 3;
        const px = Math.round(e.x + Math.cos(a) * 7);
        const py = Math.round(cy + Math.sin(a) * 3);
        ctx.fillStyle = i === 0 ? '#fff2a8' : '#ffd166';
        ctx.fillRect(px, py, 2, 2);
        if (i === 0) { ctx.fillRect(px - 1, py, 1, 1); ctx.fillRect(px + 2, py, 1, 1); ctx.fillRect(px, py - 1, 1, 1); ctx.fillRect(px, py + 2, 1, 1); }
      }
    }
  }

  // Aura tambahan saat ancang-ancang hantaman.
  if (e.windup > 0 && (e.boss || e.type === 'golem')) {
    const q = clamp(1 - e.windup / (e.windupMax || 1), 0, 1);
    const fl = 0.7 + Math.sin(G.time * 42 + e.id) * 0.3;
    const ar = e.r * (1.3 + q * 0.9);
    const col = e.type === 'boss' ? '#ff4ad8' : (e.boss ? bossFxCol(e.type) : '#ffb347');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const grd = ctx.createRadialGradient(e.x, e.y - 4, 1, e.x, e.y - 4, ar);
    grd.addColorStop(0, rgba(col, (0.28 + q * 0.32) * fl));
    grd.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(e.x, e.y - 4, ar, 0, TAU); ctx.fill();
    ctx.restore();
  }

  if (e.elite) {
    const a = 0.28 + Math.sin(G.time * 5 + e.id) * 0.14;
    ctx.strokeStyle = `rgba(255,209,102,${a})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(e.x, e.y + e.r * 0.7, e.r * 1.4, e.r * 0.5, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(e.x - 5, dy - 11 + bob, 2, 4);
    ctx.fillRect(e.x - 1, dy - 14 + bob, 2, 7);
    ctx.fillRect(e.x + 3, dy - 11 + bob, 2, 4);
  }
  if (e.boss && e.enraged) {
    const a = 0.25 + Math.sin(G.time * 6) * 0.15;
    const col = bossFxCol(e.type);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(col, a + 0.15);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 12 + Math.sin(G.time * 3) * 4, 0, TAU); ctx.stroke();
    if (e.type === 'ironwoodGuardian') {
      // Cincin kedua hijau-oranye + serpihan akar berputar.
      ctx.strokeStyle = rgba('#a8e64a', a);
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 19 + Math.sin(G.time * 4 + 1) * 3, 0, TAU); ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const ang = G.time * 0.9 + i * TAU / 8;
        ctx.fillStyle = rgba(i % 2 ? '#a8e64a' : '#ffb347', 0.75);
        ctx.fillRect(Math.round(e.x + Math.cos(ang) * (e.r + 12)), Math.round(e.y + Math.sin(ang) * (e.r + 12) * 0.72), 3, 3);
      }
    } else if (e.type === 'magmaWyrmLord') {
      // Cincin bara + percikan api naik.
      ctx.strokeStyle = rgba('#ffd166', a);
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 18 + Math.sin(G.time * 4 + 1) * 3, 0, TAU); ctx.stroke();
      for (let i = 0; i < 10; i++) {
        const ang = G.time * 1.6 + i * TAU / 10;
        ctx.fillStyle = rgba(i % 2 ? '#ff7a2a' : '#ffd166', 0.8);
        ctx.fillRect(Math.round(e.x + Math.cos(ang) * (e.r + 12)), Math.round(e.y - 10 - Math.abs(Math.sin(ang)) * 26 - (i % 3) * 4), 2, 3);
      }
    } else if (e.type === 'glacialArchon') {
      // Cincin es + pecahan kristal mengorbit.
      ctx.strokeStyle = rgba('#d6fbff', a);
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 18 + Math.sin(G.time * 4 + 1) * 3, 0, TAU); ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const ang = -G.time * 1.1 + i * TAU / 6;
        const kx = e.x + Math.cos(ang) * (e.r + 20), ky = e.y + Math.sin(ang) * (e.r + 20) * 0.72;
        ctx.fillStyle = rgba('#a5d8ff', 0.8); ctx.fillRect(Math.round(kx) - 1, Math.round(ky) - 3, 3, 6);
        ctx.fillStyle = rgba('#ffffff', 0.8); ctx.fillRect(Math.round(kx) - 1, Math.round(ky) - 3, 1, 2);
      }
    }
    ctx.restore();
  }

  if (e.st.freeze > 0 || e.st.slow > 0) {
    ctx.strokeStyle = 'rgba(165,216,255,' + (e.st.freeze > 0 ? 0.7 : 0.35) + ')';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 4, 0, TAU); ctx.stroke();
  }
  const hasTelegraph = e.windup > 0 || e.aimT > 0 || e.ringT > 0 || e.state === 'TELEGRAPH'
    || (e.rockAimT || 0) > 0 || (e.chargeAimT || 0) > 0 || (e.chargeT || 0) > 0
    || (e.novaAimT || 0) > 0 || (e.fanAimT || 0) > 0 || (e.spiralAim || 0) > 0
    || (e.healCastT || 0) > 0 || (e.fusing && (e.fuseT || 0) > 0) || (e.tpFx || 0) > 0;
  if (hasTelegraph) drawWindupTelegraph(e);

  const hasBar = !e.boss && e.hp < e.maxHp;
  if (e.type === 'boss' && e.ringT > 0) drawBossRingRune(e);

  // Imp mengumpulkan bola api di tangannya sebelum menembak.
  if (e.type === 'imp' && e.aimT > 0) {
    const q = clamp(1 - e.aimT / (e.aimMax || 0.45), 0, 1);
    const hand = impHandPos(e, q);
    if (G.player) {
      ctx.save();
      ctx.strokeStyle = rgba('#ff8a3d', 0.22 + q * 0.4);
      ctx.lineWidth = 1 + q * 0.8;
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -G.time * 90;
      ctx.beginPath(); ctx.moveTo(hand.x, hand.y); ctx.lineTo(G.player.x, G.player.y); ctx.stroke();
      ctx.setLineDash([]);
      // Reticle 4 takik berputar di posisi pemain.
      ctx.strokeStyle = rgba('#ffd166', 0.35 + q * 0.5);
      ctx.lineWidth = 1.2;
      const rr = 6 + q * 5, ra = G.time * 2.4;
      for (let i = 0; i < 4; i++) {
        const a = ra + i * TAU / 4;
        ctx.beginPath(); ctx.arc(G.player.x, G.player.y, rr, a, a + 0.5); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const grd = ctx.createRadialGradient(hand.x, hand.y, 1, hand.x, hand.y, 10 + q * 10);
    grd.addColorStop(0, 'rgba(255,224,138,0.9)');
    grd.addColorStop(1, 'rgba(255,107,53,0)');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(hand.x, hand.y, 10 + q * 10, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ff6b35';
    ctx.beginPath(); ctx.arc(hand.x, hand.y, 3 + q * 4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath(); ctx.arc(hand.x, hand.y, 1.5 + q * 2, 0, TAU); ctx.fill();
    // 3 percikan mengorbit.
    for (let i = 0; i < 3; i++) {
      const a = G.time * 7 + i * TAU / 3;
      const rr2 = 6 + q * 6;
      ctx.fillStyle = i % 2 ? '#ffd166' : '#ff8a3d';
      ctx.fillRect(Math.round(hand.x + Math.cos(a) * rr2), Math.round(hand.y + Math.sin(a) * rr2 * 0.7), 2, 2);
    }
    // Tanda seru piksel berkedip di atas kepala.
    if (Math.sin(G.time * 26) > 0) {
      const ex = Math.round(e.x), ey = Math.round(dy + bob - (hasBar ? 28 : 12));
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(ex - 2, ey - 8, 4, 5);
      ctx.fillRect(ex - 2, ey - 1, 4, 2);
    }
  }
  drawStatusIcons(e, hasBar ? dy + bob - 16 : dy + bob - 5);
  if (e.dummy) label(e.name, Math.floor(e.x), Math.floor(dy + bob - (hasBar ? 24 : 12)), 8, e.type === 'dummyFrost' ? '#a5d8ff' : e.type === 'dummyCinder' ? '#ffb347' : '#d8cfae', 'center', true, false);
}
// Bar HP musuh biasa: tipis di atas kepala saat HP < 100% + trailing putih.
export function drawEnemyBars() {
  for (const e of G.enemies) {
    if (e.dead || e.boss || e.spawnT > 0 || e.hp >= e.maxHp) continue;
    const set = SPRITES.enemy[e.type];
    const spr = set.frames[0];
    const w = spr.width * 2, h = spr.height * 2;
    const dy = e.y + e.r + 4 - h;
    const bob = Math.round(Math.sin(e.anim * 8) * 1.2);
    const w2 = Math.max(24, e.r * 2 + 4);
    const pct = clamp(e.hp / e.maxHp, 0, 1);
    const tr = clamp((e.hpTrail === undefined ? e.hp : e.hpTrail) / e.maxHp, 0, 1);
    const barX = Math.round(e.x - w2 / 2), barY = Math.round(dy + bob - 8);
    ctx.fillStyle = '#14141f';
    ctx.fillRect(barX, barY, w2, 4);
    if (tr > pct) {
      ctx.fillStyle = '#fff3c4';
      ctx.fillRect(barX + 1, barY + 1, Math.max(0, (w2 - 2) * tr), 2);
    }
    ctx.fillStyle = pct > 0.5 ? '#6fdc77' : pct > 0.25 ? '#ffd166' : '#e84a5f';
    ctx.fillRect(barX + 1, barY + 1, Math.max(0, (w2 - 2) * pct), 2);
  }
}
// Mode Debug Hitbox (H): lingkaran tipis hijau pemain, merah musuh, kuning proyektil.
export function drawDebugHitboxes() {
  if (!G.showHitboxes) return;
  ctx.save();
  ctx.lineWidth = 1;
  if (G.player) {
    ctx.strokeStyle = 'rgba(126,240,130,0.95)';
    ctx.beginPath(); ctx.arc(G.player.x, G.player.y, G.player.r, 0, TAU); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,74,90,0.95)';
  for (const e of G.enemies) {
    if (e.dead || e.spawnT > 0) continue;
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, TAU); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,224,102,0.95)';
  for (const pr of G.projectiles) {
    if (pr.dead) continue;
    ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.r, 0, TAU); ctx.stroke();
  }
  // Outline collision zona AoE sesuai shape (circle, cluster, line, cone, ring).
  for (const z of G.zones) {
    if (z.telegraph) continue;
    ctx.strokeStyle = z.shape === 'ring' ? 'rgba(255,120,255,0.95)'
      : z.shape === 'cluster' ? 'rgba(255,180,90,0.95)'
      : z.shape === 'cone' ? 'rgba(160,255,120,0.95)'
      : z.shape === 'line' ? 'rgba(255,120,120,0.95)'
      : 'rgba(220,220,255,0.95)';
    zoneShapePath(z, z.r || 0);
    ctx.stroke();
    // Penanda arah untuk bentuk berorientasi.
    if (z.shape === 'line' || z.shape === 'cone') {
      ctx.beginPath();
      ctx.moveTo(z.x, z.y);
      ctx.lineTo(z.x + Math.cos(z.ang || 0) * (z.r || 10), z.y + Math.sin(z.ang || 0) * (z.r || 10) * 0.76);
      ctx.stroke();
    }
  }
  ctx.restore();
}
export function drawSummon(s) {
  const spr = SPRITES.enemy.golem.frames[Math.floor(s.anim * 5) % 2];
  const w = spr.width * 2, h = spr.height * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(s.x, s.y + 12, 18, 6, 0, 0, TAU); ctx.fill();
  ctx.drawImage(spr, Math.round(s.x - w / 2), Math.round(s.y + s.r + 4 - h), w, h);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const grd = ctx.createRadialGradient(s.x, s.y, 2, s.x, s.y, 32);
  grd.addColorStop(0, 'rgba(255,120,40,0.35)');
  grd.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = grd;
  ctx.beginPath(); ctx.arc(s.x, s.y, 32, 0, TAU); ctx.fill();
  ctx.restore();
  const pct = clamp(s.life / s.maxLife, 0, 1);
  ctx.fillStyle = '#14141f'; ctx.fillRect(s.x - 16, s.y + 24, 32, 3);
  ctx.fillStyle = '#ff8a3d'; ctx.fillRect(s.x - 16, s.y + 24, 32 * pct, 3);
}
// Pita ekor proyektil: lebar di dekat proyektil, meruncing tajam ke 0 di belakang.
function drawProjTrail(pr, cols, sc) {
  const tr = pr.trail;
  if (!tr || tr.length < 4) return;
  const n = tr.length / 2;
  const pts = [];
  for (let i = 0; i < n; i++) pts.push({ x: tr[i * 2], y: tr[i * 2 + 1], k: i / (n - 1) });
  const maxW = ((pr.kind === 'wind' ? 3.4 : pr.kind === 'earth' ? 5.4 : 6.4) + pr.r * 0.6) * sc;
  const left = [], right = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(n - 1, i + 1)];
    let tx = p1.x - p0.x, ty = p1.y - p0.y;
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl; ty /= tl;
    const nx = -ty, ny = tx;
    const w = maxW * Math.pow(pts[i].k, 1.35) * 0.5;
    left.push({ x: pts[i].x + nx * w, y: pts[i].y + ny * w });
    right.push({ x: pts[i].x - nx * w, y: pts[i].y - ny * w });
  }
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(left[0].x, left[0].y);
    for (let i = 1; i < n; i++) ctx.lineTo(left[i].x, left[i].y);
    for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
    ctx.closePath();
  };
  const head = pts[n - 1], tail = pts[0];
  const grd = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
  if (pr.kind === 'fire' || pr.kind === 'lava') {
    // Api: kuning -> oranye -> merah -> abu tipis.
    grd.addColorStop(0, 'rgba(120,110,105,0)');
    grd.addColorStop(0.3, rgba('#b91c1c', 0.5));
    grd.addColorStop(0.7, rgba('#f97316', 0.8));
    grd.addColorStop(1, rgba('#fef08a', 0.95));
  } else {
    grd.addColorStop(0, rgba(cols[0], 0));
    grd.addColorStop(0.55, rgba(cols[1] || cols[0], 0.45));
    grd.addColorStop(1, rgba(cols[0], 0.9));
  }
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  path();
  ctx.strokeStyle = 'rgba(15,10,20,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = grd;
  path();
  ctx.fill();
  // Serat dalam lebih terang mengikuti sumbu ekor.
  ctx.strokeStyle = rgba('#fffdf0', 0.3);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
  ctx.restore();
}
export function drawProjectiles() {
  for (const pr of G.projectiles) {
    const cols = PARTICLE_COLORS[pr.kind] || PARTICLE_COLORS.fire;
    const tier = pr.tier || 1;
    const combo = pr.owner === 'player' && tier >= 2;
    const comboK = combo ? (tier >= 3 ? 1.5 : 1.25) : 1; // skala visual kombo 1,25x-1,5x
    const els = pr.els || [];
    const hasEl = (x) => els.includes(x);
    const over = tier >= 3 || (pr.r || 0) >= 12;
    const sc = (over ? 1.15 : 1) * comboK;
    // Warna elemen kedua (metadata visual) untuk tepi/aura kombo.
    let edgeCol = null;
    if (combo && pr.els && pr.els.length > 1) {
      const primary = pr.kind === 'water' || pr.kind === 'ice' ? 'W'
        : pr.kind === 'earth' ? 'E' : pr.kind === 'wind' ? 'R' : 'Q';
      const other = pr.els.find(el => el !== primary) || pr.els[0];
      if (ELEMENTS[other]) edgeCol = ELEMENTS[other].light;
    }
    drawProjTrail(pr, cols, sc);
    // Fire Bolt: bayangan oval di lantai terpisah (badan diangkat seperti z).
    const boltQ = pr.owner === 'player' && pr.kind === 'fire' && tier === 1
      && pr.els && pr.els.length === 1 && pr.els[0] === 'Q';
    const jetW = pr.owner === 'player' && pr.kind === 'water' && tier === 1
      && pr.els && pr.els.length === 1 && pr.els[0] === 'W';
    const rockE = pr.owner === 'player' && pr.kind === 'earth' && tier === 1
      && pr.els && pr.els.length === 1 && pr.els[0] === 'E';
    const steamOrb = pr.kind === 'steam';
    // Big Fireball QQ: sprite khusus + bayangan yang membesar mendekati lantai.
    const qqBall = pr.owner === 'player' && pr.kind === 'fire' && (pr.tier || 1) === 2
      && pr.els && pr.els.length === 2 && pr.els.every(e => e === 'Q');
    const qqLift = qqBall ? 4 + Math.sin(G.time * 8 + pr.id) * 1.5 : 0;
    if (qqBall) {
      ctx.fillStyle = 'rgba(0,0,0,' + (0.20 + (6 - qqLift) * 0.015).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(Math.floor(pr.x), Math.floor(pr.y + 8), pr.r * (0.95 + (6 - qqLift) * 0.04), pr.r * 0.4, 0, 0, TAU); ctx.fill();
    }
    if (boltQ || jetW || rockE || steamOrb) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath(); ctx.ellipse(Math.floor(pr.x), Math.floor(pr.y + 7), pr.r * (jetW ? 1.7 : rockE ? 1.5 : steamOrb ? 1.3 : 1.4), pr.r * 0.5, 0, 0, TAU); ctx.fill();
    }
    const bodyLift = qqBall ? qqLift : boltQ ? 5 + Math.sin(G.time * 10 + pr.id) * 1.2 : jetW ? 3 : rockE ? 5 : steamOrb ? 3 : 0;
    ctx.save();
    ctx.translate(Math.floor(pr.x), Math.floor(pr.y - bodyLift));
    // Rotasi mengikuti arah gerak: ujung proyektil selalu menukik ke depan.
    ctx.rotate(Math.atan2(pr.vy, pr.vx));
    const prPulse = 1 + Math.sin(G.time * 14 + pr.id) * 0.06;
    ctx.scale(prPulse * sc, prPulse * sc);

    // Halo glow tipis di moncong depan (khusus kombo 2-3 elemen).
    if (combo) {
      ctx.globalCompositeOperation = 'lighter';
      const hg = ctx.createRadialGradient(pr.r + 4, 0, 0, pr.r + 4, 0, pr.r + 15);
      hg.addColorStop(0, rgba(edgeCol || cols[1] || '#fffdf0', 0.5));
      hg.addColorStop(1, rgba(edgeCol || cols[1] || '#fffdf0', 0));
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.arc(pr.r + 4, 0, pr.r + 15, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }

    // Glow luar halus (additive) tapi inti tetap tebal (source-over).
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = rgba(cols[0], 0.18);
    ctx.beginPath(); ctx.arc(0, 0, pr.r + 6, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    if (pr.kind === 'wind') {
      // Angin: 1 sabit padat & tajam (4 lapis), tanpa tentakel panjang.
      const rr = pr.r;
      ctx.rotate(Math.sin(G.time * 28 + pr.id) * 0.08);
      const crescent = (Rout, Rin, cx) => {
        ctx.beginPath();
        ctx.arc(0, 0, Rout, -1.2, 1.2);
        ctx.arc(cx, 0, Rin, 1.02, -1.02, true);
        ctx.closePath();
      };
      // Lapis 1: outline hijau-teal gelap.
      crescent(rr + 5, rr * 0.95, -rr * 0.45);
      ctx.fillStyle = '#064e3b'; ctx.fill();
      ctx.strokeStyle = '#064e3b'; ctx.lineWidth = 1.6; ctx.stroke();
      // Lapis 2: badan teal-mint.
      crescent(rr + 3, rr * 0.85, -rr * 0.5);
      ctx.fillStyle = '#10b981'; ctx.fill();
      // Lapis 3: lapisan angin terang.
      crescent(rr + 1, rr * 0.7, -rr * 0.55);
      ctx.fillStyle = '#6ee7b7'; ctx.fill();
      // Lapis 4: tepi depan super tajam putih.
      ctx.strokeStyle = '#ecfdf5'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, rr + 4.2, -1.05, 1.05); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(0, 0, rr + 5, -0.9, 0.9); ctx.stroke();
      // Hot edge additive.
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(1, 0, rr + 2, -0.85, 0.85); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      // Potongan garis angin pendek yang langsung memudar.
      ctx.strokeStyle = 'rgba(236,253,245,0.45)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-rr * 1.5, -2); ctx.lineTo(-rr * 0.7, -1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-rr * 1.35, 2); ctx.lineTo(-rr * 0.8, 1); ctx.stroke();
    } else if (pr.kind === 'ice') {
      // Es: 1 mata tombak kristal padat (berlian memanjang) + serpihan 2px di belakang.
      const rr = pr.r;
      const L = rr + 10, Lb = rr * 1.15, Wd = rr * 0.85;
      const diamond = (k) => {
        ctx.beginPath();
        ctx.moveTo(Math.floor(L * k), 0);
        ctx.lineTo(0, Math.floor(Wd * k));
        ctx.lineTo(Math.floor(-Lb * k), 0);
        ctx.lineTo(0, Math.floor(-Wd * k));
        ctx.closePath();
      };
      // Lapis 1: outline biru tua.
      diamond(1);
      ctx.fillStyle = '#0c4a6e'; ctx.fill();
      ctx.strokeStyle = '#0c4a6e'; ctx.lineWidth = 2; ctx.stroke();
      // Lapis 2: badan biru laut.
      diamond(0.8);
      ctx.fillStyle = '#0284c7'; ctx.fill();
      // Lapis 3: sisi terang cyan (facet atas).
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(rr + 7, 0); ctx.lineTo(0, -Wd * 0.62); ctx.lineTo(-Lb * 0.72, 0); ctx.lineTo(0, -2);
      ctx.closePath(); ctx.fill();
      // Lapis 4: garis inti/highlight putih tajam.
      ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(rr + 8, 0); ctx.lineTo(-Lb * 0.6, 0); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(rr + 5, -1); ctx.lineTo(-Lb * 0.3, -1); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(Math.floor(rr * 0.5), Math.floor(-Wd * 0.28), 3, 1);
      // Hot core additive.
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(224,242,254,0.9)';
      ctx.beginPath(); ctx.ellipse(rr * 0.35, 0, rr * 0.5, rr * 0.12, 0, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      // Kombo WR: cincin angin sabit tipis di depan tombak.
      if (combo && hasEl('R')) {
        ctx.strokeStyle = 'rgba(6,78,59,0.8)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(rr + 8, 0, rr * 1.1, -1.0, 1.0); ctx.stroke();
        ctx.strokeStyle = '#6ee7b7'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(rr + 8, 0, rr * 1.1, -1.0, 1.0); ctx.stroke();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(236,253,245,0.9)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(rr + 8, 0, rr * 1.1, -0.8, 0.8); ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
      }
    } else if (pr.kind === 'water') {
      // Air: 1 peluru tetesan padat aerodinamis (4 lapis) + percikan tertinggal.
      const rr = pr.r;
      const nose = rr * 1.7, tail = -rr * 2.7, Wd = rr * 0.9;
      const body = (k) => {
        ctx.beginPath();
        ctx.moveTo(nose * k, 0);
        ctx.bezierCurveTo(rr * 0.6 * k, Wd * k, -rr * 0.5 * k, Wd * k, tail * k, 0);
        ctx.bezierCurveTo(-rr * 0.5 * k, -Wd * k, rr * 0.6 * k, -Wd * k, nose * k, 0);
        ctx.closePath();
      };
      // Lapis 1: outline biru gelap.
      body(1); ctx.fillStyle = '#1e3a8a'; ctx.fill();
      ctx.strokeStyle = '#1e3a8a'; ctx.lineWidth = 2; ctx.stroke();
      // Lapis 2: badan biru jenuh.
      body(0.82); ctx.fillStyle = '#2563eb'; ctx.fill();
      // Lapis 3: highlight cyan di punggung atas.
      ctx.fillStyle = '#60a5fa';
      ctx.beginPath();
      ctx.moveTo(nose * 0.8, -1);
      ctx.bezierCurveTo(rr * 0.4, -Wd * 0.7, -rr * 0.4, -Wd * 0.7, tail * 0.75, -1);
      ctx.bezierCurveTo(-rr * 0.3, -Wd * 0.25, rr * 0.3, -Wd * 0.3, nose * 0.8, -1);
      ctx.closePath(); ctx.fill();
      // Lapis 4: kilau busa putih di moncong.
      ctx.strokeStyle = '#f0f9ff'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(rr * 0.85, 0, rr * 0.45, -1.15, 1.15); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(rr * 0.6, 0, rr * 0.26, -1.2, 1.2); ctx.stroke();
      // Hot core.
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(240,249,255,0.9)';
      ctx.fillRect(Math.floor(rr * 0.5), -1, 3, 2);
      // Inti putih-cyan terang memanjang: kesan aliran bertekanan tinggi.
      ctx.strokeStyle = 'rgba(240,249,255,0.95)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(rr * 1.1, 0); ctx.lineTo(-rr * 1.6, 0); ctx.stroke();
      ctx.strokeStyle = 'rgba(125,211,252,0.8)';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(rr * 0.6, 0); ctx.lineTo(-rr * 0.9, 0); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      // Kombo QW: bola tekanan uap + gumpalan uap bulat di belakang.
      if (combo && hasEl('Q')) {
        ctx.globalCompositeOperation = 'lighter';
        const pg = ctx.createRadialGradient(rr * 0.4, 0, 0, rr * 0.4, 0, rr * 0.9);
        pg.addColorStop(0, 'rgba(255,255,255,0.9)');
        pg.addColorStop(0.5, 'rgba(191,228,255,0.6)');
        pg.addColorStop(1, 'rgba(125,211,252,0)');
        ctx.fillStyle = pg;
        ctx.beginPath(); ctx.arc(rr * 0.4, 0, rr * 0.9, 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        for (let i = 0; i < 3; i++) {
          const ox2 = -rr * 1.6 - i * rr * 0.5, oy2 = (i % 2 ? 1 : -1) * rr * 0.25;
          ctx.fillStyle = 'rgba(226,232,240,0.6)';
          ctx.beginPath(); ctx.arc(ox2, oy2, rr * (0.28 + i * 0.06), 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(148,163,184,0.5)';
          ctx.beginPath(); ctx.arc(ox2, oy2 + 2, rr * (0.2 + i * 0.05), 0, TAU); ctx.fill();
        }
      }
    } else if (pr.kind === 'earth') {
      // Tanah: 1 bongkahan batu oktagonal solid & berat yang berputar terus (4 lapis).
      ctx.rotate(pr.rot);
      const rr = pr.r;
      const oct = [];
      for (let i = 0; i < 8; i++) {
        const a = i * TAU / 8 + 0.2;
        const rad = rr * (1.02 + ((i * 29) % 10) / 42);
        oct.push([Math.floor(Math.cos(a) * rad), Math.floor(Math.sin(a) * rad * 0.92)]);
      }
      const poly = (pts, sx = 1, sy = 1, ox2 = 0, oy2 = 0) => {
        ctx.beginPath();
        pts.forEach(([x, y], i) => i ? ctx.lineTo(x * sx + ox2, y * sy + oy2) : ctx.moveTo(x * sx + ox2, y * sy + oy2));
        ctx.closePath();
      };
      // Lapis 1: outline cokelat kehitaman.
      poly(oct); ctx.fillStyle = '#291506'; ctx.fill();
      ctx.strokeStyle = '#291506'; ctx.lineWidth = 2; ctx.stroke();
      // Lapis 2: sisi bayangan bawah.
      poly(oct, 0.9, 0.9, 0, rr * 0.1); ctx.fillStyle = '#5c2d0c'; ctx.fill();
      // Lapis 3: badan utama batu.
      poly(oct, 0.84, 0.84); ctx.fillStyle = '#92400e'; ctx.fill();
      poly(oct, 0.66, 0.62, rr * 0.08, -rr * 0.12); ctx.fillStyle = '#b45309'; ctx.fill();
      // Lapis 4: sisi atas/sudut terang + kilau mineral.
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.moveTo(-rr * 0.5, -rr * 0.3); ctx.lineTo(0, -rr * 0.7); ctx.lineTo(rr * 0.55, -rr * 0.22); ctx.lineTo(rr * 0.05, -rr * 0.05);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(253,230,138,0.85)';
      ctx.fillRect(Math.floor(rr * 0.1), Math.floor(-rr * 0.45), 2, 2);
      ctx.fillRect(Math.floor(-rr * 0.2), Math.floor(-rr * 0.35), 2, 1);
      // Retak batu.
      ctx.strokeStyle = '#291506'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-rr * 0.3, 0); ctx.lineTo(-rr * 0.05, rr * 0.35); ctx.lineTo(-rr * 0.25, rr * 0.6); ctx.stroke();
      // Hot core kilau.
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,253,240,0.6)';
      ctx.fillRect(Math.floor(rr * 0.2), Math.floor(-rr * 0.5), 2, 2);
      ctx.globalCompositeOperation = 'source-over';
      // Kombo magma (Q + E): retakan inti lava menyala + percikan bara.
      if (combo && hasEl('Q')) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = '#facc15'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-rr * 0.2, -rr * 0.1); ctx.lineTo(rr * 0.05, rr * 0.2); ctx.lineTo(-rr * 0.1, rr * 0.5); ctx.stroke();
        ctx.strokeStyle = '#f97316'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(rr * 0.2, -rr * 0.2); ctx.lineTo(rr * 0.1, rr * 0.15); ctx.stroke();
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(Math.floor(-rr * 0.2), Math.floor(rr * 0.1), 2, 2);
        ctx.globalCompositeOperation = 'source-over';
      }
    } else if (pr.kind === 'fire' || pr.kind === 'lava') {
      // Api: Fire Bolt = komet kecil; Big Fireball (QQ/QQQ/AoE) = meteor padat menyatu.
      const r = pr.r;
      const bigFire = (pr.aoe || 0) > 0 || r >= 9 || tier >= 3;
      // QQ memakai sprite FireballQQ frame 6-20 bila gambar siap; jika tidak, fallback prosedural.
      const qqImg = qqBall ? _vfx.fireballQQ : null;
      if (qqImg && qqImg.complete && qqImg.naturalWidth) {
        // Frame 0-18 berdasarkan umur proyektil: loop mulus tanpa sendat.
        // Skala adaptif: target tampil ~70px apa pun resolusi sheet-nya.
        const elapsed = pr.maxLife - pr.life;
        const idx = Math.floor(elapsed * 24) % 19;
        const kQ = clamp(62 / (qqImg.width / FIREBALLQQ_FRAMES.cols), 0.03, 0.6);
        drawSheetFrame(qqImg, FIREBALLQQ_FRAMES, idx, 0, 0, kQ, false);
      } else if (bigFire) {
        // === BOLA API RAKSASA / METEOR: satu bentuk utuh, tanpa tentakel terpisah ===
        const R0 = r * 1.15;
        const L = r * 3.2;
        const boil = (k) => Math.sin(G.time * 22 + k * 2.3 + pr.id) * 0.05;
        // Poligon menyatu: kepala bergerigi di depan + kerucut ekor meruncing ke 1 ujung.
        const pts = [];
        for (let i = 0; i <= 9; i++) {
          const a = -Math.PI / 2 + (i / 9) * Math.PI;
          const jag = 1 + (i % 2 ? 0.10 : -0.06) + boil(i);
          pts.push([Math.cos(a) * R0 * 1.18 * jag, Math.sin(a) * R0 * jag]);
        }
        const tipX = -L, tipY = Math.sin(G.time * 13 + pr.id) * r * 0.22;
        pts.push([-r * 0.9, R0 * 0.66], [-r * 1.5, R0 * 0.44 + Math.sin(G.time * 18 + pr.id) * 1.2]);
        pts.push([tipX * 0.85, tipY * 0.7 + r * 0.2], [tipX, tipY]);
        pts.push([tipX * 0.85, tipY * 0.7 - r * 0.2], [-r * 1.5, -R0 * 0.44 + Math.sin(G.time * 18 + 1 + pr.id) * 1.2]);
        pts.push([-r * 0.9, -R0 * 0.66]);
        const P = pts.map(([x, y]) => [Math.floor(x), Math.floor(y)]);
        const path = () => {
          ctx.beginPath();
          P.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
          ctx.closePath();
        };
        // Lapis 1: outline merah tua pekat.
        path();
        ctx.fillStyle = '#7f1d1d';
        ctx.fill();
        ctx.strokeStyle = '#7f1d1d';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        // Lapis 2: badan luar merah-oranye (gradien ekor -> kepala).
        ctx.save();
        ctx.scale(0.9, 0.84);
        path();
        const g2 = ctx.createLinearGradient(-L, 0, R0 * 1.2, 0);
        g2.addColorStop(0, '#b91c1c');
        g2.addColorStop(0.5, '#ea580c');
        g2.addColorStop(1, '#fb923c');
        ctx.fillStyle = g2;
        ctx.fill();
        ctx.restore();
        // Riak api kecil menyatu di tepi ekor (bukan untaian terpisah).
        ctx.fillStyle = '#ea580c';
        for (let i = 0; i < 3; i++) {
          const bx = -r * (0.7 + i * 0.62);
          const bh = (r * 0.55 - i * r * 0.1) * (0.8 + Math.sin(G.time * 24 + i + pr.id) * 0.25);
          ctx.beginPath(); ctx.moveTo(bx + r * 0.22, -r * 0.1); ctx.lineTo(bx, -r * 0.1 - bh); ctx.lineTo(bx - r * 0.18, -r * 0.1); ctx.closePath(); ctx.fill();
          ctx.beginPath(); ctx.moveTo(bx + r * 0.22, r * 0.1); ctx.lineTo(bx, r * 0.1 + bh * 0.8); ctx.lineTo(bx - r * 0.18, r * 0.1); ctx.closePath(); ctx.fill();
        }
        // Lapis 3: badan tengah kuning-oranye (kepala membara, tepi bergerigi).
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) {
          const a = -Math.PI / 2 + (i / 8) * Math.PI;
          const rr = R0 * (0.74 + (i % 2 ? 0.07 : -0.02));
          const px2 = Math.cos(a) * rr * 1.02, py2 = Math.sin(a) * rr;
          if (i) ctx.lineTo(px2, py2); else ctx.moveTo(px2, py2);
        }
        ctx.closePath(); ctx.fill();
        // Lapis 4: inti depan bulat padat putih-kuning menyala.
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath(); ctx.ellipse(r * 0.35, 0, R0 * 0.55, R0 * 0.48, 0, 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath(); ctx.ellipse(r * 0.5, -r * 0.05, R0 * 0.32, R0 * 0.26, 0, 0, TAU); ctx.fill();
        // Percikan bara kecil yang lepas tertinggal (bukan garis melambai).
        for (let i = 0; i < 5; i++) {
          const ph = (G.time * 2.6 + i * 0.24 + pr.id * 0.13) % 1;
          const ex = -r * 1.7 - ph * r * 1.7 + Math.sin(G.time * 24 + i * 2.1 + pr.id) * 2;
          const ey = (i % 2 ? 1 : -1) * (r * 0.2 + ph * r * 0.6) + Math.sin(G.time * 17 + i) * 1.6;
          ctx.fillStyle = rgba(i % 2 ? '#facc15' : '#f97316', (1 - ph) * 0.9);
          ctx.fillRect(Math.floor(ex), Math.floor(ey), i % 3 ? 2 : 3, 2);
        }
        ctx.globalCompositeOperation = 'source-over';
        // 1-2 gumpalan asap abu-abu gelap di ekor paling belakang.
        for (let i = 0; i < 2; i++) {
          const ph = (G.time * 0.9 + i * 0.5 + pr.id * 0.1) % 1;
          const sx = tipX + r * 0.25 - ph * r * 0.9;
          const sy = (i ? 1 : -1) * r * 0.16 - ph * r * 0.5 + Math.sin(G.time * 2.2 + i) * 1.4;
          ctx.fillStyle = rgba('#3a3440', 0.30 * (1 - ph));
          ctx.beginPath(); ctx.ellipse(Math.floor(sx), Math.floor(sy), r * (0.45 + ph * 0.5), r * (0.28 + ph * 0.3), 0, 0, TAU); ctx.fill();
        }
      } else {
        // Api kecil: komet/tombak meruncing dengan lidah api belakang.
        const tt = G.time * 25 + pr.id;
        for (let i = 0; i < 3; i++) {
          const sway = Math.sin(tt + i * 2.1) * r * 0.32;
          const len = r * (1.35 + 0.45 * Math.sin(tt * 0.7 + i));
          const yy = (i - 1) * r * 0.4;
          ctx.strokeStyle = 'rgba(127,29,29,0.9)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-r * 0.4, yy);
          ctx.quadraticCurveTo(-r - len * 0.5, yy + sway * 0.5, -r - len, yy + sway);
          ctx.stroke();
          ctx.strokeStyle = i % 2 ? '#f97316' : '#fb923c';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(-r * 0.4, yy);
          ctx.quadraticCurveTo(-r - len * 0.45, yy + sway * 0.5, -r - len * 0.9, yy + sway * 0.9);
          ctx.stroke();
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(Math.floor(-r - len * 0.9), Math.floor(yy + sway * 0.9), 2, 2);
        }
        // kepala komet
        ctx.strokeStyle = '#7f1d1d';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(r * 1.5, 0);
        ctx.quadraticCurveTo(r * 0.2, r * 1.05, -r * 0.7, r * 0.55);
        ctx.quadraticCurveTo(-r * 0.15, 0, -r * 0.7, -r * 0.55);
        ctx.quadraticCurveTo(r * 0.2, -r * 1.05, r * 1.5, 0);
        ctx.closePath(); ctx.stroke();
        ctx.fillStyle = '#f97316';
        ctx.fill();
        // mid menyala
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.moveTo(r * 1.25, 0);
        ctx.quadraticCurveTo(r * 0.1, r * 0.7, -r * 0.45, 0);
        ctx.quadraticCurveTo(r * 0.1, -r * 0.7, r * 1.25, 0);
        ctx.fill();
        // inti kuning
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(r * 0.9, 0);
        ctx.quadraticCurveTo(r * 0.05, r * 0.34, -r * 0.2, 0);
        ctx.quadraticCurveTo(r * 0.05, -r * 0.34, r * 0.9, 0);
        ctx.fill();
        // hot core putih
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath(); ctx.ellipse(r * 0.3, 0, r * 0.35, r * 0.16, 0, 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
    } else if (pr.kind === 'steam') {
      // Bola uap bertekanan: inti hangat redup + cincin uap wobble.
      const r = pr.r;
      ctx.rotate(Math.sin(G.time * 9 + pr.id) * 0.12);
      ctx.strokeStyle = rgba('#8899aa', 0.7);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, 0, r + 4, r * 0.75, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = rgba('#e6edf5', 0.7);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(0, 0, r + 1, r * 0.6, 0, 0, TAU); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      const g2 = ctx.createRadialGradient(r * 0.25, 0, 0, r * 0.25, 0, r);
      g2.addColorStop(0, 'rgba(255,253,240,0.95)');
      g2.addColorStop(0.5, 'rgba(255,224,138,0.5)');
      g2.addColorStop(1, 'rgba(200,210,225,0)');
      ctx.fillStyle = g2;
      ctx.beginPath(); ctx.arc(r * 0.25, 0, r, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,224,138,0.9)';
      ctx.beginPath(); ctx.arc(r * 0.2, 0, Math.max(1.5, r * 0.3), 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      // gumpalan uap tertinggal di belakang
      ctx.fillStyle = rgba('#c7d2df', 0.6);
      ctx.beginPath(); ctx.arc(-r - 3, -2, 2.5, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(-r - 7, 2, 2, 0, TAU); ctx.fill();
    } else if (pr.kind === 'dark') {
      ctx.fillStyle = '#2f1a45';
      ctx.beginPath(); ctx.arc(0, 0, pr.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#12081a'; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = '#ff4ad8'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(0, 0, pr.r - 1, G.time * 3, G.time * 3 + 3); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,253,240,0.7)';
      ctx.beginPath(); ctx.arc(-1, -1, Math.max(1, pr.r * 0.25), 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    } else {
      // fallback 3-layer
      ctx.fillStyle = '#0f0a14';
      ctx.beginPath(); ctx.arc(0, 0, pr.r + 1.5, 0, TAU); ctx.fill();
      ctx.fillStyle = cols[0];
      ctx.beginPath(); ctx.arc(0, 0, pr.r, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#fffdf0';
      ctx.beginPath(); ctx.arc(-pr.r * 0.2, -pr.r * 0.2, Math.max(1.5, pr.r * 0.4), 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }
}
// === DECALS: bekas pertarungan di lantai (gosong, retak, embun es, genangan) ===
export function drawDecals() {
  for (const d of G.decals) {
    const fade = clamp(d.life / Math.min(3, d.maxLife), 0, 1);
    const a = fade * 0.55;
    if (a <= 0.01) continue;
    const seed = d.seed || 7;
    const R = d.r;
    if (d.kind === 'scorch') {
      ctx.save();
      ctx.fillStyle = rgba('#0d0906', a * 0.9);
      ctx.beginPath(); ctx.ellipse(d.x, d.y, R, R * 0.55, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#241408', a * 0.75);
      ctx.beginPath(); ctx.ellipse(d.x, d.y, R * 0.7, R * 0.4, 0, 0, TAU); ctx.fill();
      for (let i = 0; i < 10; i++) {
        const h = Math.abs(Math.sin(seed + i * 12.9898)) % 1;
        const ang = i * TAU / 10 + h;
        const rr = R * (0.75 + h * 0.3);
        ctx.fillStyle = rgba(i % 3 ? '#3a1a10' : '#7a2a12', a * (0.3 + h * 0.4));
        ctx.fillRect(Math.round(d.x + Math.cos(ang) * rr) - 1, Math.round(d.y + Math.sin(ang) * rr * 0.55) - 1, 2, 2);
      }
      ctx.restore();
    } else if (d.kind === 'cracks') {
      ctx.save();
      ctx.strokeStyle = rgba('#3a2414', a * 1.1);
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        let px = d.x, py = d.y;
        const base = (seed % 7) + i * 1.3;
        ctx.beginPath(); ctx.moveTo(px, py);
        for (let k = 1; k <= 4; k++) {
          const h1 = Math.abs(Math.sin(seed + i * 7 + k * 3.1)) % 1;
          px += Math.cos(base + h1 * 1.6) * R * 0.22;
          py += Math.sin(base + h1 * 1.6) * R * 0.12;
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = rgba('#8b6a3a', a * 0.6);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(d.x, d.y, R * 0.5, R * 0.28, 0, 0, TAU); ctx.stroke();
      ctx.restore();
    } else if (d.kind === 'frost') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = rgba('#a5d8ff', a * 0.25);
      ctx.beginPath(); ctx.ellipse(d.x, d.y, R, R * 0.5, 0, 0, TAU); ctx.fill();
      for (let i = 0; i < 8; i++) {
        const h = Math.abs(Math.sin(seed + i * 4.7)) % 1;
        const ang = i * TAU / 8 + h;
        const rr = R * (0.2 + h * 0.7);
        const px = d.x + Math.cos(ang) * rr, py = d.y + Math.sin(ang) * rr * 0.5;
        ctx.strokeStyle = rgba(i % 2 ? '#d6fbff' : '#ffffff', a * (0.4 + h * 0.4));
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(ang) * 4, py + Math.sin(ang) * 2); ctx.stroke();
      }
      ctx.restore();
    } else if (d.kind === 'puddle') {
      ctx.save();
      ctx.fillStyle = rgba('#2a4a6a', a * 0.5);
      ctx.beginPath(); ctx.ellipse(d.x, d.y, R, R * 0.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#4dabf7', a * 0.28);
      ctx.beginPath(); ctx.ellipse(d.x - R * 0.2, d.y - R * 0.1, R * 0.55, R * 0.26, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba('#8fd0ff', a * 0.45);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(d.x, d.y, R * 0.8, R * 0.38, 0, 0, TAU); ctx.stroke();
      ctx.restore();
    } else if (d.kind === 'dust') {
      ctx.save();
      ctx.fillStyle = rgba('#8a7a66', a * 0.35);
      ctx.beginPath(); ctx.ellipse(d.x, d.y, R, R * 0.45, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }
}
// Zona telegraph (akar/batu Ironwood & pilar es Archon): lingkaran peringatan yang
// terisi lalu menyusut tepat saat meledak. Digambar terpisah dari genangan elemen.
function drawZoneTelegraph(z) {
  const q = clamp(1 - z.life / (z.maxLife || 0.8), 0, 1);
  const col = z.col || (z.kind === 'ice' ? '#a5d8ff' : '#d9a441');
  const R = z.r || 34;
  const t = G.time;
  const ice = z.kind === 'ice';
  const blink = 0.6 + 0.4 * Math.sin(t * (10 + q * 22));
  ctx.save();
  ctx.fillStyle = rgba(ice ? '#7fe3ff' : '#ff8a3d', (0.08 + q * 0.20) * blink);
  ctx.beginPath(); ctx.ellipse(z.x, z.y, R, R * ZONE_PERSP, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = rgba(col, 0.65 + q * 0.3);
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(z.x, z.y, R, R * ZONE_PERSP, 0, 0, TAU); ctx.stroke();
  ctx.strokeStyle = rgba(ice ? '#e8f7ff' : '#fff3c4', 0.5 + q * 0.5);
  ctx.lineWidth = 1.5 + q * 2;
  ctx.beginPath(); ctx.arc(z.x, z.y, Math.max(2, R * (1 - q * 0.86)), 0, TAU); ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8 + t * (ice ? 0.6 : -0.5);
    const c0 = Math.cos(a), s0 = Math.sin(a);
    ctx.strokeStyle = rgba(col, (0.35 + q * 0.4) * blink);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(z.x + c0 * (R - 3), z.y + s0 * (R * ZONE_PERSP - 3));
    ctx.lineTo(z.x + c0 * (R + 4), z.y + s0 * (R * ZONE_PERSP + 4));
    ctx.stroke();
  }
  if (ice) {
    ctx.strokeStyle = rgba('#d6fbff', 0.5 + q * 0.4);
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6 + 0.4;
      const rr = R * (0.22 + q * 0.55);
      const bx = z.x + Math.cos(a) * rr, by = z.y + Math.sin(a) * rr * ZONE_PERSP;
      const h = 4 + q * 12;
      ctx.beginPath();
      ctx.moveTo(bx - 3, by); ctx.lineTo(bx, by - h); ctx.lineTo(bx + 3, by);
      ctx.stroke();
    }
    ctx.fillStyle = rgba('#ffffff', 0.35 + q * 0.5);
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6 + t * 0.8;
      ctx.fillRect(Math.round(z.x + Math.cos(a) * R * 0.6), Math.round(z.y + Math.sin(a) * R * 0.6 * ZONE_PERSP), 2, 2);
    }
  } else {
    ctx.strokeStyle = rgba('#2a160a', 0.5 + q * 0.3);
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const a = i * TAU / 5 + 0.3;
      ctx.beginPath();
      ctx.moveTo(z.x, z.y);
      ctx.lineTo(z.x + Math.cos(a) * R * (0.4 + q * 0.4), z.y + Math.sin(a) * R * (0.3 + q * 0.3));
      ctx.lineTo(z.x + Math.cos(a + 0.2) * R * 0.85, z.y + Math.sin(a + 0.2) * R * 0.6);
      ctx.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6 + 0.8;
      const rr = R * (0.3 + q * 0.5);
      const sz = 2 + Math.round(q * 2);
      ctx.fillStyle = rgba(i % 2 ? '#8a7a66' : '#c9b28a', 0.6 + q * 0.35);
      ctx.fillRect(Math.round(z.x + Math.cos(a) * rr), Math.round(z.y + Math.sin(a) * rr * ZONE_PERSP - q * 6), sz, sz);
    }
  }
  if (q > 0.55) {
    const k = (q - 0.55) / 0.45;
    ctx.fillStyle = rgba(ice ? '#e8f7ff' : '#ffe08a', 0.4 + k * 0.6);
    ctx.fillRect(Math.round(z.x) - 2, Math.round(z.y - R * 0.9 - 12), 4, 6);
    ctx.fillRect(Math.round(z.x) - 2, Math.round(z.y - R * 0.9 - 3), 4, 2);
  }
  ctx.restore();
}
// Path siluet zona AoE di ruang dunia: transform sama persis dengan tes collision
// (translate -> rotate -> scale Y perspektif), sehingga gambar = hitbox.
export function zoneShapePath(z, R, pad = 0) {
  const g = zoneGeom(z);
  const k = z.r ? R / z.r : 1;
  ctx.save();
  ctx.translate(z.x, z.y);
  ctx.rotate(g.ang);
  ctx.scale(1, ZONE_PERSP);
  ctx.beginPath();
  if (g.shape === 'line') {
    ctx.rect(-g.len * k - pad, -g.w * k - pad, (g.len * k + pad) * 2, (g.w * k + pad) * 2);
  } else if (g.shape === 'cone') {
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, Math.max(2, g.len * k + pad), -g.half, g.half);
    ctx.closePath();
  } else if (g.shape === 'ring') {
    ctx.arc(0, 0, R + pad, 0, TAU, false);
    ctx.arc(0, 0, Math.max(0, g.inner * k - pad), 0, TAU, true);
  } else if (g.shape === 'cluster') {
    for (const b of clusterBlobs(z)) {
      ctx.moveTo(b.ox * k + b.r * k + pad, b.oy * k);
      ctx.arc(b.ox * k, b.oy * k, b.r * k + pad, 0, TAU);
    }
  } else {
    ctx.arc(0, 0, R + pad, 0, TAU);
  }
  ctx.restore();
}
function drawZoneShapeRim(z, R, a, cols, rimSoft) {
  zoneShapePath(z, R, 2);
  ctx.save();
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 5]);
  ctx.lineDashOffset = -G.time * 14;
  ctx.strokeStyle = rgba(cols[0], 0.5 * a * rimSoft);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = rgba(cols[1] || cols[0], 0.28 * a * rimSoft);
  ctx.stroke();
  ctx.restore();
}
function drawZoneSignature(z, R, a, t, age) {
  // Visual-only signature untuk skill zona besar (tidak mengubah mekanik).
  const pull = z.pull || 0;
  const moving = (Math.abs(z.vx || 0) + Math.abs(z.vy || 0)) > 1;
  // HURRICANE / black-hole signature: angin besar dengan tarikan kuat.
  if (z.kind === 'wind' && pull >= 100 && R >= 90) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    // inti gelap (mata badai)
    const core = ctx.createRadialGradient(z.x, z.y, 0, z.x, z.y, R * 0.32);
    core.addColorStop(0, rgba('#0a1420', 0.38 * a));
    core.addColorStop(0.6, rgba('#1f3a4a', 0.2 * a));
    core.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.ellipse(z.x, z.y, R * 0.34, R * 0.22, 0, 0, TAU); ctx.fill();
    // lengan spiral tersedot
    ctx.strokeStyle = rgba('#d7f3ff', 0.28 * a);
    ctx.lineWidth = 1.5;
    for (let arm = 0; arm < 3; arm++) {
      const base = t * 2.4 + arm * TAU / 3;
      ctx.beginPath();
      for (let i = 0; i < 18; i++) {
        const p = i / 17;
        const ang = base + p * 4.2;
        const rr = R * (0.95 - p * 0.72);
        const px = z.x + Math.cos(ang) * rr;
        const py = z.y + Math.sin(ang) * rr * ZONE_PERSP;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    // ring hisap luar
    ctx.strokeStyle = rgba('#bdefff', 0.18 * a);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(z.x, z.y, R * (0.88 + Math.sin(t * 3) * 0.03), 0, TAU); ctx.stroke();
    ctx.restore();
    return;
  }
  // EMBER/FIRE VORTEX signature: inti bara + spiral api.
  if (z.kind === 'fire' && pull >= 40) {
    ctx.save();
    const core = ctx.createRadialGradient(z.x, z.y, 0, z.x, z.y, R * 0.4);
    core.addColorStop(0, rgba('#fff1b8', 0.32 * a));
    core.addColorStop(0.45, rgba('#ff8a2a', 0.22 * a));
    core.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.ellipse(z.x, z.y, R * 0.42, R * 0.28, 0, 0, TAU); ctx.fill();
    // spiral bara
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba('#ffcc66', 0.32 * a);
    ctx.lineWidth = 1.5;
    for (let arm = 0; arm < 2; arm++) {
      const base = -t * 3.2 + arm * Math.PI;
      ctx.beginPath();
      for (let i = 0; i < 14; i++) {
        const p = i / 13;
        const ang = base + p * 3.6;
        const rr = R * (0.82 - p * 0.62);
        const px = z.x + Math.cos(ang) * rr;
        const py = z.y + Math.sin(ang) * rr * ZONE_PERSP;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    // tanda "akan meledak" saat akhir (explodeAtEnd) - visual only
    if (z.explodeAtEnd && z.life < 0.8) {
      const warn = 1 - clamp(z.life / 0.8, 0, 1);
      ctx.strokeStyle = rgba('#fff0b0', (0.15 + warn * 0.45) * a);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(z.x, z.y, R * (0.25 + warn * 0.35), 0, TAU); ctx.stroke();
    }
    ctx.restore();
    return;
  }
  // Vortex bergerak lainnya (steam/ice/sand/wind): inti pusaran kecil.
  if (pull > 0 && (moving || z.spin)) {
    ctx.save();
    ctx.strokeStyle = rgba(z.kind === 'ice' ? '#d8f4ff' : z.kind === 'steam' ? '#f6ffe8' : z.kind === 'sand' ? '#f0d49a' : '#d7f3ff', 0.2 * a);
    ctx.lineWidth = 1;
    const arms = z.kind === 'sand' ? 3 : 2;
    for (let arm = 0; arm < arms; arm++) {
      const base = t * (z.kind === 'ice' ? 1.8 : 2.4) + arm * TAU / arms;
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const p = i / 11;
        const ang = base + p * 3.2;
        const rr = R * (0.72 - p * 0.48);
        const px = z.x + Math.cos(ang) * rr;
        const py = z.y + Math.sin(ang) * rr * ZONE_PERSP;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}

// Lava Pool QE: 4x4 sprite (0-3 muncul, 4-11 aktif, 12-15 mendingin) + percikan & uap.
function drawLavaPoolSprite(z, R, a, t) {
  const img = _vfx.lavaPool;
  if (!img || !img.complete || !img.naturalWidth) return false;
  const age = z.maxLife - z.life;
  let frame;
  if (age < 0.25) frame = Math.min(3, Math.floor(age / 0.25 * 4));
  else if (z.life > 0.4) frame = 4 + Math.floor((t * 8) % 8);
  else frame = Math.min(15, 12 + Math.floor((1 - z.life / 0.4) * 4));
  // Skala auto-fit ke hitbox (sheet 2048px: frame 512px).
  const fw = img.width / LAVAPOOL_FRAMES.cols;
  const k = clamp((z.r * 2.1) / fw, 0.15, 1.5);
  // Oval hangat sangat samar di bawah sprite (tanpa stroke) agar menyatu dengan ubin.
  ctx.fillStyle = rgba('#7c2d12', 0.10 * a);
  ctx.beginPath(); ctx.ellipse(Math.floor(z.x), Math.floor(z.y + 2), R * 0.95, R * 0.95 * ZONE_PERSP, 0, 0, TAU); ctx.fill();
  ctx.save();
  ctx.translate(Math.floor(z.x), Math.floor(z.y));
  ctx.scale(1, ZONE_PERSP);
  drawSheetFrame(img, LAVAPOOL_FRAMES, frame, 0, 0, k, false);
  ctx.restore();
  // Percikan lava kecil 2-4px.
  for (let i = 0; i < 5; i++) {
    const ph = (t * 0.8 + i * 0.2) % 1;
    const bx = z.x + Math.sin(i * 2.4 + t) * R * 0.5;
    const by = z.y + Math.cos(i * 1.7) * R * 0.25 - ph * 16;
    ctx.fillStyle = rgba(i % 2 ? '#ffb347' : '#ff6b35', (1 - ph) * 0.8 * a);
    ctx.fillRect(Math.floor(bx), Math.floor(by), i % 2 ? 2 : 4, i % 2 ? 2 : 3);
  }
  // Uap tipis dari SteamPuff.
  for (let i = 0; i < 2; i++) {
    const ph = (t * 0.35 + i * 0.5) % 1;
    const bx = z.x + Math.sin(t * 0.7 + i * 3) * R * 0.5;
    const by = z.y - ph * 26 - 4;
    ctx.save();
    ctx.translate(Math.floor(bx), Math.floor(by));
    ctx.globalAlpha = (1 - ph) * 0.22 * a;
    drawSheetFrame(_vfx.steamPuff, STEAMPUFF_FRAMES, Math.min(7, Math.floor(ph * 8)), 0, 0, 0.55, false);
    ctx.restore();
  }
  return true;
}
// SteamCloud di-downscale ke 64x64 lalu di-upscale tanpa smoothing: piksel kotak 16-bit.
let _steamCloudLow = null;
function steamCloudPixelFrame(img, idx) {
  if (!_steamCloudLow) _steamCloudLow = offCanvas(64, 64);
  const { c, g } = _steamCloudLow;
  const fw = img.width / STEAMCLOUD_FRAMES.cols;
  const fh = img.height / STEAMCLOUD_FRAMES.rows;
  const col = idx % STEAMCLOUD_FRAMES.cols, row = Math.floor(idx / STEAMCLOUD_FRAMES.cols);
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, 64, 64);
  g.drawImage(img, Math.floor(col * fw), Math.floor(row * fh), Math.floor(fw), Math.floor(fh), 0, 0, 64, 64);
  return c;
}
export function drawZones() {
  for (const z of G.zones) {
    if (z.telegraph) { drawZoneTelegraph(z); continue; }
    const lifeRatio = clamp(z.life / z.maxLife, 0, 1);
    const cols = PARTICLE_COLORS[z.kind] || PARTICLE_COLORS.steam;
    const t = G.time;
    // Fase: muncul (0-0.28 dtk) -> aktif -> memudar halus 1,0 dtk terakhir (ease-out).
    const age = z.maxLife - z.life;
    const spawn = clamp(1 - age / 0.28, 0, 1); // 1 saat baru lahir, turun ke 0
    const fadeOut = clamp((0.22 - lifeRatio) / 0.22, 0, 1); // 0 aktif, naik ke 1 saat hampir habis
    const dying = z.life < 0.6 ? clamp(z.life / 0.6, 0, 1) : 1;
    const dieFlick = z.life < 0.6 ? (0.55 + 0.45 * Math.sin(t * 34 + z.x * 0.3)) : 1;
    // Fade akhir 1,0 dtk: alpha turun halus, partikel vertikal berkurang bertahap.
    const fade1 = z.life < 1 ? clamp(z.life / 1, 0, 1) : 1;
    const smoothFade = fade1 * fade1 * (3 - 2 * fade1);
    const a = (lifeRatio * 0.8 + 0.2) * (0.35 + 0.65 * dying) * dieFlick * smoothFade;
    const grow = 1 - spawn;
    const growEase = 1 - Math.pow(1 - grow, 3);
    const flareK = 1 + (z.flareT || 0) * 0.7;
    const R = z.r * (0.55 + 0.45 * growEase) * (1 - fadeOut * 0.18) * (0.45 + 0.55 * dying) * flareK;
    const steam = z.kind === 'steam';
    const vortex = steam && z.pull > 0;
    const pulse = 1 + Math.sin(t * 3.2) * 0.04;
    // LavaPool.png aktif: tidak ada glow bulat / outline / ring hitbox lama.
    const lavaPoolActive = z.kind === 'lava' && !z.hurtPlayer && Math.abs(z.r - 62) < 0.5
      && _vfx.lavaPool && _vfx.lavaPool.complete && _vfx.lavaPool.naturalWidth > 0;
    // Signature ult (visual-only): identitas visual zona besar.
    drawZoneSignature(z, R, a, t, age);

    // === Lapis 1: rim bayangan cekung + tint cahaya + batas pixel 2.5D (oval) ===
    const thinKind = z.kind === 'ice' || z.kind === 'steam' || z.kind === 'sand' || z.kind === 'wind';
    const rimSoft = z.kind === 'steam' ? 0.28 : thinKind ? 0.45 : 1; // pasir/uap menyatu lembut dengan ubin lantai
    ctx.save();
    // Rim shadow super tipis di luar genangan: lumpur & lava terlihat cekung di atas batu.
    if ((z.kind === 'mud' || z.kind === 'lava' || z.kind === 'fire') && !lavaPoolActive) {
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(z.x, z.y + 1, R * 1.06, R * 0.8, 0, 0, TAU); ctx.stroke();
    }
    // Tint cahaya lembut ke ubin tepat di luar tepi zona (additive, alpha rendah).
    const tintCol = lavaPoolActive ? null : ((z.kind === 'lava' || z.kind === 'fire') ? '#ff8a3d' : z.kind === 'ice' ? '#7fe3ff' : null);
    if (tintCol) {
      ctx.globalCompositeOperation = 'lighter';
      const og = ctx.createRadialGradient(z.x, z.y, R * 0.92, z.x, z.y, R * 1.35);
      og.addColorStop(0, rgba(tintCol, 0.12 * a));
      og.addColorStop(1, rgba(tintCol, 0));
      ctx.fillStyle = og;
      ctx.beginPath(); ctx.ellipse(z.x, z.y, R * 1.35, R * 1.35 * ZONE_PERSP, 0, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    // Clip ke siluet bentuk zona: seluruh tekstur mengikuti shape-nya.
    zoneShapePath(z, R);
    ctx.clip();

    if (lavaPoolActive) {
      // Permukaan LavaPool sprite sudah menggantikan glow/dot ring lama.
    } else if (!steam || vortex) {
      // Dasar genangan di lantai: oval perspektif 2.5D (bukan lingkaran penuh).
      const baseK = thinKind ? 0.42 : 0.46;
      const grd = ctx.createRadialGradient(z.x, z.y, 4, z.x, z.y, R * pulse);
      grd.addColorStop(0, rgba(cols[0], (baseK - fadeOut * 0.12) * a));
      grd.addColorStop(0.6, rgba(cols[1] || cols[0], (baseK * 0.58 - fadeOut * 0.08) * a));
      grd.addColorStop(0.88, rgba(cols[1] || cols[0], 0.1 * a));
      grd.addColorStop(1, rgba(cols[0], 0));
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.ellipse(z.x, z.y, R * pulse, R * pulse * ZONE_PERSP, 0, 0, TAU); ctx.fill();
      // Tekstur titik pixel.
      for (let gy = -R; gy < R; gy += 6) {
        for (let gx = -R; gx < R; gx += 6) {
          const dd = Math.hypot(gx, gy) / R;
          if (dd > 0.94) continue;
          const hsh = Math.abs(Math.sin(gx * 12.9898 + gy * 78.233)) % 1;
          const flick = 0.5 + 0.5 * Math.sin(t * 2.4 + hsh * 6.28);
          if (hsh < 0.24 + flick * 0.22 * (1 - dd)) {
            ctx.fillStyle = rgba(cols[Math.floor(hsh * 4) % cols.length], (0.15 - fadeOut * 0.06) * a * (1 - dd * 0.5));
            ctx.fillRect(Math.round(z.x + gx), Math.round(z.y + gy), 6, 6);
          }
        }
      }
      // Cincin tepi 2 lapis (berdenyut).
      for (let layer = 0; layer < 2; layer++) {
        const rr = R * (0.95 - layer * 0.08) * (1 + Math.sin(t * 2 + layer) * 0.015);
        const nn = Math.max(16, Math.round(rr * 0.5));
        for (let i = 0; i < nn; i++) {
          const ang = i * TAU / nn + t * (z.pull > 0 ? 1.1 : 0.35) * (layer ? -1 : 1);
          const px2 = z.x + Math.cos(ang) * rr, py2 = z.y + Math.sin(ang) * rr * ZONE_PERSP;
          ctx.fillStyle = rgba(cols[(i + layer) % cols.length], (0.38 - layer * 0.14 - fadeOut * 0.1) * a);
          const sz = layer ? 2 : 3;
          ctx.fillRect(Math.round(px2) - 1, Math.round(py2) - 1, sz, sz);
        }
      }
    } else {
      // Uap: dasar oval lembut agar menyatu dengan ubin lantai (opacity sangat rendah).
      const grd = ctx.createRadialGradient(z.x, z.y, 4, z.x, z.y, R * pulse);
      grd.addColorStop(0, rgba('#c7d2df', 0.14 * a));
      grd.addColorStop(0.7, rgba('#64748b', 0.07 * a));
      grd.addColorStop(1, rgba('#64748b', 0));
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.ellipse(z.x, z.y, R * pulse, R * pulse * ZONE_PERSP, 0, 0, TAU); ctx.fill();
    }

    // === PUSARAN: 3 pita spiral berputar masuk + debu lantai tertarik ke pusat ===
    if (z.pull > 0 && z.kind !== 'steam' && z.kind !== 'sand' && z.kind !== 'wind') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let arm = 0; arm < 3; arm++) {
        ctx.strokeStyle = rgba(cols[arm % cols.length], (0.30 - arm * 0.06) * a);
        ctx.lineWidth = 2.6 - arm * 0.5;
        ctx.beginPath();
        for (let i = 0; i <= 18; i++) {
          const ph = i / 18;
          const ang = arm * TAU / 3 + ph * 4.8 - t * (2.4 + arm * 0.3);
          const rr = R * (0.95 - ph * 0.82);
          const px2 = z.x + Math.cos(ang) * rr, py2 = z.y + Math.sin(ang) * rr * 0.92;
          if (i) ctx.lineTo(px2, py2); else ctx.moveTo(px2, py2);
        }
        ctx.stroke();
      }
      for (let i = 0; i < 10; i++) {
        const ph = (t * 0.9 + i * 0.1) % 1;
        const ang = i * TAU / 10 + t * 1.6;
        const rr = R * (0.1 + (1 - ph) * 0.85);
        ctx.fillStyle = rgba(cols[i % cols.length], (0.5 - ph * 0.2) * a);
        ctx.fillRect(Math.round(z.x + Math.cos(ang) * rr), Math.round(z.y + Math.sin(ang) * rr * 0.9), 2, 2);
      }
      ctx.lineCap = 'butt';
      ctx.restore();
    }
    // === EMBER VORTEX (QRR): berdenyut merah makin cepat sebelum meledak ===
    if (z.explodeAtEnd && z.life < 0.6) {
      const k = 1 - z.life / 0.6;
      const pl = 0.5 + Math.sin(t * (14 + k * 46)) * 0.5;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba('#ff4d1a', 0.35 + k * 0.5);
      ctx.lineWidth = 2 + pl * 2;
      ctx.beginPath(); ctx.arc(z.x, z.y, R * (0.5 + pl * 0.4), 0, TAU); ctx.stroke();
      ctx.fillStyle = rgba('#ffd166', (0.12 + pl * 0.15) * (0.4 + k));
      ctx.beginPath(); ctx.arc(z.x, z.y, R * 0.8, 0, TAU); ctx.fill();
      ctx.restore();
    }

    // === ANIMASI MUNCUL (spawn burst) ===
    if (spawn > 0.01) {
      const sr = R * (0.3 + (1 - spawn) * 1.1);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (steam) {
        // Ledakan kepulan ke atas.
        for (let i = 0; i < 10; i++) {
          const ang = i * TAU / 10;
          const rr = (1 - spawn) * R * 0.7;
          ctx.fillStyle = rgba('#f0f4ff', spawn * 0.35);
          ctx.fillRect(Math.round(z.x + Math.cos(ang) * rr) - 2, Math.round(z.y + Math.sin(ang) * rr * 0.5 - (1 - spawn) * 22) - 2, 4, 4);
        }
      } else if (z.kind === 'lava') {
        ctx.strokeStyle = rgba('#ffd166', spawn * 0.7);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(z.x, z.y, sr, 0, TAU); ctx.stroke();
        for (let i = 0; i < 10; i++) {
          const ang = i * TAU / 10;
          ctx.fillStyle = rgba(i % 2 ? '#ff8a3d' : '#ffd166', spawn * 0.9);
          ctx.fillRect(Math.round(z.x + Math.cos(ang) * sr), Math.round(z.y + Math.sin(ang) * sr * 0.7) - 2, 3, 3);
        }
      } else if (z.kind === 'mud') {
        for (let i = 0; i < 12; i++) {
          const ang = i * TAU / 12;
          const rr = (1 - spawn) * R * 0.9;
          ctx.fillStyle = rgba(i % 2 ? '#8b6a3a' : '#c9a227', spawn * 0.7);
          ctx.fillRect(Math.round(z.x + Math.cos(ang) * rr) - 2, Math.round(z.y + Math.sin(ang) * rr * 0.6 - spawn * 6) - 2, 4, 4);
        }
      } else if (z.kind === 'ice') {
        for (let i = 0; i < 8; i++) {
          const ang = i * TAU / 8;
          ctx.strokeStyle = rgba('#d6fbff', spawn * 0.8);
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(z.x, z.y); ctx.lineTo(z.x + Math.cos(ang) * sr, z.y + Math.sin(ang) * sr * 0.7); ctx.stroke();
        }
        ctx.strokeStyle = rgba('#a5d8ff', spawn * 0.5);
        ctx.beginPath(); ctx.arc(z.x, z.y, sr, 0, TAU); ctx.stroke();
      } else { // sand / wind
        for (let i = 0; i < 12; i++) {
          const ang = i * TAU / 12 + (1 - spawn) * 1.5;
          const rr = (1 - spawn) * R;
          ctx.fillStyle = rgba(cols[i % cols.length], spawn * 0.6);
          ctx.fillRect(Math.round(z.x + Math.cos(ang) * rr), Math.round(z.y + Math.sin(ang) * rr), 3, 3);
        }
      }
      ctx.restore();
    }

    if (steam) {
      const scImg = _vfx.steamCloud;
      const scReady = scImg && scImg.complete && scImg.naturalWidth;
      if (scReady) {
        // Fase: burst 0-3 (0,30 dtk) -> loop 4-11 -> dissipate 12-15 (0,40 dtk terakhir).
        const age2 = z.maxLife - z.life;
        let scFrame;
        if (age2 < 0.30) scFrame = Math.min(3, Math.floor(age2 / 0.30 * 4));
        else if (z.life > 0.40) scFrame = 4 + Math.floor((t * 7) % 8);
        else scFrame = Math.min(15, 12 + Math.floor((1 - z.life / 0.40) * 4));
        // Skala adaptif: 1,2x-1,4x radius hitbox (sheet 2048px -> frame 512px).
        const fw2 = scImg.width / STEAMCLOUD_FRAMES.cols;
        const k2 = clamp((z.r * 2 * 1.30) / fw2, 0.08, 1.45);
        const dw2 = fw2 * k2, dh2 = dw2; // frame persegi
        const low = steamCloudPixelFrame(scImg, scFrame);
        ctx.save();
        ctx.translate(Math.floor(z.x), Math.floor(z.y));
        // Perspektif lantai lebih gepeng agar menempel di ubin (bukan bola tegak).
        ctx.scale(1, 0.72);
        ctx.globalAlpha = 0.92 * a;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(low, Math.floor(-dw2 / 2), Math.floor(-dh2 / 2), Math.floor(dw2), Math.floor(dh2));
        ctx.restore();
        // Oval lembap sangat tipis di bawah sprite (tanpa stroke).
        ctx.fillStyle = rgba('#64748b', 0.10 * a);
        ctx.beginPath(); ctx.ellipse(z.x, z.y + 2, R * 0.9, R * 0.9 * 0.72, 0, 0, TAU); ctx.fill();
      } else {
      // Steam/Uap: awan tebal berlapis + shadow biru-abu bawah + pusaran tipis.
      // shadow bawah (berat)
      ctx.fillStyle = rgba('#5a6a7a', (0.16 - fadeOut * 0.06) * a);
      ctx.beginPath(); ctx.ellipse(z.x, z.y + 4, R * 0.75, R * 0.28, 0, 0, TAU); ctx.fill();
      // outline kabut gelap (tipis)
      ctx.strokeStyle = rgba('#2a3340', 0.10 * a);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(z.x, z.y - 4, R * ZONE_PERSP, R * 0.3, 0, 0, TAU); ctx.stroke();
      const puffImg = _vfx.steamPuff;
      const puffReady = puffImg && puffImg.complete && puffImg.naturalWidth;
      if (puffReady) {
        // Gumpalan SteamPuff bertahap (maks 8/zona), berhenti menambah saat memudar.
        const lifeFade = clamp(z.life / 1, 0, 1);
        const nPuff = Math.max(0, Math.round(8 * (z.life < 1 ? lifeFade : 1)));
        const sd = z.seed || 0;
        for (let i = 0; i < nPuff; i++) {
          const cycle = 0.72; // looping mulus 0,6-0,9 dtk
          const ph = ((t + i * 0.137) % cycle) / cycle;
          const h1 = Math.abs(Math.sin(i * 12.9898 + sd)) % 1;
          const h2 = Math.abs(Math.sin(i * 78.233 + sd * 1.7)) % 1;
          // Sebaran elips melebar kiri-kanan: tidak menumpuk di tengah.
          const bx = Math.floor(z.x + (h1 * 2 - 1) * R * 0.85 + Math.sin(t * 0.9 + i) * 4);
          const by = Math.floor(z.y + (h2 * 2 - 1) * R * 0.24 - ph * 16 - 2);
          const k = (1.0 + h2 * 0.9) * (0.75 + 0.25 * lifeFade);
          const edgeK = 1 - Math.abs(h1 * 2 - 1) * 0.6;
          ctx.save();
          ctx.translate(bx, by);
          if (h1 < 0.5) ctx.scale(-1, 1); // flip horizontal acak
          ctx.globalAlpha = (0.26 * edgeK + 0.06) * a * (0.45 + 0.55 * lifeFade);
          drawSheetFrame(puffImg, STEAMPUFF_FRAMES, Math.min(7, Math.floor(ph * 8)), 0, 0, k, false);
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      } else {
      const puffN = vortex ? 16 : 14;
      for (let i = 0; i < puffN; i++) {
        const ph = (t * 0.5 + i * (1 / puffN)) % 1;
        const ang = i * 2.1 + Math.sin(t * 0.9 + i) * 0.7;
        const rr = R * (0.1 + ((i * 7) % 10) / 14) * (1 + (1 - ph) * 0.15);
        const bx = z.x + Math.cos(ang) * rr;
        const by = z.y + Math.sin(ang) * rr * 0.5 - ph * 34;
        const sz = 4 + ph * 9;
        // body awan tebal
        ctx.fillStyle = rgba(i % 2 ? '#e6edf5' : '#c7d2df', (1 - ph) * (0.36 - fadeOut * 0.15) * a);
        ctx.fillRect(Math.round(bx - sz / 2), Math.round(by - sz / 2), Math.round(sz), Math.round(sz));
        // shadow bawah puff
        ctx.fillStyle = rgba('#7a8a9a', (1 - ph) * 0.12 * a);
        ctx.fillRect(Math.round(bx - sz / 2), Math.round(by + sz / 2) - 2, Math.round(sz), 2);
        if (ph < 0.45) {
          ctx.fillStyle = rgba('#fffdf0', (0.45 - ph) * 0.35 * a);
          ctx.fillRect(Math.round(bx) - 1, Math.round(by) - 1, 2, 2);
        }
      }
      }
      // Gelembung/percikan uap panas kecil yang naik pelan dari dalam awan.
      for (let i = 0; i < 6; i++) {
        const ph = (t * 0.35 + i * 0.17) % 1;
        const ang = i * 2.4 + t * 0.3;
        const rr = R * (0.15 + (i % 5) * 0.14);
        const bx = z.x + Math.cos(ang) * rr, by = z.y + Math.sin(ang) * rr * 0.45 - ph * 26;
        ctx.fillStyle = rgba(i % 2 ? '#fffdf0' : '#d8deea', (1 - ph) * 0.5 * a);
        ctx.fillRect(Math.floor(bx), Math.floor(by), i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1);
      }
      // selubung kabut dasar (sangat tipis)
      ctx.fillStyle = rgba('#d8deea', (0.05 - fadeOut * 0.02) * a);
      ctx.beginPath(); ctx.ellipse(z.x, z.y - 6, R * ZONE_PERSP, R * 0.3, 0, 0, TAU); ctx.fill();
      // garis pusaran uap tipis
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = rgba('#fffdf0', 0.18 * a); ctx.lineWidth = 1;
      for (let arm=0; arm<2; arm++){ ctx.beginPath(); for(let i=0;i<=14;i++){ const ph=i/14; const ang=arm*Math.PI + ph*3.8 - t*1.2; const rr=R*(0.65-ph*0.45); const px2=z.x+Math.cos(ang)*rr; const py2=z.y-8+Math.sin(ang)*rr*0.35-ph*10; if(i)ctx.lineTo(px2,py2); else ctx.moveTo(px2,py2);} ctx.stroke(); }
      ctx.restore();
      }
      if (vortex) {
        // Pusaran: pita spiral menyedot ke tengah.
        ctx.lineCap = 'round';
        for (let arm = 0; arm < 3; arm++) {
          ctx.strokeStyle = rgba(arm % 2 ? '#e6e6f0' : '#bfc9d6', (0.4 - arm * 0.08 - fadeOut * 0.1) * a);
          ctx.lineWidth = 2.8 - arm * 0.5;
          ctx.beginPath();
          for (let i = 0; i < 22; i++) {
            const ph = i / 22;
            const ang = arm * TAU / 3 + ph * 4.6 - t * 3.0;
            const rr = R * (0.95 - ph * 0.82);
            const px2 = z.x + Math.cos(ang) * rr, py2 = z.y + Math.sin(ang) * rr;
            if (i) ctx.lineTo(px2, py2); else ctx.moveTo(px2, py2);
          }
          ctx.stroke();
        }
        // serpihan tersedot
        for (let i = 0; i < 8; i++) {
          const ph = (t * 1.4 + i * 0.17) % 1;
          const ang = i * TAU / 8 + t * 2.2;
          const rr = R * (0.15 + (1 - ph) * 0.8);
          ctx.fillStyle = rgba('#f0ffe0', (1 - ph) * 0.7 * a);
          ctx.fillRect(Math.round(z.x + Math.cos(ang) * rr), Math.round(z.y + Math.sin(ang) * rr), 2, 2);
        }
        ctx.lineCap = 'butt';
      }
      ctx.restore();
      // Penanda batas lantai (hanya saat fallback prosedural; sprite tidak perlu stroke).
      if (!scReady) {
        ctx.save();
        ctx.strokeStyle = rgba('#d8deea', 0.18 * a);
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 7]);
        ctx.lineDashOffset = -t * 10;
        ctx.beginPath(); ctx.ellipse(z.x, z.y + 2, R * 1.02, R * 0.45, 0, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      continue;
    }

    if (z.kind === 'lava' || z.kind === 'fire') {
      const lavaPoolReady = z.kind === 'lava' && !z.hurtPlayer && Math.abs(z.r - 62) < 0.5 && drawLavaPoolSprite(z, R, a, t);
      if (lavaPoolReady) {
        // Sprite LavaPool sudah menggambar permukaan + percikan + uap.
      } else {
      // Lava/Magma: kerak hitam + urat lava kuning-merah berdenyut + gelembung pecah.
      // urat lava berdenyut
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const ang = i * TAU / 6 + Math.sin(t * 0.3 + i) * 0.2;
        const pulse = 0.45 + 0.55 * Math.sin(t * 3.2 + i * 1.7);
        ctx.strokeStyle = rgba(i % 2 ? '#ffd166' : '#ff5a2a', (0.25 + pulse * 0.35) * a);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(z.x + Math.cos(ang) * R * 0.15, z.y + Math.sin(ang) * R * 0.1);
        ctx.quadraticCurveTo(z.x + Math.cos(ang + 0.5) * R * 0.45, z.y + Math.sin(ang + 0.5) * R * 0.28, z.x + Math.cos(ang + 0.2) * R * 0.82, z.y + Math.sin(ang + 0.2) * R * 0.5);
        ctx.stroke();
      }
      ctx.restore();
      // bercak magma mengalir
      for (let i = 0; i < 9; i++) {
        const ph = (t * 0.18 + i * 0.11) % 1;
        const ang = i * 2.3 + ph * TAU;
        const rr = R * (0.18 + ((i * 7) % 9) / 14) * (0.7 + ph * 0.3);
        const bx = z.x + Math.cos(ang) * rr, by = z.y + Math.sin(ang) * rr * 0.62;
        ctx.fillStyle = rgba(i % 2 ? '#ff8a3d' : '#ffd166', (0.22 + Math.sin(t * 1.4 + i) * 0.1) * a);
        ctx.fillRect(Math.round(bx) - 3, Math.round(by) - 2, 6, 4);
      }
      // tepi kerak gelap
      for (let i = 0; i < 28; i++) {
        const ang = i * TAU / 28 + t * 0.12;
        const hot = i % 4 === 0;
        ctx.fillStyle = hot ? rgba('#ffb347', (0.6 + Math.sin(t * 4 + i) * 0.25) * a) : rgba('#1a0a06', 0.9 * a);
        const rr = R * (0.96 + (hot ? Math.sin(t * 3 + i) * 0.02 : 0));
        ctx.fillRect(Math.round(z.x + Math.cos(ang) * rr) - 2, Math.round(z.y + Math.sin(ang) * rr) - 1, hot ? 3 : 4, 3);
      }
      // retakan kerak hitam di dalam
      ctx.strokeStyle = rgba('#120806', 0.75 * a);
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 5; i++) {
        const ang = i * TAU / 5 + 0.2;
        ctx.beginPath(); ctx.moveTo(z.x + Math.cos(ang) * R * 0.15, z.y + Math.sin(ang) * R * 0.1);
        ctx.lineTo(z.x + Math.cos(ang + 0.15) * R * 0.52, z.y + Math.sin(ang + 0.15) * R * 0.32);
        ctx.lineTo(z.x + Math.cos(ang - 0.1) * R * 0.82, z.y + Math.sin(ang - 0.1) * R * 0.5); ctx.stroke();
      }
      // kerak mengapung
      ctx.fillStyle = rgba('#2a1208', 0.55 * a);
      for (let i = 0; i < 7; i++) {
        const ang = i * TAU / 7 + 0.4 + Math.sin(t * 0.4 + i) * 0.05;
        const rr = R * (0.22 + (i % 3) * 0.2);
        ctx.fillRect(Math.round(z.x + Math.cos(ang) * rr) - 4, Math.round(z.y + Math.sin(ang) * rr) - 2, 8, 5);
      }
      // Gelembung membesar lalu pecah.
      for (let i = 0; i < 8; i++) {
        const ph = (t * 0.9 + i * 0.31) % 1;
        const ang = i * 2.4 + Math.sin(t * 0.6 + i) * 0.4;
        const rr = R * (0.18 + ((i * 13) % 7) / 10);
        const bx = z.x + Math.cos(ang) * rr, by = z.y + Math.sin(ang) * rr * 0.6;
        const sz = 2 + ph * 6;
        ctx.fillStyle = rgba(ph > 0.78 ? '#ffe08a' : (ph > 0.5 ? '#ffb347' : '#ff6b35'), (1 - ph) * 0.85 * a);
        ctx.fillRect(Math.round(bx - sz / 2), Math.round(by - sz / 2), Math.round(sz), Math.round(sz));
        if (ph < 0.18) {
          ctx.fillStyle = rgba('#ffd166', (0.18 - ph) * 4 * a);
          ctx.fillRect(Math.round(bx) - 4, Math.round(by) - 4, 2, 2);
          ctx.fillRect(Math.round(bx) + 3, Math.round(by) - 2, 2, 2);
          ctx.fillRect(Math.round(bx) - 1, Math.round(by) - 5, 2, 2);
        }
      }
      // Bara naik.
      for (let i = 0; i < 8; i++) {
        const ph = (t * 1.6 + i * 0.23) % 1;
        const ang = i * 1.1 + t * 0.4;
        ctx.fillStyle = rgba(i % 2 ? '#ff8a3d' : '#ffd166', (1 - ph) * 0.85 * a);
        ctx.fillRect(Math.round(z.x + Math.cos(ang) * R * 0.55), Math.round(z.y + Math.sin(ang) * R * 0.32 - ph * 30), 2, 2);
      }
      // Jejak lava (hurtPlayer): tepi bara tegas agar terbaca sebagai bahaya.
      if (z.hurtPlayer) {
        ctx.strokeStyle = rgba('#ff5a2a', (0.35 + 0.25 * Math.sin(t * 6)) * a);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(z.x, z.y, R * 1.02, R * ZONE_PERSP, 0, 0, TAU); ctx.stroke();
      }
      }
    } else if (z.kind === 'mud') {
      // Mud/Quicksand: tekstur berbintik kasar cokelat tua-ochre + riak konsentris lambat.
      ctx.strokeStyle = rgba('#2a160a', (0.75 - fadeOut * 0.2) * a);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const ang = i / 48 * TAU;
        const wob = 1 + Math.sin(ang * 5 + t * 0.7) * 0.07 + Math.sin(ang * 9 - t * 0.5) * 0.05;
        const rr = R * 0.98 * wob;
        const px2 = z.x + Math.cos(ang) * rr, py2 = z.y + Math.sin(ang) * rr * ZONE_PERSP;
        if (i) ctx.lineTo(px2, py2); else ctx.moveTo(px2, py2);
      }
      ctx.closePath(); ctx.stroke();
      // bintik kasar
      for (let i = 0; i < 26; i++) {
        const ang = (i * 2.399) % TAU;
        const rr = R * (0.12 + ((i * 17) % 10) / 12) * 0.85;
        const px2 = z.x + Math.cos(ang) * rr;
        const py2 = z.y + Math.sin(ang) * rr * 0.7;
        ctx.fillStyle = rgba(i % 3 === 0 ? '#d2a24a' : (i % 3 === 1 ? '#6a4220' : '#3b2212'), (0.28 + (i%2)*0.1) * a);
        ctx.fillRect(Math.round(px2), Math.round(py2), i % 4 === 0 ? 3 : 2, i % 5 === 0 ? 3 : 2);
      }
      // riak konsentris lambat (berat/lengket)
      for (let i = 0; i < 3; i++) {
        const ph = (t * 0.25 + i * 0.33) % 1;
        const rr = R * (0.25 + ph * 0.68);
        ctx.strokeStyle = rgba('#d8bc72', (1 - ph) * 0.22 * a);
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(z.x, z.y, rr, rr * 0.62, 0, 0, TAU); ctx.stroke();
      }
      if (z.pull > 0) {
        // Pasir hisap: riak konsentris tersedot + pusaran butir.
        for (let i = 0; i < 5; i++) {
          const ph = (t * 0.55 + i * 0.2) % 1;
          const rr = R * (1 - ph) * 0.92;
          ctx.strokeStyle = rgba('#e8cf8a', ph * 0.55 * a);
          ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.ellipse(z.x, z.y, rr, rr * 0.6, 0, 0, TAU); ctx.stroke();
        }
        for (let i = 0; i < 14; i++) {
          const ang = i * TAU / 14 + t * 0.8;
          const ph = (t * 1.4 + i * 0.11) % 1;
          const rr = R * (0.12 + (1 - ph) * 0.82);
          ctx.fillStyle = rgba(i % 2 ? '#e8cf8a' : '#f7ecc4', (0.35 + (1 - ph) * 0.35) * a);
          ctx.fillRect(Math.round(z.x + Math.cos(ang) * rr), Math.round(z.y + Math.sin(ang) * rr * 0.7), 2, 2);
        }
        // pusaran tengah
        ctx.strokeStyle = rgba('#d8bc72', 0.35 * a); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(z.x, z.y, R * 0.18, t * 2, t * 2 + Math.PI * 1.4); ctx.stroke();
      } else {
        // Lumpur pekat: bercak + gelembung lambat + kilap.
        for (let i = 0; i < 10; i++) {
          const ang = i * TAU / 10 + t * 0.2;
          const rr = R * (0.18 + ((i * 7) % 9) / 12);
          ctx.fillStyle = rgba(i % 2 ? '#5a3a1a' : '#8b6a3a', 0.28 * a);
          ctx.fillRect(Math.round(z.x + Math.cos(ang) * rr) - 4, Math.round(z.y + Math.sin(ang) * rr * 0.7) - 2, 7, 5);
        }
        for (let i = 0; i < 6; i++) {
          const ph = (t * 0.45 + i * 0.33) % 1;
          const ang = i * 1.7 + 0.3;
          const rr = R * 0.58;
          const bx = z.x + Math.cos(ang) * rr, by = z.y + Math.sin(ang) * rr * 0.7;
          const sz = 2 + ph * 5;
          ctx.strokeStyle = rgba('#c9a227', (1 - ph) * 0.55 * a);
          ctx.lineWidth = 1;
          ctx.strokeRect(Math.round(bx - sz / 2) + 0.5, Math.round(by - sz / 2) + 0.5, Math.round(sz), Math.round(sz));
          if (ph > 0.82) { ctx.fillStyle = rgba('#d8cfae', 0.7 * a); ctx.fillRect(Math.round(bx) - 1, Math.round(by) - 2, 3, 2); }
        }
        ctx.fillStyle = rgba('#d8cfae', (0.14 + Math.sin(t * 1.5) * 0.05) * a);
        ctx.fillRect(Math.round(z.x - R * 0.42), Math.round(z.y - R * 0.18), Math.round(R * 0.55), 2);
      }
    } else if (z.kind === 'ice') {
      // Tepi beku bergerigi.
      for (let i = 0; i < 24; i++) {
        const ang = i / 24 * TAU;
        const jag = (i % 2) ? 0.06 : 0;
        const rr = R * (0.94 + jag);
        ctx.strokeStyle = rgba(i % 2 ? '#d6fbff' : '#a5d8ff', 0.55 * a);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(z.x + Math.cos(ang) * R * 0.86, z.y + Math.sin(ang) * R * 0.62);
        ctx.lineTo(z.x + Math.cos(ang) * rr, z.y + Math.sin(ang) * rr * ZONE_PERSP);
        ctx.stroke();
      }
      // Lantai retak.
      ctx.strokeStyle = rgba('#d6fbff', 0.34 * a);
      ctx.lineWidth = 1;
      for (let i = 0; i < 7; i++) {
        const ang = i * TAU / 7 + 0.3;
        let px2 = z.x, py2 = z.y;
        ctx.beginPath(); ctx.moveTo(px2, py2);
        for (let k = 1; k <= 3; k++) {
          px2 += Math.cos(ang + Math.sin(i * 3 + k) * 0.5) * R * 0.24;
          py2 += Math.sin(ang + Math.sin(i * 3 + k) * 0.5) * R * 0.17;
          ctx.lineTo(px2, py2);
        }
        ctx.stroke();
      }
      // Kilau kristal runcing + pantulan putih diagonal.
      for (let i = 0; i < 10; i++) {
        const ang = i * 2.2 + t * 0.12;
        const rr = R * (0.18 + ((i * 5) % 8) / 10);
        const tw = 0.5 + Math.sin(t * 4.5 + i * 1.7) * 0.5;
        const px2 = Math.round(z.x + Math.cos(ang) * rr), py2 = Math.round(z.y + Math.sin(ang) * rr * 0.7);
        ctx.fillStyle = rgba('#ffffff', tw * 0.75 * a);
        ctx.fillRect(px2 - 1, py2 - 1, 2, 2);
        ctx.strokeStyle = rgba('#d6fbff', tw * 0.45 * a); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(px2 - 3, py2 + 3); ctx.lineTo(px2 + 3, py2 - 3); ctx.stroke();
      }
      // serpihan kristal bercabang kecil
      ctx.strokeStyle = rgba('#a5d8ff', 0.45 * a); ctx.lineWidth = 1;
      for (let i=0;i<5;i++){ const ang=i*TAU/5+0.4; const rr=R*(0.25+i*0.08); const bx=z.x+Math.cos(ang)*rr, by=z.y+Math.sin(ang)*rr*0.6; ctx.beginPath(); ctx.moveTo(bx,by); ctx.lineTo(bx+4,by-6); ctx.lineTo(bx+7,by-4); ctx.stroke(); }
      // kabut tepi dingin naik pelan
      for (let i = 0; i < 14; i++) {
        const ph = (t * 0.35 + i * 0.12) % 1;
        const ang = i * TAU / 14 + t * 0.25;
        ctx.fillStyle = rgba('#bfe4ff', (1 - ph) * 0.22 * a);
        ctx.fillRect(Math.round(z.x + Math.cos(ang) * R * (0.75 + ph * 0.2)) - 2, Math.round(z.y + Math.sin(ang) * R * 0.5 - ph * 10) - 1, 4, 2);
      }
      if (z.chill) {
        // Tambalan pembeku (Archon fase 2): tepi cyan tegas + kepingan salju.
        const pl = 0.5 + 0.5 * Math.sin(t * 5 + z.x * 0.1);
        ctx.strokeStyle = rgba('#d6fbff', (0.4 + pl * 0.35) * a);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(z.x, z.y, R, R * ZONE_PERSP, 0, 0, TAU); ctx.stroke();
        ctx.strokeStyle = rgba('#ffffff', (0.45 + pl * 0.35) * a);
        ctx.lineWidth = 1.4;
        for (let k = 0; k < 3; k++) {
          const ang = k * Math.PI / 3 + t * 0.6;
          ctx.beginPath();
          ctx.moveTo(z.x - Math.cos(ang) * 8, z.y - Math.sin(ang) * 6);
          ctx.lineTo(z.x + Math.cos(ang) * 8, z.y + Math.sin(ang) * 6);
          ctx.stroke();
        }
      }
    } else if (z.kind === 'sand' || z.kind === 'wind') {
      const main = z.kind === 'wind' ? '#d6ff9e' : '#e8cf8a';
      const alt = z.kind === 'wind' ? '#f0ffe0' : '#f7ecc4';
      const dir = z.kind === 'wind' ? -1 : 1;
      // Bintik kasar / pusaran pasir-angin (terbaca berat/lengket atau berputar cepat).
      for (let i = 0; i < 18; i++) {
        const ang = (i * 2.399) % TAU;
        const rr = R * (0.15 + ((i * 13) % 10) / 12) * 0.9;
        const px2 = z.x + Math.cos(ang + t * 0.2 * dir) * rr;
        const py2 = z.y + Math.sin(ang + t * 0.2 * dir) * rr * ZONE_PERSP;
        ctx.fillStyle = rgba(i % 3 === 0 ? (z.kind === 'wind' ? '#fffdf0' : '#f7ecc4') : (i % 3 === 1 ? main : '#8a6a3a'), (0.22 + (i % 2) * 0.08) * a);
        ctx.fillRect(Math.round(px2), Math.round(py2), i % 4 === 0 ? 3 : 2, 2);
      }
      // Tepi berputar.
      for (let i = 0; i < 22; i++) {
        const ang = i * TAU / 22 + t * 1.5 * dir;
        ctx.fillStyle = rgba(i % 2 ? alt : main, 0.35 * a);
        ctx.fillRect(Math.round(z.x + Math.cos(ang) * R * 0.96), Math.round(z.y + Math.sin(ang) * R * 0.96), 2, 2);
      }
      ctx.lineWidth = 1.6;
      for (let arm = 0; arm < 3; arm++) {
        ctx.strokeStyle = rgba(main, (0.26 - arm * 0.06) * a);
        ctx.beginPath();
        for (let i = 0; i < 30; i++) {
          const ang = arm * (TAU / 3) + i * 0.42 + t * 2.1 * dir;
          const rr = R * (0.1 + 0.86 * i / 30);
          const px2 = z.x + Math.cos(ang) * rr, py2 = z.y + Math.sin(ang) * rr;
          if (i) ctx.lineTo(px2, py2); else ctx.moveTo(px2, py2);
        }
        ctx.stroke();
      }
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 12; i++) {
        const ang = t * 2.8 * dir + i * TAU / 12;
        const rr = R * (0.28 + 0.64 * ((i * 7) % 10) / 10);
        const px2 = z.x + Math.cos(ang) * rr, py2 = z.y + Math.sin(ang) * rr;
        const tang = ang + Math.PI / 2 * dir;
        const ln = 10 + ((i * 5) % 14);
        ctx.strokeStyle = rgba(i % 2 ? alt : main, 0.55 * a);
        ctx.beginPath();
        ctx.moveTo(px2 - Math.cos(tang) * ln, py2 - Math.sin(tang) * ln);
        ctx.lineTo(px2, py2);
        ctx.stroke();
      }
      // 2-3 cincin pita pasir berputar dengan kecepatan berbeda.
      const bandCols = z.kind === 'wind' ? ['#064e3b', '#10b981', '#d6ff9e'] : ['#78350f', '#d97706', '#fde68a'];
      for (let band = 0; band < 3; band++) {
        const rr = R * (0.42 + band * 0.2);
        const spd = (0.7 + band * 0.55) * (band % 2 ? -1 : 1) * dir;
        ctx.strokeStyle = rgba(bandCols[band], (0.34 - band * 0.06) * a);
        ctx.lineWidth = 2.4 - band * 0.5;
        ctx.beginPath();
        for (let i = 0; i <= 28; i++) {
          const aa = i / 28 * TAU + t * spd;
          const px2 = z.x + Math.cos(aa) * rr, py2 = z.y + Math.sin(aa) * rr * ZONE_PERSP;
          if (i) ctx.lineTo(px2, py2); else ctx.moveTo(px2, py2);
        }
        ctx.stroke();
      }
      // Core pusaran angin kecil di tengah.
      ctx.strokeStyle = rgba(alt, 0.5 * a);
      ctx.lineWidth = 1.4;
      for (let arm = 0; arm < 2; arm++) {
        ctx.beginPath();
        for (let i = 0; i < 14; i++) {
          const aa = arm * Math.PI + i * 0.4 + t * 4 * dir;
          const rr = R * 0.04 + i * R * 0.02;
          const px2 = z.x + Math.cos(aa) * rr, py2 = z.y + Math.sin(aa) * rr * ZONE_PERSP;
          if (i) ctx.lineTo(px2, py2); else ctx.moveTo(px2, py2);
        }
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
    }
    ctx.restore();
    if (!lavaPoolActive) drawZoneShapeRim(z, R, a, cols, rimSoft);
  }
}
// Lapis 3: partikel vertikal di atas zona (dirender setelah entitas agar terasa 3D).
// Posisi partikel vertikal mengikuti siluet bentuk zona.
function zoneOverlayPos(z, i, N, ph, t) {
  const g = zoneGeom(z);
  const R = (z.r || 0) * 0.9;
  const k = z.r ? R / z.r : 1;
  const c = Math.cos(g.ang), s = Math.sin(g.ang);
  if (g.shape === 'ring') {
    const ang = i * 2.1 + t * 1.4;
    const rr = (g.inner * k + (R - g.inner * k) * ((i % 3) / 2));
    return [z.x + Math.cos(ang) * rr, z.y + Math.sin(ang) * rr * ZONE_PERSP];
  }
  if (g.shape === 'line') {
    const lx = ((N > 1 ? i / (N - 1) : 0.5) * 2 - 1) * g.len * k * 0.9;
    const ly = Math.sin(i * 2.7 + t * 1.5) * g.w * k * 0.6;
    return [z.x + lx * c - ly * s, z.y + (lx * s + ly * c) * ZONE_PERSP];
  }
  if (g.shape === 'cone') {
    const aa = ((N > 1 ? i / (N - 1) : 0.5) * 2 - 1) * g.half * 0.9;
    const rr = R * (0.25 + 0.7 * ((i * 7) % 5) / 4);
    return [z.x + Math.cos(g.ang + aa) * rr, z.y + Math.sin(g.ang + aa) * rr * ZONE_PERSP];
  }
  if (g.shape === 'cluster') {
    const b = clusterBlobs(z)[i % 3];
    const aa = i * 2.3 + t * 1.2;
    const rr = b.r * k * (0.3 + 0.6 * ((i * 3) % 4) / 3);
    const lx = b.ox * k + Math.cos(aa) * rr, ly = b.oy * k + Math.sin(aa) * rr;
    return [z.x + lx * c - ly * s, z.y + (lx * s + ly * c) * ZONE_PERSP];
  }
  // Vortex angin/pasir: pusaran melingkar ke dalam (bukan cone).
  if (z.kind === 'wind' || z.kind === 'sand') {
    const ang = i * 2.1 + t * (2.6 + (i % 3) * 0.7);
    const rr = R * (0.15 + 0.85 * (1 - ph));
    return [z.x + Math.cos(ang) * rr, z.y + Math.sin(ang) * rr * ZONE_PERSP];
  }
  const ang = i * 2.1 + t * (0.6 + (i % 3) * 0.3);
  const rr = R * (0.2 + ((i * 7) % 5) / 5 * 0.8);
  return [z.x + Math.cos(ang) * rr, z.y + Math.sin(ang) * rr * ZONE_PERSP];
}
export function drawZoneOverlay() {
  for (const z of G.zones) {
    if (z.telegraph) continue;
    const lifeRatio = clamp(z.life / z.maxLife, 0, 1);
    const t = G.time;
    const fade1 = z.life < 1 ? clamp(z.life / 1, 0, 1) : 1;
    const smoothFade = fade1 * fade1 * (3 - 2 * fade1);
    const a = (lifeRatio * 0.8 + 0.2) * smoothFade;
    const R = z.r * 0.9;
    const kind = z.kind;
    const fast = kind === 'sand' || kind === 'wind';
    const N = fast ? 8 : kind === 'steam' ? 4 : 6;
    // Partikel dibatasi jumlahnya per zona agar 60 FPS stabil.
    for (let i = 0; i < N; i++) {
      // Laju partikel berkurang perlahan saat zona memudar (<1 dtk).
      if (fade1 < 0.999 && i / N > 0.35 + 0.65 * fade1) continue;
      const ph = (t * (fast ? 0.9 : 0.5) + i / N) % 1;
      const [px2, py2] = zoneOverlayPos(z, i, N, ph, t);
      let col, sz;
      if (fast) {
        col = kind === 'wind' ? (i % 2 ? '#d6ff9e' : '#f0ffe0') : (i % 2 ? '#d97706' : '#fde68a');
        sz = 2;
      } else if (kind === 'lava' || kind === 'fire') {
        col = i % 3 === 0 ? '#ffe08a' : (i % 3 === 1 ? '#ff8a3d' : '#ff4d1a');
        sz = i % 2 ? 2 : 3;
      } else if (kind === 'steam') {
        col = i % 2 ? '#e6edf5' : '#c7d2df';
        sz = 2 + (i % 2);
      } else if (kind === 'ice') {
        col = i % 2 ? '#d6fbff' : '#ffffff';
        sz = 2;
      } else if (kind === 'mud') {
        col = i % 2 ? '#713f12' : '#d2a24a';
        sz = 2 + (i % 2);
      } else {
        col = cols[i % cols.length];
        sz = 2;
      }
      ctx.fillStyle = rgba(col, (1 - ph) * 0.6 * a);
      ctx.fillRect(Math.floor(px2), Math.floor(py2), sz, sz);
    }
    // Asap tipis di pinggir lava/magma.
    if (kind === 'lava' || kind === 'fire') {
      for (let i = 0; i < 2; i++) {
        const ph = (t * 0.5 + i * 0.5) % 1;
        const sx = z.x + Math.sin(t * 0.9 + i * 3) * R * 0.7;
        const sy = z.y - ph * R * 0.8;
        ctx.fillStyle = rgba('#3a3440', (1 - ph) * 0.25 * a);
        ctx.beginPath(); ctx.arc(Math.floor(sx), Math.floor(sy), 3 + ph * 4, 0, TAU); ctx.fill();
      }
    }
  }
}
// Frame EarthWall sesuai 3 fase: rise (1-6), hold (6), collapse (8-13).
export function earthWallFrame(w) {
  const age = (w.maxLife - w.life) - (w.fxDelay || 0);
  const riseT = 0.18, collapseT = 0.25;
  if (age < 0) return 0;                       // pilar belum mulai muncul (stagger)
  if (age < riseT) return 1 + Math.min(5, Math.floor(age / riseT * 6)); // 1..6
  if (w.life > collapseT) return 6;            // berdiri penuh selama bertahan
  const k = 1 - clamp(w.life / collapseT, 0, 1);
  return Math.min(13, 8 + Math.floor(k * 6));  // 8..13 lalu lenyap
}
export function drawSpellWall(w) {
  const frame = earthWallFrame(w);
  const cx = w.x + w.w / 2;
  const baseY = w.y + w.h;
  // Bayangan oval tipis di dasar pilar.
  if (frame > 0) {
    ctx.fillStyle = rgba('#000000', 0.32);
    ctx.beginPath(); ctx.ellipse(Math.floor(cx), Math.floor(baseY), w.w * 1.15, Math.max(3, w.h * 0.34), 0, 0, TAU); ctx.fill();
  }
  const img = _vfx.earthWall;
  if (frame > 0 && img && img.complete && img.naturalWidth) {
    const fw = img.width / 4, fh = img.height / 4;
    const col = frame % 4, row = Math.floor(frame / 4);
    const k = 1.25;
    const dw = fw * k, dh = fh * k;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, Math.floor(col * fw), Math.floor(row * fh), Math.floor(fw), Math.floor(fh),
      Math.floor(cx - dw / 2), Math.floor(baseY - dh), Math.floor(dw), Math.floor(dh));
    return;
  }
  // Fallback prosedural lama bila sprite belum/gagal dimuat.
  const a = clamp(w.life / w.maxLife, 0, 1);
  ctx.globalAlpha = 0.35 + a * 0.65;
  ctx.fillStyle = '#4a4a5c';
  ctx.fillRect(Math.floor(w.x), Math.floor(w.y), w.w, w.h);
  ctx.fillStyle = '#6a6a80';
  ctx.fillRect(Math.floor(w.x), Math.floor(w.y), w.w, 4);
  ctx.fillStyle = '#2a2a38';
  ctx.fillRect(Math.floor(w.x + w.w - 5), Math.floor(w.y), 5, w.h);
  ctx.strokeStyle = 'rgba(20,20,30,0.9)';
  ctx.strokeRect(Math.floor(w.x) + 0.5, Math.floor(w.y) + 0.5, w.w - 1, w.h - 1);
  ctx.fillStyle = 'rgba(46,74,53,0.5)';
  ctx.fillRect(Math.floor(w.x + 5), Math.floor(w.y + w.h - 12), 6, 5);
  ctx.globalAlpha = 1;
}
export function drawSpellWalls() {
  for (const w of G.spellWalls) drawSpellWall(w);
}
export function drawCrystals() {
  for (const c of G.crystals) {
    const bob = Math.sin(c.t * 6) * 3;
    const x = c.x, y = c.y + bob;
    ctx.fillStyle = 'rgba(102,224,255,0.22)';
    ctx.beginPath(); ctx.arc(x, y, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = '#66e0ff';
    ctx.beginPath();
    ctx.moveTo(x, y - 7); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 7); ctx.lineTo(x - 5, y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d6fbff';
    ctx.beginPath(); ctx.moveTo(x, y - 7); ctx.lineTo(x + 2, y - 1); ctx.lineTo(x, y + 2); ctx.lineTo(x - 2, y - 1); ctx.closePath(); ctx.fill();
  }
}
export function drawParticles() {
  for (const p of G.particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    if (p.glow) ctx.globalCompositeOperation = 'lighter';
    if (p.shape === 'streak') {
      ctx.globalAlpha = a * 0.92;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.width || 2;
      ctx.lineCap = 'round';
      const dx = Math.cos(p.ang) * (p.len || 20) * (0.35 + a * 0.65);
      const dy = Math.sin(p.ang) * (p.len || 20) * (0.35 + a * 0.65);
      ctx.beginPath();
      ctx.moveTo(p.x - dx, p.y - dy);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.lineCap = 'butt';
    } else if (p.shape === 'rock') {
      ctx.globalAlpha = a;
      // Bayangan oval di lantai saat batu melompat (z > 0).
      const zz = p.z || 0;
      if (zz > 1) {
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, Math.max(1, p.size * 0.8), Math.max(1, p.size * 0.3), 0, 0, TAU);
        ctx.fill();
      }
      ctx.save();
      ctx.translate(p.x, p.y - zz);
      ctx.rotate(p.rot);
      const s = p.size * (0.6 + a * 0.4);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(s, 0); ctx.lineTo(s * 0.55, s * 0.8); ctx.lineTo(-s * 0.2, s);
      ctx.lineTo(-s, s * 0.5); ctx.lineTo(-s * 0.8, -s * 0.4); ctx.lineTo(-s * 0.2, -s);
      ctx.lineTo(s * 0.6, -s * 0.8);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,200,0.28)';
      ctx.fillRect(-s * 0.5, -s * 0.5, Math.max(1, s * 0.5), Math.max(1, s * 0.35));
      ctx.restore();
    } else {
      ctx.globalAlpha = a;
      // Color ramp (api: putih -> kuning -> oranye -> merah -> asap) bila ada.
      if (p.ramp) {
        const idx = Math.min(p.ramp.length - 1, Math.floor((1 - a) * p.ramp.length));
        ctx.fillStyle = p.ramp[idx];
      } else ctx.fillStyle = p.color;
      const s = Math.max(1, p.size * (0.5 + a * 0.5));
      ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - (p.z || 0) - s / 2), Math.ceil(s), Math.ceil(s));
    }
    if (p.glow) ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = 1;
}
export function drawNumbers() {
  ctx.textAlign = 'center';
  for (const n of G.numbers) {
    const a = clamp(n.life / n.maxLife, 0, 1);
    ctx.globalAlpha = a;
    ctx.font = `bold ${n.size}px "Courier New", monospace`;
    ctx.fillStyle = '#0a0a12';
    ctx.fillText(n.text, n.x + 1, n.y + 1);
    ctx.fillStyle = n.color;
    ctx.fillText(n.text, n.x, n.y);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}
export function drawShockwaves() {
  for (const sw of G.shockwaves) {
    const a = clamp(sw.life / sw.maxLife, 0, 1); // 1 = baru, 0 = habis
    const col = (sw.color && sw.color.length === 7) ? sw.color : '#ffffff';
    const q = 1 - a; // 0 -> 1 progress
    ctx.save();
    // Fase IMPACT (awal): kilatan inti terang.
    if (a > 0.55) {
      const k = (a - 0.55) / 0.45;
      ctx.globalCompositeOperation = 'lighter';
      const coreR = sw.maxR * (0.12 + (1 - k) * 0.18);
      const g = ctx.createRadialGradient(sw.x, sw.y, 0, sw.x, sw.y, coreR);
      g.addColorStop(0, rgba('#ffffff', 0.75 * k));
      g.addColorStop(0.4, rgba(col, 0.55 * k));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sw.x, sw.y, coreR, 0, TAU); ctx.fill();
    }
    // Cincin utama yang mengembang.
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(col, a * 0.85);
    ctx.lineWidth = 2 + a * 3;
    ctx.beginPath(); ctx.arc(sw.x, sw.y, sw.r, 0, TAU); ctx.stroke();
    // Cincin dalam putih panas.
    ctx.strokeStyle = rgba('#ffffff', a * a * 0.45);
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(sw.x, sw.y, sw.r * 0.82, 0, TAU); ctx.stroke();
    // Cincin luar tipis (sisa tekanan).
    ctx.strokeStyle = rgba(col, a * 0.25);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(sw.x, sw.y, sw.r * 1.08, 0, TAU); ctx.stroke();
    // Spoke/debris radial (terbaca sebagai ledakan).
    const spokes = Math.max(6, Math.round(sw.maxR / 18));
    for (let i = 0; i < spokes; i++) {
      const ang = (i / spokes) * TAU + q * 0.4;
      const r0 = sw.r * 0.55;
      const r1 = sw.r * (0.95 + (i % 2) * 0.12);
      ctx.strokeStyle = rgba(i % 2 ? '#ffffff' : col, a * (0.25 + (i % 3) * 0.08));
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sw.x + Math.cos(ang) * r0, sw.y + Math.sin(ang) * r0);
      ctx.lineTo(sw.x + Math.cos(ang) * r1, sw.y + Math.sin(ang) * r1);
      ctx.stroke();
    }
    // Fase DISSIPATE: noda tanah/abu tipis tersisa.
    if (a < 0.45) {
      const k = 1 - a / 0.45;
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = rgba(col, (1 - k) * 0.18);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(sw.x, sw.y, sw.r * 0.35, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }
}
// Gambar satu frame sprite sheet VFX dengan pembulatan pixel (fallback aman bila belum load).
function drawSheetFrame(img, F, idx, x, y, k, bottomAnchor = true) {
  if (!img || !img.complete || !img.naturalWidth) return false;
  const fw = img.width / F.cols, fh = img.height / F.rows;
  const frame = Math.max(0, Math.min(F.last !== undefined ? F.last : F.cols * F.rows - 1, idx));
  const col = frame % F.cols, row = Math.floor(frame / F.cols);
  const dw = fw * k, dh = fh * k;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img,
    Math.floor(col * fw), Math.floor(row * fh), Math.floor(fw), Math.floor(fh),
    Math.floor(x - dw / 2), bottomAnchor ? Math.floor(y - dh) : Math.floor(y - dh / 2),
    Math.floor(dw), Math.floor(dh));
  return true;
}
export function drawEffects() {
  for (const ef of G.effects) {
    if (ef.dead) continue;
    const q = clamp(1 - ef.life / ef.maxLife, 0, 1);
    const fade = 1 - q;
    if (ef.draw === 'tsunami' && ef.waveObj) {
      const w = ef.waveObj;
      const a = clamp(ef.life / ef.maxLife, 0, 1);
      ctx.save();
      ctx.translate(Math.floor(w.x), Math.floor(w.y));
      ctx.rotate(w.dir + Math.PI / 2);
      ctx.globalAlpha = a;
      // dark outline body
      ctx.strokeStyle = 'rgba(15,26,42,0.75)';
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.ellipse(0, -6, 102, 32, 0, Math.PI, TAU); ctx.stroke();
      // saturated water body
      ctx.fillStyle = 'rgba(26,111,191,0.45)';
      ctx.beginPath(); ctx.ellipse(0, 0, 100, 34, 0, 0, TAU); ctx.fill();
      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = i % 2 ? 'rgba(214,251,255,0.95)' : 'rgba(77,171,247,0.95)';
        ctx.lineWidth = 6 - i;
        ctx.beginPath();
        ctx.ellipse(0, -i * 9, 92 + i * 6, 24 + i * 3, 0, Math.PI, TAU);
        ctx.stroke();
      }
      // foam crest
      ctx.fillStyle = 'rgba(214,251,255,0.35)';
      for (let i=-4;i<=4;i++){ ctx.fillRect(i*18-6, -30 - (i%2)*4, 10, 4); }
      // hot core glint
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,253,240,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, -10, 70, 16, 0, Math.PI, TAU); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.restore();
    } else if (ef.draw === 'gust') {
      // Sabit angin berlapis yang melesat dari tongkat + pusaran kecil berputar di pangkal.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const arcs = 3 + Math.min(2, ef.n || 1);
      for (let i = 0; i < arcs; i++) {
        const d = 10 + q * (44 + i * 10);
        const radius = 12 + q * (44 + i * 9);
        const half = 0.9 - i * 0.09;
        const cx = ef.x + Math.cos(ef.ang) * d, cy = ef.y + Math.sin(ef.ang) * d;
        const tones = ['#d6ff9e', '#7ee34a', '#b6f27a', '#5cc93a', '#eaffd0'];
        ctx.strokeStyle = tones[i % tones.length];
        ctx.globalAlpha = fade * Math.max(0.2, 0.92 - i * 0.13);
        ctx.lineWidth = Math.max(1, 3.6 - i * 0.45 - q * 1.2);
        ctx.beginPath();
        ctx.arc(cx, cy, radius, ef.ang - half, ef.ang + half);
        ctx.stroke();
      }
      // inti terang tipis di sabit terdalam
      ctx.strokeStyle = '#f4ffe0';
      ctx.globalAlpha = fade * 0.65;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(ef.x + Math.cos(ef.ang) * (10 + q * 44), ef.y + Math.sin(ef.ang) * (10 + q * 44), 10 + q * 36, ef.ang - 0.7, ef.ang + 0.7);
      ctx.stroke();
      // garis angin tipis putus-putus
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = '#b6f27a';
      ctx.globalAlpha = fade * 0.4;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(ef.x + Math.cos(ef.ang) * (10 + q * 52), ef.y + Math.sin(ef.ang) * (10 + q * 52), 14 + q * 52, ef.ang - 0.95, ef.ang + 0.95);
      ctx.stroke();
      ctx.setLineDash([]);
      // percikan daun di sepanjang sabit terluar
      const cx0 = ef.x + Math.cos(ef.ang) * (10 + q * 44), cy0 = ef.y + Math.sin(ef.ang) * (10 + q * 44);
      const rad0 = 12 + q * 44;
      for (let j = 0; j < 7; j++) {
        const a = ef.ang + (j - 3) * 0.28 + q * 0.4;
        ctx.globalAlpha = fade * (0.5 + (j % 2) * 0.3);
        ctx.fillStyle = j % 2 ? '#eaffd0' : '#b6f27a';
        ctx.fillRect(Math.round(cx0 + Math.cos(a) * rad0) - 1, Math.round(cy0 + Math.sin(a) * rad0) - 1, 2, 2);
      }
      // pusaran kecil berputar di pangkal
      const sw = G.time * 16;
      ctx.strokeStyle = '#f0ffe0';
      for (let i = 0; i < 2; i++) {
        ctx.globalAlpha = fade * (0.85 - i * 0.25);
        ctx.lineWidth = 1.8 - i * 0.4;
        ctx.beginPath();
        ctx.arc(ef.x + Math.cos(ef.ang + i * 0.6) * (3 + i * 5), ef.y + Math.sin(ef.ang + i * 0.6) * (3 + i * 5),
          5 + q * (8 + i * 5), sw + i * 2.2, sw + i * 2.2 + 3.4);
        ctx.stroke();
      }
      ctx.restore();
    } else if (ef.draw === 'crack') {
      // Retakan tanah zig-zag yang tumbuh cepat lalu pudar.
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const reveal = Math.min(1, q * 2.4);
      // kilau tanah pecah di bawah kaki
      if (q < 0.7) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = rgba('#ffd76a', 0.32 * (1 - q / 0.7));
        ctx.beginPath(); ctx.ellipse(ef.x, ef.y, 22 + q * 34, 8 + q * 12, 0, 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = fade;
      for (const pts of ef.segs) {
        const shown = pts.slice(0, 1 + Math.ceil(reveal * (pts.length - 1)));
        const trace = (col, w) => {
          ctx.strokeStyle = col;
          ctx.lineWidth = w;
          ctx.beginPath();
          ctx.moveTo(ef.x + shown[0][0], ef.y + shown[0][1]);
          for (let i = 1; i < shown.length; i++) ctx.lineTo(ef.x + shown[i][0], ef.y + shown[i][1]);
          ctx.stroke();
        };
        trace('rgba(24,14,8,0.92)', 3.6);
        trace('rgba(255,214,106,0.9)', 1.3);
      }
      ctx.restore();
    } else if (ef.draw === 'erupt') {
      // Erupsi tanah: bongkahan tanah gemuk, gelap, berdebu - BUKAN jarum.
      ctx.save();
      ctx.globalAlpha = fade;
      const rise = Math.min(1, q * 2.2);
      // gundukan dasar
      ctx.fillStyle = '#241408';
      ctx.beginPath(); ctx.ellipse(ef.x, ef.y, 12 + rise * 9, 3.5 + rise * 3, 0, Math.PI, TAU); ctx.fill();
      ctx.fillStyle = '#8b5e34';
      ctx.beginPath(); ctx.ellipse(ef.x, ef.y, 8 + rise * 7, 2.4 + rise * 2, 0, Math.PI, TAU); ctx.fill();
      // bongkahan tanah gemuk (alas lebar, puncak tumpul, tidak runcing)
      for (let i = 0; i < 4; i++) {
        const bx = ef.x + (i - 1.5) * 6;
        const h = (6 + (i % 2) * 3) * rise;
        const bw = 4.5 - Math.abs(i - 1.5) * 0.5;
        ctx.fillStyle = '#2e1d10';
        ctx.beginPath();
        ctx.moveTo(bx - bw - 1, ef.y + 1);
        ctx.lineTo(bx - bw * 0.5, ef.y - h - 2);
        ctx.lineTo(bx + bw * 0.4, ef.y - h - 1);
        ctx.lineTo(bx + bw + 1, ef.y + 1);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = i % 2 ? '#8b5e34' : '#b8873f';
        ctx.beginPath();
        ctx.moveTo(bx - bw, ef.y);
        ctx.lineTo(bx - bw * 0.4, ef.y - h);
        ctx.lineTo(bx + bw * 0.3, ef.y - h + 1);
        ctx.lineTo(bx + bw, ef.y);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#d9a441';
        ctx.fillRect(Math.round(bx - bw * 0.3), Math.round(ef.y - h), Math.max(1, Math.round(bw * 0.5)), 1);
      }
      // kerikil jatuh
      ctx.fillStyle = '#b8a68a';
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI + i * 0.5;
        const rr = 9 + q * 16;
        ctx.fillRect(Math.round(ef.x + Math.cos(a) * rr) - 1, Math.round(ef.y - 5 + Math.sin(a) * 6 + q * q * 10) - 1, 2, 2);
      }
      // debu mengendap
      ctx.fillStyle = 'rgba(140,120,96,0.4)';
      for (let i = 0; i < 4; i++) {
        const a = -Math.PI + 0.4 + i * 0.75;
        ctx.fillRect(Math.round(ef.x + Math.cos(a) * (12 + q * 10)) - 2, Math.round(ef.y - 2 + Math.sin(a) * 3 - q * 3) - 2, 4, 4);
      }
      ctx.restore();
    } else if (ef.draw === 'frost') {
      // Kristal es: jarum tipis pucat tembus pandang + cincin beku berkilau (beda dari tanah).
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grow = Math.min(1, q * 3);
      // cincin beku di lantai
      ctx.strokeStyle = rgba('#d6fbff', 0.55 * fade);
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(ef.x, ef.y, 9 + q * 8, 3 + q * 2.5, 0, 0, TAU); ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i - 2.5) * 0.34;
        const len = (7 + (i % 3) * 5) * grow;
        const bx = ef.x + (i - 2.5) * 3;
        ctx.strokeStyle = i % 2 ? 'rgba(214,251,255,0.95)' : 'rgba(165,216,255,0.75)';
        ctx.lineWidth = i % 2 ? 1.3 : 1;
        ctx.beginPath();
        ctx.moveTo(bx, ef.y);
        ctx.lineTo(bx + Math.cos(a) * len * 0.45, ef.y + Math.sin(a) * len);
        ctx.stroke();
        // kilau putih di ujung jarum
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fillRect(Math.round(bx + Math.cos(a) * len * 0.45) - 1, Math.round(ef.y + Math.sin(a) * len) - 1, 2, 2);
      }
      // bintang kecil berkedip
      const tw = 0.5 + Math.sin(G.time * 18) * 0.5;
      ctx.fillStyle = rgba('#ffffff', 0.4 + tw * 0.5);
      ctx.fillRect(Math.round(ef.x) - 1, Math.round(ef.y) - 9, 1, 5);
      ctx.fillRect(Math.round(ef.x) - 3, Math.round(ef.y) - 7, 5, 1);
      // Sprite ice-shatter (Pixelbolt-style sheet dari pixelfx) sebagai lapisan impact.
      const iceImg = _vfx.iceShatter;
      if (iceImg && iceImg.complete && iceImg.naturalWidth) {
        const frame = Math.min(ICE_SHATTER_FRAMES.count - 1, Math.floor(q * ICE_SHATTER_FRAMES.count));
        const col = frame % ICE_SHATTER_FRAMES.cols;
        const row = Math.floor(frame / ICE_SHATTER_FRAMES.cols);
        const sx = col * ICE_SHATTER_FRAMES.fw;
        const sy = row * ICE_SHATTER_FRAMES.fh;
        const sizeW = 72;
        const sizeH = sizeW * (ICE_SHATTER_FRAMES.fh / ICE_SHATTER_FRAMES.fw);
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.85 * fade;
        ctx.drawImage(iceImg, sx, sy, ICE_SHATTER_FRAMES.fw, ICE_SHATTER_FRAMES.fh, ef.x - sizeW / 2, ef.y - sizeH * 0.72, sizeW, sizeH);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    } else if (ef.draw === 'flare') {
      // Lidah api: lapisan luar merah-oranye, tengah kuning, inti putih.
      ctx.save();
      ctx.translate(ef.x, ef.y);
      ctx.rotate(ef.ang);
      const L = 16 + q * 44, W = (8 + q * 13) * fade + 2;
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = rgba('#ff5a1f', 0.4 * fade);
      ctx.beginPath();
      ctx.moveTo(L * 1.15, 0); ctx.quadraticCurveTo(L * 0.3, W * 1.5, -8, 0); ctx.quadraticCurveTo(L * 0.3, -W * 1.5, L * 1.15, 0); ctx.fill();
      ctx.fillStyle = rgba('#ff9a3d', 0.65 * fade);
      ctx.beginPath();
      ctx.moveTo(L, 0); ctx.lineTo(-2, W); ctx.lineTo(-6, 0); ctx.lineTo(-2, -W); ctx.closePath(); ctx.fill();
      ctx.fillStyle = rgba('#ffe08a', 0.8 * fade);
      ctx.beginPath();
      ctx.moveTo(L * 0.65, 0); ctx.lineTo(0, W * 0.45); ctx.lineTo(-3, 0); ctx.lineTo(0, -W * 0.45); ctx.closePath(); ctx.fill();
      ctx.fillStyle = rgba('#ffffff', 0.85 * fade);
      ctx.beginPath();
      ctx.moveTo(L * 0.38, 0); ctx.lineTo(-1, W * 0.18); ctx.lineTo(-2, 0); ctx.lineTo(-1, -W * 0.18); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if (ef.draw === 'jet') {
      // Semburan air: kerucut biru, buih putih, dan garis buih memanjang.
      ctx.save();
      ctx.translate(ef.x, ef.y);
      ctx.rotate(ef.ang);
      const L = 24 + q * (30 + (ef.n || 1) * 6);
      const W = (6 + q * 11 + (ef.n || 1) * 2) * (0.4 + fade * 0.6);
      ctx.fillStyle = rgba('#4dabf7', 0.38 * fade);
      ctx.beginPath();
      ctx.moveTo(0, -W * 0.5); ctx.quadraticCurveTo(L * 0.6, -W, L, 0);
      ctx.quadraticCurveTo(L * 0.6, W, 0, W * 0.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = rgba('#d6fbff', 0.6 * fade);
      ctx.beginPath();
      ctx.moveTo(0, -W * 0.24); ctx.quadraticCurveTo(L * 0.5, -W * 0.5, L * 0.8, 0);
      ctx.quadraticCurveTo(L * 0.5, W * 0.5, 0, W * 0.24); ctx.closePath(); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba('#ffffff', 0.75 * fade);
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(3, i * W * 0.18);
        ctx.quadraticCurveTo(L * 0.45, i * W * 0.42, L * (0.62 + 0.14 * (1 - Math.abs(i))), i * W * 0.05);
        ctx.stroke();
      }
      ctx.restore();
    } else if (ef.draw === 'star') {
      // Kilau bintang 4 arah di ujung tongkat saat sihir lepas.
      const k = 1 - q;
      ctx.save();
      ctx.translate(ef.x, ef.y);
      ctx.rotate(ef.ang);
      ctx.globalCompositeOperation = 'lighter';
      const L = (14 + (ef.tier || 1) * 5) * (0.5 + Math.sqrt(q) * 0.9);
      const Wd = (2 + (ef.tier || 1) * 0.6) * k + 0.5;
      ctx.fillStyle = rgba(ef.color || '#ffd166', 0.9 * k);
      ctx.beginPath();
      ctx.moveTo(L, 0); ctx.quadraticCurveTo(0, Wd * 1.7, -L * 0.45, 0); ctx.quadraticCurveTo(0, -Wd * 1.7, L, 0); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, Wd * 2.8); ctx.quadraticCurveTo(Wd * 0.75, 0, 0, -Wd * 2.8); ctx.quadraticCurveTo(-Wd * 0.75, 0, 0, Wd * 2.8); ctx.fill();
      ctx.fillStyle = rgba('#ffffff', 0.5 * k);
      ctx.beginPath();
      ctx.moveTo(L * 0.55, 0); ctx.quadraticCurveTo(0, Wd * 0.7, -L * 0.15, 0); ctx.quadraticCurveTo(0, -Wd * 0.7, L * 0.55, 0); ctx.fill();
      ctx.fillStyle = rgba(ef.color || '#ffd166', 0.45 * k);
      ctx.beginPath(); ctx.arc(0, 0, (4 + (ef.tier || 1) * 1.6) * (0.6 + q * 0.9), 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#ffffff', 0.85 * k);
      ctx.beginPath(); ctx.arc(0, 0, (1.6 + (ef.tier || 1) * 0.6) * (0.5 + q * 0.5), 0, TAU); ctx.fill();
      ctx.restore();
    } else if (ef.draw === 'burstlines') {
      // Garis kecepatan radial khas anime saat sihir dilepas.
      ctx.save();
      ctx.translate(ef.x, ef.y);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const tier = ef.tier || 1;
      const N = 8 + tier * 3;
      const r0 = 28 + q * (30 + tier * 6);
      const len = (22 + tier * 7) * (1 - q * 0.55);
      ctx.strokeStyle = ef.color || '#ffffff';
      for (let i = 0; i < N; i++) {
        const h = Math.abs(Math.sin((i + 1) * 12.9898) * 43758.5453) % 1;
        const h2 = Math.abs(Math.sin((i + 1) * 78.233) * 12543.123) % 1;
        const a = i === 0 ? ef.ang : ef.ang + (h * 2 - 1) * 1.15;
        const ra = r0 + h2 * 14;
        const ln = len * (0.55 + h2 * 0.75);
        ctx.globalAlpha = fade * (0.35 + h * 0.5);
        ctx.lineWidth = 1.2 + h * 1.8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * ra, Math.sin(a) * ra);
        ctx.lineTo(Math.cos(a) * (ra + ln), Math.sin(a) * (ra + ln));
        ctx.stroke();
      }
      ctx.restore();
    } else if (ef.draw === 'slash') {
      // Smear/arc trail tebasan pedang. Dual: core di dalam, edge di tepi luar + ujung.
      ctx.save();
      ctx.translate(ef.x, ef.y);
      ctx.rotate(ef.ang);
      ctx.globalCompositeOperation = 'lighter';
      const sweep = 0.55 + q * 0.85;
      const half = ef.half || (ef.step === 2 ? 1.5 : 1.05);
      const rr = (ef.r || 66) * (0.55 + q * 0.45);
      const col = ef.col || '#d8e4f0';
      const col2 = ef.col2 || col;
      const dual = !!ef.dual && col2 !== col;
      for (let i = 0; i < 3; i++) {
        const use = dual ? (i === 2 ? col2 : (i === 0 ? '#ffffff' : col)) : (i === 0 ? '#ffffff' : col);
        ctx.strokeStyle = rgba(use, fade * (0.75 - i * 0.18));
        ctx.lineWidth = (ef.step === 2 ? 5.4 : 3.8) - i;
        ctx.beginPath();
        ctx.arc(0, 0, rr + i * 4, -half * sweep, half * sweep);
        ctx.stroke();
      }
      if (dual) {
        // tepi luar warna edge
        ctx.strokeStyle = rgba(col2, fade * 0.45);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, rr + 10, -half * sweep, half * sweep);
        ctx.stroke();
      }
      // kilau di ujung tebasan (warna edge)
      const ex = Math.cos(half * sweep) * rr, ey = Math.sin(half * sweep) * rr;
      ctx.fillStyle = rgba('#ffffff', fade * 0.95);
      ctx.fillRect(Math.round(ex) - 1, Math.round(ey) - 1, 3, 3);
      ctx.fillStyle = rgba(col2, fade * 0.6);
      ctx.fillRect(Math.round(ex) - 3, Math.round(ey) + 2, 2, 2);
      ctx.restore();
    } else if (ef.draw === 'orbit') {
      // Serpihan es berputar di sekitar musuh (Frost Gale).
      const target = ef.followId != null ? G.enemies.find(e => e.id === ef.followId && !e.dead) : null;
      const ox = target ? target.x : ef.x;
      const oy = target ? target.y : ef.y;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const a = G.time * 6 + i * TAU / 4;
        const px = ox + Math.cos(a) * (ef.r || 18);
        const py = oy + Math.sin(a) * (ef.r || 18) * 0.55;
        ctx.fillStyle = rgba(i % 2 ? '#d6fbff' : (ef.col || '#a5d8ff'), fade * 0.9);
        ctx.fillRect(Math.round(px) - 2, Math.round(py) - 2, 4, 4);
        ctx.strokeStyle = rgba(ef.col || '#a5d8ff', fade * 0.35);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(Math.round(px), Math.round(py)); ctx.lineTo(Math.round(px - Math.cos(a) * 6), Math.round(py - Math.sin(a) * 3)); ctx.stroke();
      }
      ctx.restore();
    } else if (ef.draw === 'telegraph') {
      // Telegraph (fase 1/3): peringatan area ground-target. Visual-only.
      const r = ef.r || 60;
      const p2 = 1 - q; // 0 -> 1 (progress menuju impact)
      const col = ef.color || '#ffd166';
      const kind = ef.kind || 'generic';
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      // bayangan jatuh / area bahaya
      ctx.fillStyle = rgba(kind === 'meteor' ? '#2a1208' : '#0f0a14', (kind === 'meteor' ? 0.28 : 0.22) * fade);
      ctx.beginPath(); ctx.ellipse(ef.x, ef.y, r * (0.3 + p2 * 0.7), r * (0.18 + p2 * 0.38), 0, 0, TAU); ctx.fill();
      // fill progres (area makin "terkunci")
      ctx.fillStyle = rgba(col, (0.06 + p2 * 0.1) * fade);
      ctx.beginPath(); ctx.ellipse(ef.x, ef.y, r * (0.2 + p2 * 0.78), r * (0.12 + p2 * 0.42), 0, 0, TAU); ctx.fill();
      // cincin luar target
      ctx.strokeStyle = rgba(col, 0.82 * fade);
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.arc(ef.x, ef.y, r * (0.55 + p2 * 0.45), 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      // cincin dalam progres (mengecil ke pusat = lock-on)
      ctx.strokeStyle = rgba('#fff6d6', (0.25 + p2 * 0.55) * fade);
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(ef.x, ef.y, r * (1.05 - p2 * 0.55), -Math.PI / 2, -Math.PI / 2 + TAU * p2); ctx.stroke();
      // crosshair
      ctx.strokeStyle = rgba('#fffdf0', 0.65 * fade);
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2;
        ctx.beginPath(); ctx.moveTo(ef.x + Math.cos(a) * r * 0.2, ef.y + Math.sin(a) * r * 0.2);
        ctx.lineTo(ef.x + Math.cos(a) * r * 0.9, ef.y + Math.sin(a) * r * 0.9); ctx.stroke();
      }
      // meteor: streak jatuh + bayangan inti memadat
      if (kind === 'meteor') {
        const tail = r * (1.8 - p2 * 0.9);
        const sx = ef.x - tail * 0.45;
        const sy = ef.y - tail;
        ctx.strokeStyle = rgba('#ffd08a', (0.25 + p2 * 0.45) * fade);
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ef.x - r * 0.08, ef.y - r * 0.12); ctx.stroke();
        ctx.strokeStyle = rgba('#fff3c4', (0.2 + p2 * 0.55) * fade);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(sx + 4, sy + 6); ctx.lineTo(ef.x, ef.y); ctx.stroke();
        ctx.fillStyle = rgba('#ffcc66', (0.18 + p2 * 0.5) * fade);
        ctx.beginPath(); ctx.ellipse(ef.x, ef.y, r * 0.22, r * 0.12, 0, 0, TAU); ctx.fill();
      }
      // geyser: riak peringatan air panas
      if (kind === 'geyser') {
        ctx.strokeStyle = rgba('#9be7ff', (0.25 + (1 - p2) * 0.25) * fade);
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 2; i++) {
          const rr = r * (0.25 + i * 0.22 + p2 * 0.18);
          ctx.beginPath(); ctx.ellipse(ef.x, ef.y, rr, rr * 0.55, 0, 0, TAU); ctx.stroke();
        }
      }
      // retakan awal (tanah/lava/meteor)
      if (ef.crack) {
        ctx.strokeStyle = rgba('#2a1a10', 0.55 * fade);
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 5; i++) {
          const a = i * TAU / 5 + 0.2;
          const jag = r * (0.28 + (i % 2) * 0.12) * (0.5 + p2 * 0.5);
          ctx.beginPath(); ctx.moveTo(ef.x, ef.y);
          ctx.lineTo(ef.x + Math.cos(a) * jag, ef.y + Math.sin(a) * jag * 0.6); ctx.stroke();
        }
      }
      ctx.restore();
    } else if (ef.draw === 'geyserColumn') {
      // Signature geyser: kolom air panas vertikal (visual-only).
      const p2 = 1 - q;
      const w = 10 + p2 * 10;
      const h = 40 + p2 * 34;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = rgba('#bff3ff', 0.28 * fade);
      ctx.beginPath(); ctx.ellipse(ef.x, ef.y, w * 1.2, w * 0.45, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#9be7ff', 0.35 * fade);
      ctx.fillRect(Math.round(ef.x - w / 2), Math.round(ef.y - h), Math.round(w), Math.round(h));
      ctx.fillStyle = rgba('#eafcff', 0.45 * fade);
      ctx.fillRect(Math.round(ef.x - w * 0.22), Math.round(ef.y - h - 6), Math.max(2, Math.round(w * 0.44)), Math.round(h * 0.7));
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = rgba('#d8fbff', 0.45 * fade);
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(ef.x, ef.y - h * 0.2, w * 0.9, w * 0.35, 0, 0, TAU); ctx.stroke();
      ctx.restore();
    } else if (ef.draw === 'lightningHit') {
      // Hit/petir (visual-only): sprite opsional, fallback kilatan petir prosedural.
      const img = _vfx.lightningHit;
      const drawn = img ? drawSheetFrame(img, LIGHTNING_HIT_FRAMES, Math.floor(q * (LIGHTNING_HIT_FRAMES.last + 1)), ef.x, ef.y, ef.scale || 0.9, false) : false;
      if (!drawn) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const r = (ef.r || 18) * (0.5 + q * 0.8);
        ctx.strokeStyle = rgba('#d7f3ff', 0.9 * fade);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ef.x - r * 0.2, ef.y - r);
        ctx.lineTo(ef.x + r * 0.1, ef.y - r * 0.2);
        ctx.lineTo(ef.x - r * 0.15, ef.y + r * 0.1);
        ctx.lineTo(ef.x + r * 0.25, ef.y + r);
        ctx.stroke();
        ctx.strokeStyle = rgba('#8fd3ff', 0.8 * fade);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(ef.x + r * 0.35, ef.y - r * 0.7);
        ctx.lineTo(ef.x - r * 0.05, ef.y - r * 0.1);
        ctx.lineTo(ef.x + r * 0.1, ef.y + r * 0.15);
        ctx.lineTo(ef.x - r * 0.2, ef.y + r * 0.8);
        ctx.stroke();
        ctx.fillStyle = rgba('#ffffff', 0.35 * fade);
        ctx.beginPath(); ctx.arc(ef.x, ef.y, r * 0.25, 0, TAU); ctx.fill();
        ctx.restore();
      }
    } else if (ef.draw === 'hitSparkFx') {
      // Hit spark generik (visual-only): sprite opsional, fallback prosedural.
      const img = _vfx.hitSpark;
      const drawn = img ? drawSheetFrame(img, HIT_SPARK_FRAMES, Math.floor(q * (HIT_SPARK_FRAMES.last + 1)), ef.x, ef.y, ef.scale || 0.8, false) : false;
      if (!drawn) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const r = (ef.r || 14) * (0.4 + q * 0.9);
        ctx.strokeStyle = rgba(ef.color || '#fff6cf', 0.85 * fade);
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2 + (ef.ang || 0);
          ctx.beginPath(); ctx.moveTo(ef.x + Math.cos(a) * r * 0.2, ef.y + Math.sin(a) * r * 0.2); ctx.lineTo(ef.x + Math.cos(a) * r, ef.y + Math.sin(a) * r); ctx.stroke();
        }
        ctx.fillStyle = rgba('#ffffff', 0.35 * fade);
        ctx.beginPath(); ctx.arc(ef.x, ef.y, r * 0.2, 0, TAU); ctx.fill();
        ctx.restore();
      }
    } else if (ef.draw === 'ripple') {
      // Riak air melingkar di kaki pemain.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const r = (ef.r || 26) * (0.2 + q * 0.85);
      ctx.strokeStyle = rgba(ef.color || '#4dabf7', fade * 0.75);
      ctx.lineWidth = 2 - q;
      ctx.beginPath(); ctx.ellipse(ef.x, ef.y, r, r * 0.42, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = rgba('#d6fbff', fade * 0.5);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(ef.x, ef.y, r * 0.62, r * 0.26, 0, 0, TAU); ctx.stroke();
      ctx.restore();
    } else if (ef.draw === 'bossShock') {
      // Cincin kejut boss mengembang: pita tebal berwarna + tepi putih + pecahan.
      const col = ef.col || '#f2d58a';
      const R = ef.r;
      ctx.save();
      ctx.globalAlpha = clamp(fade * 1.6, 0, 1);
      ctx.strokeStyle = rgba('#140a08', 0.45 * fade);
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.ellipse(ef.x, ef.y, R, R * 0.72, 0, 0, TAU); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(col, 0.85 * fade + 0.15);
      ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.ellipse(ef.x, ef.y, R, R * 0.72, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = rgba('#fff6d8', 0.7 * fade);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(ef.x, ef.y, R * 0.93, R * 0.67, 0, 0, TAU); ctx.stroke();
      for (let i = 0; i < 16; i++) {
        const ang = i * TAU / 16 + G.time * 1.4;
        const px2 = ef.x + Math.cos(ang) * R, py2 = ef.y + Math.sin(ang) * R * 0.72;
        ctx.fillStyle = rgba(i % 2 ? col : '#fff6d8', 0.75 * fade);
        ctx.fillRect(Math.round(px2) - 2, Math.round(py2) - 1, 4, 2);
      }
      const grd = ctx.createRadialGradient(ef.x, ef.y, R * 0.55, ef.x, ef.y, R);
      grd.addColorStop(0, rgba(col, 0));
      grd.addColorStop(0.82, rgba(col, 0.18 * fade));
      grd.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.ellipse(ef.x, ef.y, R, R * 0.72, 0, 0, TAU); ctx.fill();
      ctx.restore();
    } else if (ef.draw === 'healWave') {
      // Gelombang penyembuh Leech Shaman: cincin hijau + tanda "+" naik.
      const col = ef.col || '#7ef0d0';
      const R = (ef.r || 132) * (0.25 + q * 0.75);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(col, 0.7 * fade);
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(ef.x, ef.y, R, R * 0.68, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = rgba('#e8fff4', 0.45 * fade);
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(ef.x, ef.y, R * 0.78, R * 0.52, 0, 0, TAU); ctx.stroke();
      for (let i = 0; i < 10; i++) {
        const ang = i * TAU / 10 + q * 1.5;
        const rr = R * (0.3 + ((i * 7) % 5) / 8);
        const px2 = ef.x + Math.cos(ang) * rr, py2 = ef.y + Math.sin(ang) * rr * 0.6 - q * 18;
        ctx.fillStyle = rgba(i % 2 ? '#e8fff4' : col, 0.8 * fade);
        ctx.fillRect(Math.round(px2) - 2, Math.round(py2), 4, 2);
        ctx.fillRect(Math.round(px2), Math.round(py2) - 2, 2, 6);
      }
      ctx.restore();
    } else if (ef.draw === 'hybrid') {
      // Kombo 2-3 elemen: 3-layer readability + tekstur tiap elemen pembentuk.
      const els = ef.els || [];
      const grow = 1 - Math.pow(1 - q, 3);
      const c0 = (ELEMENTS[els[0]] || {}).light || '#fffdf0';
      const c1 = (ELEMENTS[els[1]] || ELEMENTS[els[0]] || {}).light || '#fffdf0';
      const R = 20 + grow * 34;
      ctx.save();
      ctx.translate(Math.floor(ef.x), Math.floor(ef.y));
      // Layer 1: DARK OUTLINE agar kontras di lantai gelap.
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = rgba('#0f0a14', 0.5 * fade);
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.ellipse(0, 0, R, R * 0.62, 0, 0, TAU); ctx.stroke();
      // Layer 2: SATURATED BODY - tekstur khas tiap elemen.
      els.forEach((el, idx) => {
        const rot = (ef.seed || 0) + idx * 2.4 + q * 1.2;
        if (el === 'Q') {
          for (let i = 0; i < 6; i++) {
            const a = rot + i * TAU / 6;
            const rr = R * 0.72;
            const fx0 = Math.cos(a) * rr, fy0 = Math.sin(a) * rr * 0.62;
            const hh = (9 + Math.sin(G.time * 17 + i) * 4) * fade + 3;
            ctx.fillStyle = rgba(i % 2 ? '#ff6b35' : '#ffb347', 0.8 * fade);
            ctx.beginPath(); ctx.moveTo(fx0 - 4, fy0); ctx.quadraticCurveTo(fx0, fy0 - hh, fx0 + 4, fy0); ctx.closePath(); ctx.fill();
            ctx.fillStyle = rgba('#ffe08a', 0.85 * fade);
            ctx.fillRect(Math.floor(fx0) - 1, Math.floor(fy0 - hh * 0.55), 2, 3);
          }
        } else if (el === 'W') {
          ctx.strokeStyle = rgba('#4dabf7', 0.8 * fade);
          ctx.lineWidth = 2;
          for (let i = 0; i < 3; i++) {
            const a = rot + i * TAU / 3;
            ctx.beginPath(); ctx.arc(0, 0, R * (0.55 + i * 0.16), a, a + 1.1); ctx.stroke();
          }
          for (let i = 0; i < 5; i++) {
            const a = rot - i * 1.2;
            const rr = R * (0.4 + i * 0.13);
            ctx.fillStyle = rgba(i % 2 ? '#a5d8ff' : '#d6fbff', 0.85 * fade);
            ctx.fillRect(Math.floor(Math.cos(a) * rr), Math.floor(Math.sin(a) * rr * 0.6) - Math.floor(q * 10), 2, 3);
          }
        } else if (el === 'E') {
          for (let i = 0; i < 4; i++) {
            const a = rot + i * TAU / 4 + 0.4;
            const rr = R * 0.6;
            const bx = Math.cos(a) * rr, by = Math.sin(a) * rr * 0.6;
            ctx.fillStyle = rgba(i % 2 ? '#d9a441' : '#8b5e34', 0.9 * fade);
            ctx.beginPath(); ctx.moveTo(bx - 4, by + 3); ctx.lineTo(bx, by - 6 - grow * 4); ctx.lineTo(bx + 4, by + 3); ctx.closePath(); ctx.fill();
          }
          ctx.strokeStyle = rgba('#2a160a', 0.55 * fade);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          for (let i = 0; i <= 10; i++) {
            const a = rot * 0.2 + i * 0.55;
            const rr = R * (0.2 + i * 0.07);
            const px2 = Math.cos(a) * rr + Math.sin(i * 2.3) * 3, py2 = Math.sin(a) * rr * 0.6 + Math.cos(i * 1.7) * 2;
            if (i) ctx.lineTo(px2, py2); else ctx.moveTo(px2, py2);
          }
          ctx.stroke();
        } else {
          ctx.lineWidth = 2;
          for (let i = 0; i < 3; i++) {
            ctx.strokeStyle = rgba(i % 2 ? '#7ee34a' : '#d6ff9e', 0.8 * fade);
            ctx.beginPath();
            for (let j = 0; j <= 12; j++) {
              const ph = j / 12;
              const a = rot - i * 2 + ph * 3.4;
              const rr = R * (0.25 + ph * 0.6);
              const px2 = Math.cos(a) * rr, py2 = Math.sin(a) * rr * 0.6;
              if (j) ctx.lineTo(px2, py2); else ctx.moveTo(px2, py2);
            }
            ctx.stroke();
          }
        }
      });
      // Layer 3: HOT CORE (putih terang, additive).
      ctx.globalCompositeOperation = 'lighter';
      const cr = 12 + q * 10;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, cr);
      g.addColorStop(0, rgba('#fffdf0', 0.9 * fade));
      g.addColorStop(0.45, rgba(c0, 0.45 * fade));
      g.addColorStop(1, rgba(c1, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, cr, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba('#fffdf0', 0.85 * fade);
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(0, 0, 4 + q * 12, 0, TAU); ctx.stroke();
      if ((ef.tier || 2) >= 3) {
        // Overcharge: rune berputar + titik bintang.
        ctx.strokeStyle = rgba(c0, 0.6 * fade);
        ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
          const a = -G.time * 3 + i * TAU / 6;
          ctx.beginPath(); ctx.arc(0, 0, R * 1.15, a, a + 0.5); ctx.stroke();
        }
        ctx.fillStyle = rgba('#fffdf0', 0.8 * fade);
        for (let i = 0; i < 8; i++) {
          const a = G.time * 2.2 + i * TAU / 8;
          ctx.fillRect(Math.floor(Math.cos(a) * R * 1.05), Math.floor(Math.sin(a) * R * 1.05 * 0.62), 2, 2);
        }
      }
      ctx.restore();
    } else if (ef.draw === 'reaction') {
      // Reaksi lantai: uap / pembakaran / pembekuan dengan tekstur berlapis.
      const grow = 1 - Math.pow(1 - q, 3);
      const seed = ef.seed || 0;
      ctx.save();
      ctx.translate(Math.floor(ef.x), Math.floor(ef.y));
      if (ef.kind === 'steam') {
        // Awan uap berlapis: shadow biru-abu, badan putih-abu, kilau putih.
        const domeR = 26 + grow * 34;
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = rgba('#5a6a7a', 0.20 * fade);
        ctx.beginPath(); ctx.ellipse(0, 6, domeR * 0.8, domeR * 0.28, 0, 0, TAU); ctx.fill();
        for (let i = 0; i < 12; i++) {
          const ph = (q * 1.5 + i * 0.13) % 1;
          const ang = seed + i * 2.1;
          const rr = 6 + (i % 5) * 5;
          const px2 = Math.cos(ang) * rr + Math.sin(G.time * 2 + i) * 2;
          const py2 = -ph * 46 + Math.sin(ang) * 3;
          const sz = 4 + ph * 10;
          ctx.fillStyle = rgba(i % 3 === 0 ? '#9fb0c4' : (i % 3 === 1 ? '#e6edf5' : '#ffffff'), (1 - ph) * 0.5 * fade);
          ctx.fillRect(Math.floor(px2 - sz / 2), Math.floor(py2 - sz / 2), Math.floor(sz), Math.floor(sz));
          if (ph < 0.4) { ctx.fillStyle = rgba('#fffdf0', (0.4 - ph) * 0.6 * fade); ctx.fillRect(Math.floor(px2), Math.floor(py2), 2, 2); }
        }
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(0, 2, 0, 0, 2, 18);
        g.addColorStop(0, rgba('#fffdf0', 0.5 * fade));
        g.addColorStop(1, rgba('#a5d8ff', 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 2, 18, 0, TAU); ctx.fill();
      } else if (ef.kind === 'combust') {
        // Kilatan inti putih-kuning singkat.
        if (q < 0.4) {
          const k = 1 - q / 0.4;
          ctx.globalCompositeOperation = 'lighter';
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 46 * (0.4 + q));
          g.addColorStop(0, rgba('#fffdf0', 0.9 * k));
          g.addColorStop(0.4, rgba('#ffd166', 0.6 * k));
          g.addColorStop(1, rgba('#ff6b35', 0));
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 46 * (0.4 + q), 0, TAU); ctx.fill();
        }
        // Lidah api menyebar ke segala arah.
        for (let i = 0; i < 10; i++) {
          const a = seed + i * TAU / 10;
          const rr = 10 + grow * 34;
          const fx0 = Math.cos(a) * rr, fy0 = Math.sin(a) * rr * 0.6;
          const hh = (10 + Math.sin(G.time * 20 + i) * 5) * fade;
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = rgba(i % 2 ? '#ff6b35' : '#ffb347', 0.8 * fade);
          ctx.beginPath(); ctx.moveTo(fx0 - 4, fy0); ctx.quadraticCurveTo(fx0, fy0 - hh, fx0 + 4, fy0); ctx.closePath(); ctx.fill();
          ctx.fillStyle = rgba('#ffe08a', 0.8 * fade);
          ctx.fillRect(Math.floor(fx0) - 1, Math.floor(fy0 - hh * 0.5), 2, 2);
        }
        // Cincin shockwave oranye-merah.
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = rgba('#ff7a2a', 0.7 * fade);
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.ellipse(0, 0, 26 + grow * 58, (26 + grow * 58) * 0.6, 0, 0, TAU); ctx.stroke();
        ctx.strokeStyle = rgba('#ffd166', 0.6 * fade);
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(0, 0, 14 + grow * 38, (14 + grow * 38) * 0.6, 0, 0, TAU); ctx.stroke();
      } else {
        // FREEZE: gelombang kristal runcing menyebar.
        ctx.globalCompositeOperation = 'source-over';
        for (let i = 0; i < 12; i++) {
          const a = seed + i * TAU / 12 + q * 0.4;
          const rr = 12 + grow * 62;
          const len = (10 + (i % 3) * 8) * (0.4 + grow * 0.8);
          const bx = Math.cos(a) * rr, by = Math.sin(a) * rr * 0.6;
          ctx.strokeStyle = rgba('#0f1a2a', 0.55 * fade);
          ctx.lineWidth = 3.2;
          ctx.beginPath(); ctx.moveTo(bx - Math.cos(a) * len * 0.4, by - Math.sin(a) * len * 0.4); ctx.lineTo(bx + Math.cos(a) * len, by + Math.sin(a) * len * 0.6); ctx.stroke();
          ctx.strokeStyle = rgba(i % 2 ? '#d6fbff' : '#7fd4ff', 0.85 * fade);
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(bx - Math.cos(a) * len * 0.3, by - Math.sin(a) * len * 0.3); ctx.lineTo(bx + Math.cos(a) * len, by + Math.sin(a) * len * 0.6); ctx.stroke();
          ctx.fillStyle = rgba('#ffffff', 0.7 * fade);
          ctx.fillRect(Math.floor(bx + Math.cos(a) * len), Math.floor(by + Math.sin(a) * len * 0.6), 2, 2);
        }
        // Inti kristal terang.
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 26);
        g.addColorStop(0, rgba('#ffffff', 0.85 * fade));
        g.addColorStop(0.5, rgba('#a5d8ff', 0.5 * fade));
        g.addColorStop(1, rgba('#38bdf8', 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 26, 0, TAU); ctx.fill();
      }
      ctx.restore();
    } else if (ef.draw === 'explosion') {
      // Sprite sheet ledakan api (16 slot, mainkan index 1-13).
      const img = _vfx.explosion;
      if (img && img.complete && img.naturalWidth) {
        const qq = clamp(1 - ef.life / ef.maxLife, 0, 1);
        const frameW = img.width / EXPLOSION_FRAMES.cols;
        const frameH = img.height / EXPLOSION_FRAMES.rows;
        const idx = Math.min(EXPLOSION_FRAMES.last, EXPLOSION_FRAMES.first + Math.floor(qq * (EXPLOSION_FRAMES.last - EXPLOSION_FRAMES.first + 1)));
        const col = idx % EXPLOSION_FRAMES.cols;
        const row = Math.floor(idx / EXPLOSION_FRAMES.cols);
        const k = ef.scale || 1.2;
        const drawW = frameW * k, drawH = frameH * k;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img,
          Math.floor(col * frameW), Math.floor(row * frameH), Math.floor(frameW), Math.floor(frameH),
          Math.floor(ef.x - drawW / 2), Math.floor(ef.y - (ef.z || 0) - drawH / 2), Math.floor(drawW), Math.floor(drawH));
      }
      // Bila gambar belum siap/gagal: ledakan prosedural lama yang sudah dipasang tetap tampil.
    } else if (ef.draw === 'explosion2') {
      // Ledakan kubah besar di lantai: 18 frame horizontal, mainkan index 6-16,
      // bagian bawah sprite tepat menempel di koordinat lantai.
      const img = _vfx.explosion2;
      if (img && img.complete && img.naturalWidth) {
        const qq = clamp(1 - ef.life / ef.maxLife, 0, 1);
        const frameW = img.width / EXPLOSION2_FRAMES.cols;
        const frameH = img.height / EXPLOSION2_FRAMES.rows;
        const span = EXPLOSION2_FRAMES.last - EXPLOSION2_FRAMES.first + 1;
        const idx = Math.min(EXPLOSION2_FRAMES.last, EXPLOSION2_FRAMES.first + Math.floor(qq * span));
        const k = ef.scale || 2;
        const drawW = frameW * k, drawH = frameH * k;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img,
          Math.floor(idx * frameW), 0, Math.floor(frameW), Math.floor(frameH),
          Math.floor(ef.x - drawW / 2), Math.floor(ef.y - drawH), Math.floor(drawW), Math.floor(drawH));
      }
    } else if (ef.draw === 'waterSplash') {
      // Cipratan air 5x4, frame 0-16, bagian bawah menempel di lantai.
      const qq = clamp(1 - ef.life / ef.maxLife, 0, 1);
      drawSheetFrame(_vfx.waterSplash, WATERSPLASH_FRAMES, Math.floor(qq * 17), ef.x, ef.y, ef.scale || 1, true);
    } else if (ef.draw === 'waterSpike') {
      // Duri air/es menyembul dari lantai (5x4, frame 0-16).
      const qq = clamp(1 - ef.life / ef.maxLife, 0, 1);
      drawSheetFrame(_vfx.waterSpike, WATERSPIKE_FRAMES, Math.floor(qq * 17), ef.x, ef.y, ef.scale || 1, true);
    } else if (ef.draw === 'waterStartUp') {
      // Riak air di lantai sebelum skill muncul (strip vertikal 1x11), terpusat.
      const qq = clamp(1 - ef.life / ef.maxLife, 0, 1);
      const img = ef.variant === 2 ? _vfx.waterStartUp2 : _vfx.waterStartUp1;
      drawSheetFrame(img, WATERSTARTUP_FRAMES, Math.floor(qq * 11), ef.x, ef.y, ef.scale || 0.8, false);
    } else if (ef.draw === 'airBurst') {
      // Hembusan angin lurus: sprite dirotasi mengikuti arah tembakan.
      const qq = clamp(1 - ef.life / ef.maxLife, 0, 1);
      ctx.save();
      ctx.translate(Math.floor(ef.x), Math.floor(ef.y));
      ctx.rotate(ef.ang || 0);
      drawSheetFrame(_vfx.airBurst, AIRBURST_FRAMES, Math.floor(qq * (AIRBURST_FRAMES.last + 1)), 0, 0, ef.scale || 1, false);
      ctx.restore();
    } else if (ef.draw === 'airExplosion' || ef.draw === 'airStartup' || ef.draw === 'airPreparing' || ef.draw === 'airPullIn') {
      const qq = clamp(1 - ef.life / ef.maxLife, 0, 1);
      const F = ef.draw === 'airExplosion' ? AIREXPLOSION_FRAMES
        : ef.draw === 'airStartup' ? AIRSTARTUP_FRAMES
        : ef.draw === 'airPreparing' ? AIRPREPARING_FRAMES : AIRPULLIN_FRAMES;
      const img = ef.draw === 'airExplosion' ? _vfx.airExplosion
        : ef.draw === 'airStartup' ? _vfx.airStartup
        : ef.draw === 'airPreparing' ? _vfx.airPreparing : _vfx.airPullIn;
      drawSheetFrame(img, F, Math.floor(qq * (F.last + 1)), ef.x, ef.y, ef.scale || 1.6, false);
    } else if (ef.draw === 'earthWall' || ef.draw === 'earthBump') {
      // Dinding/pilar tanah atau impact batu: bagian bawah menempel di lantai.
      const F = ef.draw === 'earthWall' ? EARTHWALL_FRAMES : EARTHBUMP_FRAMES;
      const img = ef.draw === 'earthWall' ? _vfx.earthWall : _vfx.earthBump;
      const qq = clamp(1 - ef.life / ef.maxLife, 0, 1);
      const span = F.last - F.first + 1;
      const idx = Math.min(F.last, F.first + Math.floor(qq * span));
      drawSheetFrame(img, F, idx, ef.x, ef.y, ef.scale || 1.4, true);
    } else if (ef.draw === 'steamPuff') {
      // Gumpalan uap mikro dari SteamPuff.png (0-7).
      const frame = ef.frame !== undefined ? ef.frame : Math.min(STEAMPUFF_FRAMES.last, Math.floor(q * (STEAMPUFF_FRAMES.last + 1)));
      ctx.save();
      ctx.translate(Math.floor(ef.x), Math.floor(ef.y));
      if (ef.flip) ctx.scale(-1, 1);
      drawSheetFrame(_vfx.steamPuff, STEAMPUFF_FRAMES, frame, 0, 0, ef.k || 0.5, false);
      ctx.restore();
    } else if (ef.draw === 'steamBurst') {
      // Kilatan uap putih singkat saat awan mulai terbentuk.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const k = 1 - q;
      const rad = (ef.r || 40) * (0.4 + q);
      const g = ctx.createRadialGradient(ef.x, ef.y, 0, ef.x, ef.y, rad);
      g.addColorStop(0, rgba('#ffffff', 0.35 * k));
      g.addColorStop(0.5, rgba('#e6f4ff', 0.18 * k));
      g.addColorStop(1, rgba('#c7d2df', 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(ef.x, ef.y, rad, 0, TAU); ctx.fill();
      ctx.restore();
    } else if (ef.draw === 'fireballBoom') {
      // Impact QQ: frame 19-35 (flash -> ledakan inti -> asap pecah).
      // Skala adaptif: target tampil ~120px agar tetap punchy tanpa menutupi layar.
      const img = _vfx.fireballQQ;
      if (img && img.complete && img.naturalWidth) {
        const idx = Math.min(35, 19 + Math.floor(q * 17));
        const k = clamp(100 / (img.width / FIREBALLQQ_FRAMES.cols), 0.05, 1.2);
        drawSheetFrame(img, FIREBALLQQ_FRAMES, idx, ef.x, ef.y, k, false);
      }
    } else if (ef.draw === 'blast') {
      // Ledakan: 3-layer readability (outline gelap, body warna, hot core putih).
      const R = ef.r || 80;
      const over = !!ef.over;
      ctx.save();
      // Noda hangat di tanah (kontras dasar).
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = rgba('#1a0f0a', (0.28 * fade));
      ctx.beginPath(); ctx.ellipse(ef.x, ef.y, R * (0.5 + q * 0.2), R * (0.22 + q * 0.08), 0, 0, TAU); ctx.fill();

      // Outline gelap melingkar agar ledakan "pop out" dari lantai.
      ctx.strokeStyle = rgba('#0f0a14', 0.55 * fade);
      ctx.lineWidth = over ? 4 : 3;
      ctx.beginPath(); ctx.arc(ef.x, ef.y, R * (0.25 + q * 0.85), 0, TAU); ctx.stroke();

      // Flash impact awal (hot core).
      if (q < 0.35) {
        const k = 1 - q / 0.35;
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(ef.x, ef.y, 0, ef.x, ef.y, R * (0.35 + q));
        g.addColorStop(0, rgba('#fffdf0', 0.85 * k));
        g.addColorStop(0.35, rgba(ef.col || '#ffd166', 0.6 * k));
        g.addColorStop(1, rgba(ef.col || '#ff6b35', 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(ef.x, ef.y, R * (0.35 + q), 0, TAU); ctx.fill();
      }
      const img = _vfx.blast;
      if (img && img.complete && img.naturalWidth) {
        // Frame sprite Pixelbolt (96x96, 8 kolom x 3 baris, 19 frame).
        const frame = Math.min(BLAST_FRAMES.count - 1, Math.floor(q * BLAST_FRAMES.count));
        const col = frame % BLAST_FRAMES.cols;
        const row = Math.floor(frame / BLAST_FRAMES.cols);
        const sx = col * BLAST_FRAMES.fw;
        const sy = row * BLAST_FRAMES.fh;
        const size = R * (over ? 2.5 : 2.2);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.92 * fade + 0.08;
        ctx.drawImage(img, sx, sy, BLAST_FRAMES.fw, BLAST_FRAMES.fh, ef.x - size / 2, ef.y - size / 2 - R * 0.1, size, size);
        ctx.globalAlpha = 1;
      } else {
        // Fallback prosedural 3-layer.
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = rgba(ef.col || '#ffd166', fade * 0.95);
        ctx.lineWidth = (over ? 3.5 : 2.5) * fade + 1;
        ctx.beginPath(); ctx.arc(ef.x, ef.y, R * (0.25 + q * 0.85), 0, TAU); ctx.stroke();
        ctx.strokeStyle = rgba('#fffdf0', fade * 0.6);
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(ef.x, ef.y, R * (0.2 + q * 0.7), 0, TAU); ctx.stroke();
        const n = over ? 14 : 10;
        for (let i = 0; i < n; i++) {
          const ang = (i / n) * TAU + q * 0.5;
          const r0 = R * (0.15 + q * 0.35);
          const r1 = R * (0.35 + q * 0.78) * (i % 2 ? 1 : 0.8);
          // outline gelap spoke
          ctx.globalCompositeOperation = 'source-over';
          ctx.strokeStyle = rgba('#0f0a14', fade * 0.35);
          ctx.lineWidth = over ? 3 : 2.2;
          ctx.beginPath(); ctx.moveTo(ef.x + Math.cos(ang) * r0, ef.y + Math.sin(ang) * r0); ctx.lineTo(ef.x + Math.cos(ang) * r1, ef.y + Math.sin(ang) * r1); ctx.stroke();
          // body + hot core
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = rgba(i % 2 ? '#fff2c0' : (ef.col || '#ff8a3d'), fade * 0.8);
          ctx.lineWidth = over ? 2.2 : 1.5;
          ctx.beginPath(); ctx.moveTo(ef.x + Math.cos(ang) * r0, ef.y + Math.sin(ang) * r0); ctx.lineTo(ef.x + Math.cos(ang) * r1, ef.y + Math.sin(ang) * r1); ctx.stroke();
        }
      }
      // Hot core pusat (selalu)
      ctx.globalCompositeOperation = 'lighter';
      const coreR = R * (0.18 + (1 - q) * 0.18);
      const cg = ctx.createRadialGradient(ef.x, ef.y, 0, ef.x, ef.y, coreR);
      cg.addColorStop(0, rgba('#fffdf0', 0.75 * fade));
      cg.addColorStop(0.5, rgba(ef.col || '#ffd166', 0.35 * fade));
      cg.addColorStop(1, rgba(ef.col || '#ff6b35', 0));
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.arc(ef.x, ef.y, coreR, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }
}
// Objek arena interaktif: tong peledak, kristal elemen, pilar batu.
export function drawProps() {
  for (const o of G.props) {
    if (o.dead) continue;
    // Bayangan oval gelap di bawah semua objek.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(o.x, o.y + o.r * 0.6, o.r * 1.25, o.r * 0.42, 0, 0, TAU); ctx.fill();
    if (o.type === 'barrel') {
      const blink = o.fuse > 0 && Math.floor(G.time * 30) % 2 === 0;
      ctx.fillStyle = blink ? '#ff6b5a' : '#6a4a2a';
      ctx.fillRect(Math.round(o.x - 8), Math.round(o.y - 15), 16, 19);
      ctx.fillStyle = blink ? '#ffd166' : '#8b5e34';
      ctx.fillRect(Math.round(o.x - 8), Math.round(o.y - 15), 16, 4);
      ctx.fillRect(Math.round(o.x - 8), Math.round(o.y - 5), 16, 4);
      ctx.fillStyle = '#2a1a0e';
      ctx.fillRect(Math.round(o.x - 8), Math.round(o.y - 15), 2, 19);
      ctx.fillRect(Math.round(o.x + 6), Math.round(o.y - 15), 2, 19);
      ctx.fillStyle = 'rgba(255,200,140,0.28)';
      ctx.fillRect(Math.round(o.x - 4), Math.round(o.y - 11), 2, 9);
      if (o.fuse > 0) {
        const fl = 0.5 + Math.sin(G.time * 40) * 0.5;
        ctx.fillStyle = fl > 0.5 ? '#ffd166' : '#ff6b35';
        ctx.fillRect(Math.round(o.x - 2), Math.round(o.y - 20 - fl * 3), 3, 4);
        ctx.fillStyle = 'rgba(255,140,60,0.5)';
        ctx.fillRect(Math.round(o.x - 4), Math.round(o.y - 22), 7, 2);
      }
    } else if (o.type === 'crystal') {
      const E = ELEMENTS[o.el];
      const bob = Math.sin(o.bob) * 2;
      // Additive glow tipis agar mencolok di lantai.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grd = ctx.createRadialGradient(o.x, o.y - 8 + bob, 1, o.x, o.y - 8 + bob, 24);
      grd.addColorStop(0, rgba(E.color, 0.32 + Math.sin(G.time * 2.4 + o.bob) * 0.08));
      grd.addColorStop(1, rgba(E.color, 0));
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(o.x, o.y - 8 + bob, 24, 0, TAU); ctx.fill();
      ctx.restore();
      // Kristal berlian 2 faset.
      ctx.fillStyle = E.color;
      ctx.beginPath();
      ctx.moveTo(Math.round(o.x), Math.round(o.y - 18 + bob));
      ctx.lineTo(Math.round(o.x + 7), Math.round(o.y - 7 + bob));
      ctx.lineTo(Math.round(o.x), Math.round(o.y + 4 + bob));
      ctx.lineTo(Math.round(o.x - 7), Math.round(o.y - 7 + bob));
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = E.light;
      ctx.beginPath();
      ctx.moveTo(Math.round(o.x), Math.round(o.y - 18 + bob));
      ctx.lineTo(Math.round(o.x + 7), Math.round(o.y - 7 + bob));
      ctx.lineTo(Math.round(o.x), Math.round(o.y - 4 + bob));
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(Math.round(o.x - 1), Math.round(o.y - 14 + bob), 2, 2);
    } else if (o.type === 'pillar') {
      const h = 28;
      ctx.fillStyle = '#3c3c4a';
      ctx.fillRect(Math.round(o.x - 7), Math.round(o.y - h), 14, h);
      ctx.fillStyle = '#5e5e70';
      ctx.fillRect(Math.round(o.x - 7), Math.round(o.y - h), 5, h);
      ctx.fillStyle = '#26262f';
      ctx.fillRect(Math.round(o.x + 4), Math.round(o.y - h), 3, h);
      // Retak bertahap sesuai HP.
      const dmgK = 1 - clamp(o.hp / o.maxHp, 0, 1);
      ctx.strokeStyle = 'rgba(10,8,14,0.9)';
      ctx.lineWidth = 1;
      const nCr = Math.round(dmgK * 6);
      for (let i = 0; i < nCr; i++) {
        const yy = o.y - h + 4 + i * 4;
        ctx.beginPath();
        ctx.moveTo(o.x - 4 + (i % 3), yy);
        ctx.lineTo(o.x + 2 - (i % 2) * 3, yy + 3);
        ctx.lineTo(o.x - 1, yy + 5);
        ctx.stroke();
      }
    }
    // Bar HP kecil saat objek rusak.
    if (o.hp < o.maxHp) {
      const bw = o.r * 2;
      ctx.fillStyle = 'rgba(8,8,16,0.85)';
      ctx.fillRect(Math.round(o.x - bw / 2), Math.round(o.y - 34), bw, 3);
      ctx.fillStyle = o.type === 'crystal' ? ELEMENTS[o.el].color : o.type === 'barrel' ? '#ff8a3d' : '#c9b28a';
      ctx.fillRect(Math.round(o.x - bw / 2), Math.round(o.y - 34), Math.round(bw * clamp(o.hp / o.maxHp, 0, 1)), 3);
    }
  }
}
export function drawCoins() {
  for (const c of G.coins || []) {
    if (c.dead) continue;
    const bob = Math.sin(G.time * 8 + (c.t || 0) * 6) * 1.5;
    const x = Math.floor(c.x);
    const y = Math.floor(c.y - (c.z || 0) + bob);
    // Bayangan kecil di lantai.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(x, Math.floor(c.y + 3), 4, 1.6, 0, 0, TAU); ctx.fill();
    // Koin piksel berkilau.
    ctx.fillStyle = '#8a5a12';
    ctx.fillRect(x - 3, y - 4, 6, 7);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(x - 2, y - 4, 4, 6);
    ctx.fillStyle = '#fff2c0';
    ctx.fillRect(x - 1, y - 3, 2, 3);
    if (Math.sin(G.time * 6 + (c.t || 0) * 3) > 0.6) {
      ctx.fillStyle = 'rgba(255,253,240,0.9)';
      ctx.fillRect(x + 3, y - 6, 1, 3); ctx.fillRect(x + 2, y - 5, 3, 1);
    }
  }
}
export function drawGhosts() {
  for (const g of G.ghosts) {
    const k = clamp(g.life / g.maxLife, 0, 1);
    ctx.globalAlpha = k * 0.6;
    ctx.drawImage(g.spr, Math.round(g.x - g.w / 2), Math.round(g.y - g.h - (1 - k) * 8), g.w, g.h);
  }
  ctx.globalAlpha = 1;
}
export function drawLowHpVignette() {
  const p = G.player;
  if (!p || p.hp > p.maxHp * 0.25) return;
  const k = 1 - clamp(p.hp / Math.max(1, p.maxHp * 0.25), 0, 1);
  const a = 0.2 + k * 0.12 + Math.sin(G.time * 5) * 0.08;
  const grd = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.78);
  grd.addColorStop(0, 'rgba(200,30,50,0)');
  grd.addColorStop(1, `rgba(200,30,50,${a.toFixed(3)})`);
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, W, H);
}
// Kilatan vignette merah singkat di tepi layar saat pemain menerima hit.
export function drawHurtVignette() {
  if (!(G.hurtFlash > 0)) return;
  const k = clamp(G.hurtFlash / HURT_VIGNETTE_T, 0, 1);
  const grd = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.62);
  grd.addColorStop(0, 'rgba(230,25,45,0)');
  grd.addColorStop(0.65, `rgba(230,25,45,${(0.16 * k).toFixed(3)})`);
  grd.addColorStop(1, `rgba(230,25,45,${(0.42 * k).toFixed(3)})`);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
export function render() {
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  if (G.zoomPunch > 0.0004) {
    ctx.translate(W / 2, H / 2);
    ctx.scale(1 + G.zoomPunch, 1 + G.zoomPunch);
    ctx.translate(-W / 2, -H / 2);
  }
  if (G.shake > 0.2 || Math.abs(G.camKickX) > 0.05 || Math.abs(G.camKickY) > 0.05) {
    const shx = G.shake > 0.2 ? rand(-G.shake, G.shake) * 0.35 : 0;
    const shy = G.shake > 0.2 ? rand(-G.shake, G.shake) * 0.35 : 0;
    ctx.translate(shx + G.camKickX, shy + G.camKickY);
  }

  if (G.biomeFadeT > 0) {
    // Crossfade halus antar bioma.
    ctx.drawImage(prevFloorCanvas.c, 0, 0);
    ctx.globalAlpha = 1 - clamp(G.biomeFadeT, 0, 1);
    ctx.drawImage(floorCanvas.c, 0, 0);
    ctx.globalAlpha = 1;
  } else {
    ctx.drawImage(floorCanvas.c, 0, 0);
  }
  drawDecals();
  drawZones();
  drawCrystals();
  drawCoins();
  drawMoveMarker();
  drawEffects();
  drawProps();

  const ents = [];
  if (G.player) ents.push({ y: G.player.y, draw: drawPlayer });
  for (const e of G.enemies) ents.push({ y: e.y, draw: () => drawEnemy(e) });
  for (const s of G.summons) ents.push({ y: s.y, draw: () => drawSummon(s) });
  // Dinding batu ikut Y-sorting: karakter/musuh di belakang pilar tertutup dengan benar.
  for (const w of G.spellWalls) ents.push({ y: w.y + w.h, draw: () => drawSpellWall(w) });
  ents.sort((a, b) => a.y - b.y);
  for (const en of ents) en.draw();
  // Partikel vertikal zona di atas kaki entitas: musuh terlihat "tenggelam"/"terkurung".
  drawZoneOverlay();
  drawGhosts();

  drawProjectiles();
  drawParticles();
  drawShockwaves();
  drawNumbers();
  drawTorches();
  renderLighting();
  drawEnemyBars();
  drawDebugHitboxes();

  ctx.restore();
  // Jaminan: transformasi kamera selalu bersih di akhir frame.
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  if (G.state === 'playing' || G.state === 'paused') drawLowHpVignette();
  drawHurtVignette();
  if (G.screenFlash) {
    const fk = clamp(G.screenFlash.t / G.screenFlash.maxT, 0, 1);
    ctx.fillStyle = rgba(G.screenFlash.color, (G.screenFlash.strength !== undefined ? G.screenFlash.strength : 0.24) * fk * fk);
    ctx.fillRect(0, 0, W, H);
  }
}
export function label(str, x, y, size, color, align = 'left', bold = true, shadow = true) {
  ctx.font = `${bold ? 'bold ' : ''}${size}px "Courier New", monospace`;
  ctx.textAlign = align;
  // text-shadow 1px 1px 0 #09060c agar teks tetap pop-out tanpa terlihat gemuk.
  if (shadow) { ctx.fillStyle = '#09060c'; ctx.fillText(str, x + 1, y + 1); }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.textAlign = 'left';
}
export function wrapText(str, maxW, size) {
  ctx.font = `bold ${size}px "Courier New", monospace`;
  const words = str.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; }
    else cur = test;
  }
  if (cur) lines.push(cur);
  return lines;
}
export function drawHeart(x, y, filled) {
  ctx.fillStyle = filled ? '#e84a5f' : '#2a2a38';
  ctx.fillRect(x + 2, y, 4, 2); ctx.fillRect(x + 8, y, 4, 2);
  ctx.fillRect(x, y + 2, 14, 5);
  ctx.fillRect(x + 2, y + 7, 10, 3);
  ctx.fillRect(x + 4, y + 10, 6, 2);
  ctx.fillRect(x + 6, y + 12, 2, 1);
  if (filled) { ctx.fillStyle = '#ff9aa8'; ctx.fillRect(x + 3, y + 2, 2, 2); }
}
