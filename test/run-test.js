// Laporan verifikasi Code.gs: jalankan `node test/run-test.js`
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { makeEnv } = require('./mock-gas');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'Code.gs'), 'utf8');
let lulus = 0, gagal = 0;
const cek = (nama, kondisi, info) => {
  if (kondisi) lulus++; else gagal++;
  console.log((kondisi ? '  ✔ ' : '  ✘ ') + nama + (info !== undefined ? '  → ' + info : ''));
};
function muat() {
  const env = makeEnv();
  const ctx = vm.createContext(Object.assign({ Buffer, JSON, Math, Date, String, Object, Array, RegExp, Error, encodeURIComponent, decodeURIComponent }, env.g));
  vm.runInContext(SRC + '\n;this.__ = { CONFIG, HEADER, KOL };', ctx);
  return { env, ctx };
}

// ---------- Data tiruan yang meniru pola sheet asli (nama & nomor palsu) ----------
const WA_LAMA = 'https://wa.me/6281386108624?text=Assalamu%E2%80%99alaikum%20...';
function isiSheetLama(env, barisKosongDiAtas = 0) {
  const sh = env.ss.insertSheet('Pendaftaran');
  const set = (r, c, v) => { sh.cell(r, c).v = v; };
  const off = barisKosongDiAtas;
  const head = ['Timestamp', 'Nama Lengkap', 'WhatsApp', 'CHAT WHATSAPP', 'tambahkan link auto klik chats WA pada kolom google spread sheets',
    'Provinsi', 'Kota/Kabupaten', 'Pendidikan', 'Foto KTP', 'Foto Buku Rekening', 'Foto Ijazah', 'Pasfoto', 'Folder Dokumen (semua file)'];
  head.forEach((h, i) => set(1 + off, i + 1, h));
  sh.merges.push('M1:N1');
  const f = (id) => 'https://drive.google.com/file/d/' + id + '/view?usp=drivesdk';
  const fo = (id) => 'https://drive.google.com/drive/folders/' + id;
  // 8 baris NORMAL (pola Agustus-September)
  const normal = [
    ['8/13/2026 7:52:46', 'andi. saputra', 81200000001, 'CHAT WHATSAPP', 'andi@contoh.com', 'Jawa Barat', 'KAB. BEKASI', 'Minimal SMA/Sederajat'],
    ['8/13/2026 8:34:15', 'budi', 81200000002, 'CHAT WHATSAPP', '-', 'Jawa Tengah', 'klaten', 'Sarjana (S1)'],
    ['8/13/2026 8:42:02', 'budi', 81200000002, 'CHAT WHATSAPP', '-', 'Jawa Tengah', 'klaten', 'Sarjana (S1)'],
    ['9/15/2026 16:19:27', 'test citra', 81200000003, 'CHAT WHATSAPP', 'citra@contoh.com', 'Jawa Barat', 'KAB. BEKASI', 'Minimal SMA/Sederajat'],
    ['9/24/2026 17:04:01', 'DEWI LESTARI', 81200000004, 'CHAT WHATSAPP', 'dewi@contoh.com', 'Jawa Timur', 'Pasuruan', 'Minimal SMA/Sederajat'],
    ['9/24/2026 19:18:06', 'Eka', 85800000005, 'CHAT WHATSAPP', 'eka@contoh.com', 'Jawa Barat', 'Bekasi', 'Minimal SMA/Sederajat'],
    ['9/25/2026 13:26:41', 'Fajar', 81200000006, 'CHAT WHATSAPP', 'eka@contoh.com', 'Jawa Barat', 'Bekasi', 'Minimal SMA/Sederajat'],
    ['9/25/2026 13:30:00', 'Fajar', 81200000006, 'CHAT WHATSAPP', 'eka@contoh.com', 'Jawa Barat', 'Bekasi', 'Minimal SMA/Sederajat'],
  ];
  let r = 2 + off;
  normal.forEach((row, i) => {
    row.forEach((v, c) => set(r, c + 1, v));
    [f('ktp' + i), f('rek' + i), f('ijz' + i), f('pas' + i)].forEach((v, c) => set(r, 9 + c, v));
    set(r, 13, fo('dir' + i)); sh.merges.push('M' + r + ':R' + r);
    set(r, 19, WA_LAMA);
    r++;
  });
  // 4 baris GESER (pola 28 Sep - Des): D bervariasi (kosong / CHAT WHATSAPP / email)
  const geser = [
    ['28/09/2026 18:19:36', 'gilang', 81200000007, '', 'Jawa Barat', 'KAB. BEKASI', 'Minimal SMA/Sederajat'],
    ['04/10/2026 6:12:39', 'Hana Wati ', 85100000008, 'CHAT WHATSAPP', 'Banten', 'Lebak', 'Minimal SMA/Sederajat'],
    ['30/10/2026 8:27:37', 'Indah Sari', 87700000009, 'indah@contoh.com', 'Jawa Timur', 'Malang', 'Minimal SMA/Sederajat'],
    ['07/12/2026 6:25:18', 'joko', 81200000010, 'joko@contoh.com', 'Jawa Barat', 'bekasi', 'Minimal SMA/Sederajat'],
  ];
  geser.forEach((row, i) => {
    row.forEach((v, c) => set(r, c + 1, v));
    [f('gktp' + i), f('grek' + i), f('gijz' + i), f('gpas' + i), fo('gdir' + i)].forEach((v, c) => set(r, 8 + c, v));
    if (i === 0) set(r, 19, WA_LAMA);
    r++;
  });
  return { sh, awal: 2 + off, jmlNormal: normal.length, jmlGeser: geser.length };
}
const snap = (sh) => sh.grid.map((row) => row.map((x) => x.v));
const nilai = (sh, r, c) => { const x = sh.peek(r, c); return x ? x.v : ''; };
const link = (sh, r, c) => { const x = sh.peek(r, c); return x ? x.url : null; };

