// Tiruan minimal Google Apps Script untuk menguji Code.gs di Node.js.
// Meniru perilaku penting Sheets: angka "0812..." jadi Number bila format bukan teks '@',
// awalan "'" = teks, sel gabungan (hanya kiri-atas yang berisi), rich text + link.
'use strict';

function makeEnv() {
  const log = [];
  const writes = []; // catatan setiap penulisan {sheet, r, c, nr, nc, op}

  class Cell { constructor() { this.v = ''; this.url = null; this.fmt = null; this.style = null; } }

  class Sheet {
    constructor(name) { this.name = name; this.grid = []; this.merges = []; this.frozen = 0; }
    cell(r, c) {
      while (this.grid.length < r) this.grid.push([]);
      const row = this.grid[r - 1];
      while (row.length < c) row.push(new Cell());
      return row[c - 1];
    }
    peek(r, c) { const row = this.grid[r - 1]; return row && row[c - 1] ? row[c - 1] : null; }
    getName() { return this.name; }
    setName(n) { this.name = n; return this; }
    getLastRow() {
      for (let r = this.grid.length; r >= 1; r--) if (this.grid[r - 1].some((x) => x.v !== '' && x.v != null)) return r;
      return 0;
    }
    getLastColumn() {
      let m = 0;
      this.grid.forEach((row) => row.forEach((x, i) => { if (x.v !== '' && x.v != null) m = Math.max(m, i + 1); }));
      return m;
    }
    getRange(r, c, nr = 1, nc = 1) { return new Range(this, r, c, nr, nc); }
    setFrozenRows(n) { this.frozen = n; }
    copyTo(ss) {
      const cp = new Sheet('Copy of ' + this.name);
      cp.grid = this.grid.map((row) => row.map((x) => Object.assign(new Cell(), x)));
      ss._sheets.push(cp);
      return cp;
    }
  }

  function coerce(v, fmt) {
    if (v instanceof Date || typeof v === 'number' || typeof v === 'boolean') return v;
    let s = String(v);
    if (s.startsWith('=')) return { formula: s };     // akan jadi rumus di Sheets asli
    if (s.startsWith("'")) return s.slice(1);          // apostrof = paksa teks
    if (fmt === '@') return s;
    if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);  // Sheets mengubah "0812.." jadi angka 812..
    return s;
  }

  class Range {
    constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
    each(fn) { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) fn(this.sh.cell(this.r + i, this.c + j), i, j); }
    rec(op) { writes.push({ sheet: this.sh.name, r: this.r, c: this.c, nr: this.nr, nc: this.nc, op }); }
    getValues() {
      const out = [];
      for (let i = 0; i < this.nr; i++) {
        const row = [];
        for (let j = 0; j < this.nc; j++) { const x = this.sh.peek(this.r + i, this.c + j); row.push(x ? x.v : ''); }
        out.push(row);
      }
      return out;
    }
    setValues(a) {
      if (a.length !== this.nr || a.some((row) => row.length !== this.nc)) throw new Error('setValues: ukuran tidak cocok ' + a.length + 'x' + (a[0] || []).length + ' vs ' + this.nr + 'x' + this.nc);
      this.rec('setValues');
      this.each((x, i, j) => { x.v = coerce(a[i][j], x.fmt); x.url = null; });
      return this;
    }
    setValue(v) { this.rec('setValue'); this.each((x) => { x.v = coerce(v, x.fmt); x.url = null; }); return this; }
    setNumberFormat(f) { this.each((x) => { x.fmt = f; }); return this; }
    setRichTextValues(a) {
      if (a.length !== this.nr || a.some((row) => row.length !== this.nc)) throw new Error('setRichTextValues: ukuran tidak cocok');
      this.rec('setRichTextValues');
      this.each((x, i, j) => { const rt = a[i][j]; x.v = rt.text; x.url = rt.url || null; x.style = rt.style || null; });
      return this;
    }
    getRichTextValues() {
      const out = [];
      for (let i = 0; i < this.nr; i++) {
        const row = [];
        for (let j = 0; j < this.nc; j++) { const x = this.sh.peek(this.r + i, this.c + j); row.push({ text: x ? String(x.v) : '', url: x ? x.url : null }); }
        out.push(row);
      }
      return out;
    }
    breakApart() { this.sh.merges = []; return this; }
    clearContent() { this.rec('clearContent'); this.each((x) => { x.v = ''; x.url = null; }); return this; }
    setFontWeight() { return this; }
    setBackground() { return this; }
    setFontColor() { return this; }
  }

  class SS {
    constructor() { this._sheets = []; }
    getSheetByName(n) { return this._sheets.find((s) => s.name === n) || null; }
    insertSheet(n) { const s = new Sheet(n); this._sheets.push(s); return s; }
  }
  const ss = new SS();

  function rtBuilder() {
    const o = { text: '', url: null, style: null };
    const b = {
      setText(t) { o.text = t; return b; },
      setLinkUrl(u) { o.url = u; return b; },
      setTextStyle(s) { o.style = s; return b; },
      build() { return Object.assign({}, o); },
    };
    return b;
  }
  function styleBuilder() {
    const o = {};
    const b = { setBold(x) { o.bold = x; return b; }, setForegroundColor(x) { o.color = x; return b; }, setUnderline(x) { o.u = x; return b; }, build() { return o; } };
    return b;
  }

  const files = [];
  function folder(name) {
    const id = 'F' + Math.random().toString(36).slice(2, 10);
    return {
      name, id,
      getUrl: () => 'https://drive.google.com/drive/folders/' + id,
      createFolder: (n) => folder(n),
      createFile: (blob) => {
        const fid = 'f' + Math.random().toString(36).slice(2, 10);
        const f = { blob, shared: false, getUrl: () => 'https://drive.google.com/file/d/' + fid + '/view?usp=drivesdk', setSharing() { f.shared = true; } };
        files.push(f);
        return f;
      },
    };
  }

  const g = {
    console: { log: (s) => log.push(String(s)), warn: (s) => log.push('WARN ' + s), error: (s) => log.push('ERR ' + s) },
    SpreadsheetApp: {
      openById: () => ss,
      newRichTextValue: rtBuilder,
      newTextStyle: styleBuilder,
      flush() {},
      getUi() { throw new Error('no UI context'); },
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      formatDate: (d, tz, f) => d.toISOString().replace(/\D/g, '').slice(0, 14),
      base64Decode: (b) => Array.from(Buffer.from(b, 'base64')),
      newBlob: (bytes, mime, name) => ({ bytes, mime, name }),
    },
    DriveApp: { getFolderById: (id) => folder('ROOT ' + id), Access: { ANYONE_WITH_LINK: 'A' }, Permission: { VIEW: 'V' } },
    MailApp: { sendEmail: (to, subj, body) => log.push('MAIL ' + to + ' | ' + subj + ' | ' + body.length + ' chars') },
    ContentService: { createTextOutput: (t) => ({ t, setMimeType() { return this; }, getContent() { return t; } }), MimeType: { JSON: 'json' } },
  };
  return { g, ss, Sheet, log, writes, files };
}

module.exports = { makeEnv };
