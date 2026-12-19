# Desain Tahap 2 — Rasa Pertarungan & Mekanik Hidup

Tanggal: 2026-12-17
Berkas sasaran: `elemental-alchemy/index.html` (satu file, tanpa aset/library eksternal)

## Maksud & alasan

Pemain sudah nyaman dengan kontrol (mouse-only + QWER + Spasi + Shift + C + Tab) dan tempo
yang lebih lambat. Yang kurang sekarang adalah **kejelasan dan kejutan**:

- Serangan musuh tidak punya ancang-ancang visual; musuh muncul mendadak; status (basah,
  terbakar, beku) tidak terlihat; musuh mati langsung hilang.
- Gelombang selalu sama; reaksi elemen tidak terdokumentasi di Buku; kartu upgrade masih
  stat polos.

Tujuan: pertarungan terasa lebih hidup dan adil dibaca (Tahap A), lalu variasi permainan
bertambah tanpa merusak tempo lambat (Tahap B).

## Tujuan, batasan, anti-tujuan

**Tujuan**
- Setiap serangan musuh bisa dibaca sebelum kena.
- Status & reaksi elemen terlihat jelas di layar dan terdokumentasi di Buku.
- Gelombang punya variasi modifier mulai gelombang 3.
- Ada 4 kartu upgrade yang mengubah cara bermain (bukan sekadar angka).

**Batasan (tidak berubah)**
- Satu file `index.html`, tanpa aset eksternal, `imageSmoothingEnabled = false`.
- 34 resep kanonik tetap; kontrol tetap; UI bahasa Indonesia.
- Tempo tetap lambat: jeda cast 0,34 dtk, musuh maks 10, waktu istirahat 4 dtk.
- Tidak ada backend, tidak ada penyimpanan progres permanen.

**Anti-tujuan (gagal kalau terjadi)**
- Layar jadi terlalu ramai sampai ancang-ancang malah tidak terbaca.
- Spawn bertahap membuat gelombang terasa kosong/berlama-lama.
- Modifier/tuning baru membuat tempo terasa cepat lagi.

## Pendekatan

Dipilih **C — gabungan bertahap**: inti Tahap A dikerjakan dulu supaya setiap mekanik baru di
Tahap B (portal spawn, modifier, upgrade) terbaca jelas lewat visual yang sama.

Alternatif yang ditinggalkan:
- **A saja**: aman, tapi variasi permainan tidak bertambah.
- **B saja**: mekanik baru tidak akan terbaca tanpa ancang-ancang & ikon status.

## Tahap A — Rasa Pertarungan

### A1. Musuh
- **Portal spawn**: `spawnEnemy` memberi `spawnT` (0,7 dtk biasa; 1,2 dtk boss). Selama
  `spawnT > 0` musuh tidak bergerak, tidak menyentuh pemain, tidak bisa diserang. Digambar
  lingkaran portal yang menyempit + musuh muncul dari bawah (alpha naik).
- **Ancang-ancang serangan**:
  - *Imp*: 0,45 dtk mengumpulkan bola api di atas kepala (membesar); arah bidik dihitung
    saat melepas, jadi masih bisa dihindari.
  - *Golem*: lingkaran merah di lantai sekarang **terisi** mengikuti sisa waktu windup
    (bukan lingkaran statis), golem sedikit membesar/mengangkat badan.
  - *Boss*: 0,6 dtk rune ungu berdenyut sebelum cincin proyektil keluar; 0,5 dtk tanda
    gelap di titik summon sebelum slime muncul; slam memakai lingkaran terisi.
- **Animasi mati**: sprite musuh memudar dan naik singkat (~0,25 dtk) lewat entri efek
  ringan, partikel kematian mengikuti elemen terakhir yang menempel (api → bara, beku → es,
  basah → air, default sesuai jenis musuh).
- **Ikon status** di atas bar HP (maks 3 ikon kecil 8px): tetes air (basah), api (terbakar),
  kristal (beku), bintang (stun), pusaran (lambat).
- **Gerak**: bob halus mengikuti `e.anim`; squash singkat saat spawn selesai.

### A2. Pemain
- **Pose cast**: ujung tongkat menyala dan bola elemen yang dipakai melesat/berkumpul di
  ujung tongkat selama `castAnim`, badan sedikit mundur (recoil halus).
- **Jejak dash**: simpan posisi terakhir selama dash, gambar siluet memudar (alpha turun).
- **Vignette merah**: saat HP = 1, tepi layar berdenyut merah lembut.

