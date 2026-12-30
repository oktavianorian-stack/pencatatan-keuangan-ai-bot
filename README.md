# Sistem Pencatatan Keuangan Otomatis: Telegram & WhatsApp + Gemini AI -> Google Sheets (100% Gratis)

Sistem pencatatan keuangan pribadi/usaha berbasis **Google Sheets** dan **Google Apps Script** yang terintegrasi dengan **Telegram Bot** (gratis *unlimited*), **Gemini AI** (baca otomatis foto bukti QRIS/transfer/struk belanja), serta opsional **Meta WhatsApp Cloud API Resmi**.

---

## Cara Meminta Bantuan AI (ChatGPT / Gemini / Claude)
File `README.md` ini dirancang **AI-friendly**. Jika Anda mengalami kendala saat memasang di HP/laptop atau ingin memodifikasi fitur:
1. Unggah atau tempel seluruh isi file `README.md` dan `Code.gs` ke AI pilihan Anda (Gemini, ChatGPT, atau Claude).
2. Gunakan prompt seperti ini:
   > *"Saya sedang memasang sistem pencatatan keuangan dari README ini. Saat ini saya sampai di Langkah [X], dan kendala saya adalah [jelaskan/tempel screenshot error]. Tolong pandu saya langkah demi langkah."*

---
## Fitur Utama
1. **Catat Transaksi Cepat via Chat:**
   - Mendukung pemisahan dompet **`TUNAI` (Cash)** dan **`BANK` (Non-Tunai / QRIS / Transfer)**.
   - Mendukung penulisan nominal fleksibel (`25000`, `25.000`, `25k`, `25rb`, `100 ribu`, `1.5 juta`).
2. **Tarik Tunai & Setor Tunai (`Bank ↔ Tunai`):**
   - Ketik `ambil 100 ribu ke bank cimb niaga` → Saldo Bank berkurang, Saldo Tunai bertambah, tanpa mengotori total Pemasukan/Pengeluaran.
   - Ketik `setor 100 ribu ke bank bca` → Saldo Tunai berkurang, Saldo Bank bertambah.
3. **Scan Otomatis Bukti QRIS, Transfer & Struk Belanja (Gemini AI):**
   - Cukup **kirim/share foto screenshot bukti transfer/QRIS atau foto struk kasir** ke bot Telegram (atau WhatsApp Meta).
   - Gemini AI otomatis mengekstrak **Nominal, Kategori, Keterangan, Akun (`BANK`/`TUNAI`)**, serta membedakan **`MASUK` vs `KELUAR`** berdasarkan nama pemilik rekening (`OWNER_NAME`).
4. **Laporan Keuangan Real-Time:**
   - `saldo` — Ringkasan Pemasukan, Pengeluaran, **Saldo Tunai**, **Saldo Bank**, dan **Total Saldo**.
   - `hari ini` — Rincian transaksi hari ini.
   - `minggu ini` & `minggu lalu` — Laporan mingguan (periode **Minggu s/d Sabtu**).
   - `bulan ini` — Rekap bulanan + pengeluaran per kategori (diurutkan dari yang terbesar).
   - `riwayat` — 5 transaksi terakhir beserta **ID transaksi**.
5. **Hapus & Koreksi Transaksi:**
   - `hapus` — Menghapus transaksi terakhir.
   - `hapus TRX-...` — Menghapus transaksi tertentu berdasarkan ID.
   - `edit TRX-... keluar 25000 makan tf` — Mengubah data transaksi berdasarkan ID.

---

## Arsitektur Sistem
```text
[Telegram Bot / Meta WA]
         │
         ▼ (Webhook POST)
[Google Apps Script (Web App /exec)]
    ├── Teks Perintah ──► Parser & Laporan ──► [Google Sheets: Transaksi & Ringkasan]
    └── Foto QRIS/Struk ─► [Gemini AI API] ───► Ekstrak JSON ──► [Google Sheets]
```

---

