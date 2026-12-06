/**
 * ============================================================
 *  BACKEND PENDAFTARAN P3H - LP3H Darussunah
 *  Google Apps Script (Web App) sebagai pengganti Netlify Forms
 * ============================================================
 *
 *  Alur:
 *   1. Form di index.html mengirim JSON (data teks + file base64) ke URL Web App ini.
 *   2. Script ini menyimpan file ke folder Google Drive (1 subfolder per pendaftar).
 *   3. Script ini menambahkan 1 baris ke Google Sheet berisi data + link file.
 *   4. (Opsional) Kirim email notifikasi ke admin setiap ada pendaftar baru.
 *
 *  WAJIB DIISI sebelum deploy — lihat SETUP-BACKEND.md untuk cara mendapatkan nilainya:
 */

const SHEET_ID = '1w80s2D0d9HpAhiiTX4MrEVYMW-0Z2eYVi7dYn00FMlI';
const DRIVE_FOLDER_ID = '1k09qFgAAeJEb7QC2oiJmyJjdIQTIDgR1';
const SHEET_NAME = 'Pendaftaran';
const NOTIF_EMAIL = 'ypidarussunah@gmail.com'; // kosongkan '' kalau tidak mau notifikasi email
const TIMEZONE = 'GMT+7';

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ result: 'error', message: 'Tidak ada data diterima.' });
    }

    const data = JSON.parse(e.postData.contents);

    // Validasi minimal di sisi server (jangan hanya percaya validasi browser)
    if (!data.nama || !data.whatsapp) {
      return jsonResponse({ result: 'error', message: 'Nama dan WhatsApp wajib diisi.' });
    }

    const timestamp = new Date();
    const rootFolder = DriveApp.getFolderById(DRIVE_FOLDER_ID);
    const safeName = String(data.nama).replace(/[^a-zA-Z0-9]+/g, '_').substring(0, 40);
    const folderLabel = Utilities.formatDate(timestamp, TIMEZONE, 'yyyyMMdd_HHmmss') + '_' + safeName;
    const subFolder = rootFolder.createFolder(folderLabel);

    const linkKtp = saveFile(subFolder, data.files && data.files.ktp, '01_KTP');
    const linkRekening = saveFile(subFolder, data.files && data.files.rekening, '02_BukuRekening');
    const linkIjazah = saveFile(subFolder, data.files && data.files.ijazah, '03_Ijazah');
    const linkPasfoto = saveFile(subFolder, data.files && data.files.pasfoto, '04_Pasfoto');

    const sheet = getOrCreateSheet();
    sheet.appendRow([
      timestamp,
      data.nama,
      data.whatsapp,
      data.email || '-',
      data.provinsi || '-',
      data.kota || '-',
      data.pendidikan || '-',
      linkKtp,
      linkRekening,
      linkIjazah,
      linkPasfoto,
      subFolder.getUrl()
    ]);

    if (NOTIF_EMAIL) {
      sendNotification(data, subFolder.getUrl());
    }

    return jsonResponse({ result: 'success' });

  } catch (err) {
    // Kalau error, tetap kembalikan pesan JSON supaya bisa ditampilkan ke pengguna
    return jsonResponse({ result: 'error', message: err.toString() });
  }
}

// Simpan satu file base64 ke folder, set sharing "anyone with link can view", return URL-nya.
function saveFile(folder, fileObj, labelPrefix) {
  if (!fileObj || !fileObj.data) return '(tidak diunggah)';

  const parts = String(fileObj.data).split(',');
  const base64 = parts.length > 1 ? parts[1] : parts[0];
  const bytes = Utilities.base64Decode(base64);
  const fileName = labelPrefix + '_' + (fileObj.name || 'file');
  const blob = Utilities.newBlob(bytes, fileObj.type || 'application/octet-stream', fileName);

  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return file.getUrl();
}

function getOrCreateSheet() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow([
      'Timestamp', 'Nama Lengkap', 'WhatsApp', 'Email',
      'Provinsi', 'Kota/Kabupaten', 'Pendidikan',
      'Foto KTP', 'Foto Buku Rekening', 'Foto Ijazah', 'Pasfoto',
      'Folder Dokumen (semua file)'
    ]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function sendNotification(data, folderUrl) {
  try {
    const subject = 'Pendaftaran P3H Baru: ' + data.nama;
    const body =
      'Ada pendaftar P3H baru masuk.\n\n' +
      'Nama       : ' + data.nama + '\n' +
      'WhatsApp   : ' + data.whatsapp + '\n' +
      'Email      : ' + (data.email || '-') + '\n' +
      'Provinsi   : ' + (data.provinsi || '-') + '\n' +
      'Kota/Kab   : ' + (data.kota || '-') + '\n' +
      'Pendidikan : ' + (data.pendidikan || '-') + '\n\n' +
      'Lihat dokumen lengkap di sini:\n' + folderUrl + '\n\n' +
      '(Email otomatis dari sistem pendaftaran LP3H Darussunah)';
    MailApp.sendEmail(NOTIF_EMAIL, subject, body);
  } catch (mailErr) {
    // Jangan sampai kegagalan kirim email membuat seluruh pendaftaran gagal
    Logger.log('Gagal kirim notifikasi email: ' + mailErr);
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// Fungsi bantu untuk tes cepat dari editor Apps Script (Run > testDoPost)
function testDoPost() {
  const fakeEvent = {
    postData: {
      contents: JSON.stringify({
        nama: 'Tes Pendaftar',
        whatsapp: '081234567890',
        email: 'tes@example.com',
        provinsi: 'Jawa Barat',
        kota: 'Bekasi',
        pendidikan: 'Sarjana (S1)',
        files: {}
      })
    }
  };
  const result = doPost(fakeEvent);
  Logger.log(result.getContent());
}
