/**
 * ==========================================================================
 *  BACKEND PENDAFTARAN P3H - LP3H DARUSSUNAH            versi 2.0.0
 *  Google Apps Script (Web App) + Google Sheets + Google Drive
 * ==========================================================================
 *
 *  Struktur kolom yang DIKUNCI (A-L) di tab "Data Base Pendaftaran P3H Baru":
 *    A Timestamp            E Email               I Foto KTP
 *    B Nama Lengkap         F Provinsi            J Foto Buku Rekening
 *    C WhatsApp (link WA)   G Kota/Kabupaten      K Foto Ijazah
 *    D KLIK CHAT PENDAFTAR  H Pendidikan          L Pasfoto
 *  Kolom M (opsional) : Folder Dokumen, berisi link folder Drive per pendaftar.
 *
 *  Fungsi yang bisa dijalankan Admin dari editor / menu "LP3H P3H":
 *    - perbaikiDataLama()  : jalankan 1x. Backup tab, rapikan header & baris lama
 *                            yang bergeser, isi ulang link WA di Kolom C & D.
 *    - segarkanLinkWa()    : isi ulang link WA saja (misal setelah nama/nomor diedit).
 *    - tesDoPost()         : uji kirim data palsu dari editor.
 *
 *  Tidak ada token/password di file ini. Link WA hanya membuka chat (tanpa kirim otomatis).
 */

// ============================== PENGATURAN ===============================
const CONFIG = {
  SPREADSHEET_ID: '1w80s2D0d9HpAhiiTX4MrEVYMW-0Z2eYVi7dYn00FMlI',
  NAMA_SHEET: 'Data Base Pendaftaran P3H Baru',
  NAMA_SHEET_LAMA: 'Pendaftaran',          // tab lama; otomatis di-rename ke NAMA_SHEET
  DRIVE_FOLDER_ID: '1k09qFgAAeJEb7QC2oiJmyJjdIQTIDgR1', // folder induk berkas pendaftar
  NOTIF_EMAIL: 'ypidarussunah@gmail.com',  // kosongkan '' bila tidak perlu email notifikasi
  TIMEZONE: 'Asia/Jakarta',

  // false = file KTP/rekening/ijazah/pasfoto PRIVAT (hanya pemilik Drive & orang yang
  // diberi akses ke folder induk). true = siapa saja yang punya link bisa melihat (TIDAK disarankan).
  BERKAS_BISA_DIBUKA_SIAPA_SAJA: false,

  SIMPAN_LINK_FOLDER_DI_KOLOM_M: true,
  BERSIHKAN_KOLOM_N_KE_KANAN: true,        // dipakai perbaikiDataLama (sisa kolom lama N..S)
  MAKS_UKURAN_FILE_MB: 6,
  TIPE_FILE_DIIZINKAN: ['image/jpeg', 'image/png', 'application/pdf'],

  TEKS_TOMBOL_CHAT: 'KLIK CHAT PENDAFTAR',
  TEKS_NOMOR_TIDAK_VALID: 'NOMOR TIDAK VALID',

  // {NAMA} diganti nama pendaftar (Kolom B). Boleh diedit bebas.
  NARASI_BALASAN:
    "Assalamu'alaikum warahmatullahi wabarakatuh Kak {NAMA}, terima kasih telah mendaftar " +
    'sebagai calon Pendamping Proses Produk Halal (P3H) di LP3H Darussunah. ' +
    'Data pendaftaran Anda sudah kami terima dan sedang dalam tahap verifikasi berkas. ' +
    'Mohon simpan nomor Admin LP3H Darussunah ini untuk informasi jadwal pelatihan melalui ' +
    'akun LMS BPJPH dan aktivasi akun SIHALAL selanjutnya. ' +
    'Silakan cek secara berkala akun Anda di lembaga.halal.go.id. Terima kasih.',
};

const HEADER = [
  'Timestamp', 'Nama Lengkap', 'WhatsApp', 'KLIK CHAT PENDAFTAR', 'Email', 'Provinsi',
  'Kota/Kabupaten', 'Pendidikan', 'Foto KTP', 'Foto Buku Rekening', 'Foto Ijazah', 'Pasfoto',
];
const HEADER_M = 'Folder Dokumen';

// Nomor kolom (1 = A)
const KOL = {
  TS: 1, NAMA: 2, WA: 3, CHAT: 4, EMAIL: 5, PROV: 6, KOTA: 7, PEND: 8,
  KTP: 9, REK: 10, IJAZAH: 11, PASFOTO: 12, FOLDER: 13,
};
const KOSONG = '-';
const TIDAK_DIUNGGAH = '(tidak diunggah)';

