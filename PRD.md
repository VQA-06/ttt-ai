# PRD: Tic-Tac-Toe AI (Client-Side Reinforcement Learning)

## 1. Masalah & Tujuan Produk

Membuat game web Tic-Tac-Toe yang interaktif dan ringan tanpa memerlukan *server backend*. Kecerdasan buatan (AI) pada game ini belajar secara mandiri melalui simulasi *self-play* (Tabular Q-Learning) tanpa aturan *hardcoded*, serta menyediakan opsi tingkat kesulitan yang dapat disesuaikan dengan kemampuan pemain.

## 2. Non-Goals (Out of Scope)

Untuk mencegah *over-engineering*, fitur berikut **TIDAK** termasuk dalam proyek ini:

* **Tidak ada Backend / Database:** Seluruh logika game dan inferensi AI berjalan 100% di browser menggunakan file statis `ai_core.json`.
* **Tidak ada Algoritma Minimax:** Langkah AI tidak boleh dihitung menggunakan algoritma pohon keputusan klasik di frontend.
* **Tidak ada Multiplayer Online / Akun Pengguna:** Game hanya dimainkan secara lokal melawan AI.
* **Tidak ada Papan Dinamis / Custom Grid:** Papan permainan dikunci pada ukuran standar **3x3**.

## 3. Spesifikasi Fungsional & User Flow

### 3.1. Pelatihan Model Offline (`ml-training`)

* Sistem melatih agen Q-Learning melalui **50.000 episode** pertandingan mandiri (*self-play* antara X dan O).
* Hasil Q-Table diekspor menjadi satu file JSON bernama `ai_core.json` (dibulatkan hingga 4 angka desimal) ke folder publik frontend dan diverifikasi terhadap permainan negamax eksak.

### 3.2. Empat Mode Tingkat Kesulitan

Pemain dapat memilih mode kesulitan kapan saja menggunakan kontrol pemilih mode:

1. **Santai (`easy`):** Probabilitas langkah terbaik = `0.25` (75% langkah acak).
2. **Normal (`normal`):** Probabilitas langkah terbaik = `0.60` (40% langkah acak).
3. **Mustahil (`hard`):** Probabilitas langkah terbaik = `1.00` (100% langkah optimal dari Q-Table).
4. **Adaptif (`adaptive`):** Dimulai dari `0.50`. Setiap ronde selesai:
   * Pemain menang -> kepintaran AI naik `+0.15` (maksimal `1.00`).
   * Pemain kalah -> kepintaran AI turun `-0.15` (minimal `0.10`).
   * Hasil seri -> kepintaran AI tetap.

### 3.3. Alur Permainan & Umpan Balik Visual

* **Inisialisasi:** Pemain memegang simbol **X** (biru kobalt, jalan duluan), AI memegang simbol **O** (oranye vermilion).
* **Umpan Balik Papan & Giliran:**
  * Kotak kosong yang aktif menampilkan pratinjau bayangan **X** saat *hover* serta umpan balik tekan taktil.
  * Langkah terbaru selama ronde berjalan ditandai titik penanda kecil di sudut kanan atas kotak agar pemain langsung mengenali posisi langkah terakhir AI.
  * Baris status di atas papan menampilkan indikator titik warna giliran, status teks (`aria-live="polite"`), dan penghitung langkah (`Langkah X/9`).
* **Giliran AI:** Setelah pemain mengklik kotak kosong, AI memberi jeda visual singkat (~300ms) dengan status `AI memilih langkah` sebelum menaruh simbol **O**.
* **Indikator Kecerdasan:** Bar progres `Progress` (Ark UI) menampilkan persentase kecerdasan AI saat ini (`tabular-nums`) beserta keterangan apakah mode bersifat tetap atau adaptif.
* **Akhir Ronde:** Menampilkan status hasil (`Kamu menang`, `AI menang`, atau `Permainan seri`), menyoroti 3 kotak pembentuk garis kemenangan dengan warna tint pemenang sambil meredupkan kotak lain, memperbarui strip skor sesi terpadu (`Kamu`, `Seri`, `AI`), dan menonjolkan tombol **Main lagi**.

## 4. Penanganan Kondisi Khusus (Edge Cases)

* **File `ai_core.json` Belum Siap / Gagal Dimuat:** Saat memuat, papan menampilkan petak *skeleton* statis dengan status `Menyiapkan tabel Q` (tanpa *spinner* berputar). Jika *fetch* gagal atau payload tidak valid, aplikasi menampilkan peringatan *inline* (`role="alert"`), meter kecerdasan AI menampilkan `0%` dengan keterangan `Tabel Q gagal dimuat, AI melangkah acak.`, nilai `adaptiveLevel` tertahan agar tidak berubah setelah ronde selesai, dan AI tetap bermain dengan *fallback* langkah acak.
* **Klik Ganda / Klik Saat Giliran AI:** Input papan dikunci (`disabled`) saat proses muat awal, saat giliran AI berlangsung, atau saat ronde sudah berakhir.
* **Tombol Reset Saat Papan Kosong:** Tombol **Main lagi** dinonaktifkan ketika papan masih kosong di awal ronde agar tidak memicu aksi kosong, tampil sebagai tombol sekunder saat ronde berjalan, dan berubah menjadi tombol utama kontras tinggi setelah ronde berakhir.
* **Ganti Mode di Tengah Permainan:** Jika pemain mengganti mode kesulitan saat papan sudah terisi sebagian, papan langsung di-reset ke kondisi kosong (skor sesi tetap dipertahankan).
* **State Papan Tidak Ditemukan di JSON:** Jika kombinasi papan tertentu tidak ada di `ai_core.json`, AI otomatis memilih salah satu kotak kosong secara acak.

