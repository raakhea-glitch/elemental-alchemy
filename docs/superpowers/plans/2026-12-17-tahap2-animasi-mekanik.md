# Tahap 2 — Rasa Pertarungan & Mekanik Hidup: Rencana Implementasi

> **Untuk pelaksana:** pakai `executing-plans` untuk mengerjakan rencana ini tugas demi tugas. Langkah memakai kotak centang (`- [ ]`).

**Goal:** Membuat pertarungan Elemental Alchemy lebih hidup dan mudah dibaca (ancang-ancang, portal spawn, status, kematian, umpan balik layar) lalu menambah variasi mekanik (spawn bertahap, modifier gelombang, 4 kartu upgrade gaya main, tab Reaksi di Buku).

**Architecture:** Semua perubahan di satu berkas `elemental-alchemy/index.html` (IIFE). Tahap A menambah state visual + field entitas (`spawnT`, `aimT`, `windupMax`, `ghosts`, `dashTrail`, `screenFlash`). Tahap B menambah `spawnQueue`, `waveMod` + `WAVE_MODS`, `player.upgrades` (Set) + 4 kartu `once`, dan `bookTab` + `REACTION_GUIDE`. Semua pengali musuh (elite, modifier) dihitung di satu tempat: `spawnEnemy(type, x, y, waveN, opts)`.

**Tech Stack:** HTML5 Canvas 2D, JavaScript ES2017 dalam satu `<script>`, Web Audio. Tanpa library.

**Spec:** `docs/2026-12-17-desain-tahap2-animasi-mekanik.md`

## Global Constraints

- Satu berkas: `C:\Users\Advan\elemental-alchemy\index.html`. Tanpa aset/library eksternal. `imageSmoothingEnabled = false`.
- 34 resep kanonik (`ALL_KEYS`) tidak berubah. Kontrol tidak berubah: mouse gerak/bidik, QWER elemen, Spasi cast, Shift dash, C hapus, Tab Buku, P/Esc jeda, M mute, 1/2/3 pilih kartu.
- Tempo: jeda cast `0.34 * castCdMul`, musuh per gelombang maks 10 (modifier boleh sampai 12), istirahat antar gelombang 4 dtk, imp menembak tiap 2.4–3.4 dtk, boss ring 3.6 dtk / summon 7 dtk / slam 5.2 dtk.
- UI bahasa Indonesia. Angka desimal pakai koma di teks UI (`0,7 dtk`, `×1,35`).
- Repo bukan git: tidak ada langkah commit. Tiap tugas berakhir dengan **Cek cepat**:
  ```powershell
  python -c "import re,pathlib; s=pathlib.Path(r'C:\Users\Advan\elemental-alchemy\index.html').read_text(encoding='utf-8'); pathlib.Path(r'C:\Users\Advan\AppData\Local\Temp\opencode\ea-check.js').write_text(re.search(r'<script>([\s\S]*)</script>', s).group(1), encoding='utf-8')"
  node --check "C:\Users\Advan\AppData\Local\Temp\opencode\ea-check.js"
  node "C:\Users\Advan\AppData\Local\Temp\opencode\ea-harness.js"
  ```
  Lulus bila `node --check` tanpa keluaran error dan harness mencetak `OK: skrip berjalan, 34 cast diuji, 400 frame simulasi tanpa error.`
- Setelah mengubah `index.html`, salinan `ea-debug.html` basi: jalankan `python "C:\Users\Advan\AppData\Local\Temp\opencode\make-debug.py"` sebelum `node "...\ea-deep.js"`.
- Kunci kanonik reaksi & warna: `UAP!` `#bfe4ff`, `BEKU!` `#a5d8ff`, `PECAH!` `#ffd166`, `BARA!` `#ffb347`.

## Review Focus

1. Musuh di portal (`spawnT > 0`): tidak bisa dilukai/diberi status, tidak kontak pemain, tidak mendorong musuh lain; gelombang tidak boleh dianggap selesai selama `spawnQueue` masih berisi, dan tidak boleh macet setelah antrean habis.
2. Zona/vortex/ledakan tidak melukai, menarik, atau memicu reaksi pada musuh `spawnT > 0`.
3. Modifier: jumlah musuh tetap 3–12; `elite` dijamin tepat di indeks acak (bukan boss); tidak muncul di gelombang 1, 2, dan kelipatan 5; modifier yang sama tidak muncul dua gelombang berturut-turut.
4. `startRun` ulang setelah game over mengosongkan `spawnQueue`, `waveMod`, `lastModId`, `ghosts`, `screenFlash`, `bookTab`, `upgrades`, `dashTrail`.
5. Kartu `once` tidak ditawarkan dua kali; level-up beruntun saat kartu tersisa < 3 tidak crash.

---

## Task 1: Portal spawn & spawnQueue bertahap

**Files:** Modify `elemental-alchemy/index.html` (STATE/ENTITAS, `spawnEnemy`, `updateWaves`, `startWave`, `updateEnemies`, `damageEnemy`, `applyStatus`, `update`, `startRun`). Test: temp `ea-deep.js` + `make-debug.py`.

**Interfaces:**
- Consumes: `enemies`, `spawnPosition()`, `ARENA`, `wave`, `waveCooldown`, `updateWaves(dt)` yang ada.
- Produces:
  - global `let spawnQueue = [];` (entri `{ type, x, y, waveN, opts, t }`).
  - `spawnEnemy(type, x, y, waveN = wave, opts = {})` → `Enemy | null`. `opts = { elite=false, hpMul=1, speedMul=1, xpMul=1, delay=0, spawnT }`; bila `delay > 0` dorong ke `spawnQueue` dengan `t = delay` dan kembalikan `null`. `spawnT` bawaan `type === 'boss' ? 1.2 : 0.7`. Field baru pada musuh: `spawnT`, `maxSpawnT`, `squash: 0`.
  - `updateSpawnQueue(dt)`.

