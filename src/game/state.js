// Elemental Alchemy 16-bit - state.js
// State bersama (pendekatan A): satu objek G yang diimpor semua modul.
// Dipecah dari index.backup.html (migrasi Vite); perilaku tidak diubah.
import { H, W } from './constants.js';

// State bersama: satu objek G agar semua modul bisa membaca & menulis tanpa
// import melingkar (pendekatan A pada rencana migrasi).
export const G = {
  state: 'title',
  // TODO: Re-enable Spellblade later (menu disembunyikan sementara, fokus polish Alchemist).
  selectedClass: 'alchemist',
  starterElement: 'Q',
  time: 0,
  player: null,
  wave: 0,
  waveCooldown: 0,
  enemies: [],
  projectiles: [],
  particles: [],
  zones: [],
  spellWalls: [],
  crystals: [],
  numbers: [],
  summons: [],
  effects: [],
  shockwaves: [],
  decals: [],
  props: [],
  arenaForce: false,
  spawnQueue: [],
  waveMod: null,
  lastModId: null,
  bookTab: 'resep',
  ghosts: [],
  screenFlash: null,
  hurtFlash: 0,
  showHitboxes: false,
  banner: null,
  shake: 0,
  hitStop: 0,
  camKickX: 0,
  camKickY: 0,
  zoomPunch: 0,
  found: new Set(),
  pendingLevels: 0,
  upgradeChoices: [],
  uiCards: [],
  stats: { kills: 0, casts: 0, damage: 0 },
  idCounter: 1,
  bestWave: 0,
  castSeq: 0,
  castTier: 0,
  comboN: 0,
  comboT: 0,
  comboPop: 0,
  bookUses: {},
  bookFound: new Set(),
  bookCelebrated: false,
  // Roguelite: Gold/Essence, Relic (5 slot), koin drop, dan Altar Alkimia (shop).
  gold: 0,
  relics: [],
  coins: [],
  shop: null,
  shopDoneWave: 0,
  waveMultStacks: 0,
  brewBuffT: 0,
  lastRecipeKey: null,
  // Bioma arena dinamis (berganti tiap 3 wave) + fade transisi.
  biome: 'moss_dungeon',
  biomeFadeT: 0,
  // Pengaman overlay (kartu upgrade / Altar): grace period input 500ms.
  overlayOpenedAt: 0,
  overlayLockMs: 500,
  // Training Arena: uji bebas 34 resep tanpa wave/game over.
  training: false,
  trainingNoCd: true,
  trainingBook: false,
  trainingDmg: [],
  trainingTotal: 0,
  trainingLastCast: null,
  trainingLastReact: null,
  trainingReactT: 0,
  pendingTrainingCast: null
};

export const mouse = { x: W / 2, y: H / 2, down: false };
// Tombol yang sedang ditahan (dibersihkan saat overlay terbuka / blur).
export const heldKeys = new Set();
export function nowMs() {
  return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
}
// Saat overlay pilihan terbuka: catat waktu buka + bersihkan input yang masih tertahan.
export function markOverlayOpened() {
  G.overlayOpenedAt = nowMs();
  heldKeys.clear();
  mouse.down = false;
  G.inputBuffer = null;
}
// True selama grace period (klik/shortcut overlay diabaikan).
export function overlayLocked() {
  return nowMs() - (G.overlayOpenedAt || 0) < (G.overlayLockMs ?? 500);
}
export const HITSTOP_MAX = 0.05; // batas atas hentakan: 50 ms
export function addHitStop(t) { G.hitStop = Math.max(G.hitStop, t); }
// Redaman getar eksponensial halus (bukan linear) agar shake terasa natural.
export function decayShake(dt) { G.shake *= Math.pow(0.0015, dt); if (G.shake < 0.05) G.shake = 0; }
try { G.bestWave = parseInt(localStorage.getItem('ea_best') || '0', 10) || 0; } catch (e) { G.bestWave = 0; }
// Koleksi Buku Alkimia lintas-run (pemakaian resep + resep yang pernah ditemukan).
try {
  const raw = JSON.parse(localStorage.getItem('ea_book') || '{}');
  G.bookUses = raw.uses || {};
  G.bookFound = new Set(raw.found || []);
  G.bookCelebrated = !!raw.celebrated;
} catch (e) { /* abaikan */ }