## Langkah 1: Siapkan Google Sheets & Google Apps Script
1. Buka **[sheets.new](https://sheets.new)** untuk membuat Google Spreadsheet baru (beri nama misal: `Laporan Keuangan`).
2. Klik menu **Extensions** (Ekstensi) → **Apps Script**.
3. Hapus seluruh kode bawaan di `Code.gs`, lalu salin seluruh isi file `Code.gs` dari proyek ini ke editor Apps Script.
4. Simpan dengan menekan **`Ctrl + S`**.
5. Pada dropdown fungsi di toolbar atas, pilih **`setupSheet`** → klik **Run** (`▷`).
   - Jika muncul permintaan izin (*Authorization required*), klik **Review permissions** → pilih akun Google Anda → **Advanced** → **Go to ... (unsafe)** → **Allow**.
   - Setelah selesai, tab **`Transaksi`** dan dashboard interaktif **`Ringkasan`** (**Monthly Budget Report** dengan dropdown `Month`, 4 kartu **Income / Saving / Expenses / Balance**, posisi saldo Tunai & Bank real-time, tabel kategori, serta 2 grafik otomatis) langsung terbentuk di Google Sheets Anda.

### Deploy sebagai Web App (Mendapatkan URL Webhook)
1. Di editor Apps Script, klik tombol biru **Deploy** → **New deployment**.
2. Klik ikon roda gigi di *Select type* → pilih **Web app**.
3. Atur:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone` *(wajib `Anyone` agar Telegram/Meta bisa mengirim webhook)*
4. Klik **Deploy**, lalu salin **Web app URL** (berakhiran `/exec`).
5. Tempel URL tersebut ke variabel `WEB_APP_URL` di bagian `CONFIG` pada `Code.gs`.

> **Penting:** Setiap kali Anda mengubah kode di `Code.gs`, Anda **wajib** melakukan deploy ulang agar perubahan aktif di webhook:
> **Deploy → Manage deployments → ikon pensil (Edit) → Version: `New version` → Deploy**.
> *(Dengan cara ini, URL `/exec` Anda tidak akan berubah).*

---

## Langkah 2: Integrasi Gemini AI (Wajib untuk Scan QRIS / Struk)

Sistem ini menggunakan **Gemini API (Free Tier)** dari Google AI Studio untuk membaca gambar bukti pembayaran secara akurat.

### A. Cara Mendapatkan Gemini API Key (Gratis)
1. Buka **[https://aistudio.google.com/apikey](https://aistudio.google.com/apikey)** dan login dengan akun Google Anda.
2. Klik **Create API key** → salin API key yang muncul.
3. Masukkan ke bagian `CONFIG` di `Code.gs`:
   ```js
   GEMINI_API_KEY: 'ISI_GEMINI_API_KEY_ANDA',
   GEMINI_MODEL: 'gemini-4-hydrogen',
   OWNER_NAME: 'Nama Lengkap Sesuai Rekening Anda',
   ```
   > **Tips `OWNER_NAME`:** Isi sesuai nama yang tertera di rekening bank Anda. Jika nama Anda muncul di bagian **"Ke / Transfer to / Penerima"**, AI otomatis mencatatnya sebagai **`MASUK`**. Jika muncul di **"Dari / Transfer from / Pengirim"**, otomatis dicatat sebagai **`KELUAR`**.

### B. Cara Kerja Teknis Integrasi Gemini AI di `Code.gs`
Bagi developer atau pengguna yang ingin mengembangkan lebih lanjut:
- **Endpoint & Autentikasi:** Menggunakan REST API `https://generativelanguage.googleapis.com/v1beta/interactions` dengan header `x-goog-api-key` dan `Api-Revision: 2026-05-20`.
- **Resiliensi & Fallback Model:** Fungsi `extractReceiptWithGemini()` otomatis mencoba berurutan:
  `gemini-3.5-flash-lite` → `gemini-3.6-flash` → `gemini-3.8-flash` → `gemini-4-hydrogen`.
  Jika salah satu model mengalami lonjakan trafik (`503` / `429`), sistem otomatis berpindah ke model cadangan dalam permintaan yang sama.
- **Structured Output JSON:** Memaksa Gemini mengembalikan JSON terstruktur:
  ```json
  {
    "is_receipt": true,
    "tipe": "KELUAR",
    "nominal": 25000,
    "kategori": "Makan",
    "keterangan": "Warung Sate",
    "akun": "BANK"
  }
  ```
- **Kustomisasi Kategori:** Anda dapat mengubah daftar kategori pada variabel `prompt` di fungsi `extractReceiptWithGemini()` sesuai kebutuhan (misal menambah kategori `Gaji`, `Investasi`, `Cicilan`, dll.).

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
   - Fungsi ini otomatis menyertakan `&drop_pending_updates=true` dan `doPost` mengembalikan `HtmlService.createHtmlOutput('OK')` agar tidak terkena `302 Redirect` dari Google Apps Script.
6. **Amankan Bot (Sangat Disarankan):**
   - Lakukan 1 transaksi tes di bot Telegram Anda.
   - Buka sheet **`Transaksi`**, lihat angka ID di dalam tanda kurung pada kolom **`Pengirim`** (misal `123456789`).
   - Masukkan ID tersebut ke `ALLOWED_TELEGRAM_IDS: ['123456789'],` di `Code.gs`, lalu **Deploy New version** agar orang lain tidak bisa mengakses bot Anda.

---

## Langkah 4 (Opsional): Setup WhatsApp Resmi (Meta Cloud API)
Jika Anda ingin bisa mencatat transaksi (teks maupun foto bukti transfer) juga melalui WhatsApp resmi:
1. Buka **[developers.facebook.com](https://developers.facebook.com/)** → **My Apps → Create App → Other / Connect with customers through WhatsApp**.
2. Di menu **WhatsApp → Configuration (Webhook)**:
   - **Callback URL**: URL `/exec` Apps Script Anda.
   - **Verify token**: samakan dengan `META_VERIFY_TOKEN` di `Code.gs`.
   - Klik **Verify and save**, lalu aktifkan **Subscribe** pada field **`messages`**.
3. Di menu **Publish**, isi **Privacy Policy URL** di *App settings → Basic* (bisa pakai Google Docs yang di-share publik), lalu klik **Publish** agar pesan WhatsApp asli diteruskan ke webhook.
4. Buat **Permanent System User Token** di **business.facebook.com/settings → Users → System users** (assign aset App & WhatsApp Account, centang `whatsapp_business_messaging` dan `whatsapp_business_management`).
5. Masukkan `META_PHONE_NUMBER_ID`, `META_ACCESS_TOKEN`, dan `ALLOWED_NUMBERS` di `Code.gs`, lalu jalankan fungsi **`subscribeWaba()`** (ganti `wabaId` dengan *Messaging Account ID* Anda) satu kali dan **Deploy New version**.

> **Catatan Meta Cloud API:** Untuk akun bisnis yang belum menyelesaikan *Business Verification* (dokumen legalitas perusahaan), Meta membatasi pengiriman pesan keluar (`Error 131031: Business Account locked`). Namun, **input catatan teks dan foto dari WhatsApp tetap masuk ke Google Sheets**, sementara laporan & konfirmasi interaktif dapat Anda gunakan lewat **Telegram Bot**.

---

---

## Langkah 5: Pasang Website Dashboard (`index.html`) di Google Apps Script
Selain melihat data di Google Sheets, Anda juga bisa membuka **Website Buku Keuangan** yang bersih dan interaktif langsung dari URL `/exec` Anda (tanpa perlu server tambahan atau Vercel):
- **Fitur Website:** 4 Kartu Ringkasan (*Pemasukan, Tabungan/Investasi, Pengeluaran, Sisa Bulan Ini*), **Peringkat Pengeluaran Terbanyak (`#1`, `#2`, `#3`...)** yang bisa diklik untuk menyaring transaksi, **Grafik Distribusi**, **Posisi Saldo Real-Time (Tunai, Bank, Investasi, Kekayaan)**, **Auto-Refresh 15 detik**, serta tombol **`+ Catat Transaksi`** & **Hapus** langsung dari web.
- **Cara Pasang:**
  1. Di editor **Apps Script**, klik **`+` → `HTML`** di sebelah kiri (*Files*) lalu beri nama **`index`** *(otomatis menjadi `index.html`)*.
  2. Hapus kode bawaannya, lalu salin seluruh isi file `index.html` dari repo/ZIP ini → tekan **`Ctrl + S`**.
  3. Klik **Deploy → Manage deployments → ikon pensil (Edit) → Version: `New version` → Deploy**.
  4. Buka langsung **Web app URL (`/exec`)** Anda di browser HP atau laptop — dashboard langsung terbuka otomatis! *(Di Chrome HP, pilih **Add to Home screen** agar tampil seperti aplikasi).*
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
- **Bot Telegram mengulang pesan `/start` terus-menerus:** Pastikan `doPost` mengembalikan `HtmlService.createHtmlOutput('OK')` (bukan `ContentService`), lalu jalankan ulang `setupTelegramWebhook()` untuk membersihkan antrean lama.
- **Gambar QRIS gagal dibaca (`HTTP 400`):** Pastikan `GEMINI_API_KEY` dikirim melalui header `x-goog-api-key` (sudah ditangani otomatis di `Code.gs`).
- **Gemini `503` (High Demand):** Sudah ditangani otomatis dengan *fallback* ke beberapa model Flash secara berurutan.
- **Perubahan `Code.gs` tidak berpengaruh saat chat:** Pastikan Anda sudah melakukan **Deploy → Manage deployments → Edit → New version → Deploy**.