- [ ] **Step 1: Perbarui `make-debug.py`** — tambah ke `window.__dbg()`: `spawnQ: spawnQueue.length`, `spawning: enemies.filter(e => e.spawnT > 0).length`. Tambah hook: `window.__spawn = (type) => spawnEnemy(type, ARENA.x + 120, ARENA.y + 200, wave);`, `window.__enemies = () => enemies.map(e => ({ type: e.type, hp: e.hp, x: e.x, y: e.y, spawnT: e.spawnT, elite: !!e.elite }));`, `window.__blast = () => explode(player.x, player.y, 2000, 100, 'fire');`.

- [ ] **Step 2: Tulis uji gagal di `ea-deep.js`** (setelah `dbg('start')`), lalu jalankan `python make-debug.py; node ea-deep.js` dan pastikan gagal:
  ```js
  windowObj.__forceWave(1);
  let w = windowObj.__dbg();
  if (w.enemies !== 0 || w.spawnQ === 0) throw new Error('wave 1 harus masuk antrean');
  step(2); windowObj.__blast(); let es = windowObj.__enemies();
  if (es.some(e => e.spawnT > 0 && e.hp < ENEMY_FULL_HP)) throw new Error('musuh portal terlukai');
  ```
  (`ENEMY_FULL_HP` cukup dicek dengan membandingkan hp sebelum/sesudah `__blast()`.)
  Uji kedua: tunggu 5 dtk (`step(100, 50)`) → `dbg().spawnQ === 0` dan `enemies > 0`; lalu `step(200, 50)` → gelombang 2 otomatis mulai (`wave >= 2`).

- [ ] **Step 3: Implementasi**
  - `spawnEnemy`: tanda tangan baru; di awal `if (opts.delay > 0) { spawnQueue.push({ type, x, y, waveN, opts, t: opts.delay }); return null; }`. Hitung `hp = d.hp * hpScale * (opts.hpMul || 1)`, `speed = base * (opts.speedMul || 1)`, `xp = d.xp * (opts.xpMul || 1)`; boss override seperti sekarang; elite (`opts.elite && type !== 'boss'`): `hp *= 2.2`, `speed *= 1.1`, `xp *= 3`. `e.maxSpawnT = e.spawnT = opts.spawnT ?? (type === 'boss' ? 1.2 : 0.7)`. Partikel & `shockRing` tetap di sini.
  - `startWave` non-boss: ganti `spawnEnemy(pick(pool), pos.x, pos.y, n, elite)` menjadi `spawnEnemy(pick(pool), pos.x, pos.y, n, { elite, delay: 0.2 + i * 0.4 })`. Boss wave: boss langsung (tanpa delay) + imp dengan `{ delay: 1.6 + i * 0.4 }`.
  - `updateSpawnQueue(dt)`: kurangi `it.t -= dt`; bila `<= 0`, `splice` dan panggil `spawnEnemy(it.type, it.x, it.y, it.waveN, Object.assign({}, it.opts, { delay: 0 }))`. Panggil di `update()` state `playing` sebelum `updatePlayer(dt)`.
  - `updateWaves`: syarat mulai gelombang `if (enemies.length === 0 && spawnQueue.length === 0)`.
  - `updateEnemies`: setelah `e.flash = ...` tambah
    ```js
    if (e.spawnT > 0) { e.spawnT = Math.max(0, e.spawnT - dt); if (e.spawnT === 0) e.squash = 0.18; continue; }
    e.squash = Math.max(0, e.squash - dt);
    ```
    (letakkan `e.squash` sebelum blok `continue` agar portal tidak pernah dihitung "selesai" dengan `continue`.) Loop pemisahan musuh: lewati `a`/`b` yang `spawnT > 0`.
  - `damageEnemy`: setelah `if (!e || e.dead) return;` tambah `if (e.spawnT > 0) return;`. `applyStatus`: di baris pertama tambah `if (e.spawnT > 0) return;`. `explode` dan loop musuh di `updateZones`/`updateSummons`: lewati `e.spawnT > 0` (di `updateZones` cari loop `for (const e of enemies)` lalu ubah syarat `if (e.dead)` → `if (e.dead || e.spawnT > 0)`; sama untuk summons).
  - `startRun`: `spawnQueue = [];`.
- [ ] **Step 4: Cek cepat** + `node ea-deep.js` (skenario baru lulus, skenario lama tetap lulus).

---

## Task 2: Visual portal, ancang-ancang serangan, kematian, ikon status, bob

**Files:** Modify `index.html` (`drawEnemy`, `killEnemy`, `reactElements` floatText, `updateEnemies` imp/golem, `updateBossAbilities`, `createPlayer`/`startRun` untuk `ghosts`, `update`, `render`, `drawEffects`→fungsi baru `drawGhosts`). Test: `ea-deep.js`.