// ============================== WEB APP ==================================

function doGet() {
  return jsonResponse({ result: 'ok', service: 'Backend Pendaftaran P3H LP3H Darussunah', versi: '2.0.0' });
}

/**
 * Menerima JSON dari form daftarpendamping.netlify.app.
 * Key: nama, whatsapp, email, provinsi, kota, pendidikan, ktp, rekening, ijazah, pasfoto
 * (ktp..pasfoto boleh juga di dalam objek "files" - kompatibel dengan form versi lama).
 * File = { name, type, data: "data:...;base64,...." }
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ result: 'error', message: 'Tidak ada data diterima.' });
    }
    let data;
    try {
      data = JSON.parse(e.postData.contents);
    } catch (errJson) {
      return jsonResponse({ result: 'error', message: 'Format data tidak valid.' });
    }
    if (data['bot-field']) return jsonResponse({ result: 'success' }); // honeypot bot: diam-diam abaikan

    // ---- Validasi server (jangan hanya percaya validasi browser) ----
    const nama = teksAman(data.nama || data.nama_lengkap);
    const hp = normalisasiHp(data.whatsapp);
    if (!nama) return jsonResponse({ result: 'error', message: 'Nama Lengkap wajib diisi.' });
    if (!hp) {
      return jsonResponse({
        result: 'error',
        message: 'Nomor WhatsApp tidak valid. Gunakan nomor HP Indonesia, contoh 0812xxxxxxxx.',
      });
    }
    const email = teksAman(data.email);
    const files = data.files || {};
    const berkas = {
      ktp: data.ktp || files.ktp || null,
      rekening: data.rekening || files.rekening || null,
      ijazah: data.ijazah || files.ijazah || null,
      pasfoto: data.pasfoto || files.pasfoto || null,
    };

    // ---- Simpan berkas ke Drive (di luar lock supaya pendaftar lain tidak antre lama) ----
    const ts = new Date();
    const catatan = [];
    let folderUrl = '';
    let link = { ktp: TIDAK_DIUNGGAH, rekening: TIDAK_DIUNGGAH, ijazah: TIDAK_DIUNGGAH, pasfoto: TIDAK_DIUNGGAH };
    const adaFile = Object.keys(berkas).some((k) => berkas[k]);
    if (adaFile) {
      const induk = DriveApp.getFolderById(CONFIG.DRIVE_FOLDER_ID);
      const label = Utilities.formatDate(ts, CONFIG.TIMEZONE, 'yyyyMMdd_HHmmss') + '_' +
        String(nama).replace(/[^a-zA-Z0-9]+/g, '_').substring(0, 40);
      const sub = induk.createFolder(label);
      folderUrl = sub.getUrl();
      link = {
        ktp: simpanFile(sub, berkas.ktp, '01_KTP', catatan),
        rekening: simpanFile(sub, berkas.rekening, '02_BukuRekening', catatan),
        ijazah: simpanFile(sub, berkas.ijazah, '03_Ijazah', catatan),
        pasfoto: simpanFile(sub, berkas.pasfoto, '04_Pasfoto', catatan),
      };
    }

    // ---- Tulis 1 baris A-L (dikunci lock supaya 2 pendaftar bersamaan tidak saling timpa) ----
    const lock = LockService.getScriptLock();
    lock.waitLock(30000);
    let baris;
    try {
      const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
      const sheet = ambilSheet(ss);
      const hr = cariBarisHeader(sheet);
      baris = Math.max(sheet.getLastRow(), hr) + 1;

      const urlWa = buatLinkWa(hp.intl, nama);
      const nilai = [
        ts,
        nama,
        hp.lokal,                       // ditimpa rich text di bawah (teks 08..., bisa diklik)
        CONFIG.TEKS_TOMBOL_CHAT,        // ditimpa rich text di bawah
        email || KOSONG,
        teksAman(data.provinsi) || KOSONG,
        teksAman(data.kota) || KOSONG,
        teksAman(data.pendidikan) || KOSONG,
        link.ktp,
        link.rekening,
        link.ijazah,
        link.pasfoto,
      ];
      sheet.getRange(baris, KOL.NAMA, 1, 11).setNumberFormat('@'); // B-L teks murni
      sheet.getRange(baris, 1, 1, 12).setValues([nilai]);
      sheet.getRange(baris, KOL.TS).setNumberFormat('dd/MM/yyyy HH:mm:ss');
      sheet.getRange(baris, KOL.WA, 1, 2).setRichTextValues([[richWa(hp.lokal, urlWa), richChat(urlWa)]]);
      if (CONFIG.SIMPAN_LINK_FOLDER_DI_KOLOM_M && folderUrl) {
        sheet.getRange(baris, KOL.FOLDER).setValue(folderUrl);
      }
      SpreadsheetApp.flush();
    } finally {
      lock.releaseLock();
    }

    if (CONFIG.NOTIF_EMAIL) kirimNotifikasi(nama, hp, email, data, folderUrl, catatan);

    return jsonResponse({ result: 'success', baris: baris, catatan: catatan });
  } catch (err) {
    console.error(err);
    return jsonResponse({ result: 'error', message: 'Terjadi kesalahan server: ' + err.message });
  }
}

// ======================= PERBAIKAN DATA LAMA (1x) ========================

/**
 * Jalankan SEKALI dari editor (pilih fungsi perbaikiDataLama -> Run) atau menu "LP3H P3H".
 * Aman: otomatis membuat tab BACKUP sebelum mengubah apa pun.
 *  1. Rename tab "Pendaftaran" -> "Data Base Pendaftaran P3H Baru" (bila perlu).
 *  2. Lepas sel gabungan (merge), tulis ulang header A-L (+ M Folder Dokumen).
 *  3. Baris yang bergeser 1 kolom ke kiri (Email di D, Provinsi di E, ...) dikembalikan ke tempatnya.
 *  4. Baris normal yang Email-nya ada di D dan E kosong/"-": Email dipindah ke E (F-L tidak disentuh).
 *  5. Isi ulang link WA di Kolom C & tombol "KLIK CHAT PENDAFTAR" di Kolom D untuk semua baris.
 * @return {Object} laporan
 */
