# Game Feel & Juice 2.0 + Buku Alkimia Hidup

Tanggal: 2026-12-17 · Status: menunggu persetujuan

## Intent

Mempertebal umpan balik sensorik tiap aksi (getar, hentakan, suara, kilat, angka) supaya tiap cast terasa berbobot, dan menjadikan Buku Alkimia sebagai koleksi yang bikin pemain betah main lagi. Ini penyempurnaan sistem yang sudah ada, bukan mekanik baru.

## Why

Pemain minta "juice" yang lebih mantap agar betah. Game sudah punya hitstop, shake, kamera tendang, audio prosedural, orb slot, dan hitungan resep; yang kurang adalah kekuatan, variasi, dan penghubung antar-elemen (suara per slot, pop orb, aura 3-slot, combo, statistik buku).

## Goals

1. Hitstop & shake dinamis yang proporsional dan aman.
2. Audio pitch escalation per slot (C5/E5/G5) dan cast bertingkat.
3. Indikator combo + feedback visual (pop orb, aura 3-slot, angka besar).
4. Buku resep: hitungan pemakaian, bintang 3 teratas, progress bar, badge 34/34.

## Non-goals

- Tidak menambah sistem crit berbasis damage acak; damage tetap deterministik.
- Tidak mengubah 34 resep kanonik, ENEMY_DEFS, wave, AI boss, ekonomi XP, atau angka gameplay lain.
- Tidak menambah frame sprite musuh.

## Anti-goals

- Efek yang menutupi telegraph musuh atau membuat layar tak terbaca.
- Lonjakan waktu frame (partikel/garis berlebihan, audio node menumpuk tanpa batas).
- Suara yang tetap berbunyi saat `muted` atau tanpa AudioContext.

## Constraints

- Single file `index.html`, Canvas 2D, `imageSmoothingEnabled = false`, canvas 960×540, tanpa library eksternal.
- `tone()` hanya di kode `update*`/event handler, tidak di `draw*`.
- Semua animasi berbasis `time`/`e.anim`; tidak boleh menggeser layar permanen (`save/restore` per frame sudah ada di `render()`).
- Flash layar penuh (`flashScreen`) tetap HANYA untuk sihib besar (dikunci tes T4 di `ea-deep.js`).
- UI bahasa Indonesia; desimal koma di teks.
- Regresi wajib lulus: `ea-harness.js`, `ea-deep.js`, `ea-deep-t2.js`, `ea-enemy.js`.

## Approaches yang dipertimbangkan

1. **Tanpa crit gameplay; rasa "critical" lewat hitstop + kilat + angka besar** *(dipilih)*. Aman untuk keseimbangan, sesuai permintaan "tanpa merusak mekanisme".
2. Crit visual saja (label acak). Kurang berdampak dan berisiko menyampaikan informasi palsu.
3. Crit penuh (peluang + damage ganda). Mengubah keseimbangan gameplay → ditolak.

## Desain

### 1. Hitstop & screen shake dinamis

- Hitstop di `castImpact`: 1-elemen `0,015`; 2-elemen `0,028`; 3-elemen `0,045`; sihir besar `+0,02` (total 3-elemen besar `0,065`... dibatasi `0,05` lewat konstanta `HITSTOP_MAX = 0.05` agar sesuai 30–50 ms). Implementasi: `addHitStop(Math.min(HITSTOP_MAX, ...))`.
- Hitstop tambahan saat serangan mengenai **boss/musuh elite**: `addHitStop(0.02)` sekali per cast (bukan per musuh) di `damageEnemy` bila `e.boss || e.elite` dan bukan DoT, dengan pengunci per-cast `e.hitStopCast !== castSeq`.
- Shake proporsional: di `castImpact` buat `shake = Math.max(shake, tier * 2.2 + (big ? 4 : 0))` (1-el ≈ 2,2 · 2-el ≈ 4,4 · 3-el ≈ 6,6 · 3-el besar ≈ 10,6); pemain kena hit tetap 10; slam boss 12 / golem 6 (tidak berubah).
- Redaman halus: `shake` meluruh eksponensial `shake *= Math.pow(0.0015, dt)` (bukan linear `- dt*40`), plus ambang kecil `if (shake < 0.05) shake = 0`. `camKickX/Y` dan `zoomPunch` tetap seperti sekarang.
- Jaminan reset: `render()` sudah membungkus semua transform dalam `ctx.save()/ctx.restore()`; tidak ada perubahan transform di luar pembungkus itu. Ditambah tes regresi (lihat Bagian Tes).

### 2. Audio pitch escalation (Web Audio)