**Interfaces:**
- Consumes: Task 1 (`spawnT`, `maxSpawnT`, `squash`, `spawnQueue`, `opts.delay`), `SPRITES.enemy`, `effects`, `floatText`.
- Produces:
  - `let ghosts = [];` `function updateGhosts(dt)`; `function drawGhosts()`; entri `{ spr, x, y, w, h, life, maxLife }`.
  - `function startWindup(e, dur)` → `e.windup = e.windupMax = dur;` (`e.windupMax` field baru, default `0`).
  - `function drawWindupTelegraph(e)` dan `function drawStatusIcons(e, topY)`.
  - Field musuh baru: `aimT: 0, aimMax: 0.45, windupMax: 0`; boss: `ringT: 0, ringMax: 0.6`.
  - `floatText(x, y, text, color = '#ffe9a8', size = 11, life = 0.9)` (parameter ke-6 baru).

- [ ] **Step 1: Uji gagal di `ea-deep.js`** — tambah hook `__enemies` field `aimT, windup, windupMax, st` di `make-debug.py`. Skenario: `__forceWave(1)`, tunggu sampai satu goblin/slime muncul lalu cek `spawnT` menurun ke 0 dalam ±0,8 dtk. Untuk imp: `while` tidak ada imp → `__forceWave(3)` ulang sampai `__enemies().some(e => e.type === 'imp')`; setelah imp `spawnT === 0`, tunggu hingga `aimT > 0` (maks 4 dtk) → cek tidak ada proyektil `owner:'enemy'` dari imp saat `aimT > 0`, lalu setelah 0,5 dtk ada. Untuk golem pakai `__spawn('golem')`, tunggu spawn selesai, taruh mouse dekat golem agar pemain mendekat sampai `windup > 0` → `windupMax === 0.55`. Uji `ghosts`: bunuh satu musuh (`__blast()`), `dbg().ghosts > 0`, lalu `step(30, 50)` → `ghosts === 0`. Uji reaksi: `floatText` reaksi memakai ukuran 15/16 (cek `numbers` lewat hook `__numbers = () => numbers.map(n => ({ text: n.text, size: n.size, maxLife: n.maxLife }))`; reaksi `UAP!` → `size === 15`, `maxLife >= 1.25`).

- [ ] **Step 2: Implementasi**
  - **Portal (drawEnemy)**: bila `e.spawnT > 0`: `p = 1 - e.spawnT / e.maxSpawnT`; gambar elips lantai `(e.x, e.y + e.r * 0.7)` radius `e.r * (2.0 - p * 0.8)` x `0.42 * radius` stroke warna `type === 'boss' ? '#ff4ad8' : '#66e0ff'` alpha `0.35 + p * 0.5`, 4 tick rune berputar (`time * 2`), plus elips isi alpha `0.10 + p * 0.12`. Sprite: `globalAlpha = 0.25 + p * 0.75`, posisi `dy + (1 - p) * 12`. Setelah portal selesai normal.
  - **Squash**: bila `e.squash > 0`: `k = e.squash / 0.18`; gambar sprite via `ctx.save(); ctx.translate(e.x, e.y + e.r * 0.7); ctx.scale(1 + k * 0.18, 1 - k * 0.22); ctx.drawImage(spr, Math.round(-w / 2), Math.round(dy - (e.y + e.r * 0.7)), w, h); ctx.restore();`. Tanpa squash pakai `drawImage` biasa. **Bob**: `dy += Math.round(Math.sin(e.anim * 8) * 1.2)` (tidak untuk boss).
  - **Imp aim**: di blok `if (e.type === 'imp')` ganti logika tembak:
    ```js
    if (e.aimT > 0) {
      e.aimT -= dt;
      if (e.aimT <= 0) { e.aimT = 0; spawnProjectile({ x: e.x, y: e.y, angle: angleTo(e.x, e.y, p.x, p.y), speed: 185, r: 6, life: 1.8, kind: 'fire', owner: 'enemy', damage: 1 }); e.shootCd = rand(2.4, 3.4); tone(300, 0.1, 'sawtooth', 0.08, 160); }
    } else {
      e.shootCd -= dt;
      if (e.shootCd <= 0 && d < 380) { e.aimT = e.aimMax = 0.45; tone(420, 0.07, 'triangle', 0.06, 640); }
    }
    ```
    Gambar di `drawEnemy`: bila `e.aimT > 0`: `q = 1 - e.aimT / e.aimMax`; garis tipis ke pemain `rgba(255,120,60, 0.10 + q * 0.15)` lineWidth 1 dari kepala ke `(player.x, player.y)`; bola api di `(e.x, dy - 12)` radius `3 + q * 4` warna `#ff6b35` + inti `#ffe08a`; `globalCompositeOperation = 'lighter'` halo radius `7 + q * 6` alpha 0.25.
  - **Windup terisi**: `startWindup(e, 0.55)` di golem (`e.slamCd <= 0 && d < 80`) dan `startWindup(e, 0.7)` di boss. Di `drawEnemy` ganti blok `if (e.windup > 0)` dengan `drawWindupTelegraph(e)`: `r = e.boss ? 115 : 70`, `q = clamp(1 - e.windup / (e.windupMax || 1), 0, 1)`; lingkaran luar stroke `rgba(255,110,90,0.7)`; lingkaran dalam fill `rgba(255,70,70,0.32)` radius `r * q`; tepi dalam stroke `rgba(255,200,150,0.5)`.
  - **Boss ring telegraph**: di `updateBossAbilities`, ganti blok `e.shootCd -= dt * rate; if (e.shootCd <= 0) {...}` menjadi: bila `e.ringT > 0` → `e.ringT -= dt`, saat `<= 0` tembak cincin (logika lama: `n = enraged ? 16 : 12`, speed 200/170, `tone(120, 0.3, 'sawtooth', 0.14, 60)`) lalu `e.shootCd = 3.6; e.ringT = 0;`. Selain itu `e.shootCd -= dt * rate; if (e.shootCd <= 0) { e.ringT = e.ringMax = 0.6; tone(80, 0.4, 'triangle', 0.1, 140); }`. Gambar di `drawEnemy` saat `e.ringT > 0`: `q = 1 - e.ringT / e.ringMax`; 2 cincin ungu `rgba(200,90,255,...)` radius `e.r + 14 + q * 26` dan `e.r + 6 + q * 14`, alpha `0.25 + q * 0.45`, ditambah 8 titik berputar.
  - **Boss summon**: slime dipanggil dengan `spawnEnemy('slime', x, y, wave, { spawnT: 0.9 })` + `burstParticles(e.x, e.y, 'dark', 12, 140)` (portal slime = tanda gelap).
  - **Kematian**: di `killEnemy` sebelum `e.dead = true` ambil `const fi = 0; const spr0 = SPRITES.enemy[e.type].frames[fi];` lalu push `ghosts.push({ spr: spr0, x: e.x, y: e.y + e.r + 4, w: spr0.width * 2, h: spr0.height * 2, life: 0.25, maxLife: 0.25 });`. Warna partikel kematian: `burn > 0 → 'fire'`, `freeze > 0 → 'ice'`, `wet > 0 → 'water'`, selain itu aturan lama (`boss → dark`, dst). `updateGhosts(dt)`: `life -= dt`, saring `> 0`; dipanggil di `update()` playing setelah `updateParticles(dt)`; `ghosts = []` di `startRun`. `drawGhosts()`: untuk tiap `g`, `k = clamp(g.life / g.maxLife, 0, 1)`; `globalAlpha = k * 0.6`; gambar di `(g.x - g.w / 2, g.y - g.h - (1 - k) * 8)`. Panggil di `render()` setelah loop `ents` dan sebelum `drawProjectiles()`.
  - **Ikon status**: `drawStatusIcons(e, topY)` — daftar `[['freeze', '#a5d8ff'], ['stun', '#ffd166'], ['burn', '#ff6b35'], ['wet', '#4dabf7'], ['slow', '#b39ddb']]`; ambil yang nilainya `> 0`, maks 3; gambar kotak 8×8 di `y = topY - 8`, `x = e.x - (n * 10 - 2) / 2 + i * 10`; glyph piksel: beku = belah ketupat, stun = palang plus, burn = segitiga api, wet = tetes (segitiga atas + kotak bawah), slow = dua garis mendatar bergelombang. Panggil di `drawEnemy` di atas bar HP (`topY = dy - 13` bila ada bar, `dy - 5` bila tidak, dan `dy - 13` untuk boss tanpa bar).
  - **Reaksi lebih besar**: di `reactElements` ubah `floatText` — UAP `size 15, life 1.25`; BEKU `15, 1.25`; PECAH `16, 1.3`; BARA `15, 1.25`. Update `floatText` agar menerima `life` dan `numbers.push({ ..., life, maxLife: life })`.