// =====================================================================
console.log('\n[1] CEK TARGET SHEET');
{
  cek('Tidak ada getActiveSheet() di Code.gs', !/getActiveSheet\s*\(/.test(SRC));
  cek('Memanggil getSheetByName(CONFIG.NAMA_SHEET)', /getSheetByName\(CONFIG\.NAMA_SHEET\)/.test(SRC));
  const { env, ctx } = muat();
  cek('CONFIG.NAMA_SHEET = "Data Base Pendaftaran P3H Baru"', ctx.__.CONFIG.NAMA_SHEET === 'Data Base Pendaftaran P3H Baru');
  isiSheetLama(env);
  env.ss.insertSheet('Sheet1');
  const sh = ctx.ambilSheet(env.ss);
  cek('Tab lama "Pendaftaran" otomatis di-rename & dipakai (bukan bikin tab kosong baru)',
    sh.getName() === 'Data Base Pendaftaran P3H Baru' && env.ss._sheets.length === 2 && !env.ss.getSheetByName('Pendaftaran'));
  ctx.doPost({ postData: { contents: JSON.stringify({ nama: 'Uji Target', whatsapp: '081211112222' }) } });
  cek('Data baru tidak masuk ke "Sheet1"', env.ss.getSheetByName('Sheet1').getLastRow() === 0);
}

console.log('\n[2] CEK NORMALISASI NOMOR & LINK wa.me');
{
  const { ctx } = muat();
  const kasus = ['0813-8610-8624', '+6281386108624', '81386108624', '6281386108624', '0813 8610 8624', '+62 813.8610.8624', '+62 0813-8610-8624', 81386108624];
  kasus.forEach((k) => {
    const h = ctx.normalisasiHp(k);
    cek('normalisasiHp(' + JSON.stringify(k) + ')', h && h.lokal === '081386108624' && h.intl === '6281386108624', h && h.lokal + ' / ' + h.intl);
  });
  ['12345', '', null, '021-8888-777', 'abc', '08123'].forEach((k) =>
    cek('ditolak: ' + JSON.stringify(k), ctx.normalisasiHp(k) === null));
  const url = ctx.buatLinkWa('6281386108624', 'budi. sulis');
  cek('URL diawali https://wa.me/6281386108624?text=', url.startsWith('https://wa.me/6281386108624?text='));
  const teks = url.split('?text=')[1];
  cek('Teks ter-encode: tanpa spasi/koma/titik dua mentah', !/[ ,:]/.test(teks), teks.slice(0, 60) + '…');
  const dek = decodeURIComponent(teks);
  cek('Decode kembali = narasi utuh + sapaan "Kak Budi. Sulis,"', dek === ctx.buatNarasi('budi. sulis') && dek.includes('Kak Budi. Sulis,'));
  cek('Narasi memuat lembaga.halal.go.id & LMS BPJPH', dek.includes('lembaga.halal.go.id') && dek.includes('LMS BPJPH'));
  cek('URL valid menurut parser WHATWG', (() => { try { const u = new URL(url); return u.hostname === 'wa.me' && u.pathname === '/6281386108624'; } catch (e) { return false; } })());
  cek('Panjang URL aman (< 2000 karakter)', url.length < 2000, url.length + ' karakter');
  cek('Nama dengan karakter khusus aman (&, #, ?, apostrof)', (() => {
    const u = ctx.buatLinkWa('6281200000001', "Siti & Nur #1 O'Neil?");
    return !/[&#]/.test(u.split('?text=')[1]) && decodeURIComponent(u.split('?text=')[1]).includes("Siti & Nur #1 O'Neil?");
  })());
}

console.log('\n[3] CEK doPost → URUTAN 12 KOLOM A-L');
{
  const { env, ctx } = muat();
  const { sh } = isiSheetLama(env);
  const img = 'data:image/jpeg;base64,' + Buffer.from('gambar-palsu').toString('base64');
  const pdf = 'data:application/pdf;base64,' + Buffer.from('%PDF-palsu').toString('base64');
  const masukan = [
    { label: 'form lengkap (files bersarang, format form lama)', nomor: '0813-8610-8624',
      p: { nama: 'Ahmad Fauzi', whatsapp: '0813-8610-8624', email: 'ahmad@contoh.com', provinsi: 'Jawa Barat', kota: 'Kab. Bekasi', pendidikan: 'Sarjana (S1)',
        files: { ktp: { name: 'ktp.jpg', type: 'image/jpeg', data: img }, rekening: { name: 'rek.pdf', type: 'application/pdf', data: pdf }, ijazah: { name: 'i.jpg', type: 'image/jpeg', data: img }, pasfoto: { name: 'p.jpg', type: 'image/jpeg', data: img } } } },
    { label: 'email KOSONG + ijazah KOSONG (key top-level, format baru)', nomor: '+6281386108624',
      p: { nama: 'Siti Aminah', whatsapp: '+6281386108624', email: '', provinsi: 'Banten', kota: 'Lebak', pendidikan: 'Minimal SMA/Sederajat',
        ktp: { name: 'k.jpg', type: 'image/jpeg', data: img }, rekening: { name: 'r.jpg', type: 'image/jpeg', data: img }, pasfoto: { name: 'p.png', type: 'image/png', data: img.replace('jpeg', 'png') } } },
    { label: 'nomor tanpa 0 + tanpa berkas sama sekali', nomor: '81386108624',
      p: { nama: 'Rudi', whatsapp: '81386108624', email: 'rudi@contoh.com', provinsi: 'Jawa Timur', kota: 'Malang', pendidikan: 'Diploma (D3)' } },
  ];
  masukan.forEach((m) => {
    const before = sh.getLastRow();
    const res = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(m.p) } }).getContent());
    const r = res.baris;
    console.log('  — ' + m.label);
    cek('respon success & baris = baris terakhir + 1', res.result === 'success' && r === before + 1, 'baris ' + r);
    const row = [];
    for (let c = 1; c <= 12; c++) row.push(nilai(sh, r, c));
    cek('A Timestamp = Date', row[0] instanceof Date);
    cek('B Nama', row[1] === m.p.nama);
    cek('C WhatsApp = teks "081386108624" (0 tidak hilang)', row[2] === '081386108624' && typeof row[2] === 'string');
    cek('C link → wa.me/6281386108624', String(link(sh, r, 3)).startsWith('https://wa.me/6281386108624?text='));
    cek('D teks "KLIK CHAT PENDAFTAR" + link sama dengan C', row[3] === 'KLIK CHAT PENDAFTAR' && link(sh, r, 4) === link(sh, r, 3));
    cek('D link menyapa nama pendaftar', decodeURIComponent(link(sh, r, 4).split('?text=')[1]).includes('Kak ' + ctx.rapikanNama(m.p.nama) + ','));
    cek('E Email', row[4] === (m.p.email || '-'), row[4]);
    cek('F Provinsi / G Kota / H Pendidikan tidak bergeser', row[5] === m.p.provinsi && row[6] === m.p.kota && row[7] === m.p.pendidikan, row.slice(5, 8).join(' | '));
    const fileKey = (k) => m.p[k] || (m.p.files && m.p.files[k]);
    const ok = ['ktp', 'rekening', 'ijazah', 'pasfoto'].every((k, i) =>
      fileKey(k) ? /^https:\/\/drive\.google\.com\/file\/d\//.test(row[8 + i]) : row[8 + i] === '(tidak diunggah)');
    cek('I-L berkas pada kolom yang benar (kosong = "(tidak diunggah)")', ok, row.slice(8).map((x) => String(x).slice(0, 30)).join(' | '));
  });
  cek('File berkas TIDAK dibagikan publik (default privat)', env.files.length > 0 && env.files.every((f) => !f.shared), env.files.length + ' file');

  console.log('  — validasi & keamanan');
  const rej = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ nama: 'X', whatsapp: '12345' }) } }).getContent());
  cek('Nomor tidak valid ditolak dengan pesan jelas', rej.result === 'error' && /WhatsApp tidak valid/.test(rej.message));
  const rej2 = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ whatsapp: '0812' }) } }).getContent());
  cek('Nama kosong ditolak', rej2.result === 'error');
  const nBefore = sh.getLastRow();
  const bot = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ 'bot-field': 'spam', nama: 'bot', whatsapp: '081200000000' }) } }).getContent());
  cek('Bot (honeypot) diabaikan, tidak menulis baris', bot.result === 'success' && sh.getLastRow() === nBefore);
  const inj = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ nama: '=IMPORTXML("http://x")', whatsapp: '081200000099', kota: '+1' }) } }).getContent());
  cek('Injeksi rumus (=...) tersimpan sebagai teks biasa', typeof nilai(sh, inj.baris, 2) === 'string' && nilai(sh, inj.baris, 2) === '=IMPORTXML("http://x")');
  const bad = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ nama: 'Uji Exe', whatsapp: '081200000098', ktp: { name: 'a.exe', type: 'application/x-msdownload', data: 'data:application/x-msdownload;base64,AAAA' } }) } }).getContent());
  cek('File tipe terlarang (.exe) ditolak, baris tetap tersimpan + catatan', bad.result === 'success' && /gagal diunggah/.test(nilai(sh, bad.baris, 9)) && bad.catatan.length === 1);
  cek('Data lama (baris 2-13) tidak tersentuh doPost', env.writes.length > 0 && env.writes.every((w) => w.r > 13));
}

