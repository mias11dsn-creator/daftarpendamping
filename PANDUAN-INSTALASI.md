# Sistem Pendaftaran P3H v2.0.0 – Panduan Pasang & Laporan Verifikasi

## Isi paket
| File | Untuk apa |
|---|---|
| `Code.gs` | Backend Google Apps Script lengkap: `doPost`, `perbaikiDataLama`, `segarkanLinkWa`, menu "LP3H P3H" |
| `form-submit-snippet.js` | Blok JavaScript pengganti bagian "Submit form" di `index.html` |
| `index.html` | `index.html` repo `daftarp3h` yang sudah ditempeli snippet (siap commit) |
| `test/` | Simulasi pengujian (Node.js): `node test/run-test.js` |

## Urutan pasang (WAJIB urut, ±10 menit)
1. **Buka project Apps Script yang sekarang aktif** (yang URL-nya `…AKfycbylEenk…/exec`).
   Biasanya: buka spreadsheet → menu **Ekstensi → Apps Script**.
2. Hapus seluruh isi `Code.gs` lama → tempel `Code.gs` baru → **Simpan** (Ctrl+S).
3. **Deploy → Manage deployments → ikon pensil (Edit) → Version: "New version" → Deploy.**
   ⚠ Jangan pilih "New deployment", karena URL akan berubah dan form jadi tidak tersambung.
4. Bila diminta izin (Authorize) → pilih akun → Advanced → Go to … → Allow.
5. Di editor, pilih fungsi **`perbaikiDataLama`** → **Run** (SEKALI saja). Lihat **Execution log**:
   tercatat nama tab BACKUP, baris yang digeser, dan baris yang perlu cek manual.
6. Buka spreadsheet. Tab sekarang bernama **"Data Base Pendaftaran P3H Baru"**, Kolom C/D bisa diklik.
   Ada juga tab **"BACKUP …"** (salinan sebelum perbaikan). Hapus setelah yakin hasilnya benar.
7. Ganti blok submit di `index.html` (atau pakai `index.html` di paket) → commit ke GitHub
   → Netlify deploy otomatis. Pastikan situs `daftarpendamping.netlify.app` memang terhubung ke repo itu.
8. Tes 1x dari form memakai nomor Bapak sendiri → cek baris baru → hapus baris tes.

Nanti, bila Admin mengedit nama atau nomor di sheet: menu **LP3H P3H → Segarkan link WhatsApp**.

## Laporan verifikasi (102 dari 102 cek lulus + uji form di Chromium)
1. **Target sheet**: `getSheetByName(CONFIG.NAMA_SHEET)` = "Data Base Pendaftaran P3H Baru"; tidak ada `getActiveSheet()`.
   Tab lama "Pendaftaran" otomatis di-rename (bukan bikin tab kosong baru). Tab "Sheet1" tidak tersentuh.
2. **Urutan A–L**: 3 skenario (lengkap; email + ijazah kosong; tanpa berkas) → semua kolom tepat.
   Kosong ditulis "-" / "(tidak diunggah)" sehingga kolom sesudahnya tidak bergeser. Nol di depan nomor HP utuh.
3. **wa.me**: 8 variasi input (`0813-8610-8624`, `+6281386108624`, `81386108624`, `+62 0813…`, angka murni, dll.)
   → semuanya `https://wa.me/6281386108624?text=…`. Narasi di-encode, di-decode kembali identik, sapaan "Kak [Nama]".
   Karakter `& # ?` di nama aman. Panjang URL ±614 karakter.
4. **perbaikiDataLama**: backup identik; header di baris 1 maupun baris 3 terdeteksi; baris normal → **0 operasi tulis ke F–L**;
   4 baris bergeser dikembalikan (Email→E, Provinsi→F, …, Pasfoto→L, folder→M); baris janggal hanya dilaporkan;
   nomor rusak ditandai "NOMOR TIDAK VALID"; dijalankan 2x hasilnya sama.
5. **Keamanan tambahan**: nomor tidak valid ditolak, honeypot bot, injeksi rumus (`=…`) disimpan sebagai teks,
   file non-JPG/PNG/PDF ditolak, berkas baru **privat** (tidak publik).
6. **Form (Chromium)**: nomor `12345` ditahan di browser; `+62 813-8610-8624` dirapikan jadi `081386108624`;
   payload berisi tepat 10 key; payload asli itu diumpan ke `doPost` → baris A–L benar.

Batas pengujian: Google Sheets/Drive disimulasikan (bukan server Google asli), jadi langkah 8 tetap wajib.