- [ ] **Step 3: Cek cepat** + jalankan ulang `make-debug.py; node ea-deep.js`.

---

## Task 3: Pemain — pose cast, jejak dash, vignette HP 1

**Files:** Modify `index.html` (`createPlayer`, `tryDash`, `updatePlayer`, `drawPlayer`, `castSpell`, `render`). Test: `ea-deep.js`.

**Interfaces:**
- Consumes: `SPRITES.wizard[facing]`, `player.castAnim`, `player.lastCastEls`, `ELEMENTS`.
- Produces: `player.dashTrail` (array `{ x, y, life, maxLife, facing }`); `player.lastCastColor` (hex); `function drawLowHpVignette()`.

- [ ] **Step 1: Uji gagal** — di `ea-deep.js`: setelah dash, `dbg().trail > 0` (tambah `trail: player ? player.dashTrail.length : 0` di `__dbg`); setelah 0,5 dtk `trail === 0`. Cast satu sihir → `dbg().castAnim > 0` tepat setelah Spasi dan `lastCastColor` berawalan `#`.
- [ ] **Step 2: Implementasi**
  - `createPlayer`: tambah `dashTrail: [], lastCastColor: '#ffe9a8'`.
  - `castSpell`: setelah `player.lastCastEls = els.slice();` tambah `player.lastCastColor = ELEMENTS[els[0]].light;`.
  - `tryDash`: setelah posisi pemain di-clamp, sebelum partikel: `player.dashTrail = []; for (let i = 0; i < 5; i++) { const k = i / 4; player.dashTrail.push({ x: lerp(sx, player.x, k), y: lerp(sy, player.y, k), life: 0.25, maxLife: 0.25, facing: player.facing }); }`.
  - `updatePlayer`: `for (const g of p.dashTrail) g.life -= dt; p.dashTrail = p.dashTrail.filter(g => g.life > 0);`.
  - `drawPlayer`: sebelum bayangan pemain, gambar `dashTrail`: sprite `SPRITES.wizard[g.facing][0]`, `w = spr.width * 2, h = spr.height * 2`, `globalAlpha = 0.4 * (g.life / g.maxLife)`, `drawImage(spr, Math.round(g.x - w / 2), Math.round(g.y - h + 15), w, h)`, lalu `globalAlpha = 1`.
  - **Pose cast**: di blok `if (p.castAnim > 0)` ganti isi: `t = 1 - p.castAnim / 0.28`; `STAFF_TIP = { right: [15, -13], left: [-15, -13], down: [13, -9], up: [-13, -17] }`; `const [ox, oy] = STAFF_TIP[p.facing]; const tx = p.x + ox, ty = p.y + oy;`. Cincin menyusut: radius `20 - t * 10`, alpha `1 - t`. Bola elemen (`lastCastEls`): untuk tiap elemen ke-`i`, posisi awal orbit `(p.x + cos(a) * 24, p.y - 30 + sin(a) * 8)` dengan `a = i * TAU / n - Math.PI / 2`; `k = Math.min(1, t / 0.7)`; posisi = `lerp(awal, (tx, ty), k)`; radius 4; setelah `k >= 1` gambar kilau `lastCastColor` radius `3 + (t - 0.7) * 20` alpha `max(0, 1 - t)`. Hapus loop `drawOrb` lama di blok ini.
  - **Vignette**: `drawLowHpVignette()`: bila `!player || player.hp > 1` return; `a = 0.22 + Math.sin(time * 5) * 0.08`; `grd = ctx.createRadialGradient(W/2, H/2, H * 0.35, W/2, H/2, H * 0.78)`; stop 0 `rgba(200,30,50,0)`, stop 1 `rgba(200,30,50,${a})`; isi `(0, 0, W, H)`. Panggil di `render()` setelah `ctx.restore()` untuk state `playing`/`paused`.