## 5. Panduan Desain Visual (UI/UX)

* **Estetika & Tata Letak:** *Tactile Tabletop Instrument*. Pada desktop (`md:` ke atas), tata letak menggunakan grid asimetris dua kolom (papan 3x3 sebagai fokus utama di kiri, panel kesulitan, kecerdasan AI, skor sesi, dan aksi di kanan) yang runtuh menjadi satu kolom rapi pada layar mobile. Header tunggal memuat ikon grid 3x3, judul, ringkasan model, dan tombol pengubah tema.
* **Tema Dual-Mode (Terang & Gelap):** Mengikuti preferensi sistem (`prefers-color-scheme`) secara otomatis melalui listener `change` selama pengguna belum memilih tema secara manual. Nilai `localStorage` (`ttt-theme`) hanya ditulis saat tombol pengubah tema di header diklik manual. Menggunakan ramp netral grafit tanpa `#000000` atau `#ffffff` murni:
  * **Mode Terang:** Latar `#F4F4F5`, permukaan `#FAFAFA`, petak papan `#FBFBFB`, tinta utama `#18181B`, biru kobalt `#2563EB` (**X**), oranye vermilion `#EA580C` untuk bidak **O** (`--ai-ink`), dan `#C2410C` untuk label teks kecil **O** (`--ai-ink-text`) agar memenuhi kontras WCAG AA.
  * **Mode Gelap:** Latar `#111113`, permukaan `#18181B`, petak papan `#25252B`, tinta utama `#F4F4F5`, biru `#60A5FA` (**X**), oranye `#FB923C` untuk bidak dan teks **O** (`--ai-ink` dan `--ai-ink-text`).
  * Batas elemen menggunakan *hairline border* transparan (`--border`) tanpa bayangan keras berlebihan.
* **Tipografi & Geometri:** Menggunakan font *self-hosted* **Space Grotesk Variable** untuk teks antarmuka dan **JetBrains Mono Variable** (`tabular-nums`) untuk angka skor, penghitung langkah, dan persentase. Seluruh teks menggunakan *sentence case* (bobot `400`-`600`) tanpa label kapital berjarak lebar, tanpa tanda seru, dan tanpa tanda pisah panjang (em-dash). Radius sudut mengikuti aturan bersarang (bingkai papan `20px` dengan padding `12px` menghasilkan sel `8px` / `rounded-lg`; pemilih mode `12px` dengan padding `4px` menghasilkan item `8px`).
* **Gerak & Aksesibilitas:** Kemunculan bidak (`mark-enter`), pergeseran indikator mode, dan bar kecerdasan (`scaleX`) memakai kurva `cubic-bezier(0.22, 1, 0.36, 1)` dan otomatis nonaktif saat `prefers-reduced-motion: reduce` (termasuk `motion-reduce:` pada tombol dan petak papan). Pemilih mode memakai `SegmentGroup.Label`, bar progres menautkan `aria-labelledby` pada `Progress.Track`, kontrol memakai indikator fokus keyboard (`focus-visible`, `data-focus-visible`, dan `has-focus-visible`), serta setiap petak memiliki label aksesibilitas baris/kolom.

## 6. Kriteria Kelulusan (Acceptance Criteria)

* [x] `train.py --verify` memvalidasi `ai_core.json` (5.478 state, tipe float finite, state terminal `0.0`) tanpa perbedaan terhadap negamax eksak.
* [x] Pemilih 4 mode kesulitan menggunakan komponen `SegmentGroup` (dengan `SegmentGroup.Label`) dari Ark UI dalam grid 2x2.
* [x] Bar tingkat kepintaran AI menggunakan komponen `Progress` (dengan `aria-labelledby`) dari Ark UI dan bergerak dinamis saat mode **Adaptif** dimainkan (teruji melalui 14 kasus uji unit `npm test` pada `aiLogic.test.js`).
* [x] Seluruh ikon menggunakan `@phosphor-icons/react` (bukan Lucide/Heroicons) dengan stroke konsisten.
* [x] Pemeriksaan statis dan build frontend (`npm test`, `npm run lint`, dan `npm run build`) lulus tanpa error maupun peringatan.
* [ ] Verifikasi visual dan interaksi browser nyata untuk mode terang, mode gelap, serta tata letak responsif desktop dan mobile (mulai 360px) belum dijalankan secara otomatis.