### A3. Layar & umpan balik
- **Kilat layar**: sihir "besar" (self-burst radius ≥ 110, atau 3 elemen dengan efek area)
  memberi kilatan warna elemen yang pudar ~0,25 dtk di seluruh kanvas.
- **Angka reaksi** (UAP/BEKU/PECAH/BARA) tampil lebih besar (15px) dan lebih lama.
- Debu halus melayang di arena (ambient, sangat jarang) agar latar tidak statis.

## Tahap B — Mekanik

### B1. Spawn bertahap
- `startWave` tidak lagi memanggil `spawnEnemy` langsung untuk semua musuh; ia mengisi
  `spawnQueue = [{type, x, y, delay, opts}]`.
- Musuh biasa masuk berjarak ~0,35–0,5 dtk satu sama lain (total ~2–3 dtk untuk 10 musuh).
- Boss: muncul di tengah-atas segera (portal 1,2 dtk); imp menyusul setelah 1,5 dtk.
- Gelombang dianggap selesai bila `enemies.length === 0 && spawnQueue.length === 0`.
- Pemain tetap bisa gerak & cast selama jeda; hanya saja musuh masuk satu per satu.

### B2. Modifier gelombang (mulai gelombang 3, bukan gelombang boss)
Satu modifier acak per gelombang, diumumkan di sub-banner dan ditampilkan kecil di HUD:

| Id | Nama | Efek |
|---|---|---|
| `cepat` | GELOMBANG CEPAT | Kecepatan musuh +18%, XP +25% |
| `elite` | GELOMBANG ELITE | 1 musuh dijamin elite, peluang elite lain +10% |
| `rapuh` | GELOMBANG RAPUH | HP musuh −25%, jumlah musuh +2 |
| `padat` | GELOMBANG PADAT | Jumlah musuh −2, HP +40%, peluang elite 25% |

- `waveMod` disimpan global untuk gelombang berjalan; `spawnEnemy(type, x, y, waveN, opts)`
  menerima `{ elite, hpMul, speedMul, xpMul, delay }` sehingga semua pengali dihitung di
  satu tempat (perbaikan dari `elite` boolean sebelumnya).
- Modifier tidak berlaku untuk gelombang boss.

### B3. Kartu upgrade baru (4)
| Nama | Efek |
|---|---|
| Jejak Es | Dash meninggalkan ledakan es di titik awal & tujuan (radius 60, dmg 10, beku 0,5 dtk) |
| Bara Menular | Musuh yang mati saat terbakar meledak api (radius 55, dmg 8, bakar 2 dtk) |
| Hembusan | Dash mendorong musuh di jalur (dmg 6, dorong 180) |
| Kabut Dingin | Musuh dalam radius 70 dari pemain melambat 18% |

- Kartu baru bertanda `once: true` (hanya ditawarkan sekali per run). Pemain melacak
  `player.upgrades` (Set id); `openLevelUp` melewati kartu `once` yang sudah dimiliki.
- Dipasang di titik yang sudah ada: `tryDash` (Jejak Es, Hembusan), `killEnemy` (Bara
  Menular), `updateEnemies` (Kabut Dingin).

### B4. Buku Alkimia: tab REAKSI
- Dua tab di bagian atas buku: **RESEP** (grid 34 sihir seperti sekarang) dan **REAKSI**.
- Tab bisa diklik; tombol `Tab` tetap menutup buku.
- Isi tab REAKSI: 4 kartu reaksi (UAP, BEKU, PECAH, BARA) berisi formula pemicu, pengali
  damage, dan efeknya — sesuai `reactElements` yang sudah ada.
- Status "reaksi ditemukan" tidak dilacak terpisah; semua reaksi langsung terlihat.

## Keputusan yang diambil desainer (bisa dikoreksi)
- Ambang "sihir besar" untuk kilat layar: self-burst radius ≥ 110 atau ada part `rain`/
  `tsunami`/`vortex`.
- Jumlah ikon status dibatasi 3 agar tidak menutupi bar HP.
- `spawnQueue` tidak memberi hadiah/bonus waktu; tempo istirahat tetap 4 dtk.
- Tidak ada perubahan audio di tahap ini.

## Verifikasi
- `node --check` pada skrip hasil ekstraksi.
- Harness Node (`ea-harness.js`, `ea-deep.js`) diperbarui untuk `spawnQueue`, `spawnT`,
  `waveMod`; skenario: 34 cast, dash, buku (tab reaksi), level-up, boss, gelombang 10/15.
- Chrome headless: screenshot judul, main, buku (tab reaksi), level-up + cek log konsol
  bebas error.
