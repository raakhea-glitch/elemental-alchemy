// Elemental Alchemy 16-bit - constants.js
// Konstanta, elemen, warna, dan parameter balance.
// Dipecah dari index.backup.html (migrasi Vite); perilaku tidak diubah.


export const W = 960, H = 540;
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randi = (a, b) => Math.floor(rand(a, b + 1));
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
export const angleTo = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);
export const inRect = (x, y, r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
export const ELEMENTS = {
  Q: { name: 'Api',    letter: 'Q', color: '#ff6b35', light: '#ffb347', rgb: [255, 107, 53] },
  W: { name: 'Air',    letter: 'W', color: '#4dabf7', light: '#a5d8ff', rgb: [77, 171, 247] },
  E: { name: 'Tanah',  letter: 'E', color: '#d9a441', light: '#f2d58a', rgb: [217, 164, 65] },
  R: { name: 'Angin',  letter: 'R', color: '#7ee34a', light: '#d6ff9e', rgb: [126, 227, 74] }
};
export const ELEM_ORDER = ['Q', 'W', 'E', 'R'];
export const ARENA = { x: 52, y: 52, w: W - 104, h: H - 104 };
export const BOOK_RECT = { x: 60, y: 40, w: 840, h: 460 };
export const BOOK_TABS = [{ id: 'resep', label: 'RESEP' }, { id: 'reaksi', label: 'REAKSI' }];
export const REACTION_GUIDE = [
  { name: 'UAP!', color: '#bfe4ff', formula: 'Basah + Api / Lava', mult: '×1,35', lines: ['Ledakan uap: 5 damage ke musuh dalam 48px', 'Status basah hilang'] },
  { name: 'BEKU!', color: '#a5d8ff', formula: 'Basah + Es', mult: '×1,10', lines: ['Beku lebih lama (×1,4 durasi)', 'Lanjutkan dengan Tanah/Lava untuk PECAH'] },
  { name: 'PECAH!', color: '#ffd166', formula: 'Beku + Tanah / Lava', mult: '×1,60', lines: ['Pecahan es & batu + hentakan singkat', 'Status beku hilang'] },
  { name: 'BARA!', color: '#ffb347', formula: 'Terbakar + Angin', mult: '×1,15', lines: ['Api menyebar: musuh dalam 64px terbakar 2 dtk'] }
];
export const UPGRADES = [
  { id: 'fire',   name: 'Inti Api',       desc: '+25% damage semua sihir Api',        color: '#ff6b35', icon: 'Q', apply: p => { p.elemMul.Q += 0.25; } },
  { id: 'water',  name: 'Inti Air',       desc: '+25% damage semua sihir Air',        color: '#4dabf7', icon: 'W', apply: p => { p.elemMul.W += 0.25; } },
  { id: 'earth',  name: 'Inti Tanah',     desc: '+25% damage semua sihir Tanah',      color: '#d9a441', icon: 'E', apply: p => { p.elemMul.E += 0.25; } },
  { id: 'wind',   name: 'Inti Angin',     desc: '+25% damage semua sihir Angin',      color: '#57e6b0', icon: 'R', apply: p => { p.elemMul.R += 0.25; } },
  { id: 'status', name: 'Puncak Es',      desc: '+40% durasi beku, lumpur & lambat',   color: '#a5d8ff', icon: '❄', apply: p => { p.statusMul += 0.4; } },
  { id: 'cast',   name: 'Kuali Cepat',    desc: '-30% jeda antar ramuan',              color: '#e0b34c', icon: '⚗', apply: p => { p.castCdMul *= 0.7; } },
  { id: 'hp',     name: 'Nyawa Tambahan', desc: '+20 Max HP dan pulih 20 HP',          color: '#e84a5f', icon: '♥', apply: p => { p.maxHp += 20; p.hp = Math.min(p.maxHp, p.hp + 20); p.hpTrail = Math.max(p.hpTrail === undefined ? p.hp : p.hpTrail, p.hp); } },
  { id: 'speed',  name: 'Kaki Ringan',    desc: '+12% kecepatan gerak',                color: '#b7ffe4', icon: '»', apply: p => { p.speedMul += 0.12; } },
  { id: 'xp',     name: 'Kristal Magnet', desc: '+30% XP dan jangkauan ambil kristal', color: '#66e0ff', icon: '◆', apply: p => { p.xpMul += 0.3; p.pickup += 30; } },
  { id: 'echo',   name: 'Gema Alkimia',   desc: '+20% peluang sihir tercast ganda',    color: '#a78bfa', icon: '✶', apply: p => { p.echo = Math.min(0.8, p.echo + 0.2); } },
  { id: 'shield', name: 'Perisai Elemen', desc: '+1 perisai yang menahan satu serangan', color: '#7ef0d0', icon: '◈', apply: p => { p.shield += 1; } },
  { id: 'dash', name: 'Langkah Kilat', desc: '-30% cooldown dash (Shift)', color: '#57e6b0', icon: '»', apply: p => { p.dashCdMul *= 0.7; } },
  { id: 'react', name: 'Reaksi Murni', desc: '+30% damage reaksi elemen', color: '#bfe4ff', icon: '✶', apply: p => { p.reactionMul += 0.3; } },
  { id: 'frostTrail', name: 'Jejak Es', desc: 'Dash meledakkan es di titik awal & tujuan (beku 0,5 dtk)', color: '#a5d8ff', icon: '❄', once: true },
  { id: 'gustDash', name: 'Hembusan', desc: 'Dash melukai & mendorong musuh di jalur', color: '#7ee34a', icon: '»', once: true },
  { id: 'emberDeath', name: 'Bara Menular', desc: 'Musuh terbakar meledak saat mati', color: '#ff6b35', icon: '✹', once: true },
  { id: 'coldAura', name: 'Kabut Dingin', desc: 'Musuh dalam radius 70 melambat 18%', color: '#d6fbff', icon: '✧', once: true }
];
// Radius tubuh (px) mengikuti inti sprite 2x; damage ke pemain proporsional per tipe:
// kecil 8–12, menengah/ranged 15–22, serangan berat/AOE 35–50.
export const ENEMY_DEFS = {
  slime:  { hp: 14, speed: 38, r: 10, contact: 8,  xp: 1,  name: 'Slime' },
  goblin: { hp: 20, speed: 68, r: 11, contact: 10, xp: 2,  name: 'Goblin' },
  imp:    { hp: 22, speed: 52, r: 10, contact: 10, proj: 16, xp: 3, name: 'Fire Imp' },
  // Spesialis elemen: memaksa pemain mengganti racikan.
  frostBrute:  { hp: 60, speed: 30, r: 13, contact: 15, xp: 4, name: 'Frost Brute', resist: ['water', 'ice'], weak: ['fire'] },
  cinderShield:{ hp: 55, speed: 34, r: 12, contact: 15, xp: 4, name: 'Cinder Shielder', resist: ['fire'], weak: ['water', 'ice'] },
  golem:  { hp: 80, speed: 24, r: 16, contact: 16, slam: 40, xp: 4, name: 'Stone Golem', kbResist: 0.3, reactionBonus: 0.25 },
  boss:   { hp: 420, speed: 30, r: 26, contact: 22, slam: 45, proj: 20, xp: 30, name: 'BOSS' },
  // Variasi musuh baru: Bomber Imp, Gale Archer, Leech Shaman, Mirror Slime (+ Mini Slime).
  bomberImp:  { hp: 16, speed: 80, r: 9,  contact: 8,  xp: 2, name: 'Bomber Imp', fuse: 0.6, blastR: 62, blastDmg: 16 },
  galeArcher: { hp: 24, speed: 46, r: 11, contact: 9,  proj: 12, xp: 3, name: 'Gale Archer' },
  leechShaman:{ hp: 46, speed: 28, r: 12, contact: 10, xp: 4, name: 'Leech Shaman', healEvery: 3.5, healR: 132, healPct: 0.06 },
  mirrorSlime:{ hp: 30, speed: 40, r: 12, contact: 12, xp: 3, name: 'Mirror Slime' },
  miniSlime:  { hp: 8,  speed: 54, r: 7,  contact: 6,  xp: 1, name: 'Mini Slime' },
  // Target dummy Training Arena: tidak menyerang, tidak bisa mati, bisa kena status.
  dummy:       { hp: 320, speed: 0, r: 15, contact: 0, xp: 0, name: 'Dummy Normal', dummy: true },
  dummyFrost:  { hp: 320, speed: 0, r: 15, contact: 0, xp: 0, name: 'Dummy Es', dummy: true, resist: ['water', 'ice'], weak: ['fire'] },
  dummyCinder: { hp: 320, speed: 0, r: 15, contact: 0, xp: 0, name: 'Dummy Bara', dummy: true, resist: ['fire'], weak: ['water', 'ice'] },
  // Boss unik multi-fase (1 per bioma); kelemahan x1,5 (weakMul) + resistansi elemen.
  ironwoodGuardian: { hp: 560, speed: 30, r: 28, contact: 22, proj: 20, slam: 38, xp: 34, name: 'IRONWOOD GUARDIAN', boss: true, homeBiome: 'moss_dungeon', weak: ['fire'], weakMul: 1.5, phase2: 'AKAR MENGAMUK!' },
  magmaWyrmLord:    { hp: 600, speed: 34, r: 28, contact: 24, proj: 18, slam: 42, xp: 36, name: 'MAGMA WYRM LORD', boss: true, homeBiome: 'magma_cavern', weak: ['water', 'ice'], weakMul: 1.5, resist: ['fire'], phase2: 'AMARAH BARA!' },
  glacialArchon:    { hp: 520, speed: 28, r: 26, contact: 20, proj: 16, slam: 36, xp: 34, name: 'GLACIAL ARCHON', boss: true, homeBiome: 'frost_sanctum', weak: ['fire', 'earth'], weakMul: 1.5, resist: ['water', 'ice'], phase2: 'WINTER ABADI!' }
};
// Siklus boss unik: wave 5 Ironwood (lumut) -> wave 10 Magma Wyrm (magma) -> wave 15 Glacial Archon (es), lalu berulang.
export const BOSS_CYCLE = ['ironwoodGuardian', 'magmaWyrmLord', 'glacialArchon'];
export const BOSS_TYPES = ['boss', ...BOSS_CYCLE];
export function isBossType(type) { return BOSS_TYPES.includes(type); }
export function bossTypeForWave(wave) {
  if (!wave || wave < 5 || wave % 5 !== 0) return null;
  return BOSS_CYCLE[(Math.floor(wave / 5) - 1) % BOSS_CYCLE.length];
}
export const HURT_IFRAME = 0.5;      // i-frame pemain setelah menerima hit (dtk)
export const HURT_VIGNETTE_T = 0.4;  // durasi kilatan vignette merah (dtk)
export const HP_TRAIL_DELAY = 0.3;   // jeda sebelum bar sisa damage menyusut (dtk)
export const BOSS_KILL_HEAL = 20;    // HP pulih setelah mengalahkan Boss
export const WAVE_MODS = [
  { id: 'cepat', label: 'GELOMBANG CEPAT', desc: 'Musuh +18% cepat · XP +25%', hpMul: 1, speedMul: 1.18, xpMul: 1.25, count: 0, eliteChance: 0, forceElite: 0 },
  { id: 'elite', label: 'GELOMBANG ELITE', desc: 'Satu musuh dijamin elite', hpMul: 1, speedMul: 1, xpMul: 1, count: 0, eliteChance: 0.10, forceElite: 1 },
  { id: 'rapuh', label: 'GELOMBANG RAPUH', desc: 'HP musuh −25% · +2 musuh', hpMul: 0.75, speedMul: 1, xpMul: 1, count: 2, eliteChance: 0, forceElite: 0 },
  { id: 'padat', label: 'GELOMBANG PADAT', desc: '−2 musuh · HP +40% · 25% elite', hpMul: 1.4, speedMul: 1, xpMul: 1, count: -2, eliteChance: 0.25, forceElite: 0 }
];
export const PARTICLE_COLORS = {
  fire: ['#ff6b35', '#ffb347', '#ffe08a', '#c92a2a'],
  water: ['#4dabf7', '#a5d8ff', '#1c6fa8', '#d6fbff'],
  earth: ['#d9a441', '#8b5e34', '#5a3a24', '#f2d58a'],
  wind: ['#7ee34a', '#d6ff9e', '#3fa62a', '#f0ffe0'],
  steam: ['#e6e6f0', '#bfc9d6', '#8fa1b3', '#ffffff'],
  lava: ['#ff4d1a', '#ff8a3d', '#ffd166', '#8b2500'],
  ice: ['#a5d8ff', '#d6fbff', '#4dabf7', '#e8f7ff'],
  sand: ['#e8cf8a', '#c9a227', '#8b6a2a', '#f7ecc4'],
  dark: ['#6b3f92', '#2f1a45', '#ff4ad8', '#241a3a'],
  heal: ['#7ef0d0', '#b7ffe4', '#ffffff'],
  xp: ['#66e0ff', '#a78bfa', '#ffffff']
};
export const ELEMENT_KEYS = { KeyQ: 'Q', KeyW: 'W', KeyE: 'E', KeyR: 'R' };
export const TORCHES = [
  { x: 66, y: 66, seed: 0.2 }, { x: W - 66, y: 66, seed: 1.7 },
  { x: 66, y: H - 66, seed: 3.1 }, { x: W - 66, y: H - 66, seed: 4.6 }
];
export const STAFF_TIP = { right: [15, -13], left: [-15, -13], down: [13, -9], up: [-13, -17] };
export const ELEMENT_HOTKEYS = { Q: 'Q', W: 'W', E: 'E', R: 'R' };
export function elementButtons() {
  // Lebar disesuaikan agar "[Q] Api" muat tanpa terpotong.
  const bw = 50, bh = 22, gap = 4;
  const y = H - 16 - bh;
  const startX = W - 14 - (4 * bw + 3 * gap);
  return ['Q', 'W', 'E', 'R'].map((el, i) => ({ el, x: startX + i * (bw + gap), y, w: bw, h: bh }));
}
export function elementButtonAt(x, y) {
  for (const b of elementButtons()) if (inRect(x, y, b)) return b.el;
  return null;
}
// Tombol FULL / EXIT di pojok kanan atas HUD.
export function fullscreenButton() {
  return { x: W - 76, y: 46, w: 56, h: 16 };
}
// Tombol MUTE / SFX di sebelahnya.
export function audioButton() {
  return { x: W - 76, y: 66, w: 56, h: 16 };
}
// Dua kartu pilih karakter di layar mulai.
export function classCardRects() {
  // TODO: Re-enable Spellblade later (menu disembunyikan sementara, fokus polish Alchemist).
  const w = 280, h = 122;
  return [
    { id: 'alchemist', x: W / 2 - w / 2, y: 176, w, h }
  ];
}
// ---------------------------------------------------------------- bentuk zona AoE
// Semua bentuk didefinisikan di ruang lokal zona: rotate(-ang) lalu y dinormalisasi
// perspektif 2.5D (dibagi ZONE_PERSP). Renderer memakai transformasi yang sama
// (translate -> rotate -> scale(1, ZONE_PERSP)) sehingga gambar = collision.
export const ZONE_PERSP = 0.88;
export function defaultZoneShape(z) {
  if (!z) return 'circle';
  if (z.chill) return 'circle';       // tambalan es pelambat tetap bundar
  if (z.hurtPlayer) return 'line';    // jejak dash boss = koridor
  switch (z.kind) {
    case 'mud': case 'lava': return 'cluster';
    case 'fire': return 'line';
    default: return 'circle';        // vortex angin/pasir, uap, es, ledakan AoE
  }
}
export function zoneGeom(z) {
  const R = z.r || 0;
  const shape = z.shape || defaultZoneShape(z);
  const seedBase = Math.abs(Math.sin((z.x || 0) * 12.9898 + (z.y || 0) * 78.233)) % 1;
  return {
    shape, R,
    ang: z.ang || 0,
    half: z.half || 0.58,                       // ~66° total (55°-70°)
    inner: z.innerR !== undefined ? z.innerR : R * 0.55,
    len: z.len || R * 1.25,
    w: z.w || R * 0.42,
    seed: z.seed !== undefined ? z.seed : seedBase * TAU
  };
}
// 2-3 oval bertumpuk untuk genangan organik (lumpur/lava).
export function clusterBlobs(z) {
  const g = zoneGeom(z);
  const out = [];
  for (let i = 0; i < 3; i++) {
    const a = g.seed + i * TAU / 3;
    const rr = g.R * (i === 0 ? 0.10 : 0.38 + ((i * 37) % 10) / 40 * 0.12);
    out.push({ ox: Math.cos(a) * rr, oy: Math.sin(a) * rr, r: g.R * (i === 0 ? 0.60 : 0.52 + (i % 2) * 0.06) });
  }
  return out;
}
export function zoneLocal(z, x, y) {
  const g = zoneGeom(z);
  const dx = x - z.x, dy = y - z.y;
  const c = Math.cos(g.ang), s = Math.sin(g.ang);
  return { lx: dx * c + dy * s, ly: (-dx * s + dy * c) / ZONE_PERSP, g };
}
// Tes collision akurat per bentuk (pad = radius musuh/pemain).
export function zoneContains(z, x, y, pad = 0) {
  const { lx, ly, g } = zoneLocal(z, x, y);
  const R = g.R;
  switch (g.shape) {
    case 'line':
      return Math.abs(lx) <= g.len + pad && Math.abs(ly) <= g.w + pad;
    case 'cone': {
      if (lx < -pad || lx > g.len + pad) return false;
      return Math.abs(ly) <= Math.max(0, lx) * Math.tan(g.half) + pad;
    }
    case 'ring': {
      const dd = Math.hypot(lx, ly);
      return dd <= R + pad && dd >= Math.max(0, g.inner - pad);
    }
    case 'cluster': {
      for (const b of clusterBlobs(z)) if (Math.hypot(lx - b.ox, ly - b.oy) <= b.r + pad) return true;
      return false;
    }
    default:
      return lx * lx + ly * ly <= (R + pad) * (R + pad);
  }
}
