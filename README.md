# Sistem Pencatatan Keuangan Otomatis: Telegram & WhatsApp + Gemini AI -> Google Sheets + Web Dashboard (100% Gratis)

Sistem pencatatan keuangan pribadi/usaha berbasis **Google Sheets** dan **Google Apps Script** yang terintegrasi dengan:
- **Telegram Bot** (gratis *unlimited*),
- **Gemini AI** (scan otomatis foto bukti QRIS/transfer/struk belanja + **Asisten Keuangan AI** teman diskusi budget),
- **Website Dashboard Interaktif** (*Liquid Glass UI*, **Saving Rate %**, peringkat pengeluaran, grafik, & maskot Kucing Kasir) yang di-hosting langsung di Google Apps Script tanpa perlu server tambahan,
- serta opsional **Meta WhatsApp Cloud API Resmi**.

---

> **Manual Book PDF (Lengkap dengan Simulasi Data Dummy):** Unduh dan baca **[Manual-Book-Pencatatan-Keuangan-AI.pdf](./Manual-Book-Pencatatan-Keuangan-AI.pdf)** untuk panduan visual instalasi, simulasi transaksi, dan penggunaan website dashboard.

---

## Cara Meminta Bantuan AI Lain (ChatGPT / Gemini / Claude) Saat Instalasi
File `README.md` ini dirancang **AI-ready**. Jika Anda orang baru yang ingin memasang sistem ini dan mengalami kendala atau butuh panduan interaktif bersama AI pilihan Anda:

### 1. File yang Perlu Diberikan ke AI
Unduh/buka dari repository ini:
1. `README.md` (panduan arsitektur & langkah instalasi ini)
2. `Code.gs` (backend Google Apps Script)
3. `index.html` (tampilan Website Dashboard)

### 2. Template Prompt Siap Pakai (Tinggal Copy-Paste ke AI)
**A. Jika ingin dipandu instalasi dari awal:**
> *"Saya ingin memasang sistem pencatatan keuangan gratis dari repo ini ke Google Sheets, Telegram, Gemini AI, dan Web Dashboard Apps Script. Ini file `README.md`-nya. Tolong pandu saya satu per satu mulai dari Langkah 1, tunggu konfirmasi saya sebelum lanjut ke langkah berikutnya."*

**B. Jika mengalami error:**
> *"Saya sedang memasang sistem pencatatan keuangan dari `README.md` ini. Saya sampai di Langkah [X], dan muncul error berikut: [tempel pesan error / screenshot / Execution Log Apps Script]. Tolong jelaskan penyebabnya dan beri langkah perbaikannya."*

**C. Jika ingin modifikasi/kustomisasi fitur:**
> *"Berdasarkan `Code.gs` dan `index.html` ini, saya ingin mengubah/menambahkan fitur [jelaskan kebutuhan Anda, misal: tambah kategori baru / ubah target saving rate dari 20% jadi 30%]. Berikan kode perubahannya saja dengan jelas."*

### 3. Catatan Teknis Penting untuk AI Pembantu
Agar AI lain tidak salah memberi saran saat membantu Anda:
- **Deployment Apps Script:** Setiap perubahan di `Code.gs` atau `index.html` wajib di-deploy via **Deploy → Manage deployments → Edit (ikon pensil) → Version: `New version` → Deploy** agar URL `/exec` tetap sama.
- **Webhook Telegram:** `doPost(e)` wajib mengembalikan `HtmlService.createHtmlOutput('OK')` (bukan `ContentService`) agar Telegram tidak terkena `302 Redirect` dan mengulang pesan.
- **Gemini API Key (`AQ.`):** Key dari Google AI Studio wajib dikirim via HTTP header `x-goog-api-key` ke endpoint `https://generativelanguage.googleapis.com/v1beta/interactions` (dengan `Api-Revision: 2026-05-20`), **bukan** lewat query parameter `?key=`.
- **Web Dashboard:** `index.html` di-serve langsung oleh `doGet(e)` Apps Script menggunakan `HtmlService.createHtmlOutputFromFile('index')` dan berkomunikasi lewat `google.script.run` (`getDashboardData`, `runWebCommand`, `askFinancialAdvisor`).

