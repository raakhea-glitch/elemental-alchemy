> **CATATAN (2026-12-18):** Proyek sudah dimigrasikan ke Vite + ES Module (`src/game/*.js`, state bersama `G`). Rencana ini dieksekusi pada struktur modular: `index.html` di bawah = modul terkait (audio -> `src/game/audio.js`, hitstop/shake -> `state.js`/`spells.js`/`entities.js`/`engine.js`, pop/combo -> `entities.js`/`renderer.js`/`ui.js`/`main.js`, buku -> `state.js`/`spells.js`/`ui.js`). Sudah dikerjakan dan tercatat di `ledger-tahap2.md`.

# Game Feel & Juice 2.0 + Buku Alkimia Hidup — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mempertebal juice (hitstop, shake, audio per slot, pop orb, aura, combo, angka besar) dan menjadikan Buku Alkimia koleksi persisten dengan hitungan pemakaian, bintang, progress bar, dan badge 34/34.

**Architecture:** Semua perubahan di `index.html` (single-file Canvas 2D). State kecil ditambahkan ke `player` (`pop[3]`) dan variabel modul (`comboN/comboT/comboPop/castSeq/castTier`, `bookUses/bookFound/bookCelebrated`). Fungsi baru: `sfxSlot`, `decayShake`, `noteRecipeUse`, `saveBook`, `topRecipes`. Tes regresi baru `ea-juice.js` (VM atas `ea-debug.html`, dengan mock `AudioContext` yang mencatat frekuensi osilator) dan screenshot deterministik `ea-shot-juice.py` via `ea_scene.py`.

**Tech Stack:** HTML5 Canvas 2D, JavaScript ES2020 tanpa library; Web Audio API prosedural (`tone`/`noise`); Node VM harness; PIL + Chrome headless untuk screenshot.

**Spec:** `docs/superpowers/specs/2026-12-17-game-feel-juice-design.md`

## Global Constraints

