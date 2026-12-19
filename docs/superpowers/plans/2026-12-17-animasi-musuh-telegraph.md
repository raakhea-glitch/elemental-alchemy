# Animasi Musuh & Telegraph Serangan — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membuat gerak, pose serang, reaksi kena, telegraph, dan efek hantam musuh terasa hidup dan mudah dibaca, tanpa mengubah satu pun angka gameplay.

**Architecture:** Semua perubahan ada di `index.html` (single-file Canvas 2D). State animasi kecil ditambahkan ke objek musuh di `spawnEnemy` dan diisi di `updateEnemies`/`damageEnemy`/`startWindup`/`doSlam`; seluruh penggambaran pose, telegraph, dan efek baru ada di `drawEnemy`, `drawWindupTelegraph`, `drawBossRingRune`, dan `doSlam`. Sprite tetap 2 frame per musuh (tanpa frame baru); animasi dibentuk lewat transform (translate/rotate/scale) dan partikel.

**Tech Stack:** HTML5 Canvas 2D, JavaScript ES2020 tanpa library; harness regresi Node VM (`ea-harness.js`, `ea-deep.js`, `ea-deep-t2.js`, `ea-enemy.js` baru) atas salinan `ea-debug.html`; screenshot deterministik via `ea_scene.py` (rAF dimatikan, `update(dt); render()` dimajukan manual).

**Spec:** Bagian "Desain (Paket A)" pada dokumen ini.

## Global Constraints

- Single file: `C:\Users\Advan\elemental-alchemy\index.html`; Canvas 2D; `imageSmoothingEnabled = false`; canvas 960×540; tanpa library eksternal.
- **Visual-only**: nilai berikut TIDAK boleh berubah: `ENEMY_DEFS` (slime 16/38/r10, goblin 26/68/r11, imp 22/52/r10, golem 80/24/r16, boss 420/30/r26, xp & contact), `startWindup(e, 0.55)` golem, `startWindup(e, 0.7)` boss, `aimMax = 0.45`, `ringMax = 0.6`, radius slam `70`/`115`, jumlah proyektil ring `12`/`16`, kecepatan proyektil, cooldown (`slamCd`, `shootCd`, `summonCd`), `rand` range cooldown AI, `target`, `applyStatus`, 34 resep kanonik.
- Sprite tetap `ENEMY_SPRITES[type] = [frame0, frame1]`; jangan menambah frame.
- Warna yang masuk `rgba(hex7, a)` wajib hex 6 digit (`#rrggbb`).
- `tone()` hanya boleh dipanggil dari `update*` (bukan `draw*`). `tone` sudah aman saat `AC` null / `muted`.
- Semua animasi waktu memakai `time` (global, beku saat pause) atau `e.anim`, bukan `performance.now()`.
- Field baru di objek musuh wajib punya fallback `|| 0` saat dibaca (musuh lama / hitStop early-return).
- Edit `index.html` dilakukan lewat skrip python dengan assertion `s.count(old) == 1` per penggantian (lingkungan tanpa `&&`/`||`; jalankan tool via subprocess).
- Verifikasi tiap task: `node --check` pada `<script>` yang diekstrak, `python make-debug.py`, lalu `ea-harness.js` (OK), `ea-deep.js` (`DEEP TEST OK`), `ea-deep-t2.js` (`DEEP T2 OK`), plus `ea-enemy.js` (`ENEMY TEST OK`). Semua file tes/harness di `C:\Users\Advan\AppData\Local\Temp\opencode\`.
- Tidak ada git di repo ini; tidak ada langkah commit.
- UI tetap bahasa Indonesia; desimal koma di teks.

## Desain (Paket A) — semua visual

### Pose prosedural (di `drawEnemy`, pivot di kaki `baseY = e.y + e.r * 0.7`)

Transformasi: `ctx.translate(e.x + ox, baseY); ctx.rotate(rot); ctx.scale(sx * face, sy); ctx.drawImage(spr, -w/2, dy + oy - baseY, w, h)`.

- `face` hanya untuk `goblin` & `imp` (`e.face || 1`); slime/golem/boss simetris (`face = 1`).
- **Slime**: bergerak → lompat `hop = |sin(t*7)|`, `oy -= hop*9`, `sx *= 1 + (1-hop)*0.14`, `sy *= 1 - (1-hop)*0.12`; diam → napas `br = sin(t*3.2)`, `sx *= 1 - br*0.035`, `sy *= 1 + br*0.035`.
- **Goblin**: bergerak → `run = |sin(t*13)|`, `rot += face*(0.10 + run*0.05)`, `oy -= run*2.5`, `sy *= 1 + run*0.03`, frame sprite lebih cepat (`floor(anim*11)%2` vs `6`); diam → `sy *= 1 + sin(t*4)*0.02`.
- **Imp**: melayang `flt = sin(t*5)`, `oy -= 3 + flt*2.5`, `rot += sin(t*2.6)*0.05`, `sy *= 1 + flt*0.02`.
- **Golem**: bergerak → `step = sin(t*7.5)`, `rot += step*0.045`, `oy -= |step|*2.5`; diam → `sy *= 1 + sin(t*2.4)*0.018`.
- **Boss**: napas `br = sin(time*2.2)`, `oy -= 1.5 + br*1.5`, `sx *= 1 + br*0.018`, `sy *= 1 - br*0.014`, `rot += sin(t*1.3)*0.012`.
- **Kena (`hurtT` 0.14 dtk)**: `k = hurtT/0.14`, `ox += hurtDir*4*k`, `rot += hurtDir*0.16*k`, `sy *= 1 - 0.08*k`. Tidak dipicu oleh damage DoT (`opts.dot`).
- **Squash spawn** yang lama (`e.squash > 0`) tetap: `sx *= 1 + k*0.18`, `sy *= 1 - k*0.22` (`k = e.squash/0.18`), dikalikan setelah pose.
- **Windup slam (golem/boss, `e.windup > 0`)**: `q = 1 - windup/windupMax`; `oy -= (boss ? 9 : 6) * (0.4 + q*0.6)`; `sx *= 1 - q*0.05`; `sy *= 1 + q*0.09`; getar `rot += sin(time*46 + e.id)*0.035*q`. Plus aura additive radial di `(e.x, e.y-4)`, radius `e.r*(1.3 + q*0.9)`, warna `#ff4ad8` (boss) / `#ffb347` (golem), alpha `(0.28 + q*0.32) * fl` dengan `fl = 0.7 + sin(time*42 + e.id)*0.3`.
- **Boss rune charge (`e.ringT > 0`)**: `q = 1 - ringT/ringMax`; `oy -= 2 + q*5 + sin(time*38)*1.2*q`; `sx *= 1 + q*0.03`; `sy *= 1 + q*0.03`.
- **Boss recoil (`ringKick`)**: `sy *= 1 - k*0.09`, `sx *= 1 + k*0.05`.
- **Imp aim (`aimT > 0`)**: `q = 1 - aimT/aimMax`; condong ke belakang `ox -= face*q*3`, `rot -= face*q*0.12`. **Imp recoil (`aimKick`)**: `ox += face*k*5`, `rot += face*k*0.2`, `sx *= 1 + k*0.07`, `sy *= 1 - k*0.05`.