- [ ] **Step 3: Cek cepat** + `make-debug.py; node ea-deep.js`.

---

## Task 4: Kilat layar, debu ambient

**Files:** Modify `index.html` (global state, `isBigSpell`, `castSpell`, `ambientDust`, `update`, `render`, `startRun`). Test: `ea-deep.js`.

**Interfaces:**
- Consumes: `SPELLS[key].parts`, `ELEMENTS`, `addParticle`.
- Produces: `let screenFlash = null;` `function flashScreen(colorHex, dur = 0.25)` → `{ color, t, maxT }`; `function isBigSpell(spell)`; `function ambientDust(dt)`.

- [ ] **Step 1: Uji gagal** — `__dbg` tambah `flash: screenFlash ? 1 : 0`; di `ea-deep.js` cast `QQQ` (Big Fireball) → `flash === 1`; tunggu 0,4 dtk → `flash === 0`. Cast `Q` (Fire Bolt) → `flash === 0`.
- [ ] **Step 2: Implementasi**
  - `isBigSpell(spell)`: `spell.parts.some(p => (p.t === 'burst' && p.at === 'self' && p.r >= 110) || p.t === 'rain' || p.t === 'tsunami' || p.t === 'vortex')`.
  - `castSpell`: setelah `applySpell(...)` (sebelum cek echo): `if (isBigSpell(spell)) flashScreen(ELEMENTS[els[0]].light, 0.25);`.
  - `update`: setelah `time += dt;` tambah `if (screenFlash) { screenFlash.t -= dt; if (screenFlash.t <= 0) screenFlash = null; }`. `startRun`: `screenFlash = null;`.
  - `render`: setelah vignette (sebelum HUD): `if (screenFlash) { ctx.fillStyle = rgba(screenFlash.color, 0.24 * (screenFlash.t / screenFlash.maxT)); ctx.fillRect(0, 0, W, H); }`.
  - `ambientDust(dt)`: `if (Math.random() < dt * 5) addParticle(rand(ARENA.x, ARENA.x + ARENA.w), rand(ARENA.y, ARENA.y + ARENA.h), rand(-8, 8), rand(-10, 4), rand(2, 4), pick(['#b8b2a6', '#d8cfae', '#9aa3b8']), randi(1, 2), 0, false);`. Panggil setelah `ambientEmbers(dt)` di cabang `playing` dan `title`.
- [ ] **Step 3: Cek cepat** + `make-debug.py; node ea-deep.js`.

---

## Task 5: Modifier gelombang

**Files:** Modify `index.html` (setelah `ENEMY_DEFS`: `WAVE_MODS`, `pickWaveMod`; `startWave`, `startRun`, `updateWaves` tidak berubah, `drawHUD`, global `waveMod`, `lastModId`). Test: `ea-deep.js`.

**Interfaces:**
- Consumes: Task 1 `spawnEnemy(..., { elite, hpMul, speedMul, xpMul, delay })`.
- Produces: `let waveMod = null, lastModId = null;` `const WAVE_MODS = [...]` (bentuk `{ id, label, desc, hpMul, speedMul, xpMul, count, eliteChance, forceElite }`); `function pickWaveMod(n)` → objek mod atau `null`.

