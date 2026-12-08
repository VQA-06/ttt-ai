# AGENTS.md: Instruksi Teknis Repositori

## 1. Perintah Eksekusi (Commands)

Gunakan perintah berikut untuk melatih, memvalidasi, dan menjalankan proyek:

```bash
# Melatih & memverifikasi model AI (jalankan di folder ml-training/)
python3 train.py
python3 train.py --verify

# Setup, uji, lint, & jalankan frontend (jalankan di folder frontend/)
npm install
npm run dev
npm test
npm run lint
npm run build
```

## 2. Peta Arsitektur & Kontrak Data

```text
ttt-ai/
├── .gitignore                      # Aturan abaian gabungan (Node/Vite, Python, editor, OS)
├── README.md                       # Dokumentasi utama proyek
├── ml-training/
│   └── train.py                    # Python 3 + NumPy (50.000 episode Q-Learning + verifikasi negamax)
└── frontend/
    ├── index.html                  # Inisialisasi tema awal (light/dark) tanpa flash
    ├── public/
    │   ├── ai_core.json            # Output Q-Table statis dari train.py
    │   └── favicon.svg             # Ikon geometris grid 3x3
    └── src/
        ├── index.css               # Token warna light/dark, @theme font, motion & reduced-motion
        ├── main.jsx                # Entrypoint + import font self-hosted Space Grotesk & JetBrains Mono
        ├── utils/
        │   ├── aiLogic.js          # Fungsi murni: checkWinner, getAIMove, calculateNextDifficulty
        │   └── aiLogic.test.js     # Uji unit berbasis node:test untuk fungsi murni aiLogic.js
        └── App.jsx                 # UI utama (React + Vite + Tailwind v4 + Ark UI + Phosphor)
```

### Kontrak Format `ai_core.json`

Key adalah string 9 karakter (`'X'`, `'O'`, `'_'` untuk kosong), value adalah array 9 float nilai Q (sel terisi dan state terminal bernilai `0.0`, sel kosong dibulatkan hingga 4 desimal):

```json
{
  "_________": [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
  "XX_OO____": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0, -0.95, -0.95, -0.95]
}
```

## 3. Batasan Aturan (Three-Tier Boundaries)

### Always Do (Wajib Dilakukan)

* Gunakan **Ark UI** (`@ark-ui/react`) untuk komponen interaktif: `SegmentGroup` (pemilih 4 mode dalam grid 2x2 dengan `.segment-indicator`) dan `Progress` (bar kecerdasan AI dengan `scaleX`).
* Gunakan **Phosphor Icons** (`@phosphor-icons/react`): `weight="regular"` (16px) untuk ikon UI (`Smiley`, `GameController`, `Skull`, `Brain`, `ArrowCounterClockwise`, `Sun`, `Moon`) dan `weight="bold"` (44px) untuk bidak papan `X` dan `Circle`.
* Terapkan sistem visual **Tactile Tabletop Instrument** dengan dukungan **dual-mode** (`light` dan `dark` melalui token CSS di `src/index.css` dan `[data-theme="dark"]`):
  * Ramp netral grafit tanpa `#000000` atau `#ffffff` murni, hairline border (`--border`), ink biru kobalt untuk `X` (`--player-ink`), oranye vermilion untuk bidak `O` (`--ai-ink`), dan `--ai-ink-text` untuk teks kecil `O` agar kontras mode terang memenuhi WCAG AA.
  * Tata letak 2 kolom asimetris pada desktop (`md:` ke atas) yang runtuh menjadi 1 kolom pada mobile.
  * Tipografi *self-hosted* **Space Grotesk Variable** dan **JetBrains Mono Variable** (`tabular-nums`), *sentence case* (bobot 400-600), tanpa label kapital berjarak lebar, tanpa tanda seru, dan tanpa tanda pisah panjang (em-dash).
  * Animasi `transform`/`opacity` dengan kurva `cubic-bezier(0.22, 1, 0.36, 1)` dan dukungan `prefers-reduced-motion: reduce`.
* Gunakan sintaks utilitas **Tailwind v4** kanonik (`bg-(--...)`, `text-(--...)`, `border-(--...)`, `rounded-sm`/`rounded-lg`/`rounded-xl`).
* Pastikan `npm test`, `npm run lint`, dan `npm run build` berjalan sukses tanpa error sebelum menyelesaikan tugas.

### Ask First (Minta Izin Terlebih Dahulu)

* Sebelum menambahkan *library* pihak ketiga baru di luar daftar stack (`numpy`, `@ark-ui/react`, `@phosphor-icons/react`, `tailwindcss`, `@fontsource-variable/space-grotesk`, `@fontsource-variable/jetbrains-mono`).
* Sebelum mengubah struktur format JSON pada `ai_core.json`.

### Never Do (Larangan Keras)

* **JANGAN** mengimplementasikan algoritma Minimax, Alpha-Beta Pruning, atau aturan langkah bot *hardcoded* di frontend.
* **JANGAN** membuat backend server (Express, FastAPI, Flask) atau panggilan API eksternal.
* **JANGAN** menggunakan Lucide Icons, Heroicons, font eksternal via `<link>` CDN, atau kembali ke gaya *template slop* (bayangan solid hitam tebal `4px`, gradien neon/ungu, kartu seragam berlebihan, atau animasi berulang tanpa makna).
* **JANGAN** mencampur logika perhitungan AI ke dalam komponen JSX; pisahkan di `src/utils/aiLogic.js`.