### Gerak & partikel langkah (di `updateEnemies`)

- Setiap musuh: `e.moving = false` di awal; `e.moving = (mx !== 0 || my !== 0)` saat benar-benar bergerak (di dalam blok `!frozen && e.windup <= 0`).
- `e.face` untuk goblin: `|mx| > 0.15 ? sign(mx) : sign(p.x - e.x)`; untuk imp: selalu `sign(p.x - e.x)`. Lainnya tetap 1.
- Debu langkah (hanya saat `e.moving`): interval `golem 0.42`, `boss 0.5`, `slime 0.34`, `goblin 0.2`, `imp 0.3` dtk; `e.stepT += dt`; saat lewat interval → `e.stepCount++` dan partikel di kaki `(e.x ± r*0.5, e.y + r*0.72)`:
  - imp: bara `#ff8a3d/#ffd166/#c23a3a`, size 1–3, gravitasi -10, glow.
  - slime: tetesan `#6fdc77/#45b352/#b8f7b0`, size 1–3, gravitasi 40.
  - boss: asap ungu `#2e2148/#4a3568/#6b3f92` size 2–4 + 60% peluang streak `#c85aff` (speed 40–90, life 0.2–0.3, width 1–2, len 8–14, drag 0.6, glow).
  - goblin: debu `#8a6a3a/#b89060` size 1–2, gravitasi 10; golem: debu `#8a7a66/#c9b28a/#6a6a7a` size 1–3, gravitasi 10 + streak `#c9b28a` (speed 40–90, life 0.16–0.26, width 1–2, len 8–14, drag 0.6, non-glow).
  - Saat tidak bergerak: `e.stepT = 0`.

### Ancang-ancang, suara, & pecahan angkat

- `startWindup(e, dur)` menambah: `e.tgSeed = randi(0, 9999); e.tickT = 0.16;` (durasi tetap 0.55 / 0.7).
- Saat `e.windup > 0` (di `updateEnemies`): `wq = 1 - windup/windupMax` dihitung sebelum dikurangi; `windup -= dt`; tick bunyi: `e.tickT = (e.tickT || 0) - dt`; jika `e.tickT <= 0 && e.windup > 0` → `e.tickT = lerp(0.16, 0.055, wq)` dan `tone(boss ? 150 + wq*220 : 320 + wq*420, 0.035, 'square', 0.05)`. Tick TIDAK mengubah `windup`.
- Pecahan angkat selama windup (peluang `dt * 26` per frame, `e.windFx++`):
  - boss: partikel glow ungu `#ff6ad8/#c85aff/#f2d0ff` di radius `0.4–1.9 × e.r`, vy `-70..-30`, gravitasi `-40`, life 0.25–0.45.
  - golem: batu `addRock` warna `#8a7a66/#c9b28a`, size 1–3, gravitasi `-160` (naik), life 0.3–0.5, plus debu naik sesekali.
- **Imp aim** (`aimT > 0`, blok imp di `updateEnemies`): `aimTick` countdown 0.15 dtk → `tone(500 + q*500, 0.045, 'triangle', 0.055)`; percikan ember melayang ke posisi tangan `impHandPos(e, q)` (`{ x: e.x + face*(8 + q*5), y: e.y - 6 - q*2 }`) dengan peluang `dt * 28`; saat `aimT <= 0`: spawnProjectile TETAP memakai `e.x, e.y, angleTo(e.x, e.y, p.x, p.y)` seperti semula, lalu `e.aimKick = 1`, `shockRing(hand.x, hand.y, 18, '#ff8a3d')`, 7 streak `#ffd166/#ff8a3d` searah tembakan.
- **Boss ring** (`updateBossAbilities`, `ringT > 0`): streak ungu `#c85aff/#ff6ad8/#8a4ad8` (speed 140–240, life 0.18–0.3, width 1.2–2.2, len 10–18, drag 0.2, glow) ditarik dari radius 54–86 ke arah bos, peluang `dt * 34`; tick `ringTick` 0.11 dtk → `tone(260 + q*360, 0.04, 'triangle', 0.055)`. Saat lepas: 12/16 proyektil tidak berubah, lalu `shockRing(e.x, e.y, 64, '#c85aff')`, 14 streak radial `#ff6ad8/#c85aff` dari tepi badan, `e.ringKick = 1`.

### Telegraph khas