- [ ] **Step 1: Uji gagal** — `__dbg` tambah `mod: waveMod ? waveMod.id : null, eliteN: enemies.filter(e => e.elite).length`; `__forceWave(n)` kini juga membersihkan `spawnQueue.length = 0`. Uji: `for (let n = 3; n <= 14; n++) { __forceWave(n); mods.push(dbg().mod); }` → gelombang 5 dan 10 `null`; minimal 2 dari gelombang 3–14 (di luar 5, 10) punya `mod`; `wave 2` → `null`; mod yang sama tidak muncul 2 gelombang berturut-turut. Uji `elite`: paksa `pickWaveMod` lewat loop sampai `elite` (maks 20 percobaan `__forceWave(n++)`), tunggu antrean selesai (`step(140, 50)`) → `eliteN >= 1`. Uji jumlah: untuk mod `rapuh` pada gelombang 3 jumlah akhir (musuh + antrean) = 3 + 2 = 5; untuk `padat` = max(3, 3 − 2) → 3; tidak pernah > 12.
- [ ] **Step 2: Implementasi**
  - `WAVE_MODS` (nilai persis):
    ```js
    const WAVE_MODS = [
      { id: 'cepat', label: 'GELOMBANG CEPAT', desc: 'Musuh +18% cepat · XP +25%', hpMul: 1, speedMul: 1.18, xpMul: 1.25, count: 0, eliteChance: 0, forceElite: 0 },
      { id: 'elite', label: 'GELOMBANG ELITE', desc: 'Satu musuh dijamin elite', hpMul: 1, speedMul: 1, xpMul: 1, count: 0, eliteChance: 0.10, forceElite: 1 },
      { id: 'rapuh', label: 'GELOMBANG RAPUH', desc: 'HP musuh −25% · +2 musuh', hpMul: 0.75, speedMul: 1, xpMul: 1, count: 2, eliteChance: 0, forceElite: 0 },
      { id: 'padat', label: 'GELOMBANG PADAT', desc: '−2 musuh · HP +40% · 25% elite', hpMul: 1.4, speedMul: 1, xpMul: 1, count: -2, eliteChance: 0.25, forceElite: 0 }
    ];
    ```
  - `pickWaveMod(n)`: `if (n < 3 || n % 5 === 0) return null;` pilih acak dari `WAVE_MODS.filter(m => m.id !== lastModId)`, set `lastModId = m.id`, return `m` (lastModId reset `null` di `startRun`).
  - `startWave(n)`: `waveMod = pickWaveMod(n);` Boss wave tidak memakai `waveMod`. Non-boss: `const count = clamp(2 + Math.ceil(n * 0.9) + (waveMod ? waveMod.count : 0), 3, 12);` `const m = waveMod || { hpMul: 1, speedMul: 1, xpMul: 1, eliteChance: 0, forceElite: 0 };` `const forceIdx = m.forceElite > 0 ? randi(0, count - 1) : -1;` untuk tiap `i`: `elite = i === forceIdx || Math.random() < 0.15 + m.eliteChance`; panggil `spawnEnemy(pick(pool), pos.x, pos.y, n, { elite, hpMul: m.hpMul, speedMul: m.speedMul, xpMul: m.xpMul, delay: 0.2 + i * 0.4 })`. Sub-banner: `waveMod ? count + ' musuh · ' + waveMod.label : count + ' musuh mendekat'`.
  - Boss wave: `spawnEnemy('imp', pos.x, pos.y, n, { delay: 1.6 + i * 0.4 })`.
  - `drawHUD`: cari label gelombang di kiri-atas; tambahkan di bawahnya `if (waveMod) { label(waveMod.label, x, y + 13, 9, '#ffd166'); label(waveMod.desc, x, y + 24, 8, 'rgba(220,228,248,0.6)', 'left', false); }`.
  - `startRun`: `waveMod = null; lastModId = null;`.
- [ ] **Step 3: Cek cepat** + `make-debug.py; node ea-deep.js`.

---

## Task 6: Empat kartu upgrade gaya main

**Files:** Modify `index.html` (`UPGRADES`, `createPlayer`, `openLevelUp`, `chooseUpgrade`, `tryDash`, `killEnemy`, `updateEnemies` dekat `slowK`, `drawPlayer`, helper baru `distToSegment`). Test: `ea-deep.js`.

**Interfaces:**
- Consumes: `explode(x, y, r, dmg, kind, opts)`, `damageEnemy(e, dmg, opts)`, `player.dashCdMul`, `e.st.burn`.
- Produces: 4 entri `UPGRADES` ber-`once: true`: `frostTrail`, `gustDash`, `emberDeath`, `coldAura`; `player.upgrades` (Set id); `function distToSegment(px, py, ax, ay, bx, by)`.

