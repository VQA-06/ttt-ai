# Tic-Tac-Toe AI

Aplikasi web Tic-Tac-Toe 3x3 yang berjalan penuh di sisi klien menggunakan agen Tabular Q-Learning. Seluruh inferensi AI dijalankan di browser dengan membaca tabel Q statis (`ai_core.json`), tanpa server backend dan tanpa perhitungan Minimax saat runtime. Pemain memegang bidak `X` dan selalu melangkah pertama, sedangkan AI memegang bidak `O`.

## Arsitektur Sistem dan Struktur Direktori

Sistem terbagi menjadi dua subsistem terpisah: jalur pelatihan offline di `ml-training/` dan antarmuka permainan di `frontend/`. Pelatihan menghasilkan satu berkas kontrak statis di `frontend/public/ai_core.json` yang diambil satu kali saat aplikasi web dimuat.

Konfigurasi abaian Git dan dokumentasi yang sebelumnya berada di `frontend/.gitignore` dan `frontend/README.md` telah disatukan ke tingkat root repositori (`.gitignore` dan `README.md`).

```text
ttt-ai/
├── .gitignore                      # Aturan abaian gabungan (Node/Vite, Python, editor, OS)
├── AGENTS.md                       # Aturan teknis dan batasan pengembangan repositori
├── PRD.md                          # Spesifikasi produk dan kriteria penerimaan
├── README.md                       # Dokumentasi utama proyek
├── ml-training/
│   └── train.py                    # Pelatihan Q-Learning, konsolidasi Bellman, ekspor, verifikasi
└── frontend/
    ├── .oxlintrc.json              # Konfigurasi linter oxlint
    ├── index.html                  # Inisialisasi tema awal terang/gelap sebelum render
    ├── package.json                # Dependensi dan skrip npm frontend
    ├── package-lock.json           # Pengunci versi dependensi npm
    ├── vite.config.js              # Konfigurasi Vite dengan plugin React dan Tailwind v4
    ├── public/
    │   ├── ai_core.json            # Tabel Q statis hasil pelatihan train.py
    │   └── favicon.svg             # Ikon grid 3x3
    └── src/
        ├── App.jsx                 # Komponen UI, manajemen giliran, skor, dan mode kesulitan
        ├── index.css               # Token warna terang/gelap, font, dan aturan animasi
        ├── main.jsx                # Entrypoint React dan impor font self-hosted
        └── utils/
            ├── aiLogic.js          # Fungsi murni papan, lookup Q-table, dan adaptasi level
            └── aiLogic.test.js     # 14 kasus uji unit berbasis node:test untuk aiLogic.js
```

## Prasyarat dan Cara Menjalankan

### Prasyarat

* Python 3 dengan pustaka `numpy` (diuji pada Python 3.14.10 dan NumPy 2.5.5) untuk pelatihan dan verifikasi model di `ml-training/`.
* Node.js dan npm (diuji pada Node.js v26.14.0 dan npm 12.2.3) untuk menjalankan dan membangun `frontend/`.

### Pelatihan dan Verifikasi Model (`ml-training/`)

Jalankan perintah berikut dari direktori `ml-training/`:

```bash
# Melatih ulang model, melakukan konsolidasi, mengekspor ai_core.json, dan memverifikasi
python3 train.py

# Memverifikasi ulang berkas ai_core.json yang sudah ada tanpa melatih ulang
python3 train.py --verify
```

Perintah `train.py` menimpa `frontend/public/ai_core.json` dan mengembalikan kode keluar bukan nol apabila validasi skema atau pemeriksaan negamax gagal.

### Pengaturan, Pengembangan, dan Build (`frontend/`)

Jalankan perintah berikut dari direktori `frontend/`:

```bash
# Memasang dependensi
npm install

# Menjalankan server pengembangan lokal (Vite)
npm run dev

# Menjalankan 14 kasus uji unit aiLogic.js (node:test)
npm test

# Memeriksa kualitas kode dengan oxlint
npm run lint

# Membangun bundel produksi ke frontend/dist/
npm run build

# Meninjau hasil build produksi secara lokal
npm run preview
```

## Cara Kerja AI

### Pelatihan Dua Tahap (`ml-training/train.py`)

Pelatihan tidak menanamkan aturan strategi atau heuristik langkah apa pun selain aturan langkah sah dan kondisi menang pada `WIN_LINES`. Prosesnya berlangsung dalam dua tahap dengan seed deterministik (`SEED = 20240517`):