- **Golem** (`drawWindupTelegraph`, `!e.boss`): isi lembut `rgba('#ffb347', 0.07 + q*0.12)`; cincin batas `lineWidth 2.2` `rgba('#ffb347', 0.55 + q*0.35)`; halo luar tipis di `r + 11`; **retakan tanah** 9 garis zig-zag deterministik dari seed (`tgRand(seed, i)`), warna selang-seling `#241408` (tebal 3.2) / `#ffd76a` (1.5), alpha `(0.35 + q*0.5) * pulse`; **batu terangkat** 6 kotak deterministik (2–4 px setengah sisi) naik `q*(6..16)` px; **cincin waktu** menyusut `r*(1 - q)` dengan `lineWidth 2 + q*2`, warna `#ffe9b0`; takik 8 arah di tepi luar.
- **Boss** (`drawWindupTelegraph`, `e.boss`): sigil ungu `#ff4ad8/#c85aff/#ff6ad8`; 6 busur cincin luar berputar (`time*2.2`), 4 busur cincin `0.82r` berputar berlawanan, 12 spokes tipis, 2 segitiga rune (`0.62r`), 8 permata 3×4 px di tepi, **cincin waktu** menyusut `r*(1 - q)` warna `#ffe0fa` `lineWidth 2.4 + q*2`, kilatan putih di tepi saat `q > 0.55`.
- **Imp**: garis bidik putus-putus dari tangan ke `player` (`#ff8a3d`, alpha `0.22 + q*0.4`, width `1 + q*0.8`, dash `seg 10 / gap 8` bergerak `time*90`); reticle 4 takik berputar di posisi pemain (`#ffd166`, alpha `0.35 + q*0.5`, radius `6 + q*5`); bola api di tangan tumbuh (`radial 10 + q*10`, inti `#ffe08a` → `#ff6b35`), 3 percikan mengorbit; tanda seru piksel 4×8 px di atas kepala berkedip (`sin(time*26)`), posisi `dy + bob - (hasBar ? 28 : 12)`.
- **Boss ring** (`drawBossRingRune(e)`): cincin 4 busur `#c85aff` radius `R1 = e.r + 16 + q*26` berputar `time*2.6`; 3 busur `#ff6ad8` radius `R2 = e.r + 6 + q*14` berlawanan; 2 segitiga tipis `0.92*R2`; 8 rune titik di `R1 + 4`; inti radial ungu `0.16 + q*0.26`. Semua `globalCompositeOperation = 'lighter'`.

### Efek hantam

- `doSlam(e)` (visual tambahan, radius & damage tidak berubah): `gy = e.y + e.r*0.7`; `shockRing(e.x, gy, r*0.62, boss ? '#ff6ad8' : '#f2d58a')`; 16 (boss) / 10 (golem) streak radial ke luar (`220–360 px/s`, life `0.2–0.34`, width 1.6–2.8, len 12–24, drag 0.55, glow; boss `#ff4ad8/#8a4ad8`, golem `#f2d58a/#b8a68a`); golem: 8 `addRock` terlempar (`vy -190..-80`, gravitasi 420, life 0.35–0.6) + `effects.push({ draw:'crack', life:0.42, maxLife:0.42, x:e.x, y:gy, segs })` dengan 6 segmen zig-zag `L = r*(0.55..0.95)`, `cy` dikali 0.55; boss: 12 ember ungu melayang (gravitasi 80, glow). `addHitStop(e.boss ? 0.04 : 0.02)`.

## Review Focus

1. **Pause**: `update` tidak jalan saat `paused` dan `time` beku — semua animasi telegraph wajib dari `time`/`e.anim`, jangan `performance.now()`. Tes: T6 `ea-enemy.js` (pause 5 frame: `time` tetap, render tidak error).
2. **hitStop early-return**: musuh tidak update selama `hitStop`; semua field baru yang dibaca di `drawEnemy`/`draw*` wajib fallback `|| 0`. Tes: T6 render saat hitStop aktif.
3. **dt 50 ms di harness VM**: interval tick (`tickT`, `aimTick`, `ringTick`, `stepT`) harus tetap jalan & tidak negatif/loop pada `dt = 0.05`. Tes: T3 menjalankan siklus penuh dengan `step(1, 50)`.
4. **Status beku (freeze/stun)**: `e.moving` harus `false` dan `e.face` tidak berubah saat frozen. Tes: T1.
5. **`player` null / game over**: blok aim imp & `tone` tidak boleh crash saat `player` null (game over dengan musuh masih di layar). Tes: T6 `__gameover()` lalu step 3 frame.

## File Structure

- Modify: `C:\Users\Advan\elemental-alchemy\index.html` — semua implementasi (field musuh, update, draw, doSlam).
- Modify: `C:\Users\Advan\AppData\Local\Temp\opencode\make-debug.py` — perluas `__enemies()` + hook baru (`__fx`, `__shocks`, `__time`, `__forceWindup`, `__forceAim`, `__forceRing`, `__setHp`).
- Create: `C:\Users\Advan\AppData\Local\Temp\opencode\ea-enemy.js` — tes regresi musuh (T1–T6).
- Create: `C:\Users\Advan\AppData\Local\Temp\opencode\ea-shot-enemy.py` — scene screenshot deterministik (pakai `ea_scene.py`).
- Modify: `C:\Users\Advan\elemental-alchemy\docs\superpowers\plans\ledger-tahap2.md` — catatan putaran musuh.

---

### Task 1: State gerak musuh + animasi prosedural

**Files:**
- Modify: `index.html` (`spawnEnemy` ~910, `updateEnemies` ~1706, `drawEnemy` ~2579)
- Modify: `Temp\opencode\make-debug.py`
- Create: `Temp\opencode\ea-enemy.js`

**Interfaces:**
- Consumes: `spawnEnemy`, `updateEnemies`, `drawEnemy`, `addParticle`, `addStreak`, `rand`, `randi`, `pick`
- Produces: field musuh `face` (1), `moving` (false), `stepT` (0), `stepCount` (0), `hurtT` (0), `hurtDir` (0), `aimKick` (0), `ringKick` (0), `aimTick` (0), `ringTick` (0), `tickT` (0), `tgSeed` (0), `windFx` (0); `drawEnemy` memakai pivot `baseY`; `ea-enemy.js` boilerplate + T1.