---

## Fitur Utama
1. **Catat Transaksi Cepat via Chat:**
   - Mendukung pemisahan dompet **`TUNAI` (Cash)** dan **`BANK` (Non-Tunai / QRIS / Transfer)**.
   - Mendukung penulisan nominal fleksibel (`25000`, `25.000`, `25k`, `25rb`, `100 ribu`, `1.5 juta`).
2. **Tarik Tunai & Setor Tunai (`Bank <-> Tunai`):**
   - Ketik `ambil 100 ribu ke bank cimb niaga` → Saldo Bank berkurang, Saldo Tunai bertambah, tanpa mengotori total Pemasukan/Pengeluaran.
   - Ketik `setor 100 ribu ke bank bca` → Saldo Tunai berkurang, Saldo Bank bertambah.
3. **Investasi & Pencairan Investasi:**
   - Ketik `invest 500rb bibit tf` dan `cair invest 500rb bibit tf`, serta cek `porto` untuk ringkasan portofolio.
4. **Scan Otomatis Bukti QRIS, Transfer & Struk Belanja (Gemini AI):**
   - Cukup **kirim/share foto screenshot bukti transfer/QRIS atau foto struk kasir** ke bot Telegram (atau WhatsApp Meta).
   - Gemini AI otomatis mengekstrak **Nominal, Kategori, Keterangan, Akun (`BANK`/`TUNAI`)**, serta membedakan **`MASUK` vs `KELUAR`** berdasarkan nama pemilik rekening (`OWNER_NAME`).
5. **Laporan Keuangan Real-Time di Chat:**
   - `saldo` — Pemasukan, Pengeluaran, Saldo Tunai, Saldo Bank, Total Kas, & Total Investasi.
   - `hari ini`, `minggu ini` (Minggu–Sabtu), `minggu lalu`, `bulan ini`, `report 27 des 2026-2 jan 2027`, dan `riwayat`.
6. **Website Dashboard Interaktif (Langsung di Apps Script):**
   - **Ringkasan Saving Rate (%)**: Persentase tabungan/investasi dan total dana tersimpan terhadap pemasukan (dengan indikator target ideal `≥ 20%`).
   - **✨ Asisten Keuangan AI**: Fitur chat di website yang membaca data keuangan nyata Anda untuk diskusi budget 50/30/20, target dana darurat, dan strategi menabung.
   - **Peringkat Pengeluaran Terbanyak (`#1`, `#2`, ...)**: Klik kategori untuk menyaring tabel transaksi.
   - **UI Liquid Glass & Maskot Kucing Kasir**: Latar animasi air biru interaktif, filter bulan/akun/pencarian, tambah/hapus transaksi langsung dari web, auto-refresh 15 detik, dan maskot kucing (Maine Coon Putih, Oyen, Calico, Tuxedo, British Abu-abu).
7. **Hapus & Koreksi Transaksi:**
   - `hapus`, `hapus TRX-...`, dan `edit TRX-... keluar 25000 makan tf`.

---

## Arsitektur Sistem
```text
[Telegram Bot / Meta WA] ──► (Webhook POST) ──► [Google Apps Script (/exec)]
                                                      ├── Teks Perintah ──► Parser & Laporan ──► [Google Sheets]
                                                      ├── Foto QRIS/Struk ─► [Gemini AI API] ───► [Google Sheets]
                                                      └── Browser User ──► [index.html (Web Dashboard + Asisten AI)]
```

---