function perbaikiDataLama() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
    const sheet = ambilSheet(ss);
    const lap = {
      backup: '', barisHeader: 0, dicek: 0, normal: [], digeser: [], emailDipindah: [],
      cekManual: [], nomorTidakValid: [], kosong: 0, kolomDibersihkan: '',
    };

    // 1. Backup penuh
    const namaBackup = 'BACKUP ' + Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd HHmmss');
    sheet.copyTo(ss).setName(namaBackup);
    lap.backup = namaBackup;

    const lastRow = sheet.getLastRow();
    const lastCol = Math.max(sheet.getLastColumn(), KOL.FOLDER);
    if (lastRow < 1) {
      tulisHeader(sheet, 1);
      return selesaiLaporan(lap);
    }

    // 2. Lepas merge & header
    sheet.getRange(1, 1, lastRow, lastCol).breakApart();
    const hr = cariBarisHeader(sheet);
    lap.barisHeader = hr;
    tulisHeader(sheet, hr);
    if (lastRow <= hr) return selesaiLaporan(lap);

    const n = lastRow - hr;
    const vals = sheet.getRange(hr + 1, 1, n, lastCol).getValues();
    const rich = sheet.getRange(hr + 1, KOL.WA, n, 2).getRichTextValues();

    for (let i = 0; i < n; i++) {
      const r = hr + 1 + i;
      const v = vals[i];
      const s = (kol) => String(v[kol - 1] == null ? '' : v[kol - 1]).trim();

      let isi = false;
      for (let k = 1; k <= 12; k++) if (s(k) !== '') { isi = true; break; }
      if (!isi) { lap.kosong++; continue; }
      lap.dicek++;

      const pola = deteksiPola(s);
      if (pola === 'GESER') {
        // D..L lama = Email, Prov, Kota, Pend, KTP, Rek, Ijazah, Pasfoto, Folder
        const emailLama = isEmail(s(4)) ? s(4) : KOSONG;
        const folderLama = s(12);
        if (s(13) !== '' && folderLama !== '' && s(13) !== folderLama) {
          lap.cekManual.push(r + ' (bergeser, tapi Kolom M sudah berisi data lain)');
        } else {
          const baru = [emailLama, s(5), s(6), s(7), s(8), s(9), s(10), s(11), folderLama];
          const rg = sheet.getRange(r, KOL.EMAIL, 1, 9);
          rg.setNumberFormat('@');
          rg.setValues([baru]);
          lap.digeser.push(r);
        }
      } else if (pola === 'NORMAL') {
        if (isEmail(s(4)) && !isEmail(s(5))) {
          if (s(5) === '' || s(5) === KOSONG) {
            sheet.getRange(r, KOL.EMAIL).setNumberFormat('@').setValue(s(4));
            lap.emailDipindah.push(r);
          } else {
            lap.cekManual.push(r + ' (Email di D, tapi Kolom E berisi "' + s(5) + '")');
          }
        } else {
          lap.normal.push(r);
        }
      } else {
        lap.cekManual.push(r + ' (pola kolom tidak dikenali, data tidak diubah)');
      }

      // 5. Link WA Kolom C & D (nama dari B tidak pernah diubah)
      const hp = normalisasiHp(s(KOL.WA));
      if (hp) {
        const url = buatLinkWa(hp.intl, s(KOL.NAMA));
        rich[i] = [richWa(hp.lokal, url), richChat(url)];
      } else {
        lap.nomorTidakValid.push(r + ' ("' + s(KOL.WA) + '")');
        rich[i] = [polos(s(KOL.WA)), richTidakValid()];
      }
    }

    sheet.getRange(hr + 1, KOL.WA, n, 1).setNumberFormat('@');
    sheet.getRange(hr + 1, KOL.WA, n, 2).setRichTextValues(rich);

    // Sisa kolom lama (N..), termasuk link wa.me lama di S yang mengarah ke nomor admin
    if (CONFIG.BERSIHKAN_KOLOM_N_KE_KANAN && lastCol > KOL.FOLDER) {
      sheet.getRange(hr, KOL.FOLDER + 1, lastRow - hr + 1, lastCol - KOL.FOLDER).clearContent();
      lap.kolomDibersihkan = kolomHuruf(KOL.FOLDER + 1) + '-' + kolomHuruf(lastCol);
    }
    SpreadsheetApp.flush();
    return selesaiLaporan(lap);
  } finally {
    lock.releaseLock();
  }
}