- [ ] **Step 1: Perluas hook debug** — di `make-debug.py`, ganti baris `window.__enemies = ...` agar tiap item menambah `face: e.face || 1, moving: !!e.moving, steps: e.stepCount || 0, windFx: e.windFx || 0, hurtT: e.hurtT || 0, hurtDir: e.hurtDir || 0, aimKick: e.aimKick || 0, ringKick: e.ringKick || 0, tgSeed: e.tgSeed || 0, aimMax: e.aimMax || 0, ringMax: e.ringMax || 0`; tambah `hs: +hitStop.toFixed(3),` ke objek `window.__dbg`. Tambah hook baru sebelum `"""` penutup: `window.__fx = () => effects.map(e => e.draw || '?');`, `window.__shocks = () => shockwaves.length;`, `window.__time = () => time;`, `window.__forceWindup = (i, remain, max) => { const e = enemies.filter(e => !e.dead)[i]; e.windup = remain; e.windupMax = max || 0.55; e.tgSeed = 4242; };`, `window.__forceAim = (i, remain) => { const e = enemies.filter(e => !e.dead)[i]; e.aimT = remain; e.aimMax = 0.45; };`, `window.__forceRing = (i, remain) => { const e = enemies.filter(e => !e.dead)[i]; e.ringT = remain; e.ringMax = 0.6; };`, `window.__setHp = (i, f) => { const e = enemies.filter(e => !e.dead)[i]; e.hp = e.maxHp * f; };`.

- [ ] **Step 2: Tulis `ea-enemy.js` (T1 gagal dulu)** — salin boilerplate `ea-deep-t2.js` baris 1–105 (mocks, `step`, `key`, `mouseMove`, `run`, `ok`, `startGame`, membuat `step` memanggil rAF → `update` + `render`). Lalu T1:

```js
// T1: state gerak, hadap, debu langkah
{
  startGame();
  windowObj.__clearWave();
  windowObj.__god(true);
  windowObj.__movePlayer(480, 420);
  windowObj.__spawnAt('goblin', 700, 420);
  run(16, 50); // selesai portal
  let g = windowObj.__enemies().find(e => e.type === 'goblin');
  ok(g && g.spawnT === 0, 'T1 goblin siap', g);
  run(4, 50);
  g = windowObj.__enemies().find(e => e.type === 'goblin');
  ok(g.moving === true, 'T1 goblin mengejar → moving true', g);
  ok(g.face === -1, 'T1 goblin di kanan pemain menghadap kiri', g.face);
  // imp: menghadap pemain walau mundar
  windowObj.__clearWave();
  windowObj.__movePlayer(620, 420);
  windowObj.__spawnAt('imp', 700, 420);
  run(16, 50);
  let im = windowObj.__enemies().find(e => e.type === 'imp');
  const imX0 = im.x;
  run(6, 50);
  im = windowObj.__enemies().find(e => e.type === 'imp');
  ok(im.moving === true, 'T1 imp bergerak', im);
  ok(im.face === -1, 'T1 imp menghadap pemain (kiri) saat mundar', im.face);
  ok(im.x > imX0, 'T1 imp mundar ke kanan', { imX0, x: im.x });
  // golem: debu langkah bertambah saat berjalan
  windowObj.__clearWave();
  windowObj.__movePlayer(480, 420);
  windowObj.__spawnAt('golem', 760, 420);
  run(16, 50);
  let go = windowObj.__enemies().find(e => e.type === 'golem');
  const s0 = go.steps;
  run(20, 50); // 1 dtk → ≥ 2 langkah
  go = windowObj.__enemies().find(e => e.type === 'golem');
  ok(go.steps > s0, 'T1 golem menimbulkan debu langkah', { s0, now: go.steps });
  ok(go.moving === true, 'T1 golem berjalan', go);
  // beku: moving false & face tetap
  windowObj.__hit(0, 2, { freeze: 2, noReact: true });
  run(2, 50);
  go = windowObj.__enemies().find(e => e.type === 'golem');
  ok(go.moving === false, 'T1 musuh beku → moving false', go);
  ok(go.st.freeze > 0, 'T1 status beku terpasang', go.st);
  run(4, 50);
  ok(windowObj.__enemies().find(e => e.type === 'golem').moving === false, 'T1 tetap beku → tetap tidak bergerak');
  ok(windowObj.__enemies().find(e => e.type === 'golem').steps === go.steps, 'T1 tidak ada debu langkah saat beku');
  windowObj.__clearWave();
}
```
Catatan: `__enemies()[i].st.freeze` tersedia; `__hit(0, ...)` mengenai musuh pertama yang hidup (golem satu-satunya).

- [ ] **Step 3: Implementasi Task 1 di `index.html`**
  - `spawnEnemy` objek `e`: tambah `face: 1, moving: false, stepT: 0, stepCount: 0, hurtT: 0, hurtDir: 0, aimKick: 0, ringKick: 0, aimTick: 0, ringTick: 0, tickT: 0, tgSeed: 0, windFx: 0`.
  - `updateEnemies`: setelah `e.flash = Math.max(0, e.flash - dt);` tambah `e.moving = false; e.hurtT = Math.max(0, (e.hurtT || 0) - dt); e.aimKick = Math.max(0, (e.aimKick || 0) - dt / 0.18); e.ringKick = Math.max(0, (e.ringKick || 0) - dt / 0.22);`. Di dalam `if (!frozen && e.windup <= 0)` setelah `e.y += my * sp * dt;` tambah `e.moving = mx !== 0 || my !== 0;` dan penentuan `e.face` (goblin: `(Math.abs(mx) > 0.15 ? mx : (p.x - e.x)) < 0 ? -1 : 1`; imp: `p.x < e.x ? -1 : 1`). Setelah blok `if (!frozen && e.windup <= 0) { ... }` tambah blok debu langkah sesuai Desain (menggunakan `e.stepCount++`).
  - `drawEnemy`: ganti bagian dari `const fi = ...` sampai akhir cabang `if (e.squash > 0) {...} else { ctx.drawImage(...) }` dengan versi transform baru (Desain): `fi` goblin memakai `e.anim * (e.moving ? 11 : 6)`, tambah `baseY`, hapus menggambar sprite lama, tulis blok pose + squash lalu `ctx.save()/translate/rotate/scale/drawImage/restore`. Cabang `e.squash > 0` lama digabung ke multiplier squash. Biarkan blok `spawnT > 0` dan semua overlay setelahnya (elite, boss enraged, freeze ring, windup telegraph, ring rune, aim, HP bar, status) apa adanya untuk task ini.

