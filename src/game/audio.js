// Elemental Alchemy 16-bit - audio.js
// Web Audio API chiptune prosedural: SFX berlapis, master chain compressor, dan UI.
// Dipecah dari index.backup.html (migrasi Vite); perilaku dasar tidak diubah.
import { G } from './state.js';
import { clamp } from './constants.js';
import { biomeForWave } from './biomes.js';

let AC = null, masterGain = null, compressor = null, muted = false, noiseBuf = null;
// Mixing bus: bgm / ambience / sfx / ui -> compressor -> master -> destination.
export const BUS_VOL = { bgm: 0.6, ambience: 0.3, sfx: 1.0, ui: 0.85 };
const MASTER_VOL = 0.8;
let bgmBus = null, ambienceBus = null, sfxBus = null, uiBus = null;
let bgmFilter = null, ambFilter = null;
let duckTimer = null;
let ambNodes = null, ambTimer = null, lastHeartbeat = 0;
// Level volume per bus: tuning mix dilakukan di sini, bukan di logika game.
export const MUSIC_VOL = 1;
export const SFX_VOL = 1;
export const UI_VOL = 0.7;
// Preferensi mute disimpan lintas sesi.
try { muted = typeof localStorage !== 'undefined' && localStorage.getItem('ea_muted') === '1'; } catch (e) { muted = false; }
export function toggleMute() {
  muted = !muted;
  try { localStorage.setItem('ea_muted', muted ? '1' : '0'); } catch (e) { /* abaikan */ }
  if (masterGain) masterGain.gain.value = muted ? 0 : MASTER_VOL;
  return muted;
}
export function isMuted() { return muted; }
export function initAudio() {
  if (typeof window === 'undefined') return;
  if (!AC) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    AC = new Ctor();
    masterGain = AC.createGain();
    masterGain.gain.value = muted ? 0 : MASTER_VOL;
    // Master chain: bus -> compressor -> master -> destination (anti pecah).
    let mixIn = null;
    if (AC.createDynamicsCompressor) {
      compressor = AC.createDynamicsCompressor();
      compressor.threshold.value = -12;
      compressor.knee.value = 24;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.25;
      compressor.connect(masterGain);
      mixIn = compressor;
    } else {
      mixIn = masterGain;
    }
    masterGain.connect(AC.destination);
    const mkBus = (vol) => { const b = AC.createGain(); b.gain.value = vol; return b; };
    bgmBus = mkBus(BUS_VOL.bgm);
    ambienceBus = mkBus(BUS_VOL.ambience);
    sfxBus = mkBus(BUS_VOL.sfx);
    uiBus = mkBus(BUS_VOL.ui);
    // Lowpass otomatis untuk suasana tenang (Shop / Pause).
    bgmFilter = AC.createBiquadFilter(); bgmFilter.type = 'lowpass'; bgmFilter.frequency.value = 18000; bgmFilter.Q.value = 0.7;
    ambFilter = AC.createBiquadFilter(); ambFilter.type = 'lowpass'; ambFilter.frequency.value = 18000; ambFilter.Q.value = 0.7;
    bgmBus.connect(bgmFilter); bgmFilter.connect(mixIn);
    ambienceBus.connect(ambFilter); ambFilter.connect(mixIn);
    sfxBus.connect(mixIn);
    uiBus.connect(mixIn);
  }
  // Resume otomatis pada interaksi pertama (klik/keyboard).
  if (AC.state === 'suspended') AC.resume();
  // Musik & ambience prosedural hidup setelah audio siap.
  if (AC) { startBGM(); startAmbienceInternal(); loadSamples(); }
}
// === SFX SAMPLER (Retro Magic FX) dengan fallback prosedural ===
// File ada di public/audio/ (huruf kecil, path relatif aman untuk GitHub Pages).
const SAMPLE_FILES = {
  fire1: './audio/spell_fire_1.wav', fire3: './audio/spell_fire_3.wav', fire5: './audio/spell_fire_5.wav',
  water1: './audio/spell_water_1.wav', water3: './audio/spell_water_3.wav', water5: './audio/spell_water_5.wav',
  earth1: './audio/spell_earth_1.wav', earth3: './audio/spell_earth_3.wav', earth5: './audio/spell_earth_5.wav',
  wind1: './audio/spell_wind_1.wav', wind3: './audio/spell_wind_3.wav', wind5: './audio/spell_wind_5.wav',
  dark2: './audio/spell_dark_2.wav', dark3: './audio/spell_dark_3.wav',
  charge2l: './audio/charging_2_long.wav', charge3s: './audio/charging_3_short.wav',
  power1s: './audio/powerquip_1_a_short.wav', power3l: './audio/powerquip_3_a_long.wav', power4l: './audio/powerquip_4_a_long.wav',
  wave1s: './audio/wavequip_1_a_short.wav', up1s: './audio/upquip_1_a_short.wav',
  good2a: './audio/statusgood_2_a.wav', good3a: './audio/statusgood_3_a.wav',
  bad1a: './audio/statusbad_1_a.wav', down2l: './audio/downquip_2_b_long.wav',
  sweepUpSharp: './audio/sweepup_1_a_sharp.wav',
  sweepDownSharp: './audio/sweepdown_1_a_sharp.wav',
  sweepDownSoft: './audio/sweepdown_1_a_soft.wav',
  sweepDown2Sharp: './audio/sweepdown_2_a_sharp.wav'
};
const _samples = {};
let _samplesLoading = false;
function loadSamples() {
  if (_samplesLoading || !AC || typeof fetch === 'undefined') return;
  _samplesLoading = true;
  for (const [k, src] of Object.entries(SAMPLE_FILES)) {
    fetch(src)
      .then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error('gagal muat ' + src)))
      .then(buf => new Promise((res, rej) => {
        if (!AC || !AC.decodeAudioData) { rej(new Error('decode tidak didukung')); return; }
        AC.decodeAudioData(buf, res, rej);
      }))
      .then(dec => { _samples[k] = dec; })
      .catch(() => { _samples[k] = null; }); // fallback prosedural
  }
}
function playSample(key, vol = 0.65, rate = 1) {
  if (!AC || muted) return false;
  const buf = _samples[key];
  if (!buf || !AC.createBufferSource) return false;
  const src = AC.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const g = AC.createGain();
  g.gain.value = vol;
  src.connect(g);
  g.connect(sfxBus || masterGain);
  src.start();
  return true;
}
// Turunkan musik sementara (level up, boss roar, ledakan Overcharge), lalu naik lagi.
export function duckMusic(depth = 0.4, holdMs = 400) {
  if (!bgmBus || !AC) return;
  if (duckTimer) { clearTimeout(duckTimer); duckTimer = null; }
  const now = AC.currentTime;
  bgmBus.gain.cancelScheduledValues(now);
  bgmBus.gain.setTargetAtTime(Math.max(0.02, BUS_VOL.bgm * depth), now, 0.05);
  duckTimer = setTimeout(() => {
    duckTimer = null;
    if (!bgmBus) return;
    bgmBus.gain.setTargetAtTime(BUS_VOL.bgm, AC.currentTime, 0.2);
  }, holdMs);
}
// Filter otomatis: Shop/Pause meredam BGM & ambience ke ~700Hz.
function updateMixState() {
  if (!AC || !bgmFilter || !ambFilter) return;
  const calm = G.state === 'shop' || G.state === 'paused';
  const now = AC.currentTime;
  const target = calm ? 700 : 18000;
  bgmFilter.frequency.setTargetAtTime(target, now, 0.18);
  ambFilter.frequency.setTargetAtTime(target, now, 0.18);
}
// Ambience per bioma: loop noise berfilter + event acak halus.
function startAmbienceInternal() {
  if (!AC || ambNodes) return;
  ensureNoise();
  const src = AC.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; lp.Q.value = 0.7;
  const hp = AC.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 120; hp.Q.value = 0.7;
  const g = AC.createGain(); g.gain.value = 0.065;
  src.connect(lp); lp.connect(hp); hp.connect(g); g.connect(ambienceBus);
  src.start();
  const rumble = AC.createOscillator(); rumble.type = 'sine'; rumble.frequency.value = 42;
  const rg = AC.createGain(); rg.gain.value = 0;
  rumble.connect(rg); rg.connect(ambienceBus); rumble.start();
  ambNodes = { src, lp, hp, g, rumble, rg };
  ambTimer = setInterval(ambienceTick, 500);
}
function ambienceTick() {
  if (!AC || !ambNodes) return;
  updateMixState();
  const bm = biomeForWave(G.wave);
  const now = AC.currentTime;
  const { lp, hp, g, rg, rumble } = ambNodes;
  if (bm.id === 'magma_cavern') {
    // Gemuruh rendah tipis + percikan bara acak.
    lp.frequency.setTargetAtTime(240, now, 0.6);
    hp.frequency.setTargetAtTime(40, now, 0.6);
    g.gain.setTargetAtTime(0.075, now, 0.6);
    rg.gain.setTargetAtTime(0.03, now, 0.8);
    rumble.frequency.setTargetAtTime(38, now, 0.8);
    if (Math.random() < 0.6) noiseF(rand(0.04, 0.1), 0.018, 'highpass', vary(3600), 0.8, 0, ambienceBus);
  } else if (bm.id === 'frost_sanctum') {
    // Desiran angin dingin frekuensi tinggi.
    lp.frequency.setTargetAtTime(4200, now, 0.8);
    hp.frequency.setTargetAtTime(1800, now, 0.8);
    g.gain.setTargetAtTime(0.06, now, 0.8);
    rg.gain.setTargetAtTime(0, now, 0.6);
    if (Math.random() < 0.25) noiseF(rand(0.05, 0.1), 0.012, 'highpass', vary(6800), 0.9, 0, ambienceBus);
  } else {
    // Angin gua pelan + tetesan air lembut acak.
    lp.frequency.setTargetAtTime(520, now, 0.8);
    hp.frequency.setTargetAtTime(120, now, 0.8);
    g.gain.setTargetAtTime(0.065, now, 0.8);
    rg.gain.setTargetAtTime(0, now, 0.6);
    if (Math.random() < 0.2) { const f = vary(900 + Math.random() * 700); tone(f, 0.08, 'sine', 0.025, f * 0.55, 0, ambienceBus); }
  }
  // Low HP heartbeat (<30%) tiap ~1,2 dtk, halus dan tidak menutup SFX.
  if (G.player && G.state === 'playing' && G.player.hp > 0 && G.player.hp < G.player.maxHp * 0.3) {
    if (now - lastHeartbeat > 1.2) {
      lastHeartbeat = now;
      tone(52, 0.1, 'sine', 0.05, 40, 0, sfxBus);
      tone(48, 0.09, 'sine', 0.03, 36, 0.14, sfxBus);
    }
  }
}
// Variasi pitch tipis agar suara berulang tidak robotik.
function vary(f, amt = 0.06) { return f * (1 + (Math.random() * 2 - 1) * amt); }
function ensureNoise() {
  if (noiseBuf) return;
  noiseBuf = AC.createBuffer(1, Math.floor(AC.sampleRate * 0.5), AC.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
export function tone(freq, dur = 0.12, type = 'square', vol = 0.3, slideTo = 0, delay = 0, bus = null) {
  if (!AC || muted) return;
  const t0 = AC.currentTime + delay;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(20, freq), t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(bus || sfxBus || masterGain);
  o.start(t0); o.stop(t0 + dur + 0.03);
}
// Noise dengan filter bisa dipilih (bandpass/highpass/lowpass).
export function noiseF(dur = 0.15, vol = 0.2, type = 'bandpass', freq = 1200, q = 1, delay = 0, bus = null) {
  if (!AC || muted) return;
  ensureNoise();
  const t0 = AC.currentTime + delay;
  const src = AC.createBufferSource(); src.buffer = noiseBuf;
  const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(bus || sfxBus || masterGain);
  src.start(t0); src.stop(t0 + dur + 0.02);
}
export function noise(dur = 0.15, vol = 0.2, freq = 1200, q = 1, delay = 0, bus = null) {
  noiseF(dur, vol, 'bandpass', freq, q, delay, bus);
}
// Sub-bass thump (dasar "berat" untuk ledakan & boss).
export function thump(freq = 72, dur = 0.22, vol = 0.18, delay = 0, bus = null) {
  tone(freq, dur, 'sine', vol, freq * 0.55, delay, bus);
}
// Nada slot Kuali (dipertahankan untuk kompatibilitas).
export const SLOT_NOTES = [523.25, 659.25, 783.99];
// Timbre unik per elemen + pitch escalation per slot: 1 dasar, 2 +kuart, 3 +oktaf + shimmer.
export function sfxSlot(el, slot) {
  initAudio();
  const ratios = [1, 1.335, 2];
  const f = vary(392 * ratios[clamp(slot, 0, 2)], 0.03);
  if (el === 'Q') {
    // Api: desis hangat (bandpass noise) + sawtooth tajam.
    noiseF(0.08, 0.09, 'bandpass', 2400, 2, 0, uiBus);
    tone(f, 0.09, 'sawtooth', 0.14, f * 1.55, 0, uiBus);
  } else if (el === 'W') {
    // Air: tetesan bloop lembut (sine pitch bend naik).
    tone(f * 0.75, 0.11, 'sine', 0.17, f * 1.4, 0, uiBus);
    tone(f * 1.5, 0.06, 'sine', 0.06, f * 1.8, 0.03, uiBus);
  } else if (el === 'E') {
    // Tanah: ketukan batu rendah/berat.
    tone(f * 0.25, 0.13, 'triangle', 0.2, f * 0.16, 0, uiBus);
    noiseF(0.08, 0.1, 'lowpass', 350, 1, 0, uiBus);
  } else {
    // Angin: hembusan tipis cepat (highpass noise).
    noiseF(0.1, 0.1, 'highpass', 2800, 0.8, 0, uiBus);
    tone(f * 1.5, 0.08, 'triangle', 0.08, f * 2.2, 0, uiBus);
  }
  // Slot 3: shimmer chime tanda Overcharge siap.
  if (slot >= 2) {
    tone(f * 4, 0.1, 'triangle', 0.05, f * 4, 0.01, uiBus);
    tone(f * 6, 0.08, 'sine', 0.03, 0, 0.03, uiBus);
  }
}
export function sfxDeny() {
  // Tumpul singkat: elemen terkunci / charge habis.
  noiseF(0.06, 0.08, 'lowpass', 500, 1, 0, uiBus);
  tone(120, 0.09, 'square', 0.12, 70, 0, uiBus);
}
// Cast berlapis menurut elemen & tier (1 cepat, 2 tebal, 3 sinematik).
export function sfxCast(els) {
  initAudio();
  const n = els.length;
  const fam = els.includes('Q') ? 'fire' : els.includes('W') ? 'water' : els.includes('E') ? 'earth' : 'wind';
  const lvl = n >= 3 ? 5 : n === 2 ? 3 : 1;
  if (playSample(fam + lvl, 0.7)) return;
  const key = els.slice().sort().join('');
  const c = {};
  for (const el of els) c[el] = (c[el] || 0) + 1;
  if (n >= 3) {
    // Anticipation swoosh + sub-bass drop + arpeggio + ekor gema.
    noiseF(0.16, 0.08, 'highpass', 700, 0.7);
    tone(180, 0.16, 'sawtooth', 0.05, 720);
    thump(72, 0.3, 0.2, 0.1);
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.15, 'square', 0.06, 0, 0.1 + i * 0.03));
    noiseF(0.45, 0.05, 'lowpass', 1800, 0.6, 0.16);
  } else if (n === 2) {
    thump(90, 0.16, 0.1);
    tone(vary(392), 0.12, 'square', 0.09, 700);
    noiseF(0.14, 0.08, 'bandpass', 1100, 1.1);
  } else {
    tone(vary(520), 0.08, 'square', 0.11, 900);
    noiseF(0.07, 0.07, 'bandpass', 1400, 1.2);
  }
  // Warna per elemen.
  if (c.Q) noiseF(0.1, 0.05, 'bandpass', 2600, 1.5);
  if (c.W) tone(700, 0.1, 'sine', 0.05, 1100, 0.02);
  if (c.E) tone(70, 0.16, 'triangle', 0.1, 45);
  if (c.R) noiseF(0.12, 0.06, 'highpass', 3200, 0.7);
  // Reaksi khas 2 elemen.
  if (key === 'QW') noiseF(0.2, 0.06, 'highpass', 2200, 0.8, 0.02);       // desis uap
  else if (key === 'QE') tone(140, 0.12, 'sine', 0.07, 220, 0.03);         // gelembung mendidih
  else if (key === 'WR') [1800, 2400, 3100].forEach((f, i) => tone(f, 0.06, 'triangle', 0.05, 0, i * 0.02)); // kristal es pecah
  else if (key === 'WW') noiseF(0.26, 0.08, 'lowpass', 600, 0.6);          // gemuruh ombak
  // Aksen sinematik untuk skill besar.
  if (key === 'QQQ') { noiseF(0.4, 0.08, 'lowpass', 1200, 0.5, 0.05); thump(60, 0.35, 0.18, 0.08); }
  else if (key === 'QER') { thump(55, 0.4, 0.22, 0.12); noiseF(0.5, 0.07, 'bandpass', 800, 0.5, 0.1); }
  else if (key === 'EEE') { thump(60, 0.4, 0.2, 0.1); noiseF(0.35, 0.1, 'lowpass', 300, 0.8); }
  else if (key === 'RRR') { noiseF(0.4, 0.09, 'highpass', 1800, 0.6); tone(880, 0.3, 'sawtooth', 0.04, 220); }
  else if (key === 'WWW') { noiseF(0.5, 0.12, 'lowpass', 700, 0.5); thump(80, 0.35, 0.12, 0.05); }
}
export let lastHitSfxAt = -10;
export function sfxHit(kind = 'normal', pitch = 0) {
  if (G.time - lastHitSfxAt < 0.055) return;
  lastHitSfxAt = G.time;
  // Pitch escalation untuk kombo berantai (multiplier tinggi / ECHO).
  const pf = 1 + Math.max(0, Math.min(8, pitch)) * 0.07;
  const hitKey = kind === 'boss' ? 'sweepDown2Sharp' : kind === 'crit' ? 'sweepUpSharp' : 'sweepDownSoft';
  if (playSample(hitKey, 0.4, Math.min(1.35, pf))) return;
  if (kind === 'boss') {
    // Boss: berat dan padat.
    thump(60 * (1 + (pf - 1) * 0.4), 0.22, 0.18);
    noiseF(0.12, 0.14, 'lowpass', 500 * pf, 0.8);
    tone(110 * pf, 0.12, 'square', 0.08, 60 * pf);
  } else if (kind === 'crit') {
    // Critical / 3-elemen: impact tajam + chime.
    noiseF(0.07, 0.14, 'bandpass', vary(2000) * pf, 1.5);
    tone(vary(720) * pf, 0.06, 'square', 0.1, 400 * pf);
    tone(1568 * pf, 0.1, 'triangle', 0.05, 2093 * pf, 0.02);
  } else {
    // Musuh biasa: punch singkat.
    noiseF(0.05, 0.12, 'bandpass', vary(1300) * pf, 1.4);
    tone(vary(170) * pf, 0.05, 'square', 0.1, 90 * pf);
  }
}
export function sfxKill() {
  thump(120, 0.12, 0.1);
  tone(vary(320), 0.14, 'square', 0.1, 100);
  noiseF(0.1, 0.08, 'bandpass', 800, 0.9);
}
export function sfxHurt() { if (playSample('bad1a', 0.7)) return; tone(110, 0.25, 'sawtooth', 0.2, 55); noise(0.18, 0.16, 400, 0.7); }
export function sfxLevel() {
  if (playSample('good2a', 0.75)) return;
  [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'square', 0.12, 0, i * 0.09));
  thump(130, 0.2, 0.08);
}
export function sfxDiscover() {
  if (playSample('power1s', 0.7)) return;
  // Fanfare chiptune pendek saat resep baru ditemukan.
  [784, 988, 1318, 1568].forEach((f, i) => tone(f, 0.22, 'triangle', 0.14, 0, i * 0.07));
  tone(392, 0.3, 'square', 0.06, 0, 0.1);
  noiseF(0.3, 0.05, 'highpass', 3000, 0.8, 0.2);
}
export function sfxBoss() {
  duckMusic(0.6, 300);
  if (playSample('charge2l', 0.75)) return;
  tone(70, 0.6, 'sawtooth', 0.2, 40);
  noise(0.5, 0.13, 200, 0.8);
}
export function sfxBossTelegraph() {
  // Peringatan rendah singkat saat boss masuk TELEGRAPH.
  duckMusic(0.6, 300);
  if (playSample('charge3s', 0.6)) return;
  tone(65, 0.3, 'sawtooth', 0.16, 48);
  noiseF(0.25, 0.08, 'lowpass', 250, 0.8);
}
// ---------------------------------------------------------------------------
// SFX Boss unik (Ironwood Guardian / Magma Wyrm Lord / Glacial Archon)
// ---------------------------------------------------------------------------
const BOSS_SFX_KIND = {
  ironwoodGuardian: { low: [52, 78, 104], wave: 'square' },
  magmaWyrmLord: { low: [58, 87, 116], wave: 'sawtooth' },
  glacialArchon: { low: [98, 147, 196], wave: 'triangle' }
};
// Roar / low chord saat boss muncul di gelombang boss.
export function sfxBossRoar(kind = 'boss', delay = 0) {
  initAudio();
  if (kind === 'boss') { sfxBoss(); return; }
  const k = BOSS_SFX_KIND[kind] || BOSS_SFX_KIND.ironwoodGuardian;
  duckMusic(0.55, 340);
  if (playSample('dark3', 0.7)) return;
  tone(k.low[0], 0.85, k.wave, 0.2 * SFX_VOL, k.low[0] * 0.62, delay);
  tone(k.low[1], 0.7, 'triangle', 0.13 * SFX_VOL, k.low[1] * 0.72, delay + 0.04);
  tone(k.low[2], 0.55, k.wave, 0.07 * SFX_VOL, k.low[2] * 0.8, delay + 0.08);
  if (kind === 'glacialArchon') {
    [1174, 1568, 1976].forEach((f, i) => tone(f, 0.18, 'triangle', 0.035 * SFX_VOL, f * 0.96, delay + 0.16 + i * 0.07));
    noiseF(0.6, 0.07, 'highpass', 2600, 0.6, delay);
  } else if (kind === 'magmaWyrmLord') {
    noiseF(0.65, 0.13, 'lowpass', 520, 0.8, delay);
    thump(44, 0.5, 0.18, delay + 0.05);
    tone(180, 0.3, 'sawtooth', 0.06, 70, delay + 0.2);
  } else {
    noiseF(0.55, 0.11, 'lowpass', 320, 0.9, delay);
    thump(50, 0.45, 0.16, delay + 0.04);
    tone(140, 0.32, 'square', 0.055, 90, delay + 0.18);
  }
}
// Transisi fase 2 (<50% HP): dentuman + chord naik + shimmer.
export function sfxBossPhase2(kind = 'ironwoodGuardian') {
  initAudio();
  const k = BOSS_SFX_KIND[kind] || BOSS_SFX_KIND.ironwoodGuardian;
  duckMusic(0.62, 420);
  if (playSample('power3l', 0.75)) return;
  thump(46, 0.55, 0.2);
  tone(k.low[0] * 1.5, 0.5, k.wave, 0.15 * SFX_VOL, k.low[1] * 2.2);
  tone(k.low[1] * 1.5, 0.55, k.wave, 0.1 * SFX_VOL, k.low[2] * 2.2, 0.07);
  tone(k.low[2] * 2, 0.7, 'triangle', 0.09 * SFX_VOL, k.low[2] * 3, 0.14);
  noiseF(0.6, 0.12, 'bandpass', kind === 'glacialArchon' ? 2800 : 720, 0.7, 0.02);
  [0, 0.11, 0.22].forEach((dt2, i) => tone(k.low[0] * 2 * (1 + i * 0.25), 0.14, 'square', 0.06 * SFX_VOL, k.low[0] * 2, dt2));
}
// Isyarat serangan boss (launch / ledakan / sapuan).
export function sfxBossAttack(kind = 'ironwoodGuardian', volK = 1) {
  initAudio();
  const k = BOSS_SFX_KIND[kind] || BOSS_SFX_KIND.ironwoodGuardian;
  const v = volK * SFX_VOL;
  if (playSample('dark2', 0.35 + volK * 0.25)) return;
  if (kind === 'glacialArchon') {
    tone(1046, 0.12, 'triangle', 0.06 * v, 1568);
    noiseF(0.14, 0.045 * v, 'highpass', 3200, 0.7);
  } else if (kind === 'magmaWyrmLord') {
    thump(58, 0.24, 0.15 * v);
    noiseF(0.26, 0.09 * v, 'lowpass', 640, 0.8, 0.02);
    tone(120, 0.2, 'sawtooth', 0.07 * v, 62);
  } else {
    thump(64, 0.22, 0.13 * v);
    tone(k.low[1], 0.16, 'square', 0.06 * v, k.low[0]);
    noiseF(0.2, 0.07 * v, 'lowpass', 420, 0.9, 0.01);
  }
}
// Kekalahan boss unik: heavy impact + ducking + ledakan besar + kilau emas.
export function sfxBossDefeat(kind = 'ironwoodGuardian') {
  initAudio();
  const k = BOSS_SFX_KIND[kind] || BOSS_SFX_KIND.ironwoodGuardian;
  duckMusic(0.34, 480);
  if (playSample('power4l', 0.8)) return;
  thump(42, 0.7, 0.26);
  thump(70, 0.45, 0.16, 0.08);
  noiseF(0.85, 0.2, 'lowpass', 900, 0.7, 0.02);
  noise(0.55, 0.16, 300, 0.6, 0.06);
  tone(k.low[0], 1.1, k.wave, 0.16 * SFX_VOL, k.low[0] * 0.4, 0.04);
  // Kilau koin emas berjatuhan.
  [1318.5, 1568, 1975.5, 2637].forEach((f, i) => tone(f, 0.12, 'square', 0.05 * SFX_VOL, f * 1.02, 0.3 + i * 0.07));
  tone(523.25, 0.4, 'triangle', 0.07 * SFX_VOL, 523.25, 0.2);
}
// Kristal XP: nada naik berurutan saat diambil cepat berturut-turut.
let pickupCombo = 0, lastPickupAt = -10;
export function sfxPickup() {
  const t = G.time;
  pickupCombo = (t - lastPickupAt < 0.9) ? Math.min(pickupCombo + 1, 12) : 0;
  lastPickupAt = t;
  const f = 1046.5 * Math.pow(2, pickupCombo / 12);
  tone(f, 0.05, 'square', 0.05, f * 1.5);
  tone(f * 2, 0.03, 'triangle', 0.02);
}
// === MUSIK LATAR PROSEDURAL (chiptune loop, tanpa file) ===
// Progresi Am - F - C - G, bass + arpeggio + pad + perkusi; tempo & lapisan per bioma.
const BIOME_BPM = { moss_dungeon: 115, magma_cavern: 128, frost_sanctum: 135 };
const MUSIC_CHORDS = [
  { root: 220.00, notes: [220.00, 261.63, 329.63] }, // Am
  { root: 174.61, notes: [174.61, 220.00, 261.63] }, // F
  { root: 130.81, notes: [130.81, 164.81, 196.00] }, // C
  { root: 196.00, notes: [196.00, 246.94, 293.66] }  // G
];
const MUSIC_SCALE = [220.0, 261.63, 293.66, 329.63, 392.0, 440.0];
// Motif 16 langkah (indeks skala, -1 = istirahat), diulang tiap bar dengan variasi.
const MUSIC_MOTIF = [4, -1, 3, -1, 2, -1, -1, 1, -1, 2, -1, 3, -1, -1, 0, -1];
let musicOn = false, musicStep = 0, musicNextTime = 0, musicTimer = null;
function musicBpm() {
  const bm = biomeForWave(G.wave);
  const boss = G.enemies.some(e => e.boss && !e.dead);
  return (BIOME_BPM[bm.id] || 115) + (boss ? 4 : 0);
}
function musicNote(freq, dur, type, vol, slide = 0, delay = 0) {
  tone(freq, dur, type, vol * MUSIC_VOL, slide, delay, bgmBus);
}
function playMusicStep(step, delay) {
  const bm = biomeForWave(G.wave);
  const boss = G.enemies.some(e => e.boss && !e.dead);
  const bar = Math.floor(step / 16) % 4;
  const ch = MUSIC_CHORDS[bar];
  const inBar = step % 16;
  const intense = G.wave >= 5 || boss;
  // Bass: pola berjalan.
  if (inBar === 0 || inBar === 6 || inBar === 8 || inBar === 14) {
    musicNote(ch.root / 2, 0.26, 'triangle', 0.08, 0, delay);
  }
  if (inBar === 3 || inBar === 11) musicNote(ch.root / 2, 0.12, 'triangle', 0.048, 0, delay);
  // Arpeggio 8 nada per bar.
  if (inBar % 2 === 0) {
    const arp = ch.notes[(inBar / 2) % 3] * 2;
    musicNote(arp, 0.1, 'square', intense ? 0.026 : 0.019, 0, delay);
    if (intense) musicNote(arp * 2, 0.06, 'triangle', 0.013, 0, delay + 0.03);
  }
  // Pad lembut tiap awal bar.
  if (inBar === 0) musicNote(ch.notes[0] * 2, 0.6, 'sine', 0.019, 0, delay);
  // Melodi pentatonik (motif, transposisi oktaf tiap 2 bar).
  const deg = MUSIC_MOTIF[inBar];
  if (deg >= 0) {
    const f = MUSIC_SCALE[deg] * (bar % 2 === 0 ? 1 : 2);
    musicNote(f, 0.22, 'triangle', 0.029, 0, delay);
  }
  // Perkusi ringan.
  if (inBar === 0 || inBar === 8) thump(58, 0.14, 0.05, delay, bgmBus);
  if (inBar === 4 || inBar === 12) noiseF(0.06, 0.018, 'bandpass', 1800, 1.2, delay, bgmBus);
  if (inBar % 2 === 0) noiseF(0.02, 0.010, 'highpass', 6000, 0.7, delay, bgmBus);
  // Bioma Magma: bassline lebih agresif + kick lebih rapat.
  if (bm.id === 'magma_cavern') {
    if (inBar === 2 || inBar === 5 || inBar === 10 || inBar === 13) musicNote(ch.root / 2, 0.1, 'square', 0.056, 0, delay);
    if (inBar === 0 || inBar === 8) thump(50, 0.16, 0.06, delay, bgmBus);
  }
  // Bioma Es: arpeggio kristal tinggi.
  if (bm.id === 'frost_sanctum' && inBar % 2 === 0) {
    musicNote(ch.notes[(inBar / 2) % 3] * 4, 0.08, 'triangle', 0.013, 0, delay + 0.02);
  }
  // Boss: lapisan drum chiptune lebih rapat & tegang.
  if (boss) {
    if (inBar % 2 === 0) thump(52, 0.1, 0.05, delay, bgmBus);
    if (inBar === 4 || inBar === 12) noiseF(0.05, 0.02, 'bandpass', 2200, 1.1, delay, bgmBus);
    if (inBar === 14) noiseF(0.08, 0.025, 'highpass', 5200, 0.8, delay, bgmBus);
  }
}
function musicScheduler() {
  if (!musicOn || !AC) return;
  // Pemulihan lag (tab sempat tidak aktif): jangan menumpuk nada di masa lalu.
  if (musicNextTime < AC.currentTime - 0.25) musicNextTime = AC.currentTime + 0.05;
  // Jadwalkan 0,2 dtk ke depan; tempo dihitung ulang tiap langkah agar transisi mulus.
  while (musicNextTime < AC.currentTime + 0.2) {
    const delay = Math.max(0, musicNextTime - AC.currentTime);
    const active = G.state === 'playing' || G.state === 'shop' || G.state === 'paused' || G.state === 'levelup' || G.state === 'book';
    if (active) playMusicStep(musicStep, delay);
    musicStep = (musicStep + 1) % 64;
    musicNextTime += 60 / musicBpm() / 4; // 1/16 nada, tempo dinamis per bioma
  }
  musicTimer = setTimeout(musicScheduler, 60);
}
function startMusicInternal() {
  if (musicOn || !AC) return;
  musicOn = true;
  musicStep = 0;
  musicNextTime = AC.currentTime + 0.1;
  musicScheduler();
}
// Pastikan BGM hidup saat run dimulai (resume autoplay + mulai sequencer sekali).
export function startBGM() {
  if (!AC) return;
  if (AC.state === 'suspended') AC.resume();
  startMusicInternal();
}
export function stopMusic() {
  musicOn = false;
  if (musicTimer) { clearTimeout(musicTimer); musicTimer = null; }
}
// UI: buku terbuka & konfirmasi kartu upgrade.
export function sfxUiHover() {
  initAudio();
  // Spec: hover sangat pelan, durasi singkat.
  tone(600, 0.03, 'sine', 0.025 * UI_VOL, 0, 0, uiBus);
}
export function sfxUiClick() {
  initAudio();
  // Spec: klik tegas.
  tone(800, 0.06, 'square', 0.055 * UI_VOL, 600, 0, uiBus);
}
export function sfxPage() {
  noiseF(0.12, 0.07 * UI_VOL, 'highpass', 2400, 0.6, 0, uiBus);
  tone(300, 0.07, 'triangle', 0.04 * UI_VOL, 180, 0, uiBus);
}
export function sfxUpgrade() {
  if (playSample('up1s', 0.65)) return;
  [523.25, 659.25, 1046.5].forEach((f, i) => tone(f, 0.14, 'triangle', 0.1, 0, i * 0.05, uiBus));
  thump(110, 0.12, 0.08, 0, uiBus);
}
// Jingle awal gelombang; makin tinggi wave, makin tegang nadanya.
export function sfxWaveStart(n = 1) {
  initAudio();
  if (playSample('wave1s', 0.7)) return;
  const base = 360 + Math.min(n, 12) * 18;
  tone(base, 0.08, 'square', 0.08 * SFX_VOL, base * 1.4);
  tone(base * 1.5, 0.1, 'square', 0.07 * SFX_VOL, base * 2, 0.07);
  noiseF(0.1, 0.04, 'highpass', 3000, 0.8, 0.02);
}
// Game over: nada turun panjang + gemuruh rendah.
export function sfxGameOver() {
  initAudio();
  if (playSample('down2l', 0.8)) return;
  tone(600, 0.9, 'square', 0.12 * SFX_VOL, 60);
  tone(300, 0.9, 'triangle', 0.07 * SFX_VOL, 45, 0.05);
  thump(50, 0.5, 0.16, 0.1);
  noiseF(0.7, 0.05, 'lowpass', 900, 0.6, 0.08);
}
// Fanfare kemenangan saat boss dikalahkan.
export function sfxVictory() {
  initAudio();
  if (playSample('good3a', 0.8)) return;
  [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, 0.22, 'square', 0.1 * SFX_VOL, 0, 0.12 + i * 0.08));
  tone(261.63, 0.5, 'triangle', 0.05 * SFX_VOL, 0, 0.15);
  noiseF(0.4, 0.04, 'highpass', 3500, 0.8, 0.3);
}

