# opencode-model-picker

<p align="center">
  <a href="./README.md">🇬🇧 English</a> | <a href="./README.id.md">🇮🇩 Indonesia</a>
</p>

Ambil daftar model dari provider OpenAI-compatible (mis. 9Router), cek aksesibilitasnya, urutkan berdasarkan kemampuan coding, lalu simpan ke konfigurasi OpenCode.

Cross-platform: macOS, Windows, Linux.

## Instalasi

```bash
cd opencode-model-picker
npm install
```

## Cara pakai

```bash
npm start
# atau
node src/cli.js
```

## Testing

```bash
npm test
```

Memakai runner bawaan `node:test` (tanpa dependensi tambahan). Mencakup parser JSONC (komentar/trailing comma), resolusi path config OpenCode, backup/atomic write, pemilihan endpoint (`chat`/`messages`/`responses`), header `x-opencode-session` untuk OpenCode Go/Zen, fallback `max_completion_tokens`, pembuatan blok model/npm, enkripsi config otomatis berbasis mesin, migrasi password lama, baca/tulis/backup/impor `auth.json`, deteksi OpenCode v1/v2, alur config/kredensial v2, serta perbandingan semver dan penanganan API cek update.

## Build executable (Windows, macOS, Linux)

Menggunakan [@yao-pkg/pkg](https://github.com/yao-pkg/pkg) — menghasilkan satu file executable tanpa perlu Node.js terpasang di mesin target.

```bash
npm run build         # build semua (macOS x64, Windows x64, Linux x64)
npm run build:macos   # hanya macOS x64
npm run build:win     # hanya Windows x64 (.exe)
npm run build:linux   # hanya Linux x64
```

Hasil di folder `dist/`:

```
dist/
├── opencode-model-picker-macos-x64
├── opencode-model-picker-win-x64.exe
└── opencode-model-picker-linux-x64
```

Catatan arm64:
- Build **macOS arm64 (Apple Silicon)** memerlukan mesin Apple Silicon (atau Rosetta terpasang) karena pkg menjalankan binary target untuk verifikasi: `npm run build:macos:arm64`.
- Komputer Intel (x64) hanya bisa menghasilkan binary x64 untuk macOS/Windows/Linux.

## Pengaturan Awal

Saat tidak ada file konfigurasi (`~/.config/opencode-model-picker/config.json` belum ada), aplikasi menampilkan **wizard pengaturan awal** dan meminta semua setting berurutan:
1. **Bahasa** — `English` / `Indonesia`
2. **Timeout default** — 1–300 detik
3. **Gaya penomoran** — `01.` / `1.` / `001.` / `01 -` / `none`
4. **Urutan** — `Skor bawaan (coding)` / `Abjad (A-Z)`

Semua pengaturan langsung disimpan dan dipakai untuk sesi saat itu. API key dienkripsi otomatis.

## Alur

1. **Aksi awal** — pilih antara *Gunakan provider tersimpan*, *Kelola provider tersimpan* (ubah nama/base URL/API key, impor key dari kredensial OpenCode, hapus — opsi paling bawah adalah **Kembali** hijau), *Tambah provider baru*, *Pengaturan*, *Cek update*, atau *Keluar*.
2. **Ambil model** — aplikasi memanggil `GET {baseURL}/v1/models`. Jika gagal, error ditampilkan dan kembali ke menu utama (tidak menutup aplikasi).
3. **Pilih model** — setelah daftar ditemukan, pilih **Pilih semua (X model)** untuk tes semua model, atau **Custom** untuk memilih model tertentu via multiselect (spasi untuk pilih, enter untuk lanjut). Jika Custom tanpa pilihan, kembali ke menu utama.
4. **Tes akses (opsional)** — setelah memilih model, aplikasi bertanya **Coba akses tiap model?** (`Ya` default / `Tidak`). Pilih **Tidak** untuk melewati semua request per model dan langsung menyimpan seluruh model terpilih (tanpa filter mati/EOL; endpoint/npm ditebak dari nama model atau base URL). Pilih **Ya** untuk menguji tiap model dengan request kecil menggunakan timeout dari **Pengaturan → Timeout default** (awal **15 detik**, bisa diubah 1–300 detik, tersimpan di settings). Endpoint dipilih otomatis: `/chat/completions` (default), `/messages` untuk base URL Anthropic-compatible (`.../anthropic`) atau OpenCode Go MiniMax/Qwen, dan `/responses` untuk Go Grok/GPT-Luna/Muse Spark. Jika request chat ditolak karena memakai `max_tokens`, otomatis dicoba ulang sekali dengan `max_completion_tokens` (model reasoning). Spinner tetap satu baris per model (`model-id ✓/✗ — pesan singkat`), disanitasi ke satu baris dan dipotong (menangani bungkusan OpenRouter `Provider returned error` dengan mengekstrak pesan inner). Rate-limit dicoba ulang sekali otomatis. Terdapat jeda 500ms antar model untuk mengurangi burst rate-limit.
5. **Rekap** — menampilkan `✓ X berfungsi  ✗ Y mati/EOL/tidak ada  ! Z gagal sementara` dan daftar tiap model mati/warn di baris tunggal. Jika **0 berfungsi**, tampilkan `Tidak ada model yang berfungsi...` dan kembali ke menu utama, bukan keluar.
6. **Pengurutan** — model yang berfungsi diurutkan sesuai **Pengaturan → Urutan**: berdasarkan skor kemampuan coding (reasoning, tools, konteks, heuristik nama) atau abjad (A–Z). Daftar ditampilkan sebagai satu blok non-interaktif bernomor, tanpa perlu enter:
   ```
   Ranking awal (skor otomatis):
     1. nvidia/minimaxai/minimax-m3 (skor 85)
     2. gemini/gemini-3-flash-preview (skor 80)
   ```
7. **Edit manual** — opsional urutkan ulang via `Pilih model yang ingin dipindahkan → Pindah ke posisi (1-N)`. Urutan saat ini juga tampil sebagai `1. id (skor 85)` dalam satu blok.
8. **Nama tampilan** — pilih nama pendek otomatis (ambil bagian terakhir ID) atau isi manual per model. Nomor urut dibuat otomatis dari posisi menggunakan **Pengaturan → Gaya penomoran** (mis. `01.`, `1.`, `001.`, `01 -`, atau `tanpa nomor`).
9. **Preview** — daftar nama + blok konfigurasi ditampilkan untuk dicek sebelum disimpan.
10. **Simpan** — mengikuti resolusi config milik OpenCode: pilih file pertama yang ada dari `opencode.jsonc` → `opencode.json` → `config.json` di dalam `~/.config/opencode` (atau `$OPENCODE_CONFIG_DIR` bila diatur), default `opencode.jsonc`. Tool menulis blok **OpenCode v1** (`provider`/`npm`/`options`) bila file memakai map legacy, atau blok native **OpenCode v2** (`providers`/`package`/`settings`) bila file sudah memakai `providers`; file baru mengikuti versi OpenCode yang terdeteksi. Dengan **Pengaturan → Penyimpanan kredensial = Kredensial OpenCode**, v1 menulis `~/.local/share/opencode/auth.json` (mode `0600`) dan v2 menyimpan key lewat `opencode auth` (`opencode.json` hanya menyimpan `baseURL`); dengan `opencode.json`, key ditulis inline. Backup `.bak` dibuat sebelum menyimpan config; konfigurasi lain dipertahankan, tetapi komentar JSONC dan format asli tidak. Jika nama provider **sudah ada**, aplikasi memberi peringatan bahwa semua model lama di provider tersebut akan dihapus dan diganti dengan daftar saat ini.
11. **Ulang** — setelah simpan/batal, aplikasi bertanya **Apakah ingin mengulang?** (`Jika ya, akan kembali ke menu utama.`). Jika **Ya**, loop kembali ke *Aksi awal*; jika **Tidak**, keluar.

## Pengaturan

Tersedia di menu utama → **Pengaturan** (tombol **Kembali** sengaja hijau):

- **Bahasa** — ganti antara `English` dan `Indonesia`. Semua prompt, pesan, dan error mengikuti bahasa yang dipilih.
- **Timeout default** — timeout per model dalam detik (1–300) yang dipakai saat pengetesan. Tidak ada prompt per-run; ubah di Pengaturan.
- **Gaya penomoran** — bagaimana nama model diberi prefix di OpenCode:
  - `01.` → `01. model`, `02. model` (2 digit, default)
  - `1.` → `1. model`, `2. model`
  - `001.` → `001. model`, `002. model` (3 digit)
  - `01 -` → `01 - model`, `02 - model`
  - `none` → `model` (tanpa prefix)
- **Urutan** — cara mengurutkan model yang berfungsi sebelum disimpan: `Skor bawaan (coding)` (default) atau `Abjad (A-Z)`. Edit manual tetap tersedia setelah pengurutan.
- **Penyimpanan kredensial** — default menulis key ke credential store OpenCode: `~/.local/share/opencode/auth.json` (mode `0600`) di OpenCode v1, atau database kredensial v2 lewat CLI resmi `opencode auth` di OpenCode v2. Memilih `opencode.json` menulis key inline (`options.apiKey` di v1, `settings.apiKey` di v2).
- **Versi OpenCode** — `Auto` (default) mendeteksi v1/v2 dari `opencode --version`, lalu bentuk config; bisa dipaksa ke `v1` atau `v2`.
- **Cek update** — `Aktif` secara default. Mengecek GitHub Releases setiap startup dan hanya menampilkan notifikasi bila ada versi lebih baru. Gunakan **Cek update** di menu utama untuk pengecekan manual beserta detail status/error.

Pengaturan disimpan di `~/.config/opencode-model-picker/config.json` bersama provider tersimpan dan mendukung migrasi dari config lama.

## Keamanan & Penyimpanan Kredensial

- **Enkripsi config aplikasi** — `providers[].apiKey` di `~/.config/opencode-model-picker/config.json` otomatis disimpan sebagai blob `enc:v1:` (AES-256-GCM dengan kunci turunan user/mesin saat ini). Tidak ada password yang disimpan atau diminta. Config plaintext lama otomatis dienkripsi saat startup.
- **Apa yang dilindungi** — mencegah token terbaca sekilas di file, backup, atau saat file dibagikan. Ini penyamaran yang terikat ke mesin/user saat ini, bukan proteksi terhadap pihak yang sudah punya akses ke akun tersebut. Menyalin config ke mesin lain membuat key tidak terbaca (masukkan ulang).
- **Penyimpanan OpenCode tidak terenkripsi** — OpenCode butuh key plaintext saat runtime. `auth.json` berupa teks biasa dengan mode `0600`, kredensial v2 berada di `opencode.db`, dan key inline di `opencode.json` juga plaintext. Enkripsi hanya melindungi config picker.
- **OpenCode v1** — entri `auth.json` memakai `{ "provider-id": { "type": "api", "key": "..." } }`. Provider lain dan entri OAuth dipertahankan; backup `.bak` dibuat sebelum setiap penulisan. Jika sudah ada entri non-API untuk provider yang sama, aplikasi memberi peringatan sebelum menggantinya.
- **OpenCode v2** — aplikasi memakai CLI resmi `opencode auth export/import/switch/logout` (tidak mengedit SQLite langsung). API key dikirim lewat stdin, disimpan dengan provider ID yang sama dengan entri config, berlabel `opencode-model-picker`; entri managed lama diganti sementara akun lain dipertahankan. Binary `opencode` harus ada di `PATH` (atau set `OPENCODE_BIN`). Jika CLI tidak tersedia/gagal, simpan tetap di layar preview sehingga Anda bisa pindah storage ke inline.
- **Format config** — jika config OpenCode sudah memakai map native v2 `providers`, tool menulis blok v2 (`providers`, `package: aisdk:...`, `settings`). Jika masih memakai map v1 `provider`, tool tetap menulis blok v1 (yang juga diterima OpenCode v2 dalam bentuk legacy). File baru mengikuti versi OpenCode yang terdeteksi.
- **Impor** — saat menambah provider, jika nama cocok dengan entri API di credential store terdeteksi, aplikasi menawarkan memakai key tersebut. Provider tersimpan juga bisa impor via *Kelola provider tersimpan → Impor key*.
- **Upgrade dari build master-password** — jika config dibuat oleh build tersebut, aplikasi meminta password lama sekali saat startup, memigrasikan key ke enkripsi otomatis berbasis mesin, lalu tidak pernah memintanya lagi.

## Cek Update

- Setiap startup (kecuali dimatikan di Pengaturan), aplikasi menanyakan rilis GitHub terbaru di `https://github.com/junioriqfar/opencode-model-picker/releases/latest`.
- Jika ada versi lebih baru, aplikasi menampilkan versi dan URL rilis — tidak pernah mengunduh atau mengganti file secara otomatis.
- **Cek update** manual menampilkan status terbaru, tidak ada rilis, rate limit, timeout, dan error jaringan. Pengecekan otomatis tetap diam saat gagal.

## Varian (OpenCode Go)

Untuk base URL **OpenCode Go**, tool menulis metadata reasoning plus `limit` (context/output) tiap model. Di OpenCode v1 berupa `reasoning: true`; di v2 berupa `capabilities.reasoning` (`toggle` / `effort` / `budget`) dari `reasoning_options` models.dev. OpenCode lalu membuat **variants** otomatis.

Di OpenCode:
- Tekan **`ctrl+t`** (`variant_cycle`) untuk ganti varian cepat.
- Atau jalankan command **`/variants`** untuk membuka dialog *Select variant* dan memilih (termasuk `Default`).
- Pilihan disimpan per provider/model.

Limit/capability diambil dari snapshot [models.dev](https://models.dev) (`opencode-go`). Regenerasi dengan `npm run sync:models`. Model baru yang belum ada memakai fallback `context: 131072`, `output: 8192`, `reasoning: true`.

## Struktur

```
src/
├── cli.js        # alur interaktif (@clack/prompts) + i18n + pengaturan + outer loop (tidak auto-close) + spinner satu baris
├── i18n.js       # terjemahan (en/id) + gaya penomoran
├── provider.js   # GET /v1/models + pemilihan endpoint (chat/messages/responses) + x-opencode-session Go + normalisasi capability + ekstrak inner error OpenRouter
├── go-models.js  # snapshot metadata OpenCode Go (models.dev) untuk varian otomatis
├── scoring.js    # skor otomatis kemampuan coding
├── config.js     # config aplikasi + settings + enkripsi otomatis berbasis mesin
├── crypto.js     # AES-256-GCM + HKDF (helper migrasi password lama)
├── auth.js       # baca/tulis/backup/impor auth.json OpenCode v1
├── auth-v2.js    # kredensial OpenCode v2 via CLI `opencode auth`
├── opencode-version.js # deteksi OpenCode v1/v2 (CLI/config/file)
├── opencode.js   # builder provider+model v1/v2 + merge aman + backup .bak + atomic write
├── update.js     # cek update GitHub Releases + perbandingan semver
├── version.js    # sumber tunggal versi aplikasi
└── utils.js      # path sesuai OpenCode, parser JSONC (komentar + trailing comma), atomic write

scripts/
└── sync-go-models.mjs  # regenerasi go-models.js (termasuk reasoning options) dari models.dev

test/
├── utils.test.js     # parser JSONC + resolusi path config
├── provider.test.js  # pemilihan endpoint, header session, klasifikasi error
├── opencode.test.js  # blok model v1/v2, deteksi format, backup/atomic write
├── config.test.js    # settings, atomic save, enkripsi otomatis + migrasi legacy
├── crypto.test.js    # round-trip enkripsi, machine key, deteksi tamper
├── auth.test.js      # path/tulis/backup/impor/rename auth.json
├── auth-v2.test.js   # alur impor/switch/cleanup kredensial v2
├── opencode-version.test.js # deteksi v1/v2
├── update.test.js    # perbandingan semver + penanganan GitHub API
└── version.test.js   # VERSION sama dengan package.json
```

## Catatan

- Config aplikasi (provider tersimpan + pengaturan) disimpan di `~/.config/opencode-model-picker/config.json`; API key dienkripsi otomatis dengan kunci berbasis mesin.
- Path config OpenCode mengikuti OpenCode sendiri: `~/.config/opencode` di semua platform (termasuk Windows, via XDG), atau `$OPENCODE_CONFIG_DIR` bila diatur. Tool membaca JSONC dengan komentar dan trailing comma.
- OpenCode v1 dan v2 sama-sama didukung. Deteksi versi memakai `opencode --version`, lalu bentuk config; bisa dioverride di **Pengaturan → Versi OpenCode**. Di v2, penyimpanan kredensial membutuhkan binary `opencode` di `PATH` (atau `OPENCODE_BIN`).
- Backup `.bak` dibuat di sebelah config OpenCode setiap kali menyimpan, karena file ditulis ulang sebagai JSON biasa (komentar/format tidak dipertahankan).
- Untuk provider campuran protokol, paket level provider diisi paket endpoint **mayoritas** (`@ai-sdk/openai-compatible` / `@ai-sdk/anthropic` / `@ai-sdk/openai`) dan model minoritas diberi override per-model (`provider.npm` di v1, `package` di v2), sehingga sesedikit mungkin bergantung pada override per-model.
- Bila provider tidak mengirim `capabilities`, capability disimpulkan dari `architecture`/`supported_parameters` (gaya OpenRouter/gateway), sehingga skor otomatis tetap punya data.
- `GET /v1/models` OpenCode Go hanya mengembalikan id, jadi metadata reasoning/limit untuk varian dibundel dari models.dev (lihat `src/go-models.js`).
- Melewati tes akses akan menulis semua model terpilih tanpa verifikasi — berguna bila `/v1/models` provider sudah akurat (mis. OpenCode Go). Endpoint/`npm` saat itu ditebak (`guessApi`), bukan diuji.
- Navigasi: **ESC** kembali ke pilihan sebelumnya, **Ctrl+C** keluar dari aplikasi. Di menu utama, ESC juga keluar. Pengaturan yang sudah dikonfirmasi tetap tersimpan saat kembali.
- Spinner tes dipaksa satu baris per model (newline diringkas, dipotong 80 char) agar tidak spam terminal pada error verbose (mis. `openrouter/google/lyria-3-pro-preview`).
- Jika tidak ada model yang berfungsi atau fetch gagal, aplikasi kembali ke menu utama, bukan keluar.
- Setelah menulis ke opencode, **restart opencode** lalu pilih model via `/models`.