- [ ] **Step 1: Uji gagal** — `__dbg` tambah `upgrades: player ? Array.from(player.upgrades) : []`; hook `__give = (id) => { player.upgrades.add(id); }`. Uji: `__give('frostTrail'); __forceLevel();` → kartu yang ditawarkan tidak memuat `frostTrail` (cek lewat hook `__cards = () => upgradeChoices.map(u => u.id)`). Uji dash+golem: `__spawn('golem')`, tunggu 1 dtk, arahkan mouse ke golem, `__give('frostTrail'); __give('gustDash');` Shift → golem `hp` turun dan posisinya terdorong searah dash. Uji `emberDeath`: `__give('emberDeath');` spawn 2 goblin berdekatan (hook `__spawnAt(type, x, y)`), tunggu spawn selesai, beri `applyStatus` bakar lewat hook `__burn = (i) => applyStatus(enemies[i], { burn: 3 })`, bunuh satu dengan `damageEnemy(enemies[i], 999, { noReact: true })` → goblin lain kehilangan HP. `coldAura`: `__give('coldAura')`, dekatkan pemain ke musuh → `st.slow` tidak harus diisi (aura dihitung di `slowK`), cukup cek tidak error & bendera `has('coldAura')`.
- [ ] **Step 2: Implementasi**
  - Tambah ke `UPGRADES`:
    ```js
    { id: 'frostTrail', name: 'Jejak Es', desc: 'Dash meledakkan es di titik awal & tujuan (beku 0,5 dtk)', color: '#a5d8ff', icon: '❄', once: true },
    { id: 'gustDash', name: 'Hembusan', desc: 'Dash melukai & mendorong musuh di jalur', color: '#7ee34a', icon: '»', once: true },
    { id: 'emberDeath', name: 'Bara Menular', desc: 'Musuh terbakar meledak saat mati', color: '#ff6b35', icon: '✹', once: true },
    { id: 'coldAura', name: 'Kabut Dingin', desc: 'Musuh dalam radius 70 melambat 18%', color: '#d6fbff', icon: '✧', once: true }
    ```
  - `createPlayer`: `upgrades: new Set()`.
  - `openLevelUp`: `const pool = UPGRADES.filter(u => !(u.once && player.upgrades.has(u.id)));` — bila `pool.length === 0` tetap berjalan (pilih dari `UPGRADES.slice()` sebagai cadangan agar tidak ada 0 kartu).
  - `chooseUpgrade`: `if (u.apply) u.apply(player); player.upgrades.add(u.id);` (sebelum `floatText`).
  - `distToSegment(px, py, ax, ay, bx, by)`: proyeksi `t = clamp(((px-ax)*(bx-ax)+(py-ay)*(by-ay)) / max(1, (bx-ax)^2+(by-ay)^2), 0, 1)`; return `Math.hypot(px - (ax + (bx-ax)*t), py - (ay + (by-ay)*t))`.
  - `tryDash` (setelah posisi baru dihitung, sebelum partikel angin):
    - `if (player.upgrades.has('frostTrail')) { explode(sx, sy, 60, 10, 'ice', { freeze: 0.5, slow: 0.6 }); explode(player.x, player.y, 60, 10, 'ice', { freeze: 0.5, slow: 0.6 }); }`
    - `if (player.upgrades.has('gustDash')) for (const e of enemies) { if (e.dead || e.spawnT > 0) continue; if (distToSegment(e.x, e.y, sx, sy, player.x, player.y) <= 26 + e.r) damageEnemy(e, 6, { kb: 180, kbAngle: a, kind: 'wind' }); }`
  - `killEnemy` (setelah `e.dead = true; stats.kills++;`, sebelum partikel kematian): `if (player && player.upgrades.has('emberDeath') && !e.boss && e.st.burn > 0) explode(e.x, e.y, 55, 8, 'fire', { burn: 2 });`.
  - `updateEnemies` (setelah `slowK` dari `st.slow` dihitung, sebelum `const frozen = ...`): `if (!e.boss && player.upgrades.has('coldAura') && dist(e.x, e.y, player.x, player.y) < 70) slowK = Math.max(slowK, 0.18);`.
  - `drawPlayer`: sebelum bayangan pemain: `if (p.upgrades.has('coldAura')) { ctx.strokeStyle = 'rgba(165,216,255,' + (0.14 + Math.sin(time * 2) * 0.04) + ')'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(p.x, p.y, 70, 0, TAU); ctx.stroke(); }`.
  - `startRun` baru membuat `player = createPlayer()` sehingga `upgrades` otomatis kosong.
- [ ] **Step 3: Cek cepat** + `make-debug.py; node ea-deep.js`.

---

## Task 7: Buku Alkimia — tab RESEP & REAKSI

**Files:** Modify `index.html` (global `bookTab`, `BOOK_TABS`, `REACTION_GUIDE`, `bookTabRects`, `drawBook`, `drawBookReactions`, `onPointerDown` state `book`, `startRun`, `toggleBook` tidak berubah). Test: `ea-deep.js`.

**Interfaces:**
- Consumes: `BOOK_RECT`, `inRect`, `label`, `wrapText`, `rgba`.
- Produces: `let bookTab = 'resep';` `const BOOK_TABS = [{ id: 'resep', label: 'RESEP' }, { id: 'reaksi', label: 'REAKSI' }];` `const REACTION_GUIDE = [...]`; `function bookTabRects()` → array `{ x, y, w, h, id }`.