1. **Self-play TD(0)**: Agen memainkan `50.000` episode melawan dirinya sendiri menggunakan satu tabel Q bersama berdasarkan paritas giliran (`turn_of`: `X` jika jumlah bidak `X` sama dengan `O`). Parameter belajar meluruh secara linear dari `ALPHA_START = 0.6` ke `ALPHA_END = 0.12`, dan eksplorasi epsilon-greedy meluruh dari `EPSILON_START = 1.0` ke `EPSILON_END = 0.06` dengan faktor diskonto `GAMMA = 0.95`. Pembaruan target bersifat zero-sum: kemenangan langsung bernilai `1.0`, seri bernilai `0.0`, dan posisi non-terminal melakukan bootstrapping ke `-GAMMA * best_value` milik langkah balasan terbaik lawan.
2. **Consolidation pass Bellman bottom-up**: Setelah 50.000 episode self-play, jalur yang jarang dikunjungi masih dapat menyisakan ketidaktepatan nilai. Fungsi `consolidate()` menelusuri seluruh `4.520` posisi playable dari yang paling penuh ke paling kosong (`reachable_states()`) dan menerapkan pembaruan Bellman satu langkah secara batch (`CONSOLIDATION_ALPHA = 0.8`, batas `CONSOLIDATION_MAX_SWEEPS = 40`, toleransi `CONSOLIDATION_TOLERANCE = 1e-6`). Tahap ini konvergen dalam `13` sweep.

Setelah ekspor, `verify()` memvalidasi skema seluruh `5.478` state (menolak tipe `bool`, nilai non-numerik, atau non-finite, serta memastikan seluruh sel terisi dan state terminal bernilai `0.0`), lalu mencocokkan seluruh pilihan greedy pada `4.520` posisi playable terhadap permainan negamax eksak (`exact_move_classes`) dengan `0` disagreement (nol kemenangan terlewat dan nol langkah menuju posisi kalah). Selain itu, `evaluate()` menjalankan uji acak 2.000 ronde `O (q-table)` melawan `X (random)` dan 300 ronde `Q` melawan `Q`.

### Struktur Kontrak `ai_core.json`

Berkas `frontend/public/ai_core.json` ditulis sebagai JSON satu baris berukuran `298.330` byte dan berisi `5.478` state yang dapat dicapai secara legal:

* **Komposisi state**: `4.520` state playable (`2.423` giliran `X` dan `2.097` giliran `O`) serta `958` state terminal (`626` kemenangan `X`, `316` kemenangan `O`, dan `16` hasil seri).
* **Format entri**: Setiap kunci berupa string 9 karakter menggunakan `'X'`, `'O'`, dan `'_'` untuk petak kosong. Nilainya berupa array 9 float nilai Q untuk masing-masing indeks papan `0` sampai `8`.
* **Presisi dan nilai unik**: Nilai pada petak yang sudah terisi selalu `0.0`, sedangkan petak kosong dibulatkan hingga 4 angka desimal. Karena faktor diskonto `GAMMA = 0.95` dan konvergensi eksak, seluruh nilai Q pada tabel terbagi ke dalam 7 nilai unik: `[-0.95, -0.8574, -0.7738, 0.0, 0.8145, 0.9025, 1.0]`.

### Inferensi Runtime (`frontend/src/utils/aiLogic.js`)

Saat inisialisasi, `App.jsx` mengambil `${import.meta.env.BASE_URL}ai_core.json`, memvalidasi payload sebagai objek non-null non-array, lalu menjalankan logika permainan melalui fungsi murni di `aiLogic.js`:

* `checkWinner(board)`: Memeriksa 8 garis `WIN_LINES`, menggabungkan seluruh indeks sel unik apabila terjadi kemenangan ganda dalam satu langkah, dan mengembalikan `{ winner, line }` atau `null`.
* `getAIMove(board, qTable, smartChance)`: Mengumpulkan indeks kosong lewat `getLegalMoves(board)` agar nilai sentinel `0.0` pada petak terisi tidak ikut dibandingkan dengan nilai `0.0` hasil seri. Fungsi juga memvalidasi bahwa entri tabel berupa array dan setiap nilai Q pada petak legal bersifat `Number.isFinite`. Dengan probabilitas `smartChance`, fungsi memilih petak legal dengan nilai Q tertinggi (memilih acak jika ada nilai tertinggi yang seri). Jika `Math.random() >= smartChance`, `qTable` gagal dimuat (`null`), kunci papan tidak ditemukan, atau nilai Q tidak valid, AI mengambil langkah acak dari daftar petak legal.
* `calculateNextDifficulty(current, result)`: Menghitung tingkat kecerdasan baru untuk mode Adaptif dengan langkah `ADAPTIVE_STEP = 0.15` dalam rentang `[0.1, 1]`.

Jika `ai_core.json` gagal dimuat (`loadFailed`), banner `role="alert"` tampil, meter kecerdasan AI menampilkan `0%` dengan keterangan `Tabel Q gagal dimuat, AI melangkah acak.`, nilai `adaptiveLevel` tertahan saat ronde selesai, dan AI melangkah acak sepenuhnya.

Empat tingkat kesulitan diatur melalui nilai `smartChance`:

| Mode | Kunci | `smartChance` | Perilaku |
| :--- | :--- | :--- | :--- |
| Santai | `easy` | `0.25` | 25% langkah Q tertinggi, 75% acak |
| Normal | `normal` | `0.6` | 60% langkah Q tertinggi, 40% acak (mode awal) |
| Mustahil | `hard` | `1` | 100% langkah optimal dari tabel Q |
| Adaptif | `adaptive` | Dinamis (`0.5` awal) | Naik `15%` saat pemain menang, turun `15%` saat pemain kalah, tetap saat seri (rentang `10%` hingga `100%`) |