- Single file: `C:\Users\Advan\elemental-alchemy\index.html`; Canvas 2D; `imageSmoothingEnabled = false`; canvas 960×540; tanpa library eksternal.
- **Gameplay tidak berubah**: 34 resep kanonik (`ALL_KEYS`), `ENEMY_DEFS`, damage (tidak ada crit damage acak), wave, AI boss, windup/aim/ring, radius slam, cooldown, ekonomi XP.
- `tone()`/`noise()` hanya dipanggil dari event handler atau `update*`, TIDAK pernah dari `draw*`.
- `tone`/`noise` aman saat `AC` null atau `muted`.
- Semua animasi memakai `time`/`e.anim`; tidak ada `performance.now()` baru.
- Transform shake HANYA di dalam `ctx.save()/ctx.restore()` milik `render()`; `shake` harus selalu mencapai 0.
- Flash layar penuh (`flashScreen`) tetap HANYA untuk sihir besar (dikunci `ea-deep.js` T4); untuk 3-elemen pakai kilat lokal.
- Hitstop tidak pernah > `HITSTOP_MAX = 0.05` dan selalu luruh (tidak bisa mengunci game).
- UI bahasa Indonesia; desimal koma di teks; kode tetap titik.
- Edit `index.html` lewat skrip python dengan assertion `s.count(old) == 1` per penggantian; jalankan tool via subprocess (PowerShell tanpa `&&`/`||`).
- Tidak ada git di repo ini; tidak ada langkah commit.
- Verifikasi tiap task: ekstrak `<script>` → `node --check` (rc 0); `python make-debug.py`; lalu `ea-harness.js` (OK), `ea-deep.js` (`DEEP TEST OK`), `ea-deep-t2.js` (`DEEP T2 OK`), `ea-enemy.js` (`ENEMY TEST OK`), `ea-juice.js` (`JUICE TEST OK`).
- Semua file tes/harness di `C:\Users\Advan\AppData\Local\Temp\opencode\`.

## Review Focus

1. **Slot Kuali penuh (4× tekan)**: menekan Q/W/E/R ke-4 harus memicu "PENUH" + nada deny, bukan nada slot 4 atau suara slot 3 lagi.
2. **Cast saat cooldown**: `castSpell` yang ditolak `castCd` tidak boleh mencatat pemakaian buku, membuka jendela combo, atau memicu hitstop.
3. **localStorage rusak/tidak tersedia**: buku tetap jalan dengan nilai default; `saveBook` yang gagal tidak boleh menghentikan game.
4. **Badge 34/34 hanya sekali**: simpanan yang sudah `celebrated` tidak memunculkan badge lagi.
5. **Hitstop/shake saat pause atau gameover**: tidak boleh menggeser layar permanen atau membekukan game; `shake` kembali 0 dan `hitStop` luruh.

---

### Task 1: Audio pitch escalation per slot + cast bertingkat

**Files:**
- Modify: `index.html` (blok SFX ~130–160, `queueElement` ~1135)
- Create: `Temp\opencode\ea-juice.js` (boilerplate + mock AudioContext + T1)

**Interfaces:**
- Consumes: `tone(freq, dur, type, vol, slideTo, delay)`, `noise(dur, vol, freq, q, delay)`, `initAudio`, `clamp`, `player.queue`.
- Produces: `const SLOT_NOTES = [523.25, 659.25, 783.99];` dan `function sfxSlot(el, slot)`; `sfxCast(els)` baru (bertingkat); `sfxElement` dihapus (tidak ada pemanggil lain). `ea-juice.js` dengan mock `AudioContext` (`audioLog.freqs`) dan harness `run/key/cast/ok`.

- [ ] **Step 1: Buat `ea-juice.js` (boilerplate + T1, gagal dulu)**

Salin boilerplate `ea-deep-t2.js` baris 1–105 (mock canvas/ctx, `step`, `key`, `keyUp`, `mouseMove`, `cast`, `run`, `ok`, `startGame`, lalu `step(3); key('Enter'); step(5);`). Sebelum `vm.createContext(sandbox)`, tambahkan mock AudioContext ke `sandbox`:

```js
const audioLog = { freqs: [] };
class Param {
  constructor(v, onSet) { this.value = v; this.onSet = onSet || null; }
  setValueAtTime(v) { this.value = v; if (this.onSet) this.onSet(v); }
  exponentialRampToValueAtTime(v) { this.value = v; }
  linearRampToValueAtTime(v) { this.value = v; }
}
class MockOsc {
  constructor() { this.type = 'sine'; this.frequency = new Param(0, v => audioLog.freqs.push(v)); }
  connect() {}
  start() {}
  stop() {}
}
class MockGain { constructor() { this.gain = new Param(1); } connect() {} }
class MockAC {
  constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 44100; this.destination = {}; }
  resume() {}
  createOscillator() { return new MockOsc(); }
  createGain() { return new MockGain(); }
  createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
  createBufferSource() { return { buffer: null, connect() {}, start() {}, stop() {} }; }
  createBiquadFilter() { return { type: 'bandpass', frequency: { value: 0 }, Q: { value: 0 }, connect() {} }; }
}
windowObj.AudioContext = MockAC;
```

Lalu blok T1:

```js
// =====================================================================
// T1: audio pitch escalation per slot + cast bertingkat
// =====================================================================
{
  windowObj.__clearWave();
  audioLog.freqs.length = 0;
  key('KeyQ'); // slot 1
  ok(audioLog.freqs.includes(523.25), 'T1 slot 1 = C5', audioLog.freqs.slice());
  key('KeyQ'); // slot 2
  ok(audioLog.freqs.includes(659.25), 'T1 slot 2 = E5', audioLog.freqs.slice());
  key('KeyQ'); // slot 3
  ok(audioLog.freqs.includes(783.99), 'T1 slot 3 = G5', audioLog.freqs.slice());
  // slot 4 ditolak: tidak ada nada slot lagi, tapi nada deny rendah
  audioLog.freqs.length = 0;
  key('KeyR');
  ok(audioLog.freqs.length > 0 && audioLog.freqs.every(f => f === 140), 'T1 tekan ke-4 hanya memutar nada deny', audioLog.freqs.slice());
  key('KeyC'); // kosongkan
  run(20, 50);
  // cast 3 elemen: chord penuh + sub bass (130,81 unik untuk tier 3)
  audioLog.freqs.length = 0;
  cast('QQQ');
  const chord = [523.25, 659.25, 783.99].every(f => audioLog.freqs.includes(f));
  ok(chord, 'T1 cast 3 elemen memutar chord C5-E5-G5', audioLog.freqs.slice());
  ok(audioLog.freqs.includes(130.81), 'T1 cast 3 elemen memutar sub bass', audioLog.freqs.slice());
  run(20, 50);
  // cast 2 elemen: nada 392 (unik tier 2), tanpa sub bass
  audioLog.freqs.length = 0;
  cast('QQ');
  ok(audioLog.freqs.includes(392), 'T1 cast 2 elemen memutar nada tebal', audioLog.freqs.slice());
  ok(!audioLog.freqs.includes(130.81), 'T1 cast 2 elemen tanpa sub bass', audioLog.freqs.slice());
  run(20, 50);
  // cast 1 elemen: nada 520 (unik tier 1), tanpa 392
  audioLog.freqs.length = 0;
  cast('Q');
  ok(audioLog.freqs.includes(520), 'T1 cast 1 elemen memutar blip tajam', audioLog.freqs.slice());
  ok(!audioLog.freqs.includes(392), 'T1 cast 1 elemen bukan nada tebal', audioLog.freqs.slice());
  run(20, 50);
}
```

- [ ] **Step 2: Jalankan `ea-juice.js` → gagal**

Run: `node ea-juice.js` (cwd `Temp\opencode`).
Expected: FAIL `T1 slot 1 = C5` (sfxElement lama tidak memakai 523,25).

- [ ] **Step 3: Implementasi di `index.html`**

Ganti `function sfxElement(el) { ... }` (seluruh fungsi) dengan:

```js
// Nada slot Kuali: C5 (Do), E5 (Mi), G5 (Sol).
const SLOT_NOTES = [523.25, 659.25, 783.99];
function sfxSlot(el, slot) {
  initAudio();
  const f = SLOT_NOTES[clamp(slot, 0, 2)];
  if (el === 'Q') { tone(f, 0.09, 'sawtooth', 0.16, f * 1.55); noise(0.07, 0.08, 2200, 2); }
  else if (el === 'W') { tone(f, 0.11, 'sine', 0.18, f * 0.58); tone(f * 1.5, 0.07, 'sine', 0.08, f, 0.03); }
  else if (el === 'E') { tone(f * 0.18, 0.12, 'square', 0.18, f * 0.10); noise(0.09, 0.12, 300, 1.2); }
  else { tone(f * 1.68, 0.1, 'triangle', 0.12, f * 2.86); noise(0.1, 0.06, 3000, 0.8); }
  tone(f * 2, 0.06, 'triangle', 0.05, 0, 0.01);
}
```

Di `queueElement`: `sfxElement(el);` diganti `sfxSlot(el, player.queue.length - 1);` (dipanggil setelah `player.queue.push(el)`).

Ganti `function sfxCast(els) {...}` dengan:

```js
function sfxCast(els) {
  initAudio();
  const n = els.length;
  if (n >= 3) {
    [523.25, 659.25, 783.99].forEach((f, i) => tone(f, 0.16, 'square', 0.09, f * 1.02, i * 0.025));
    tone(130.81, 0.24, 'sawtooth', 0.10, 65, 0);
    noise(0.22, 0.12, 1400, 0.8);
    noise(0.18, 0.07, 500, 1.4, 0.05);
  } else if (n === 2) {
    tone(392, 0.12, 'square', 0.10, 700);
    tone(587, 0.10, 'triangle', 0.07, 900, 0.02);
    noise(0.14, 0.10, 900, 1.1);
  } else {
    tone(520, 0.08, 'square', 0.12, 900);
    noise(0.08, 0.08, 1200, 1.2);
  }
}
```

- [ ] **Step 4: Verifikasi**

Run: `node --check` (rc 0), `python make-debug.py`, `node ea-juice.js` (rc 0), lalu `ea-harness.js`, `ea-deep.js`, `ea-deep-t2.js`, `ea-enemy.js` (semua lulus).
Expected: T1 lulus; suite lama tetap OK.

---

### Task 2: Hitstop & screen shake dinamis

**Files:**
- Modify: `index.html` (`addHitStop` ~629, `castImpact` ~1175, `damageEnemy` ~826, `update` decay ~1571 & ~1599, `castSpell` ~1309)
- Modify: `Temp\opencode\make-debug.py` (hook `__shake`)
- Modify: `Temp\opencode\ea-juice.js` (T2)

**Interfaces:**
- Consumes: `hitStop`, `shake`, `camKickX/Y`, `zoomPunch`, `addHitStop(t)`.
- Produces: `const HITSTOP_MAX = 0.05;`, `function decayShake(dt)`, `let castSeq = 0;`; `castImpact` memakai hitstop per tier + shake proporsional; `damageEnemy` memberi hitstop 0,02 sekali per cast saat kena boss/elite (`e.hsCast !== castSeq`); hook `__shake = () => shake;`.

- [ ] **Step 1: Hook debug**

Di `make-debug.py`, tambah sebelum `"""` penutup: `window.__shake = () => shake;`.

- [ ] **Step 2: Tambah T2 ke `ea-juice.js` (gagal dulu)**

```js
// =====================================================================
// T2: hitstop & shake dinamis
// =====================================================================
{
  windowObj.__clearWave(); windowObj.__god(true);
  run(20, 50);
  cast('Q');
  const hs1 = windowObj.__dbg().hs, sh1 = windowObj.__shake();
  run(20, 50);
  cast('QQ');
  const hs2 = windowObj.__dbg().hs, sh2 = windowObj.__shake();
  run(20, 50);
  cast('QQQ');
  const hs3 = windowObj.__dbg().hs, sh3 = windowObj.__shake();
  ok(hs1 < hs2 && hs2 < hs3, 'T2 hitstop naik per tier', { hs1, hs2, hs3 });
  ok(hs3 <= 0.05 + 1e-9, 'T2 hitstop maksimal 50 ms', hs3);
  ok(sh1 < sh3 && sh2 < sh3, 'T2 shake proporsional tier', { sh1, sh2, sh3 });
  run(40, 50);
  ok(windowObj.__shake() === 0, 'T2 shake kembali 0', windowObj.__shake());
  ok(windowObj.__dbg().hs === 0, 'T2 hitstop luruh', windowObj.__dbg().hs);
}
```

- [ ] **Step 3: Jalankan → gagal**

Expected: FAIL `T2 hitstop naik per tier` (nilai lama 0,02 / 0,032 / 0,044 masih naik tapi batas 50 ms belum dijamin; kegagalan utama ada di hook `__shake` belum ada di ea-debug.html). Setelah hook dibuat, kegagalan yang diharapkan adalah `T2 shake proporsional tier` bila formula belum diubah.

- [ ] **Step 4: Implementasi di `index.html`**

1. Di dekat `addHitStop`: `const HITSTOP_MAX = 0.05;` dan helper:
```js
function decayShake(dt) { shake *= Math.pow(0.0015, dt); if (shake < 0.05) shake = 0; }
```
Juga `let castSeq = 0;` di dekat `stats`.
2. `castImpact`: ganti baris `addHitStop(0.02 + (tier - 1) * 0.012 + (els.includes('E') ? 0.008 : 0) + (big ? 0.02 : 0));` dengan:
```js
  const hsBase = tier >= 3 ? 0.045 : tier === 2 ? 0.028 : 0.015;
  addHitStop(Math.min(HITSTOP_MAX, hsBase + (big ? 0.02 : 0)));
  shake = Math.max(shake, tier * 2.2 + (big ? 4 : 0));
```
3. `damageEnemy`, di dalam `if (!opts.dot) { ... }` setelah `e.hurtDir = ...`:
```js
    if ((e.boss || e.elite) && e.hsCast !== castSeq) { e.hsCast = castSeq; addHitStop(0.02); }
```
4. `castSpell`: setelah `player.queue.length = 0;` tambah `castSeq++;`.
5. Ganti KEDUA baris `shake = Math.max(0, shake - dt * 40);` (cabang hitStop dan cabang playing) dengan `decayShake(dt);`.

- [ ] **Step 5: Verifikasi**

Run: `node --check`; `python make-debug.py`; `node ea-juice.js` (T1–T2 lulus); semua suite lama (khususnya `ea-deep-t2.js` yang mengunci timing) tetap OK.

---

### Task 3: Pop orb, aura 3-slot, combo counter, angka 3-elemen

**Files:**
- Modify: `index.html` (`createPlayer` ~637, `queueElement` ~1135, `updatePlayer` ~1607, `castSpell` ~1309, `damageEnemy` ~821, `update` ~1574, `drawPlayer` ~2540 & orbs ~2576, `drawHUD` orbs ~3800)
- Modify: `Temp\opencode\make-debug.py` (hook `__pop`, `__combo`)
- Modify: `Temp\opencode\ea-juice.js` (T3)

**Interfaces:**
- Consumes: `castSeq` (Task 2), `floatText`, `hitSpark`, `shockRing`, `label`, `time`.
- Produces: field `player.pop = [0,0,0]`; variabel modul `comboN`, `comboT`, `comboPop`, `castTier`; hook `__pop = () => player ? player.pop.slice() : [];`, `__combo = () => ({ n: comboN, t: +comboT.toFixed(3) });`.

- [ ] **Step 1: Hook debug**

Di `make-debug.py` tambah: `window.__pop = () => player ? player.pop.slice() : [];` dan `window.__combo = () => ({ n: comboN, t: +comboT.toFixed(3) });`.

- [ ] **Step 2: Tambah T3 ke `ea-juice.js` (gagal dulu)**

```js
// =====================================================================
// T3: pop orb, combo
// =====================================================================
{
  windowObj.__clearWave(); windowObj.__god(true);
  key('KeyQ'); key('KeyW'); key('KeyE');
  const pop = windowObj.__pop();
  ok(pop[0] > 0 && pop[1] > 0 && pop[2] > 0, 'T3 pop orb terisi per slot', pop);
  run(5, 50);
  ok(windowObj.__pop().every(v => v === 0), 'T3 pop luruh', windowObj.__pop());
  key('KeyC');
  // combo: jendela terbuka saat cast, terisi oleh hit
  run(20, 50);
  cast('QW');
  const c0 = windowObj.__combo();
  ok(c0.t > 0, 'T3 cast membuka jendela combo', c0);
  windowObj.__spawnAt('slime', 440, 400); windowObj.__spawnAt('slime', 460, 400); windowObj.__spawnAt('slime', 480, 400);
  run(16, 50);
  windowObj.__hit(0, 1, {}); windowObj.__hit(1, 1, {}); windowObj.__hit(2, 1, {});
  const c1 = windowObj.__combo();
  ok(c1.n >= 3, 'T3 combo menghitung 3 hit', c1);
  run(20, 50);
  ok(windowObj.__combo().n === 0, 'T3 combo reset setelah jendela habis', windowObj.__combo());
  windowObj.__clearWave();
}
```

- [ ] **Step 3: Jalankan → gagal**

Expected: FAIL `T3 pop orb terisi per slot` (pop belum ada).

- [ ] **Step 4: Implementasi di `index.html`**

1. `createPlayer`: tambah `pop: [0, 0, 0],` (setelah `queue: []`).
2. `updatePlayer`: dekat `p.castKick = ...` tambah `for (let i = 0; i < 3; i++) p.pop[i] = Math.max(0, p.pop[i] - dt);`.
3. `queueElement`: setelah `player.queue.push(el);` tambah `player.pop[player.queue.length - 1] = 0.18;`.
4. Variabel modul (dekat `castSeq`): `let comboN = 0, comboT = 0, comboPop = 0, castTier = 0;`.
5. `castSpell`: setelah `castSeq++;` tambah `castTier = els.length; comboN = 0; comboT = 0.8; comboPop = 0;`.
6. `damageEnemy` (non-DoT, setelah combo hitstop dari Task 2) tambah:
```js
    comboN++;
    comboT = 0.8;
    comboPop = 1;
    const big3 = castTier >= 3;
    if (big3) { hitSpark(e.x, e.y, opts.kind || 'fire', rand(0, TAU), 1.4); shockRing(e.x, e.y, 14, '#fff2c0'); }
```
dan ubah baris `floatText(...)` non-DoT menjadi:
```js
    floatText(e.x + rand(-4, 4), e.y - e.r - 6, dmg, big3 ? '#fff2c0' : (opts.color || '#ffe9a8'), (opts.big ? 14 : 11) + (big3 ? 2 : 0));
```
Catatan: `big3` dideklarasikan sebelum `floatText` dipakai.
7. `update` cabang `state === 'playing'` (dekat decay shake): `if (comboT > 0) { comboT = Math.max(0, comboT - dt); if (comboT === 0) comboN = 0; } comboPop = Math.max(0, comboPop - dt * 4);`.
8. `drawPlayer`, setelah loop orb atas kepala:
```js
  if (p.queue.length >= 3) {
    const pu = 0.6 + Math.sin(time * 6) * 0.4;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba('#ffe9a8', 0.25 + pu * 0.2);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(p.x, p.y - 6, 26 + pu * 4, 0, TAU); ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = time * 3 + i * TAU / 4;
      ctx.fillStyle = i % 2 ? '#ffe9a8' : '#e8c46a';
      ctx.fillRect(Math.round(p.x + Math.cos(a) * (30 + pu * 4)), Math.round(p.y - 6 + Math.sin(a) * 14), 2, 2);
    }
    ctx.restore();
  }
  if (comboN >= 3 && comboT > 0) {
    const k = Math.min(1, comboPop);
    label('COMBO x' + comboN, p.x, p.y - 58 - k * 6, 10 + Math.round(k * 3), '#ffd166', 'center');
  }
```
9. Orb atas kepala: `drawOrb(..., 6 * (1 + 0.35 * Math.max(0, (p.pop[i] || 0)) / 0.18));` dan HUD: `drawOrb(x, sy, p.queue[i] || null, 17 * (1 + 0.35 * Math.max(0, (p.pop[i] || 0)) / 0.18));`.

- [ ] **Step 5: Verifikasi**

Run: `node --check`; `python make-debug.py`; `node ea-juice.js`; semua suite lama (khususnya `ea-enemy.js` T2 hurt & T5 shockwave harus tetap lulus).

---

### Task 4: Buku resep hidup (pemakaian, bintang, progress bar, badge)

**Files:**
- Modify: `index.html` (boot ~630, `castSpell` ~1309, `drawBook` ~3905)
- Modify: `Temp\opencode\make-debug.py` (hook `__book`, `__banner`, `__allKeys`)
- Modify: `Temp\opencode\ea-juice.js` (T4)

**Interfaces:**
- Consumes: `ALL_KEYS`, `found`, `banner`, `sfxDiscover`, `localStorage`.
- Produces: `let bookUses = {}`, `let bookFound = new Set()`, `let bookCelebrated = false`; `function saveBook()`, `function noteRecipeUse(key)`, `function topRecipes(n)` (array KEY terurut pemakaian lalu urutan ALL_KEYS); hook `__book = () => ({ uses: Object.assign({}, bookUses), found: bookFound.size, celebrated: bookCelebrated });`, `__banner = () => banner ? banner.title : '';`, `__allKeys = () => ALL_KEYS.slice();`.

- [ ] **Step 1: Hook debug**

Di `make-debug.py` tambah:
```js
window.__book = () => ({ uses: Object.assign({}, bookUses), found: bookFound.size, celebrated: bookCelebrated });
window.__banner = () => banner ? banner.title : '';
window.__allKeys = () => ALL_KEYS.slice();
```

- [ ] **Step 2: Tambah T4 ke `ea-juice.js` (gagal dulu)**

Sebelum `vm.createContext`, ganti mock `localStorageObj` dengan yang menyimpan:
```js
const bookStore = {};
const localStorageObj = {
  getItem(k) { return k in bookStore ? bookStore[k] : null; },
  setItem(k, v) { bookStore[k] = String(v); }
};
```

```js
// =====================================================================
// T4: buku resep hidup
// =====================================================================
{
  windowObj.__clearWave(); windowObj.__god(true);
  run(30, 50);
  cast('QW');
  run(10, 50);
  const b1 = windowObj.__book();
  ok((b1.uses['QW'] || 0) >= 1, 'T4 pemakaian resep tercatat', b1);
  ok(b1.found >= 1, 'T4 resep masuk koleksi', b1);
  ok(JSON.parse(bookStore['ea_book']).uses['QW'] >= 1, 'T4 tersimpan ke localStorage', bookStore['ea_book']);
  // cast saat cooldown tidak menambah pemakaian
  cast('QR');
  const u1 = (windowObj.__book().uses['QR'] || 0);
  cast('QR');
  const u2 = (windowObj.__book().uses['QR'] || 0);
  ok(u2 === u1, 'T4 cast saat cooldown tidak menambah pemakaian', { u1, u2 });
  key('KeyC');
  run(10, 50);
  // localStorage gagal tulis → game tetap jalan
  const oldSet = localStorageObj.setItem;
  localStorageObj.setItem = () => { throw new Error('penuh'); };
  cast('QE'); run(10, 50);
  ok(windowObj.__dbg().state === 'playing', 'T4 localStorage gagal tidak menghentikan game', windowObj.__dbg().state);
  localStorageObj.setItem = oldSet;
  // kumpulkan semua 34 → badge sekali
  for (const k of windowObj.__allKeys()) { cast(k); run(10, 50); }
  const b2 = windowObj.__book();
  ok(b2.found === 34, 'T4 semua 34 resep terkumpul', b2);
  ok(windowObj.__banner() === 'SEMUA RESEP LENGKAP!', 'T4 badge perayaan muncul', windowObj.__banner());
  ok(b2.celebrated === true, 'T4 flag celebrated tersimpan', b2);
  ok(JSON.parse(bookStore['ea_book']).celebrated === true, 'T4 celebrated ada di localStorage');
  // badge tidak muncul dua kali
  run(120, 50);
  cast('QW');
  run(10, 50);
  ok(windowObj.__banner() !== 'SEMUA RESEP LENGKAP!', 'T4 badge tidak muncul dua kali', windowObj.__banner());
  windowObj.__clearWave();
}
console.log('JUICE TEST OK');
```

Catatan: `cast(k)` untuk semua `ALL_KEYS` memerlukan `waveCooldown` tinggi (`__clearWave` sudah melakukannya) dan `run(10, 50)` antar cast agar `castCd` (0,34 dtk) habis.

- [ ] **Step 3: Jalankan → gagal**

Expected: FAIL `T4 pemakaian resep tercatat` (bookUses belum ada).

- [ ] **Step 4: Implementasi di `index.html`**

1. Boot (dekat `bestWave`), tambah:
```js
let bookUses = {}, bookCelebrated = false;
let bookFound = new Set();
try {
  const raw = JSON.parse(localStorage.getItem('ea_book') || '{}');
  bookUses = raw.uses || {};
  bookFound = new Set(raw.found || []);
  bookCelebrated = !!raw.celebrated;
} catch (e) { /* abaikan */ }
function saveBook() {
  try { localStorage.setItem('ea_book', JSON.stringify({ uses: bookUses, found: Array.from(bookFound), celebrated: bookCelebrated })); } catch (e) { /* abaikan */ }
}
function noteRecipeUse(key) {
  bookUses[key] = (bookUses[key] || 0) + 1;
  if (!bookFound.has(key)) {
    bookFound.add(key);
    if (bookFound.size >= ALL_KEYS.length && !bookCelebrated) {
      bookCelebrated = true;
      banner = { title: 'SEMUA RESEP LENGKAP!', sub: 'Koleksi alkemis 34 / 34', t: 4 };
      sfxDiscover();
    }
  }
  saveBook();
}
function topRecipes(n) {
  return ALL_KEYS.filter(k => (bookUses[k] || 0) > 0)
    .sort((a, b) => (bookUses[b] - bookUses[a]) || (ALL_KEYS.indexOf(a) - ALL_KEYS.indexOf(b)))
    .slice(0, n);
}
```
2. `castSpell`: setelah `if (isNew) { ... }` (blok banner resep baru) tambah `noteRecipeUse(key);`.
3. `drawBook`:
   - Ganti baris `label(found.size + ' / 34 RESEP DITEMUKAN', ...)` dengan teks `label('DITEMUKAN: ' + bookFound.size + ' / 34', W / 2, r.y + 56, 10, 'rgba(200,210,240,0.65)', 'center');` plus progress bar:
```js
  const pbW = 220, pbX = W / 2 - pbW / 2, pbY = r.y + 62;
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(pbX, pbY, pbW, 6);
  ctx.fillStyle = '#e8c46a';
  ctx.fillRect(pbX, pbY, pbW * Math.min(1, bookFound.size / 34), 6);
  ctx.strokeStyle = 'rgba(224,179,76,0.4)';
  ctx.strokeRect(pbX + 0.5, pbY + 0.5, pbW - 1, 5);
```
   - Di dalam `ALL_KEYS.forEach`: `const known = bookFound.has(k);` (ganti `found.has(k)`), dan untuk yang known tambahkan `xN` serta bintang:
```js
        const uses = bookUses[k] || 0;
        if (uses > 0) label('x' + uses, x + cellW - 18, y + 12, 9, 'rgba(200,210,240,0.6)', 'right');
        if (top3.has(k)) label('★', x + cellW - 18, y + 25, 10, '#ffd166', 'right');
```
   dengan `const top3 = new Set(topRecipes(3));` dihitung sekali di awal fungsi (sebelum blok tab resep).
   Catatan: `top3` hanya relevan untuk tab resep; hitung di dalam cabang `else`.

- [ ] **Step 5: Verifikasi**

Run: `node --check`; `python make-debug.py`; `node ea-juice.js` → `JUICE TEST OK`; semua suite lama lulus (khususnya `ea-deep.js` T-buku yang memakai `found` per-run).

---

### Task 5: Screenshot deterministik, regresi penuh, ledger

**Files:**
- Create: `Temp\opencode\ea-shot-juice.py`
- Modify: `docs/superpowers/plans/ledger-tahap2.md`

- [ ] **Step 1: Buat `ea-shot-juice.py`**

Pola sama dengan `ea-shot-enemy.py`: `import ea_scene`, `src = open(Temp/opencode/ea-debug.html).read()`, `START = "key('Enter'); __adv(3); __god(true); __clearWave();"`, helper `shot(name, js)`.
Scene:
- `orb-aura`: `__movePlayer(440, 330); key('KeyQ'); key('KeyW'); key('KeyE'); __adv(0);`
- `book-stats`: `__movePlayer(440, 330); for (const k of ['QW','QR','QW','QQ','QW','QE','QR','QQQ']) { __cast(k); __adv(10, 0.05); } key('Tab'); __adv(0);`
- `book-badge`: `for (const k of __allKeys()) { __cast(k); __adv(10, 0.05); } key('Tab'); __adv(0);`
- `combo`: `__movePlayer(480, 420); __spawnAt('slime', 400, 400); __spawnAt('slime', 430, 390); __spawnAt('slime', 460, 410); __spawnAt('slime', 490, 395); __adv(16, 0.05); __cast('QQQ'); __adv(2, 0.05);`
  (bila combo tidak muncul karena spell tidak mengenai, ganti cast dengan `__blast(); __adv(1, 0.05);` setelah cast untuk memaksa hit dari cast yang sama).
- Gabungkan sheet: orb-aura + combo ke `sheet-j-a.png` (box `(300, 200, 900, 560)`, scale 1.5, cols 2), book-stats + book-badge ke `sheet-j-book.png`.
- Baca kedua sheet, cek: aura 3-slot tampak, pop orb, "COMBO xN" terbaca, buku menampilkan `xN`, `★`, progress bar terisi; badge 34/34 tampil.

- [ ] **Step 2: Verifikasi akhir**

Run berurutan di `Temp\opencode`: `node --check` ekstrak script (rc 0); `python make-debug.py`; `node ea-harness.js` 2× (`OK: skrip berjalan, 34 cast diuji, 400 frame simulasi tanpa error.`); `node ea-deep.js` (`DEEP TEST OK`); `node ea-deep-t2.js` (`DEEP T2 OK`); `node ea-enemy.js` (`ENEMY TEST OK`); `node ea-juice.js` (`JUICE TEST OK`); `python ea-shot-juice.py`.

- [ ] **Step 3: Perbarui ledger**

Tambah bagian `=== Putaran Game Feel & Juice 2.0 + Buku Alkimia Hidup — 2026-12-18 ===` ke `docs/superpowers/plans/ledger-tahap2.md`: daftar fitur per area (hitstop/shake, audio slot, pop orb/aura/combo, buku persisten xN/★/progress/badge), hasil tes, dan penegasan gameplay tidak berubah.

- [ ] **Step 4: Laporan akhir ke user**

Ringkas dalam bahasa Indonesia: fitur per area, hasil verifikasi, dan catatan bahwa statistik buku tersimpan lintas-run (localStorage `ea_book`).