/** Isi ulang link WA di Kolom C & D saja (untuk dipakai setelah Admin mengedit nama/nomor). */
function segarkanLinkWa() {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const sheet = ambilSheet(ss);
  const hr = cariBarisHeader(sheet);
  const lastRow = sheet.getLastRow();
  if (lastRow <= hr) return 0;
  const n = lastRow - hr;
  const vals = sheet.getRange(hr + 1, 1, n, 3).getValues();
  const rich = sheet.getRange(hr + 1, KOL.WA, n, 2).getRichTextValues();
  let jml = 0;
  for (let i = 0; i < n; i++) {
    const nama = String(vals[i][1] || '').trim();
    const waRaw = String(vals[i][2] == null ? '' : vals[i][2]).trim();
    if (!nama && !waRaw) continue;
    const hp = normalisasiHp(waRaw);
    if (hp) {
      const url = buatLinkWa(hp.intl, nama);
      rich[i] = [richWa(hp.lokal, url), richChat(url)];
      jml++;
    } else {
      rich[i] = [polos(waRaw), richTidakValid()];
    }
  }
  sheet.getRange(hr + 1, KOL.WA, n, 1).setNumberFormat('@');
  sheet.getRange(hr + 1, KOL.WA, n, 2).setRichTextValues(rich);
  tampilkan('Link WA diperbarui untuk ' + jml + ' pendaftar.');
  return jml;
}

/** Menu di Google Sheets (muncul bila script ini terikat ke spreadsheet). */
function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('LP3H P3H')
      .addItem('Perbaiki data lama (1x)', 'perbaikiDataLama')
      .addItem('Segarkan link WhatsApp', 'segarkanLinkWa')
      .addToUi();
  } catch (e) { /* bukan konteks UI */ }
}

// =============================== HELPER ==================================

/** Ambil tab target secara eksplisit (BUKAN getActiveSheet). */
function ambilSheet(ss) {
  let sheet = ss.getSheetByName(CONFIG.NAMA_SHEET);
  if (sheet) return sheet;
  const lama = ss.getSheetByName(CONFIG.NAMA_SHEET_LAMA);
  if (lama) {
    lama.setName(CONFIG.NAMA_SHEET);
    return lama;
  }
  sheet = ss.insertSheet(CONFIG.NAMA_SHEET);
  tulisHeader(sheet, 1);
  return sheet;
}