Setelah pemain meletakkan `X`, `App.jsx` memberi jeda `300 ms` (`AI_DELAY_MS`) sebelum mengeksekusi langkah `O`, dan membatalkan timer apabila pemain mereset papan atau mengganti mode di tengah jeda.

## Ringkasan UI/UX dan Stack Teknis

* **Framework dan perkakas**: React 19 (`^19.3.1`), Vite 8 (`^8.3.6`), Tailwind CSS v4 (`^4.3.5` melalui `@tailwindcss/vite`), dan `oxlint` (`^1.90.0`).
* **Komponen interaktif dan aksesibilitas**: `@ark-ui/react` (`^5.40.1`) menyediakan `SegmentGroup` (grid 2x2 pemilih 4 mode dengan `SegmentGroup.Label`, indikator `.segment-indicator`, serta fokus keyboard `data-focus-visible` dan `has-focus-visible`) dan `Progress` (indikator kecerdasan AI berbasis `transform: scaleX(...)` dengan `aria-labelledby` pada `Progress.Track`).
* **Ikonografi**: `@phosphor-icons/react` (`^2.1.10`) digunakan untuk ikon kontrol `weight="regular"` ukuran `16px` (`Smiley`, `GameController`, `Skull`, `Brain`, `ArrowCounterClockwise`, `Sun`, `Moon`) dan bidak papan `weight="bold"` ukuran `44px` (`X` dan `Circle`). Ikon tab browser memakai jalur relatif `./favicon.svg` di `index.html`.
* **Sistem visual, tema, dan tipografi**: Pendekatan *Tactile Tabletop Instrument* dengan tema terang (`#F4F4F5` / `#FAFAFA`) dan gelap (`#111113` / `#18181B`), aksen biru kobalt untuk `X` (`--player-ink`), oranye vermilion untuk bidak `O` (`--ai-ink`), token `--ai-ink-text` (`#C2410C` di mode terang, `#FB923C` di mode gelap) untuk label kecil `O` agar memenuhi kontras WCAG AA, serta border tipis `--border`. Tema awal diterapkan sinkron di `index.html` lewat `localStorage` kunci `ttt-theme` dan `prefers-color-scheme`; di runtime, listener `change` pada `prefers-color-scheme` menyelaraskan tema secara otomatis selama pengguna belum mengklik tombol tema manual (saat klik manual barulah `localStorage` ditulis). Font di-host secara lokal menggunakan `@fontsource-variable/space-grotesk` dan `@fontsource-variable/jetbrains-mono` dengan `tabular-nums` pada skor, penghitung langkah, dan persentase.
* **Tata letak dan gerak**: Grid asimetris 2 kolom pada layar `md:` ke atas (papan di kiri, panel pengaturan dan skor di kanan) yang menyusun menjadi 1 kolom pada layar sempit. Animasi kemunculan bidak (`mark-enter`), animasi masuk halaman (`stage-enter`), indikator mode, dan bilah progres memakai kurva `cubic-bezier(0.22, 1, 0.36, 1)` dengan aturan `@media (prefers-reduced-motion: reduce)` di `src/index.css` serta kelas `motion-reduce:` pada tombol dan petak papan.

## Batasan Teknis

1. **State terminal di `ai_core.json`**: Fungsi `export()` di `ml-training/train.py` menyertakan `958` state terminal bernilai `[0.0, ..., 0.0]` (`47.900` byte atau sekitar `16,06%` ukuran file) agar kompatibel dengan pemeriksaan menyeluruh pada `verify()`.
2. **Invarian langkah pertama**: Tabel Q mengasumsikan `X` selalu melangkah pertama, sehingga posisi dengan jumlah `O` lebih banyak daripada `X` tidak tersedia di dalam tabel.
3. **Animasi properti tata letak pada `.segment-indicator`**: Indikator pemilih mode bawaan Zag.js menganimasikan properti tata letak (`left`, `top`, `width`, `height`) saat berpindah opsi, sementara durasinya dimatikan saat `prefers-reduced-motion: reduce`.
4. **Cakupan uji otomatis browser**: Pengujian otomatis saat ini mencakup `python3 train.py --verify`, 14 kasus uji unit `npm test` (`src/utils/aiLogic.test.js`), `npm run lint`, dan `npm run build`. Belum tersedia uji E2E browser otomatis (seperti Playwright) untuk memverifikasi rendering visual dan responsivitas lintas ukuran layar.

## Rujukan Dokumen Terkait

* [PRD.md](./PRD.md): spesifikasi produk lengkap, alur interaksi tiap ronde, penanganan edge case, panduan visual, dan daftar kriteria penerimaan.
* [AGENTS.md](./AGENTS.md): peta kontrak data, aturan wajib, batasan pihak ketiga, serta larangan teknis bagi kontributor dan agen pengembang.
