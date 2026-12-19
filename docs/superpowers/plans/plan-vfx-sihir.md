# Peningkatan Animasi Keluar Sihir (Semua Elemen) — Rencana

**Goal:** Membuat momen pelepasan sihir dan proyektil Api/Air/Tanah/Angin terbaca jelas khas elemennya, tanpa mengubah gameplay (damage, cooldown, kontrol, 34 resep tetap).

**File:** `C:\Users\Advan\elemental-alchemy\index.html` saja.

## Pendekatan
- Perluas sistem partikel dengan bentuk `streak` (goresan searah gerak) dan `rock` (batu poligon berputar), plus properti `drag` per partikel.
- Efek `effects.draw` baru untuk momen cast: `gust` (sabit angin), `crack` (retakan tanah), `flare` (lidah api), `jet` (semburan air).
- `castSpell()` memanggil `spawnCastLaunch(els, angle)` yang memilih efek sesuai elemen dalam resep (bisa kombinasi).
- Redesign gambar proyektil: angin = sabit berlapis + jejak streak; tanah = batu bersudut berputar + debu/kerikil + pecahan saat kena; air = tetesan + busa; es = segi enam berfaset; api = lidah api berlapis berkedip.
- Zona `wind`/`sand` (Hurricane, Dust Devil, Sandstorm) diberi garis pusaran & streak berputar; emisi partikel zona jadi streak.
- Dash angin (`RR`) dan upgrade `gustDash` memakai streak.

## Tasks
1. Helper partikel `addStreak`, `addRock`; `burstParticles('earth')` jadi batu + debu; update/draw partikel.
2. Fungsi `spawnCastLaunch` + 4 `castLaunch*` + helper debris; panggil di `castSpell`.
3. `spawnProjectile` tambah `rot`/`spin`; `updateProjectiles` rotasi batu, trail per jenis, debris saat kena.
4. `drawProjectiles` redesign (wind/earth/water/ice/fire).
5. `drawZones` + `updateZones` untuk wind/sand; `tryDash` & dash spell pakai streak.
6. `drawEffects` tambah gust/crack/flare/jet.

## Verifikasi
- `node --check` hasil ekstrak script.
- `make-debug.py` regenerasi `ea-debug.html`, lalu `ea-harness.js`, `ea-deep.js`, `ea-deep-t2.js`.
- Screenshot Chrome headless: cast R, E, QQQ/EEE, RRR minimal 4 scene.
- Update `ledger-tahap2.md`.