- Fungsi baru `sfxSlot(el, slot)` menggantikan panggilan `sfxElement(el)` di `queueElement`: timbre elemen tetap dipertahankan (Q sawtooth, W sine, E square, R triangle), tetapi frekuensi dasarnya diganti nada slot: slot 1 C5 (523,25), slot 2 E5 (659,25), slot 3 G5 (783,99), ditambah lonceng lembut (triangle, oktaf atas, volume kecil).
- `slot = player.queue.length` sebelum push (0 → C5, 1 → E5, 2 → G5).
- `sfxCast(els)` ditulis ulang bertingkat: 1-elemen = blip pendek tajam (square + noise pendek); 2-elemen = dua layer + noise tebal; 3-elemen = chord 3 nada (akar + kuint + oktaf) + noise sweep turun + tone sub bass.
- Semua lewat `tone`/`noise` yang sudah aman saat `AC` null / `muted`.

### 3. Indikator combo & feedback visual

- Pop orb: field `popT` di player per slot (`pop: [0,0,0]`); `queueElement` mengisi `pop[slot] = 0.18`; luruh di `updatePlayer`. `drawOrb` menerima skala pop → `r * (1 + 0.35 * popT/0.18)`; dipakai di orb atas kepala dan HUD.
- Aura 3-slot: saat `queue.length === 3`, `drawPlayer` menggambar cincin tambahan berdenyut + 4 kilau kecil (aditif) di sekitar karakter. Hanya visual, berbasis `time`.
- Combo: `castSeq++` di setiap cast; saat cast, `comboN = 0; comboT = 0.8`. Di `damageEnemy` (bukan DoT, bukan burn): `comboN++`, `comboT = 0.8`. Saat `comboN >= 3`, gambar "COMBO xN" di atas pemain yang membesar lalu pudar; setelah `comboT` habis reset.
- Angka damage: untuk hit dari cast 3-elemen (disimpan `castTier` saat cast), `floatText` memakai `size + 2` dan warna lebih terang; hit biasa tidak berubah. Flash putih layar penuh tidak dipakai (dikunci tes); ganti dengan kilatan lokal: `hitSpark` ekstra + `shockRing` kecil di musuh yang kena.

### 4. Buku resep

- Statistik persisten di `localStorage` kunci `ea_book`: `{ uses: { KEY: n }, found: [KEY...], celebrated: bool }`. Dibaca saat boot (try/catch seperti `ea_best`), ditulis saat cast dan saat temuan baru.
- `castSpell`: `bookUses[key] = (bookUses[key]||0) + 1`; jika `key` belum ada di koleksi → push + jika koleksi genap 34 dan `!celebrated` → set `celebrated`, tampilkan badge perayaan.
- Buku (tab RESEP): tiap resep yang ditemukan menampilkan `xN` di kanan nama; 3 resep dengan pemakaian terbanyak mendapat bintang `★` (seri dipecah menurut urutan ALL_KEYS). Progress bar kecil di bawah judul: rangka + isi emas `found/34` dengan teks "Ditemukan: N / 34".
- Badge perayaan: `banner = { title: 'SEMUA RESEP LENGKAP!', sub: 'Koleksi alkemis 34 / 34', t: 4 }` + `sfxDiscover()` (hanya sekali seumur save).
- Hitungan buku bersifat lintas-run; HUD dan banner "RESEP BARU DITEMUKAN!" dalam run tetap memakai `found` per-run seperti sekarang (tidak ada perubahan gameplay).

## Tes

- `ea-juice.js` (VM, pola `ea-deep-t2.js`):
  - pitch slot: `sfxSlot` memanggil osc dengan 523,25 / 659,25 / 783,99 (mock AudioContext mencatat frekuensi).
  - hitstop: cast 1/2/3 elemen → `hitStop` 0,015 / 0,028 / 0,045 dan tidak pernah > 0,05; sihir besar menaikkan tapi tetap ≤ 0,05.
  - shake proporsional: tier lebih tinggi → nilai `shake` lebih besar (hook `__shake`).
  - pop orb: setelah queue 1 elemen → `pop[0] > 0`, luruh ke 0 setelah 0,2 dtk.
  - combo: cast yang mengenai 3+ musuh → `comboN >= 3` (hook `__combo`), reset setelah 0,8 dtk.
  - buku: localStorage mock menyimpan uses/found; setelah 34 resep unik → badge muncul sekali.
  - transform shake: setelah frame dengan shake besar, `ctx.getTransform()` di awal frame berikutnya = identitas (mock mencatat setTransform/translate).
- Screenshot deterministik (`ea_scene.py`): orb 3-slot + aura, combo counter, buku dengan `xN` + bintang + progress bar, badge 34/34.
- Regresi penuh: `node --check`, `make-debug.py`, `ea-harness.js`, `ea-deep.js`, `ea-deep-t2.js`, `ea-enemy.js`.

## Yang diputuskan builder

- Angka akhir hitstop/shake boleh dituning saat tes visual, selama batas (≤ 50 ms hitstop, gameplay tidak berubah) dijaga.
- Detail bentuk progress bar, ikon bintang, dan animasi pop boleh disesuaikan dengan gaya pixel-art yang ada.