/** Baris header = baris (1-10) yang Kolom A-nya "Timestamp". Bila tidak ada: baris 1. */
function cariBarisHeader(sheet) {
  const maks = Math.min(10, Math.max(sheet.getLastRow(), 1));
  const a = sheet.getRange(1, 1, maks, 1).getValues();
  for (let i = 0; i < a.length; i++) {
    if (String(a[i][0]).trim().toLowerCase() === 'timestamp') return i + 1;
  }
  return 1;
}

function tulisHeader(sheet, baris) {
  const h = HEADER.concat(CONFIG.SIMPAN_LINK_FOLDER_DI_KOLOM_M ? [HEADER_M] : []);
  const rg = sheet.getRange(baris, 1, 1, h.length);
  rg.setValues([h]);
  rg.setFontWeight('bold').setBackground('#1B3A6B').setFontColor('#FFFFFF');
  sheet.getRange(baris, KOL.CHAT).setBackground('#C9A84C').setFontColor('#1B3A6B');
  sheet.setFrozenRows(baris);
}

/**
 * Normalisasi nomor HP Indonesia.
 * "0813-8610-8624", "+62 813 8610 8624", "6281386108624", "81386108624", 81386108624 (angka)
 *  -> { lokal: "081386108624", intl: "6281386108624" }.  Tidak valid -> null.
 */
function normalisasiHp(raw) {
  let d = String(raw == null ? '' : raw).replace(/\D/g, '');
  if (d.indexOf('00') === 0) d = d.slice(2);   // 0062...
  if (d.indexOf('62') === 0) d = d.slice(2);   // 62... / +62...
  d = d.replace(/^0+/, '');                    // 08... / 0 tambahan setelah 62
  if (!/^8\d{7,11}$/.test(d)) return null;     // HP Indonesia: 8 + 7..11 digit
  return { lokal: '0' + d, intl: '62' + d };
}

