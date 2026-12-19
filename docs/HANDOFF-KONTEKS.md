# Handoff Konteks — Elemental Alchemy

Tempel blok ini ke tab/sesi lain agar agent di sana langsung paham konteks.

## Proyek
- Game: **Elemental Alchemy** (arena survival roguelite, pixel art 16-bit).
- Lokasi: `C:\Users\Advan\elemental-alchemy`
- Stack: **Vite + Vanilla JS + Canvas 2D** (tanpa framework game). Web Audio API prosedural (tanpa file audio).
- UI bahasa Indonesia. Desimal di teks pakai koma; kode pakai titik.
- Kanvas internal 960×540, `imageSmoothingEnabled = false`.

## Struktur
- `src/main.js` — canvas, input keyboard/mouse, fullscreen, mulai game.
- `src/game/state.js` — state global `G` (player, enemies, projectiles, particles, zones, decals, inputBuffer, dll).
- `src/game/constants.js` — elemen Q/W/E/R, palet, UPGRADES, posisi tombol HUD.
- `src/game/entities.js` — player, musuh, proyektil, partikel (object pool), zona, decals, FSM musuh, upgrade level-up.
- `src/game/renderer.js` — semua gambar pixel art: HUD, efek, zona, proyektil, partikel, lightning, decals.
- `src/game/spells.js` — 34 resep sihir, cast, cooldown per tier.
- `src/game/ui.js` — HUD bawah, Buku Alkimia, kartu upgrade.
- `src/game/engine.js` — loop `requestAnimationFrame`, update, wave, debug hooks (`__EA_DEBUG`).
- `src/game/audio.js` — SFX & musik chiptune prosedural + master compressor.

## Sistem yang sudah selesai
- 34 resep sihir (1/2/3 elemen, total 34 kunci).
- VFX: gundukan tanah, es kristal, angin sabit, zona lantai beranimasi penuh (spawn → aktif → dying 0,6 dtk), decals lantai (gosong/retak/es/genangan, cap 80), color ramp api, partikel 2.5D (z/vz memantul), shockwave/blast berfase, sprite VFX Pixelbolt (ledakan api, ice-shatter).
- Progresi: mulai hanya elemen Q dan 1 slot; unlock elemen & slot lewat kartu upgrade; charge elemen 3 stok (isi ulang 1,5 dtk); cast cooldown per tier 0,35 / 1,2 / 3,2 dtk; input buffering 120 ms.
- FSM musuh: IDLE → CHASE → TELEGRAPH → ATTACK → RECOVERY, dengan STUNNED/FROZEN override dan indikator telegraph di lantai.
- Kamera: hitstop, shake, micro-zoom 1.03x (3-elemen / boss), delta time di-clamp maks 50 ms.
- Fullscreen (tombol FULL/EXIT + tombol F), mute (M, tersimpan di localStorage).
- Audio: SFX berlapis per elemen/tier, musik latar chiptune loop (Am-F-C-G, 92 BPM), master gain → DynamicsCompressor.

## Konvensi kerja
- Semua perubahan visual harus **visual-only** kecuali diminta lain; jangan ubah damage/durasi/radius/34 resep.
- Verifikasi wajib: `npm.cmd run build` di `C:\Users\Advan\elemental-alchemy` harus sukses.
- Suite regresi (di `C:\Users\Advan\AppData\Local\Temp\opencode`): `node ea-mod-harness.js`, `node ea-mod-deep.js`, `node ea-mod-deep-t2.js`, `node ea-mod-enemy.js`, `node ea-juice.js` — semua harus lulus.
- Catatan putaran kerja ada di `docs/superpowers/plans/ledger-tahap2.md`.
- Dev server: `http://localhost:5174/`.

## Ide/lanjutan yang masih terbuka
- Paket B: struktur 3 fase telegraph/impact/dissipate untuk skill ground-target besar (meteor/geyser telegraph).
- Signature ult per skill (Meteor, Geyser, Chain Lightning, Black Hole, dst).
- Aset VFX tambahan dari pixelfx/Pixelbolt untuk hit/air/petir.
- Opsi starter Q/W/E/R di layar mulai.
- Menyelaraskan SFX dengan `pixel-arena/docs/sfx-spec.md` (wave-start, game-over, victory, ducking musik).
