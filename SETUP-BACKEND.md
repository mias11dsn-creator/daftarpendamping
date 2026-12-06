# Setup Backend Pendaftaran P3H (Google Sheets + Drive, GRATIS)

Panduan ini menggantikan Netlify Forms dengan backend sendiri berbasis Google
Sheets (database) + Google Drive (penyimpanan file) + Google Apps Script
(penghubung). Semua di dalam paket Google gratis — tidak ada biaya bulanan,
dan kuota jauh di atas target 200 pendaftaran/bulan.

Estimasi waktu setup: **15–20 menit**, sekali saja.

---

## Langkah 1 — Buat Google Sheet

1. Buka [sheets.google.com](https://sheets.google.com) → buat spreadsheet baru
2. Beri nama, misalnya **"Database Pendaftaran P3H"**
3. Lihat URL di address bar, formatnya:
   `https://docs.google.com/spreadsheets/d/XXXXXXXXXXXXXXXXXXXX/edit`
4. Salin bagian `XXXXXXXXXXXXXXXXXXXX` — ini **SHEET_ID** Anda. Simpan dulu.
5. Kolom akan otomatis dibuat oleh script saat pendaftaran pertama masuk, tidak perlu diketik manual.

## Langkah 2 — Buat folder Google Drive untuk dokumen

1. Buka [drive.google.com](https://drive.google.com) → buat folder baru
2. Beri nama, misalnya **"Dokumen Pendaftaran P3H"**
3. Buka folder itu, lihat URL:
   `https://drive.google.com/drive/folders/YYYYYYYYYYYYYYYYYYYY`
4. Salin bagian `YYYYYYYYYYYYYYYYYYYY` — ini **DRIVE_FOLDER_ID** Anda. Simpan dulu.

## Langkah 3 — Buat project Apps Script

1. Dari Google Sheet yang tadi dibuat: menu **Extensions → Apps Script**
   (atau buka langsung [script.google.com](https://script.google.com) → New Project)
2. Hapus semua kode default di editor (`myFunction() {...}`)
3. Buka file **`Code.gs`** yang saya sediakan, salin **seluruh isinya**, tempel ke editor Apps Script
4. Di bagian atas kode, isi 2 baris ini dengan ID yang tadi disalin:
   ```js
   const SHEET_ID = 'XXXXXXXXXXXXXXXXXXXX';       // dari Langkah 1
   const DRIVE_FOLDER_ID = 'YYYYYYYYYYYYYYYYYYYY'; // dari Langkah 2
   ```
5. Simpan project (ikon disket / Ctrl+S), beri nama misalnya **"Backend Pendaftaran P3H"**

## Langkah 4 — Deploy sebagai Web App

1. Klik tombol **Deploy** (pojok kanan atas) → **New deployment**
2. Klik ikon gerigi ⚙️ di samping "Select type" → pilih **Web app**
3. Isi:
   - **Description**: `Backend Pendaftaran P3H v1`
   - **Execute as**: **Me** (akun Google Anda)
   - **Who has access**: **Anyone** *(wajib "Anyone", bukan "Anyone with Google account" — supaya calon P3H yang tidak login Google tetap bisa daftar)*
4. Klik **Deploy**
5. Google akan minta **Authorize access** → pilih akun Anda → klik **Advanced** → **Go to [nama project] (unsafe)** → **Allow**
   *(Peringatan "unsafe" ini normal, muncul karena Google belum memverifikasi app pribadi — aman karena Anda sendiri pembuatnya)*
6. Setelah berhasil deploy, akan muncul **Web app URL** seperti ini:
   ```
   https://script.google.com/macros/s/AKfycbxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx/exec
   ```
   **Salin URL ini secara utuh.**

## Langkah 5 — Pasang URL ke index.html

1. Buka file `index.html`, cari baris ini (dekat bagian akhir file, di dalam `<script>`):
   ```js
   const GAS_WEB_APP_URL = 'PASTE_URL_WEB_APP_ANDA_DI_SINI';
   ```
2. Ganti jadi URL Web App dari Langkah 4:
   ```js
   const GAS_WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbxxxxx.../exec';
   ```
3. Simpan, push ke GitHub, deploy ulang di Netlify seperti biasa

## Langkah 6 — Uji coba

1. Buka situs pendaftaran, isi form lengkap + upload 4 dokumen (boleh pakai foto asal-asalan untuk tes)
2. Klik **Kirim Data Pendaftaran**
3. Kalau berhasil: muncul pesan hijau "Pendaftaran berhasil dikirim"
4. Cek Google Sheet — harus muncul 1 baris baru dengan link ke 4 file
5. Klik salah satu link — pastikan file bisa dibuka/didownload

Kalau muncul pesan merah "Gagal mengirim data": buka Console browser (klik kanan → Inspect → tab Console) untuk lihat pesan error detail, atau cek kembali Langkah 4 (izin akses harus "Anyone").

---

## Cara mengambil / mengelola data setelah live

- **Semua data pendaftar** ada di Google Sheet — bisa difilter, di-sort, diberi warna, tanpa batas jumlah baris yang berarti
- **Semua dokumen** ada di folder Drive, otomatis terorganisir per-pendaftar (1 subfolder = 1 orang, dengan nama `tanggal_jam_NamaPendaftar`)
- Klik link di kolom Sheet untuk langsung buka file di Drive
- Untuk backup berkala: Drive → klik kanan folder → **Download** (jadi file .zip)
- Bisa hubungkan Google Sheet ke Google Data Studio / Looker Studio kalau nanti mau bikin dashboard rekap otomatis (jumlah pendaftar per provinsi, per bulan, dll) — tinggal bilang kalau perlu dibuatkan

## Kalau perlu update kode backend nanti

1. Buka Apps Script project (dari Sheet: Extensions → Apps Script)
2. Edit `Code.gs`
3. **Deploy → Manage deployments → klik ikon pensil ✏️ pada deployment aktif → New version → Deploy**
   *(Penting: kalau cuma disimpan tanpa "Deploy" ulang versi baru, perubahan tidak akan berlaku di URL yang sudah dipasang di index.html)*

## Batasan yang perlu diketahui (kuota gratis Google)

| Batasan | Nilai (akun Google pribadi/gratis) | Cukup untuk 200 pendaftar/bulan? |
|---|---|---|
| Kirim email (MailApp) | 100 email/hari | ✅ Ya (rata-rata ~7/hari) |
| Waktu eksekusi script | 6 menit/eksekusi | ✅ Ya (1 submit ~2-5 detik) |
| Ukuran request Web App | 50MB | ✅ Ya (4 file terkompresi jauh di bawah itu) |
| Penyimpanan Google Drive | 15GB gratis (akun pribadi) | ✅ Cukup lama — foto terkompresi ~200-500KB/file × 4 file × 200 pendaftar/bulan ≈ 300-800MB/bulan. Baru penuh setelah ± 1,5-4 tahun berjalan terus |

Kalau nanti volume pendaftar naik signifikan (>1000/bulan) atau kuota Drive mulai menipis, opsi selanjutnya: pakai akun Google Workspace (kuota lebih besar) atau pindahkan file lama ke penyimpanan arsip. Saya bisa bantu kalau saatnya tiba.