- [ ] **Step 4: Verifikasi** — ekstrak `<script>` → `node --check` rc 0; `python make-debug.py`; jalankan `ea-enemy.js` → rc 0; `ea-harness.js` → `OK: skrip berjalan, 34 cast diuji, 400 frame simulasi tanpa error.`; `ea-deep.js` → `DEEP TEST OK`; `ea-deep-t2.js` → `DEEP T2 OK` (semua dengan `run` timeout 300 dtk).

---

### Task 2: Reaksi kena (hurt squash)

**Files:**
- Modify: `index.html` (`damageEnemy` ~821, `drawEnemy`)
- Modify: `Temp\opencode\ea-enemy.js`

**Interfaces:**
- Consumes: field `hurtT`, `hurtDir`, decay di `updateEnemies` (Task 1).
- Produces: `damageEnemy(e, dmg, opts)` mengisi `e.hurtT = 0.14` & `e.hurtDir` untuk damage non-DoT; `drawEnemy` menerapkan lean `ox/rot/sy`.

- [ ] **Step 1: Tambah T2 ke `ea-enemy.js` (sebelum blok T1 atau setelahnya, di dalam IIFE yang sama)**:

```js
// T2: reaksi kena
{
  windowObj.__clearWave();
  windowObj.__movePlayer(480, 420);
  windowObj.__spawnAt('slime', 620, 420);
  run(16, 50);
  let sl = windowObj.__enemies().find(e => e.type === 'slime');
  ok(sl.spawnT === 0, 'T2 slime siap', sl);
  windowObj.__hit(0, 2, { kbAngle: Math.PI, noReact: true });
  sl = windowObj.__enemies()[0];
  ok(sl.hurtT > 0, 'T2 kena damage → hurtT > 0', sl);
  ok(sl.hurtDir === -1, 'T2 kbAngle π → hurtDir -1', sl.hurtDir);
  windowObj.__hit(0, 1, { kbAngle: 0, noReact: true });
  sl = windowObj.__enemies()[0];
  ok(sl.hurtDir === 1, 'T2 kbAngle 0 → hurtDir +1', sl.hurtDir);
  run(4, 50); // 0,2 dtk > 0,14 dtk
  sl = windowObj.__enemies()[0];
  ok(sl.hurtT === 0, 'T2 hurtT luruh < 0,2 dtk', sl.hurtT);
  windowObj.__hit(0, 1, { dot: true, kind: 'fire', noReact: true });
  sl = windowObj.__enemies()[0];
  ok(sl.hurtT === 0, 'T2 damage DoT tidak memicu hurt', sl.hurtT);
  windowObj.__clearWave();
}
```
- [ ] **Step 2: Jalankan `ea-enemy.js`** → harus gagal (T1 sudah lulus, T2 gagal karena `hurtT` 0).

- [ ] **Step 3: Implementasi** — di `damageEnemy` setelah `e.flash = 0.12;`:
```js
  if (!opts.dot) {
    e.hurtT = 0.14;
    const ha = opts.kbAngle !== undefined ? opts.kbAngle : (player ? angleTo(player.x, player.y, e.x, e.y) : 0);
    e.hurtDir = Math.cos(ha) >= 0 ? 1 : -1;
  }
```
Di `drawEnemy`, sebelum blok squash: `if ((e.hurtT || 0) > 0) { const k = e.hurtT / 0.14; ox += (e.hurtDir || 1) * 4 * k; rot += (e.hurtDir || 1) * 0.16 * k; sy *= 1 - 0.08 * k; }`.

- [ ] **Step 4: Verifikasi** — `node --check`, `make-debug.py`, `ea-enemy.js` rc 0, `ea-harness.js` OK, `ea-deep.js` OK, `ea-deep-t2.js` OK.

---

### Task 3: Pose serang, tick bunyi, & pecahan angkat

**Files:**
- Modify: `index.html` (`startWindup` ~1656, `updateBossAbilities` ~1660, `updateEnemies` ~1744 & ~1763 & ~1781, `drawEnemy` ~2579; tambah helper `impHandPos` di dekat `startWindup`)
- Modify: `Temp\opencode\ea-enemy.js`

**Interfaces:**
- Consumes: field `tgSeed`, `tickT`, `windFx`, `aimTick`, `ringTick`, `aimKick`, `ringKick`; `tone(freq, dur, type, vol, slideTo)`.
- Produces: `function impHandPos(e, q)` → `{ x, y }` (`x = e.x + (e.face || 1) * (8 + q * 5)`, `y = e.y - 6 - q * 2`); `startWindup` mengisi `tgSeed`/`tickT`; pose serang di `drawEnemy`; efek lepas di update.

- [ ] **Step 1: Tambah T3 ke `ea-enemy.js`**:

```js
// T3: timing serangan tetap + pose/kick
{
  // golem: windup tetap 0,55 dtk & slam tepat setelahnya
  windowObj.__clearWave();
  windowObj.__movePlayer(480, 420); windowObj.__god(false);
  windowObj.__spawnAt('golem', 530, 420);
  run(16, 50);
  let go = windowObj.__enemies().find(e => e.type === 'golem');
  ok(go && go.spawnT === 0, 'T3 golem siap', go);
  let frames = 0;
  while (frames < 140 && !(windowObj.__enemies()[0] && windowObj.__enemies()[0].windup > 0)) { run(1, 50); frames++; }
  go = windowObj.__enemies()[0];
  ok(go && go.windup > 0, 'T3 golem memulai windup', go);
  ok(Math.abs(go.windupMax - 0.55) < 1e-6, 'T3 windupMax golem tetap 0,55', go.windupMax);
  ok(go.tgSeed > 0, 'T3 tgSeed terisi', go.tgSeed);
  const hp0 = windowObj.__dbg().hp;
  let n = 0;
  while (n < 40 && windowObj.__enemies().length && windowObj.__enemies()[0].windup > 0) { run(1, 50); n++; }
  ok(n >= 10 && n <= 12, 'T3 windup golem 0,55 dtk = 11–12 langkah 50 ms', { n });
  ok(windowObj.__dbg().hp === hp0 - 1 || windowObj.__enemies().length === 0, 'T3 slam mengenai pemain setelah windup', { hp0, hp: windowObj.__dbg().hp });
  // imp: aim 0,45 dtk, recoil aimKick
  windowObj.__clearWave(); windowObj.__god(true);
  windowObj.__movePlayer(480, 420);
  windowObj.__spawnAt('imp', 700, 420);
  run(16, 50);
  let im = windowObj.__enemies().find(e => e.type === 'imp');
  let sawAim = false, fired = false, kick = 0;
  for (let i = 0; i < 160; i++) {
    im = windowObj.__enemies().find(e => e.type === 'imp');
    if (!im) break;
    if (im.aimT > 0) { sawAim = true; ok(Math.abs(im.aimMax - 0.45) < 1e-6, 'T3 aimMax imp tetap 0,45', im.aimMax); }
    if (sawAim && im.aimT === 0 && windowObj.__proj().length > 0) { kick = im.aimKick; fired = true; break; }
    run(1, 50);
  }
  ok(sawAim && fired, 'T3 imp menembak setelah ancang-ancang', { sawAim, fired });
  ok(kick > 0.3, 'T3 aimKick > 0 tepat setelah menembak', kick);
  run(6, 50); // 0,3 dtk > 0,18 dtk
  im = windowObj.__enemies().find(e => e.type === 'imp');
  ok(im && im.aimKick === 0, 'T3 aimKick luruh < 0,3 dtk', im && im.aimKick);
  // boss: ring 0,6 dtk → 12 proyektil, ringKick
  windowObj.__clearWave();
  windowObj.__spawnAt('boss', 480, 140);
  run(40, 50);
  let b = windowObj.__enemies().find(e => e.type === 'boss');
  let sawRing = false;
  for (let i = 0; i < 160; i++) {
    b = windowObj.__enemies().find(e => e.type === 'boss');
    if (b && b.ringT > 0) { sawRing = true; break; }
    run(1, 50);
  }
  ok(sawRing, 'T3 boss memulai cincin rune', b);
  ok(Math.abs(b.ringMax - 0.6) < 1e-6, 'T3 ringMax boss tetap 0,6', b.ringMax);
  const before = windowObj.__proj().length;
  let rb = 0, rk = 0;
  for (let i = 0; i < 30; i++) {
    run(1, 50); rb++;
    b = windowObj.__enemies().find(e => e.type === 'boss');
    if (windowObj.__proj().length > before) { rk = b ? b.ringKick : 0; break; }
  }
  ok(windowObj.__proj().length - before === 12, 'T3 cincin boss tetap 12 proyektil', windowObj.__proj().length - before);
  ok(rb >= 11 && rb <= 14, 'T3 ringT 0,6 dtk = 12 langkah 50 ms', { rb });
  ok(rk > 0.3, 'T3 ringKick > 0 setelah melepas cincin', rk);
  windowObj.__clearWave(); windowObj.__god(true);
}
```
Catatan: `__god(false)` mematikan invulnerability sebelum uji slam; pastikan slime/`spawn` lain tidak mengenai pemain (wave sudah dibersihkan). Jika boss summon slime mengganggu, abaikan karena tes boss hanya membaca ring.

- [ ] **Step 2: Jalankan `ea-enemy.js`** → T3 gagal (field belum ada).

- [ ] **Step 3: Implementasi di `index.html`**
  - Tambah `function impHandPos(e, q) { const f = e.face || 1; return { x: e.x + f * (8 + q * 5), y: e.y - 6 - q * 2 }; }` sebelum `startWindup`.
  - `startWindup`: tambah `e.tgSeed = randi(0, 9999); e.tickT = 0.16;`.
  - Blok `if (e.windup > 0)` di `updateEnemies`: tambah `wq`, tick bunyi, & pecahan angkat (Desain) persis sebelum `if (e.windup <= 0) doSlam(e);`.
  - Blok imp (`if (e.type === 'imp')`): di `if (e.aimT > 0)` tambah `q0`, `aimTick` tone, percikan ember ke `impHandPos`; di `if (e.aimT <= 0)` SETELAH `spawnProjectile(...)` dan `tone(300, 0.1, ...)` tambah `e.aimKick = 1; e.aimTick = 0;` + `shockRing(hand.x, hand.y, 18, '#ff8a3d')` + 7 streak. Jangan ubah argumen `spawnProjectile` (`x: e.x, y: e.y, angle: angleTo(e.x, e.y, p.x, p.y)`).
  - `updateBossAbilities`: di cabang `if (e.ringT > 0)` tambah streak masuk & `ringTick` tone; di setelah loop `spawnProjectile` tambah `shockRing(e.x, e.y, 64, '#c85aff')`, 14 streak radial, `e.ringKick = 1`. Jangan ubah `ringMax`, jumlah `n`, speed, atau cooldown.
  - `drawEnemy`: tambah pose serang (slam lift + getar, boss charge/turun, boss recoil, imp lean + recoil) sebelum blok squash; setelah `drawImage`/`restore` tambah aura additive windup. Ganti blok `if (e.aimT > 0) {...}` lama dengan versi baru (garis putus-putus + reticle + bola api di `impHandPos` + 3 percikan orbit + tanda seru). Pindahkan deklarasi `const hasBar = !e.boss && e.hp < e.maxHp;` ke atas blok aim (sebelum aim/ring rune) dan HAPUS deklarasi lama di dekat bar HP agar tidak ada `const` ganda dalam satu scope; posisi tanda seru `dy + bob - (hasBar ? 28 : 12)`.