// Tebasan pedang Spellblade: whoosh + metallic ring, makin berat per kombo.
export function sfxSlash(step = 1) {
  initAudio();
  const s = clamp(step, 1, 3);
  if (playSample('sweepUpSharp', 0.45, 1 + (s - 1) * 0.08)) return;
  noiseF(0.07 + s * 0.015, 0.05 + s * 0.012, 'highpass', 2200 + s * 400, 0.7);
  tone(620 + s * 120, 0.06 + s * 0.01, 'square', 0.05 + s * 0.01, 260);
  tone(1800 + s * 300, 0.05, 'triangle', 0.025, 2600);
  if (s >= 2) thump(110, 0.08, 0.05);
  if (s >= 3) {
    thump(70, 0.16, 0.1);
    noiseF(0.16, 0.05, 'bandpass', 900, 1.2, 0.02);
    tone(2400, 0.12, 'triangle', 0.03, 3200, 0.01);
  }
}

// Ganti stance elemen Spellblade: denting bilah singkat + nada khas per elemen.
const STANCE_TONES = { Q: [330, 0.08, 'sawtooth', 0.05, 520], W: [880, 0.09, 'triangle', 0.055, 1320], E: [196, 0.1, 'square', 0.05, 140], R: [660, 0.07, 'triangle', 0.05, 990] };
export function sfxStance(el = 'Q') {
  initAudio();
  const t = STANCE_TONES[el] || STANCE_TONES.Q;
  tone(t[0], t[1], t[2], t[3] * SFX_VOL, t[4]);
  tone(t[4], 0.06, 'sine', 0.03 * SFX_VOL, t[4] * 1.05, 0.03);
  noiseF(0.08, 0.035, 'highpass', 2600, 0.7);
}
// Fury penuh (3 bar): lonceng naik singkat.
export function sfxFuryFull() {
  initAudio();
  tone(660, 0.07, 'square', 0.05 * SFX_VOL, 880);
  tone(990, 0.12, 'square', 0.055 * SFX_VOL, 1320, 0.06);
  tone(1320, 0.18, 'triangle', 0.04 * SFX_VOL, 1760, 0.12);
}
// Weapon Finisher: ledakan berat + warna nada sesuai elemen stance.
export function sfxFinisher(el = 'Q') {
  initAudio();
  const f = el === 'W' ? 1320 : el === 'E' ? 140 : el === 'R' ? 880 : 420;
  noiseF(0.22, 0.075, 'highpass', el === 'R' ? 4200 : 2400, 0.7);
  tone(f, 0.18, el === 'E' ? 'square' : 'triangle', 0.075 * SFX_VOL, f * (el === 'E' ? 0.4 : 1.6));
  tone(f * 1.5, 0.22, 'sawtooth', 0.035 * SFX_VOL, f * 2.2, 0.05);
  thump(el === 'E' ? 58 : 84, el === 'E' ? 0.3 : 0.18, 0.14);
  noiseF(0.4, 0.05, 'bandpass', 700, 1.1, 0.04);
}