console.log('\n[4] CEK KEAMANAN perbaikiDataLama()');
[0, 2].forEach((kosongAtas) => {
  console.log('  — skenario header di baris ' + (1 + kosongAtas));
  const { env, ctx } = muat();
  const { sh, awal, jmlNormal, jmlGeser } = isiSheetLama(env, kosongAtas);
  // tambah 1 baris anomali (D email, E berisi teks lain) & 1 nomor rusak
  const rA = awal + jmlNormal + jmlGeser;
  ['01/12/2026', 'Anomali', 81200000011, 'x@contoh.com', 'TEKS LAIN', 'Jawa Barat', 'Bogor', 'Sarjana (S1)', 'https://drive.google.com/file/d/a/view', '', '', ''].forEach((v, c) => { sh.cell(rA, c + 1).v = v; });
  ['02/12/2026', 'Nomor Rusak', '12345', 'CHAT WHATSAPP', 'r@contoh.com', 'DKI Jakarta', 'Jaksel', 'Sarjana (S1)', '', '', '', ''].forEach((v, c) => { sh.cell(rA + 1, c + 1).v = v; });
  const sebelum = snap(sh);
  env.writes.length = 0;

  const lap = ctx.perbaikiDataLama();
  const backup = env.ss._sheets.find((s) => s.name.startsWith('BACKUP '));
  cek('Tab BACKUP dibuat & isinya identik dengan data sebelum diubah', backup && JSON.stringify(snap(backup)) === JSON.stringify(sebelum), backup && backup.name);
  const hr = 1 + kosongAtas;
  cek('Header terdeteksi di baris ' + hr, lap.barisHeader === hr);
  const head = []; for (let c = 1; c <= 13; c++) head.push(nilai(sh, hr, c));
  cek('Header A-L standar (D = KLIK CHAT PENDAFTAR, E = Email)', JSON.stringify(head.slice(0, 12)) === JSON.stringify(ctx.__.HEADER), head.slice(2, 6).join(' | '));
  cek('Header M = Folder Dokumen, kolom N-S dikosongkan', head[12] === 'Folder Dokumen' && nilai(sh, hr, 14) === '' && lap.kolomDibersihkan === 'N-S');

  // Baris NORMAL: F-L persis sama dengan sebelum
  let fl = true;
  for (let i = 0; i < jmlNormal; i++) { const r = awal + i; for (let c = 6; c <= 12; c++) if (nilai(sh, r, c) !== sebelum[r - 1][c - 1]) fl = false; }
  cek('Baris normal: Provinsi s.d. Pasfoto (F-L) TIDAK berubah satu sel pun', fl);
  const tulisNormal = env.writes.filter((w) => w.op !== 'clearContent' && w.r >= awal && w.r < awal + jmlNormal && w.nr === 1 && (w.c + w.nc - 1) >= 6 && w.c <= 12);
  cek('Tidak ada operasi tulis ke F-L pada baris normal', tulisNormal.length === 0, tulisNormal.length + ' operasi');
  cek('Baris normal terdeteksi rapi (8 lama + 1 baris nomor rusak)', lap.normal.length === jmlNormal + 1 && lap.normal[jmlNormal] === rA + 1, lap.normal.join(','));

  // Baris GESER: kembali ke kolom benar
  const geserRows = []; for (let i = 0; i < jmlGeser; i++) geserRows.push(awal + jmlNormal + i);
  cek('Baris bergeser terdeteksi: ' + geserRows.join(', '), JSON.stringify(lap.digeser) === JSON.stringify(geserRows));
  geserRows.forEach((r) => {
    const o = sebelum[r - 1];
    const emailHarap = /@/.test(String(o[3])) ? o[3] : '-';
    const okRow = nilai(sh, r, 5) === emailHarap && nilai(sh, r, 6) === o[4] && nilai(sh, r, 7) === o[5] && nilai(sh, r, 8) === o[6] &&
      nilai(sh, r, 9) === o[7] && nilai(sh, r, 10) === o[8] && nilai(sh, r, 11) === o[9] && nilai(sh, r, 12) === o[10] && nilai(sh, r, 13) === o[11];
    cek('Baris ' + r + ': E=' + nilai(sh, r, 5) + ' F=' + nilai(sh, r, 6) + ' G=' + nilai(sh, r, 7) + ' L=pasfoto, M=folder', okRow);
  });
  cek('Nama (B) & Timestamp (A) semua baris tidak berubah', (() => { for (let r = awal; r <= rA + 1; r++) { if (nilai(sh, r, 1) !== sebelum[r - 1][0] || nilai(sh, r, 2) !== sebelum[r - 1][1]) return false; } return true; })());

  // Anomali & nomor rusak
  cek('Baris anomali dilaporkan "cek manual" & tidak diubah', lap.cekManual.length === 1 && lap.cekManual[0].startsWith(String(rA)) && nilai(sh, rA, 5) === 'TEKS LAIN' && nilai(sh, rA, 4) !== 'x@contoh.com' /* D diganti tombol */);
  cek('Nomor rusak ditandai "NOMOR TIDAK VALID" tanpa link', nilai(sh, rA + 1, 4) === 'NOMOR TIDAK VALID' && !link(sh, rA + 1, 4) && lap.nomorTidakValid.length === 1);

  // Link C & D untuk semua baris valid
  let semua = true;
  for (let r = awal; r <= rA; r++) {
    const h = ctx.normalisasiHp(sebelum[r - 1][2]);
    if (!/^08\d+$/.test(String(nilai(sh, r, 3))) || link(sh, r, 3) !== link(sh, r, 4) || nilai(sh, r, 4) !== 'KLIK CHAT PENDAFTAR' || !link(sh, r, 3).startsWith('https://wa.me/' + h.intl + '?text=')) semua = false;
  }
  cek('Semua baris valid: C = "08…" + link, D = KLIK CHAT PENDAFTAR + link ke nomor pendaftar sendiri', semua);
  cek('Link lama ke nomor admin (Kolom S) sudah dikosongkan', nilai(sh, awal, 19) === '');

  // Idempoten: dijalankan 2x tidak merusak
  const s1 = JSON.stringify(snap(sh).slice(0, rA + 1).map((r) => r.slice(0, 13)));
  const lap2 = ctx.perbaikiDataLama();
  const s2 = JSON.stringify(snap(sh).slice(0, rA + 1).map((r) => r.slice(0, 13)));
  cek('Dijalankan 2x: hasil sama, tidak ada baris yang digeser lagi', s1 === s2 && lap2.digeser.length === 0);

  // doPost setelah perbaikan menempel di baris berikutnya
  const res = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ nama: 'Pendaftar Baru', whatsapp: '0857 1234 5678', email: 'baru@contoh.com', provinsi: 'Jawa Tengah', kota: 'Solo', pendidikan: 'Sarjana (S1)' }) } }).getContent());
  cek('Pendaftar baru setelah perbaikan masuk di baris ' + (rA + 2) + ' dengan kolom benar', res.baris === rA + 2 && nilai(sh, res.baris, 6) === 'Jawa Tengah' && nilai(sh, res.baris, 3) === '085712345678');
});

console.log('\n[5] segarkanLinkWa()');
{
  const { env, ctx } = muat();
  const { sh, awal } = isiSheetLama(env);
  ctx.perbaikiDataLama();
  sh.cell(awal, 2).v = 'Nama Diedit Admin';
  const n = ctx.segarkanLinkWa();
  cek('Link diperbarui sesuai nama baru', n > 0 && decodeURIComponent(link(sh, awal, 4)).includes('Kak Nama Diedit Admin,'));
}

console.log('\nHASIL: ' + lulus + ' lulus, ' + gagal + ' gagal');
process.exit(gagal ? 1 : 0);