- [ ] **Step 1: Uji gagal** — `__dbg` tambah `bookTab`. Di `ea-deep.js`: buka buku (`Tab`), klik tengah tab kedua (`bookTabRects()[1]`: x = `BOOK_RECT.x + BOOK_RECT.w - 24 - (2 * 96 + 6) + 96 + 6 + 48`? — hitung dari `bookTabRects` lewat hook `__tabCenter = (i) => { const r = bookTabRects()[i]; return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }`), kirim `mousedown` kanvas → `dbg().bookTab === 'reaksi'` dan state tetap `book`; klik tab pertama → `'resep'`; klik di luar `BOOK_RECT` → buku tertutup. `startRun` mengatur `bookTab = 'resep'`.
- [ ] **Step 2: Implementasi**
  - `bookTabRects()`: `const tabW = 96, tabH = 20, gap = 6; const x0 = BOOK_RECT.x + BOOK_RECT.w - 24 - (BOOK_TABS.length * tabW + (BOOK_TABS.length - 1) * gap); const y = BOOK_RECT.y + 24; return BOOK_TABS.map((t, i) => ({ id: t.id, x: x0 + i * (tabW + gap), y, w: tabW, h: tabH }));`.
  - `onPointerDown` state `book`: sebelum cek `inRect(mouse.x, mouse.y, BOOK_RECT)`, cari tab via `bookTabRects().find(tr => inRect(mouse.x, mouse.y, tr))`; bila ada → `bookTab = tr.id; return;`.
  - `drawBook`: setelah garis tepi dalam dan sebelum teks judul, gambar tiap tab: aktif → isi `rgba(224,179,76,0.22)`, garis `#e0b34c`, teks `#ffe9a8`; tidak aktif → isi `rgba(255,255,255,0.04)`, garis `rgba(224,179,76,0.35)`, teks `rgba(200,210,240,0.6)`; hover menaikkan alpha garis. Teks tab 10px di tengah. Lalu: `if (bookTab === 'reaksi') drawBookReactions(r); else { ...grid 34 resep yang sudah ada... }`. Footer tetap.
  - `REACTION_GUIDE`:
    ```js
    const REACTION_GUIDE = [
      { name: 'UAP!', color: '#bfe4ff', formula: 'Basah + Api / Lava', mult: '×1,35', lines: ['Ledakan uap: 5 damage ke musuh dalam 48px', 'Status basah hilang'] },
      { name: 'BEKU!', color: '#a5d8ff', formula: 'Basah + Es', mult: '×1,10', lines: ['Beku lebih lama (×1,4 durasi)', 'Lanjutkan dengan Tanah/Lava untuk PECAH'] },
      { name: 'PECAH!', color: '#ffd166', formula: 'Beku + Tanah / Lava', mult: '×1,60', lines: ['Pecahan es & batu + hentakan singkat', 'Status beku hilang'] },
      { name: 'BARA!', color: '#ffb347', formula: 'Terbakar + Angin', mult: '×1,15', lines: ['Api menyebar: musuh dalam 64px terbakar 2 dtk'] }
    ];
    ```
  - `drawBookReactions(r)`: grid 2×2; `cardW = 376, cardH = 146, gapX = 24, gapY = 12; x0 = r.x + 32; y0 = r.y + 84;` kartu `col = i % 2, row = Math.floor(i / 2)`. Tiap kartu: latar `rgba(255,255,255,0.04)`, garis tepi `rgba(224,179,76,0.25)`, pita kiri 3px warna reaksi, nama 16px warna reaksi di `(x + 14, y + 26)`, badge `mult` di kanan-atas (10px, warna reaksi), formula 10px `#efe6d0` di `y + 48`, tiap baris `lines` 9px `rgba(190,200,225,0.8)` di `y + 70 + j * 15`, dan label kecil 8px `'BACAAN: '` tidak perlu. Di bawah grid (`y0 + 2 * cardH + gapY + 14`): `label('Reaksi Murni (kartu upgrade) menambah +30% damage reaksi.', W / 2, ..., 9, 'rgba(200,210,240,0.6)', 'center')`.
  - `startRun`: `bookTab = 'resep';`.
- [ ] **Step 3: Cek cepat** + `make-debug.py; node ea-deep.js`.

---

## Task 8: Regresi penuh & tangkapan layar Chrome

**Files:** Modify temp `make-scenes.py` (scene buku-reaksi), `ea-deep.js` (skenario `startRun` ulang). Tidak ada perubahan produk kecuali bug yang ditemukan.

**Interfaces:** Consumes semua task 1–7.

- [ ] **Step 1: Uji `startRun` ulang di `ea-deep.js`** — setelah game over (skenario lama), tekan `Enter`, lalu pastikan `spawnQ === 0 || spawning >= 0` (tanpa sisa run lama): `enemies === 0`, `mod === null`, `trail === 0`, `ghosts === 0`, `upgrades` kosong, `bookTab === 'resep'`, `found === 0`.
- [ ] **Step 2: `make-scenes.py`** — tambah scene `ea-book-reaksi.html`: buka game, `Tab`, lalu klik pusat tab REAKSI (koordinat `bookTabRects()[1]` di 960×540; kanvas diskalakan 4/3 di jendela 1280×720); tahan sebentar sebelum screenshot.
- [ ] **Step 3: Jalankan**
  - `python make-debug.py; node ea-deep.js` → semua `dbg` tanpa error.
  - `node ea-harness.js` → `OK: ...`.
  - `python make-scenes.py`, lalu Chrome headless untuk `ea-title.html`, `ea-play.html`, `ea-book.html`, `ea-book-reaksi.html`, `ea-level.html` (`--headless=new --disable-gpu --hide-scrollbars --window-size=1280,720 --screenshot=... --virtual-time-budget=N file:///...`); cek log `--enable-logging=stderr` tidak memuat `Uncaught|TypeError|ReferenceError|SyntaxError|RangeError`.
  - Periksa tangkapan layar: tab REAKSI memperlihatkan 4 kartu; HUD menampilkan tag modifier saat gelombang bermodifier; portal/ancang-ancang terlihat pada scene main.
- [ ] **Step 4: Cek cepat terakhir** (`node --check` + harness).

---

## Self-review (sudah dijalankan saat menulis)

- **Cakupan spec:** A1 → Task 1 (portal, spawnT) & Task 2 (ancel, kematian, ikon, bob); A2 → Task 3; A3 → Task 2 (teks reaksi), Task 4 (kilat, debu); B1 → Task 1; B2 → Task 5; B3 → Task 6; B4 → Task 7; verifikasi → Task 8.
- **Konsistensi tipe:** `spawnEnemy(type, x, y, waveN, opts)` dipakai sama di Task 1, 2, 5; `spawnT` dicek di `damageEnemy`, `applyStatus`, `explode`, loop zona/summon, dan `gustDash` (Task 6); `player.upgrades` (Set) dipakai di `openLevelUp`, `chooseUpgrade`, `tryDash`, `killEnemy`, `updateEnemies`, `drawPlayer`.
- **Review Focus:** RF1 → Task 1 Step 2 + Task 8 Step 1; RF2 → Task 1 Step 3 (guard `damageEnemy`/`applyStatus`/loop zona); RF3 → Task 5 Step 1; RF4 → Task 8 Step 1; RF5 → Task 6 Step 1 + `openLevelUp` cadangan.