/** "budi. sulis" -> "Budi. Sulis" (hanya untuk sapaan, data Kolom B tidak diubah). */
function rapikanNama(nama) {
  return String(nama || '').trim().replace(/\s+/g, ' ').toLowerCase()
    .replace(/(^|[\s.'-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
}

function buatNarasi(nama) {
  const sapa = rapikanNama(nama) || 'Calon P3H';
  return CONFIG.NARASI_BALASAN.replace(/\{NAMA\}/g, sapa);
}

function buatLinkWa(intl, nama) {
  return 'https://wa.me/' + intl + '?text=' + encodeURIComponent(buatNarasi(nama));
}

function richWa(teksLokal, url) {
  return SpreadsheetApp.newRichTextValue().setText(teksLokal).setLinkUrl(url).build();
}

function richChat(url) {
  const gaya = SpreadsheetApp.newTextStyle().setBold(true).setForegroundColor('#1a7f37').setUnderline(true).build();
  return SpreadsheetApp.newRichTextValue().setText(CONFIG.TEKS_TOMBOL_CHAT).setTextStyle(gaya).setLinkUrl(url).build();
}

function richTidakValid() {
  const gaya = SpreadsheetApp.newTextStyle().setBold(true).setForegroundColor('#c62828').build();
  return SpreadsheetApp.newRichTextValue().setText(CONFIG.TEKS_NOMOR_TIDAK_VALID).setTextStyle(gaya).build();
}

function polos(teks) {
  return SpreadsheetApp.newRichTextValue().setText(String(teks || '')).build();
}

function isEmail(x) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(x || '').trim());
}
function isUrl(x) {
  return /^https?:\/\//i.test(String(x || '').trim());
}

/**
 * Pola baris lama:
 *  NORMAL : H = Pendidikan (bukan link)
 *  GESER  : H = link file (KTP) dan E bukan email/link -> seluruh D..L bergeser 1 kolom ke kiri
 */
function deteksiPola(s) {
  if (!isUrl(s(KOL.PEND))) return 'NORMAL';
  if (isUrl(s(KOL.PEND)) && !isEmail(s(KOL.EMAIL)) && !isUrl(s(KOL.EMAIL)) && !isUrl(s(KOL.PROV))) return 'GESER';
  return 'TIDAK_DIKENAL';
}

/** Bersihkan teks input: rapikan spasi, batasi panjang, cegah rumus (=, +, -, @). */
function teksAman(v) {
  let t = String(v == null ? '' : v).replace(/\s+/g, ' ').trim().substring(0, 300);
  if (/^[=+\-@]/.test(t)) t = "'" + t;
  return t;
}

function simpanFile(folder, fileObj, prefix, catatan) {
  if (!fileObj) return TIDAK_DIUNGGAH;
  if (typeof fileObj === 'string') {
    return isUrl(fileObj) ? fileObj : TIDAK_DIUNGGAH;
  }
  if (!fileObj.data) return TIDAK_DIUNGGAH;
  try {
    const parts = String(fileObj.data).split(',');
    const base64 = parts.length > 1 ? parts[1] : parts[0];
    const mimeDariData = (parts[0].match(/^data:([^;]+);/) || [])[1];
    const mime = String(fileObj.type || mimeDariData || '').toLowerCase();
    if (CONFIG.TIPE_FILE_DIIZINKAN.indexOf(mime) === -1) throw new Error('tipe file ' + (mime || '?') + ' tidak diizinkan');
    const bytes = Utilities.base64Decode(base64);
    if (bytes.length > CONFIG.MAKS_UKURAN_FILE_MB * 1024 * 1024) throw new Error('ukuran melebihi ' + CONFIG.MAKS_UKURAN_FILE_MB + ' MB');
    const namaFile = prefix + '_' + String(fileObj.name || 'file').replace(/[^\w.\-]+/g, '_').substring(0, 60);
    const file = folder.createFile(Utilities.newBlob(bytes, mime, namaFile));
    if (CONFIG.BERKAS_BISA_DIBUKA_SIAPA_SAJA) {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    }
    return file.getUrl();
  } catch (err) {
    catatan.push(prefix + ': ' + err.message);
    return '(gagal diunggah: ' + err.message + ')';
  }
}

function kirimNotifikasi(nama, hp, email, data, folderUrl, catatan) {
  try {
    const url = buatLinkWa(hp.intl, nama);
    const body =
      'Ada pendaftar P3H baru.\n\n' +
      'Nama       : ' + nama + '\n' +
      'WhatsApp   : ' + hp.lokal + '\n' +
      'Email      : ' + (email || KOSONG) + '\n' +
      'Provinsi   : ' + (data.provinsi || KOSONG) + '\n' +
      'Kota/Kab   : ' + (data.kota || KOSONG) + '\n' +
      'Pendidikan : ' + (data.pendidikan || KOSONG) + '\n\n' +
      'Balas via WhatsApp (1 klik):\n' + url + '\n\n' +
      'Folder dokumen:\n' + (folderUrl || '-') + '\n' +
      (catatan.length ? '\nCatatan unggah: ' + catatan.join('; ') + '\n' : '') +
      '\n(Email otomatis sistem pendaftaran LP3H Darussunah)';
    MailApp.sendEmail(CONFIG.NOTIF_EMAIL, 'Pendaftaran P3H Baru: ' + nama, body);
  } catch (e) {
    console.warn('Gagal kirim email notifikasi: ' + e);
  }
}

function kolomHuruf(n) {
  let s = '';
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

function selesaiLaporan(lap) {
  const teks =
    'PERBAIKAN DATA LAMA SELESAI\n' +
    'Backup        : tab "' + lap.backup + '"\n' +
    'Baris header  : ' + lap.barisHeader + '\n' +
    'Baris dicek   : ' + lap.dicek + ' (kosong dilewati: ' + lap.kosong + ')\n' +
    'Sudah rapi    : ' + (lap.normal.join(', ') || '-') + '\n' +
    'Digeser kanan : ' + (lap.digeser.join(', ') || '-') + '\n' +
    'Email D->E    : ' + (lap.emailDipindah.join(', ') || '-') + '\n' +
    'Cek manual    : ' + (lap.cekManual.join('; ') || '-') + '\n' +
    'Nomor invalid : ' + (lap.nomorTidakValid.join('; ') || '-') + '\n' +
    'Kolom dikosongkan: ' + (lap.kolomDibersihkan || '-');
  tampilkan(teks);
  return lap;
}

function tampilkan(teks) {
  console.log(teks);
  try { SpreadsheetApp.getUi().alert(teks); } catch (e) { /* dijalankan dari editor/trigger */ }
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Uji cepat dari editor: Run -> tesDoPost, lalu lihat baris terakhir sheet & Execution log. */
function tesDoPost() {
  const hasil = doPost({
    postData: {
      contents: JSON.stringify({
        nama: 'TES SISTEM (hapus baris ini)',
        whatsapp: '0813-8610-8624',
        email: '',
        provinsi: 'Jawa Barat',
        kota: 'Kab. Bekasi',
        pendidikan: 'Sarjana (S1)',
      }),
    },
  });
  console.log(hasil.getContent());
}