## Langkah 1: Siapkan Google Sheets & Google Apps Script
1. Buka **[sheets.new](https://sheets.new)** untuk membuat Google Spreadsheet baru (beri nama misal: `Laporan Keuangan`).
2. Klik menu **Extensions** (Ekstensi) → **Apps Script**.
3. Hapus seluruh kode bawaan di `Code.gs`, lalu salin seluruh isi file `Code.gs` dari repository ini ke editor Apps Script.
4. Simpan dengan menekan **`Ctrl + S`**.
5. Pada dropdown fungsi di toolbar atas, pilih **`setupSheet`** → klik **Run** (`▷`).
   - Jika muncul permintaan izin (*Authorization required*), klik **Review permissions** → pilih akun Google Anda → **Advanced** → **Go to ... (unsafe)** → **Allow**.
   - Setelah selesai, tab **`Transaksi`** dan dashboard **`Ringkasan`** (*Monthly Budget Report*) langsung terbentuk di Google Sheets Anda.

### Deploy sebagai Web App (Mendapatkan URL `/exec`)
1. Di editor Apps Script, klik tombol biru **Deploy** → **New deployment**.
2. Klik ikon roda gigi di *Select type* → pilih **Web app**.
3. Atur:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone` *(wajib `Anyone` agar Telegram/Meta bisa mengirim webhook)*
4. Klik **Deploy**, lalu salin **Web app URL** (berakhiran `/exec`).
5. Tempel URL tersebut ke variabel `WEB_APP_URL` di bagian `CONFIG` pada `Code.gs`.

> **Penting:** Setiap kali mengubah kode di `Code.gs` atau `index.html`, Anda **wajib** deploy versi baru:
> **Deploy → Manage deployments → ikon pensil (Edit) → Version: `New version` → Deploy**.

---

## Langkah 2: Integrasi Gemini AI (Scan QRIS & Asisten Keuangan AI)
Sistem ini menggunakan **Gemini API** dari Google AI Studio untuk membaca gambar bukti transaksi dan menjalankan fitur **✨ Asisten AI** di dashboard web.

1. Buka **[https://aistudio.google.com/apikey](https://aistudio.google.com/apikey)** dan login dengan akun Google Anda.
2. Klik **Create API key** → salin API key yang muncul.
3. Masukkan ke bagian `CONFIG` di `Code.gs`:
   ```js
   GEMINI_API_KEY: 'ISI_GEMINI_API_KEY_ANDA',
   GEMINI_MODEL: 'gemini-4-hydrogen',
   OWNER_NAME: 'NAMA_LENGKAP_SESUAI_REKENING',
   ```
   > **Tips `OWNER_NAME`:** Isi sesuai nama yang tertera di rekening bank Anda agar AI otomatis membedakan transfer **`MASUK`** ("Ke / Penerima") vs **`KELUAR`** ("Dari / Pengirim").
   > **Catatan Privasi:** Pada *Free Tier* Google AI Studio, jangan masukkan info rahasia seperti PIN/password/nomor rekening lengkap di kolom keterangan transaksi.

---

## Langkah 3: Setup Telegram Bot (Jalur Utama — Gratis & Unlimited)
1. Buka aplikasi **Telegram**, cari **`@BotFather`** (centang biru).
2. Kirim perintah **`/newbot`** → ikuti instruksi untuk memberi nama dan username bot (harus berakhiran `bot`).
3. Salin **HTTP API Token** dari `@BotFather`, lalu masukkan ke `CONFIG` di `Code.gs`:
   ```js
   TELEGRAM_BOT_TOKEN: 'ISI_TOKEN_BOT_TELEGRAM_ANDA',
   ```
4. Simpan (`Ctrl + S`) dan **Deploy New version**.
5. Di editor Apps Script, pilih fungsi **`setupTelegramWebhook`** pada dropdown toolbar → klik **Run**.
   - Pastikan log menampilkan: `{"ok":true,"result":true,"description":"Webhook was set"}`.
6. **Amankan Bot (Sangat Disarankan):**
   - Lakukan 1 transaksi tes di bot Telegram Anda.
   - Buka sheet **`Transaksi`**, lihat angka ID di dalam tanda kurung pada kolom **`Pengirim`** (misal `123456789`).
   - Masukkan ID tersebut ke `ALLOWED_TELEGRAM_IDS: ['123456789'],` di `Code.gs`, lalu **Deploy New version** agar orang lain tidak bisa memakai bot Anda.

---

## Langkah 4: Pasang Website Dashboard (`index.html`) di Google Apps Script
1. Di editor **Apps Script**, klik **`+` → `HTML`** di panel kiri (*Files*) lalu beri nama **`index`** *(otomatis menjadi `index.html`)*.
2. Hapus kode bawaannya, lalu salin seluruh isi file `index.html` dari repository ini → tekan **`Ctrl + S`**.
3. Klik **Deploy → Manage deployments → ikon pensil (Edit) → Version: `New version` → Deploy**.
4. Buka langsung **Web app URL (`/exec`)** Anda di browser HP atau laptop! *(Di Chrome HP, pilih **Add to Home screen** agar tampil seperti aplikasi).*

---

## Langkah 5 (Opsional): Setup WhatsApp Resmi (Meta Cloud API)
Jika Anda ingin mencatat transaksi teks/foto juga lewat WhatsApp resmi:
1. Buka **[developers.facebook.com](https://developers.facebook.com/)** → **My Apps → Create App → Connect with customers through WhatsApp**.
2. Di menu **WhatsApp → Configuration (Webhook)**:
   - **Callback URL**: URL `/exec` Apps Script Anda.
   - **Verify token**: samakan dengan `META_VERIFY_TOKEN` di `Code.gs` (isi bebas, misal kata sandi unik Anda sendiri).
   - Klik **Verify and save**, lalu aktifkan **Subscribe** pada field **`messages`**.
3. Isi `META_PHONE_NUMBER_ID`, `META_ACCESS_TOKEN`, dan `ALLOWED_NUMBERS` di `Code.gs`, lalu **Deploy New version**.

---

## Panduan Perintah Chat

| Kebutuhan | Contoh Chat | Keterangan |
|---|---|---|
| Pengeluaran Cash | `keluar 20000 sarapan cash` | Mengurangi **Saldo Tunai** |
| Pengeluaran Non-Tunai | `keluar 25000 kopi tf` | Mengurangi **Saldo Bank** |
| Pemasukan | `masuk 5jt gaji transfer` | Menambah **Saldo Bank** |
| Format Terstruktur | `KELUAR#Makan#25000#Nasi Goreng#TF` | Pemisah `#` atau `,` |
| Tarik Tunai (ATM) | `ambil 100 ribu ke bank cimb niaga` | Bank `-100rb`, Tunai `+100rb` |
| Setor Tunai | `setor 200rb ke bank bca` | Tunai `-200rb`, Bank `+200rb` |
| Catat Investasi | `invest 500rb bibit tf` | Mengurangi Bank/Tunai, menambah **Total Investasi** |
| Cairkan Investasi | `cair invest 500rb bibit tf` | Mengurangi Investasi, menambah **Bank/Tunai** |
| Portofolio Investasi | `porto` / `investasi` | Melihat rincian & total investasi |
| Scan QRIS / Struk | *(Kirim foto bukti transfer/QRIS)* | Otomatis dibaca Gemini AI |
| Cek Saldo | `saldo` | Total Pemasukan, Pengeluaran, Tunai & Bank |
| Laporan Harian | `hari ini` | Rincian transaksi hari ini |
| Laporan Mingguan | `minggu ini` / `minggu lalu` | Periode **Minggu s/d Sabtu** |
| Laporan Bulanan | `bulan ini` | Rekap & pengeluaran per kategori |
| Laporan Custom Tanggal | `report 27 des 2026-2 januari 2027` | Pemasukan, pengeluaran, rincian & saldo total |
| Riwayat & ID | `riwayat` | 5 transaksi terakhir beserta ID |
| Hapus Transaksi | `hapus` atau `hapus TRX-261217...` | Hapus terakhir atau berdasarkan ID |
| Edit Transaksi | `edit TRX-261217... keluar 15000 kopi tf` | Koreksi transaksi berdasarkan ID |

---

## Troubleshooting Umum
- **Bot Telegram mengulang pesan `/start` terus-menerus:** Pastikan `doPost` mengembalikan `HtmlService.createHtmlOutput('OK')`, lalu jalankan ulang `setupTelegramWebhook()`.
- **Gambar QRIS gagal dibaca (`HTTP 400`):** Pastikan `GEMINI_API_KEY` dikirim melalui header `x-goog-api-key` (sudah ditangani otomatis di `Code.gs`).
- **Gemini `503` (High Demand):** Sudah ditangani otomatis dengan *fallback* ke beberapa model Flash secara berurutan.
- **Perubahan `Code.gs` / `index.html` belum muncul:** Pastikan Anda sudah melakukan **Deploy → Manage deployments → Edit → New version → Deploy**.