- [ ] **Step 4: Verifikasi** — `node --check`; `make-debug.py`; `ea-enemy.js` rc 0 (T1–T3 lulus); `ea-harness.js` OK; `ea-deep.js` OK; `ea-deep-t2.js` `DEEP T2 OK` (khususnya T2 imp/golem/boss tetap lulus).

---

### Task 4: Telegraph khas (golem, boss, imp, boss ring rune)

**Files:**
- Modify: `index.html` (`drawWindupTelegraph` ~2538; tambah `tgRand` & `drawBossRingRune`; `drawEnemy` blok rune boss ~2636–2651 diganti `if (e.ringT > 0) drawBossRingRune(e);`)
- Create: `Temp\opencode\ea-shot-enemy.py`

**Interfaces:**
- Consumes: `e.tgSeed` (Task 3), `rgba(hex7, a)`, `time`, `TAU`, `clamp`, `impHandPos`.
- Produces: `function tgRand(seed, i)` (0..1 deterministik), `function drawBossRingRune(e)`, `drawWindupTelegraph(e)` baru, garis bidik/reticle imp (Task 3).

- [ ] **Step 1: Implementasi**
  - `function tgRand(seed, i) { const v = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453; return v - Math.floor(v); }` sebelum `drawWindupTelegraph`.
  - Ganti seluruh badan `drawWindupTelegraph(e)` dengan versi Desain (golem: retakan + batu naik + cincin menyusut + takik; boss: sigil ungu berputar + spokes + segitiga + rune + cincin menyusut + kilat tepi). Semua dalam `ctx.save() ... ctx.restore()`, warna via `rgba(hex, a)`.
  - Tambah `drawBossRingRune(e)` (Desain) sebelum `drawEnemy`; di `drawEnemy` ganti blok `// Rune ungu sebelum cincin proyektil boss keluar.` (`if (e.ringT > 0) { ... }`) dengan `if (e.ringT > 0) drawBossRingRune(e);`.

- [ ] **Step 2: Buat `ea-shot-enemy.py`** — impor `ea_scene`, sumber `src = open(Temp/opencode/ea-debug.html).read()`, helper `shot(name, js)` → `ea_scene.build_scene(name, js, src=src)`. Scene (semua mulai `key('Enter'); __adv(3); __god(true); __clearWave(); __movePlayer(440, 330);`):
  - `imp-aim`: `__spawnAt('imp', 620, 330); __adv(16, 0.05); __forceAim(0, 0.12); __adv(0);`
  - `g-wind1`: `__spawnAt('golem', 520, 330); __adv(16, 0.05); __forceWindup(0, 0.42, 0.55); __adv(0);`
  - `g-wind2`: sama dengan `__forceWindup(0, 0.10, 0.55);`
  - `b-wind`: `__spawnAt('boss', 600, 300); __adv(16, 0.05); __setHp(0, 0.6); __forceWindup(0, 0.22, 0.7); __adv(0);`
  - `b-ring`: `__spawnAt('boss', 600, 300); __adv(16, 0.05); __setHp(0, 0.6); __forceRing(0, 0.22); __adv(0);`
  - `imp-run`, `gob-run`, `slime-hop`, `golem-walk`: spawn masing-masing di `(600, 380)` dengan pemain di `(380, 330)`, `__adv(16, 0.05)` lalu `__adv(6, 0.05)` (posisi jalan) untuk melihat pose gerak & debu.
  - Gabungkan crop `(480, 200, 1000, 520)` ke sheet `sheet-n-*.png` (skala 1.5–1.7, label nama) lalu baca gambarnya.

- [ ] **Step 3: Verifikasi visual & regresi** — periksa sheet: cincin menyusut terlihat jelas & berbeda tiap tipe, tidak menutupi sprite berlebihan, retakan/sigil terbaca, garis bidik + reticle imp + "!" terlihat, rune boss berputar. Jalankan ulang `node --check`, `make-debug.py`, `ea-enemy.js`, `ea-harness.js`, `ea-deep.js`, `ea-deep-t2.js`. Jika ada yang terlalu terang/menutupi, tuning alpha/ukuran lalu ulangi screenshot (tetap tanpa mengubah timing/angka gameplay).

---

### Task 5: Efek hantam (slam, lepas cincin, muzzle imp)

**Files:**
- Modify: `index.html` (`doSlam` ~1647)
- Modify: `Temp\opencode\ea-enemy.js`

**Interfaces:**
- Consumes: `addRock`, `addStreak`, `burstParticles`, `shockRing`, `effects`, `addHitStop`, hook `__fx`, `__shocks`.
- Produces: `doSlam(e)` menambah shockRing kedua, streak radial, rock/crack (golem) atau ember ungu (boss), hitStop.

- [ ] **Step 1: Tambah T5 + baris akhir `console.log('ENEMY TEST OK');` ke `ea-enemy.js`**:

```js
// T5: efek hantam slam
{
  windowObj.__clearWave();
  windowObj.__movePlayer(480, 420); windowObj.__god(false);
  windowObj.__spawnAt('golem', 530, 420);
  run(16, 50);
  let hit = false;
  for (let i = 0; i < 200; i++) {
    const g = windowObj.__enemies().find(e => e.type === 'golem');
    if (g && g.windup > 0) {
      const fx0 = windowObj.__fx(), sh0 = windowObj.__shocks();
      let slammed = false;
      for (let j = 0; j < 20; j++) {
        run(1, 50);
        const g2 = windowObj.__enemies().find(e => e.type === 'golem');
        if (!g2 || g2.windup === 0) { slammed = true; break; }
      }
      ok(slammed, 'T5 windup selesai → slam');
      const fx1 = windowObj.__fx(), sh1 = windowObj.__shocks();
      ok(fx1.filter(x => x === 'crack').length > fx0.filter(x => x === 'crack').length, 'T5 slam golem memunculkan retakan (crack)', { fx0, fx1 });
      ok(sh1 >= sh0 + 2, 'T5 slam memunculkan 2 shockRing', { sh0, sh1 });
      hit = true; break;
    }
    run(1, 50);
  }
  ok(hit, 'T5 golem melakukan slam dalam 10 dtk');
  windowObj.__clearWave(); windowObj.__god(true);
}
console.log('ENEMY TEST OK');
```
- [ ] **Step 2: Jalankan `ea-enemy.js`** → T5 gagal (crack/shock belum ada).

- [ ] **Step 3: Implementasi `doSlam(e)`** — tambahkan blok efek Desain sebelum `if (player && dist(...)) hitPlayer(1);` (atau setelah `tone(...)`; urutan tidak memengaruhi damage). Pastikan `shockRing(e.x, e.y, r, ...)` lama tetap ada sehingga total 2 shockRing per slam.

- [ ] **Step 4: Verifikasi** — `node --check`; `make-debug.py`; `ea-enemy.js` → cetak `ENEMY TEST OK`; `ea-harness.js` OK; `ea-deep.js` OK; `ea-deep-t2.js` `DEEP T2 OK`.

---

### Task 6: Verifikasi menyeluruh, screenshot akhir, & ledger

**Files:**
- Modify: `ea-enemy.js` (tambah T6), `ea-shot-enemy.py` (scene tambahan), `docs/superpowers/plans/ledger-tahap2.md`

- [ ] **Step 1: Tambah T6 (pause, hitStop, player null) ke `ea-enemy.js` sebelum baris `console.log('ENEMY TEST OK');`**:

```js
// T6: pause, hitStop, & game over dengan musuh di layar
{
  windowObj.__clearWave();
  windowObj.__god(true);
  windowObj.__movePlayer(480, 420);
  windowObj.__spawnAt('imp', 620, 420);
  run(16, 50);
  windowObj.__forceAim(0, 0.2);
  const t0 = windowObj.__time();
  key('KeyP'); // pause
  ok(windowObj.__dbg().state === 'paused', 'T6 state paused', windowObj.__dbg().state);
  run(5, 50);
  ok(windowObj.__time() === t0, 'T6 waktu beku saat pause', { t0, now: windowObj.__time() });
  key('KeyP'); // lanjut
  ok(windowObj.__dbg().state === 'playing', 'T6 lanjut main', windowObj.__dbg().state);
  // hitStop: cast sihir besar memicu hitStop → update early-return; render tetap jalan tanpa error
  windowObj.__clearWave();
  run(30, 50); // pastikan cooldown cast habis
  cast('QQQ');
  ok(windowObj.__dbg().hs > 0, 'T6 sihir besar memicu hitStop', windowObj.__dbg().hs);
  run(4, 50);
  ok(windowObj.__dbg().state === 'playing', 'T6 tetap playing setelah hitStop', windowObj.__dbg());
  // game over dengan imp & aim di layar (player null tidak boleh bikin draw error)
  windowObj.__clearWave();
  windowObj.__spawnAt('imp', 620, 420);
  run(16, 50);
  windowObj.__forceAim(0, 0.2);
  windowObj.__gameover();
  run(3, 50);
  ok(windowObj.__dbg().state === 'gameover', 'T6 gameover aman dirender', windowObj.__dbg().state);
  key('Enter'); step(3); // kembali ke title/ready
}
```
Catatan: `key('KeyP')` toggle pause sesuai binding; jika keyup tidak diperlukan, `key()` helper di boilerotplate mengirim keydown saja (sama seperti `ea-deep*.js`). `cast` helper mengirim `KeyQ` 3× lalu `Space`.

- [ ] **Step 2: Jalankan suite lengkap** — `node --check` rc 0; `python make-debug.py`; `ea-harness.js`; `ea-deep.js`; `ea-deep-t2.js`; `ea-enemy.js` (`ENEMY TEST OK`). Ulangi `ea-harness.js` 2× untuk memastikan tidak flaky.

- [ ] **Step 3: Screenshot akhir** — jalankan `ea-shot-enemy.py`; buat & baca sheet: (a) telegraph golem q≈0.24 & 0.78, boss windup, boss ring, imp aim; (b) gerak slime/goblin/imp/golem + debu; (c) momen impact slam golem (mis. `__forceWindup(0, 0.03, 0.55); __adv(2, 0.05)` atau frame setelah slam) dan tembakan imp (setelah `aimT` habis). Pastikan: tidak ada error (`document.title` bukan `ERR ...`), sprite tidak tertutup blob, telegraph terbaca, pose khas terlihat. Tuning bila perlu lalu ulangi tes.

- [ ] **Step 4: Perbarui ledger** — tambahkan bagian `=== Putaran Musuh: Animasi & Telegraph (Paket A, visual-only) — 2026-12-17 ===` ke `ledger-tahap2.md`: daftar fitur (pose gerak per tipe, hadap, debu langkah, hurt squash, pose serang, tick bunyi, pecahan angkat, telegraph khas golem/boss/imp/rune, efek slam/muzzle), catatan tes & screenshot, dan penegasan angka gameplay tidak berubah.

- [ ] **Step 5: Laporan akhir ke user** — ringkas fitur dalam bahasa Indonesia, hasil verifikasi, dan catatan bahwa Paket B/C masih tersedia sebagai lanjutan.
