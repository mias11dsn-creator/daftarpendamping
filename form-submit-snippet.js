  // ===== Submit form pendaftaran P3H ke backend Google Apps Script (v2.0.0) =====
  // Payload: nama, whatsapp, email, provinsi, kota, pendidikan, ktp, rekening, ijazah, pasfoto
  // (sama persis dengan doPost di Code.gs v2.0.0).
  // URL Web App: TIDAK berubah bila Bapak memakai "Manage deployments → Edit → New version".
  const GAS_WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbylEenk_FPJLH-pCG8F4VO-ZW2Y8ikmSpd3DhoqOsac9M3o4KWIiOFceZSoDWUd8aU/exec';

  (function(){
    const form = document.getElementById('form-p3h');
    if(!form) return;
    const btn = document.getElementById('btn-submit-p3h');
    const msg = document.getElementById('form-msg-p3h');
    const MAX_DIMENSION = 1600;   // px, gambar dikompres dulu sebelum dikirim
    const BATAS_WAKTU_MS = 120000; // 2 menit (upload 4 berkas di sinyal lemah)

    function showMsg(type, text){
      msg.textContent = text;
      msg.className = 'form-msg show ' + type;
    }

    // Sama dengan normalisasiHp() di Code.gs: 0812.., 62812.., +62 812.., 812.. -> 0812..
    function normalisasiHp(raw){
      let d = String(raw || '').replace(/\D/g, '');
      if(d.indexOf('00') === 0) d = d.slice(2);
      if(d.indexOf('62') === 0) d = d.slice(2);
      d = d.replace(/^0+/, '');
      return /^8\d{7,11}$/.test(d) ? '0' + d : null;
    }

    // Rapikan nomor saat kolom WA ditinggalkan, supaya pendaftar melihat format yang benar.
    const inputWa = form.querySelector('[name="whatsapp"]');
    if(inputWa){
      inputWa.addEventListener('blur', ()=>{
        const n = normalisasiHp(inputWa.value);
        if(n) { inputWa.value = n; inputWa.setCustomValidity(''); }
      });
      inputWa.addEventListener('input', ()=> inputWa.setCustomValidity(''));
    }

    // Kompres & convert gambar ke base64 JPEG. PDF dikirim apa adanya (base64 langsung).
    function fileToPayload(file){
      return new Promise((resolve, reject)=>{
        if(!file){ resolve(null); return; }
        if(file.type === 'application/pdf'){
          const reader = new FileReader();
          reader.onload = ()=> resolve({name:file.name, type:file.type, data:reader.result});
          reader.onerror = reject;
          reader.readAsDataURL(file);
          return;
        }
        const img = new Image();
        const reader = new FileReader();
        reader.onload = (e)=>{
          img.onload = ()=>{
            let w = img.width, h = img.height;
            if(w > MAX_DIMENSION || h > MAX_DIMENSION){
              const ratio = Math.min(MAX_DIMENSION/w, MAX_DIMENSION/h);
              w = Math.round(w*ratio); h = Math.round(h*ratio);
            }
            const canvas = document.createElement('canvas');
            canvas.width = w; canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); // PNG transparan -> latar putih
            ctx.drawImage(img, 0, 0, w, h);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
            resolve({name: file.name.replace(/\.[^.]+$/, '') + '.jpg', type:'image/jpeg', data: dataUrl});
          };
          img.onerror = ()=> reject(new Error('Gambar "' + file.name + '" tidak bisa dibaca. Coba foto ulang.'));
          img.src = e.target.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    }

    const ambilFile = (id)=>{ const el = document.getElementById(id); return el && el.files ? el.files[0] : null; };

    form.addEventListener('submit', function(e){
      e.preventDefault();
      msg.className = 'form-msg';

      // Honeypot: kalau field jebakan bot terisi, diam-diam batalkan submit
      const hp = document.getElementById('bot-field');
      if(hp && hp.value){ return; }

      // Validasi nomor WA sebelum upload berkas (hemat kuota pendaftar)
      const waBersih = normalisasiHp(inputWa ? inputWa.value : '');
      if(inputWa && !waBersih){
        inputWa.setCustomValidity('Nomor WhatsApp tidak valid. Contoh: 081234567890');
      }
      if(!form.reportValidity()) return;
      inputWa.value = waBersih;

      const originalLabel = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Mengirim data... (jangan tutup halaman)';

      const fd = new FormData(form);
      const ctrl = new AbortController();
      const timer = setTimeout(()=> ctrl.abort(), BATAS_WAKTU_MS);

      Promise.all([
        fileToPayload(ambilFile('f_ktp')),
        fileToPayload(ambilFile('f_rekening')),
        fileToPayload(ambilFile('f_ijazah')),
        fileToPayload(ambilFile('f_pasfoto'))
      ]).then(([ktp, rekening, ijazah, pasfoto])=>{
        const payload = {
          nama:       String(fd.get('nama_lengkap') || '').trim(),
          whatsapp:   waBersih,
          email:      String(fd.get('email') || '').trim(),
          provinsi:   String(fd.get('provinsi') || '').trim(),
          kota:       String(fd.get('kota_kabupaten') || '').trim(),
          pendidikan: String(fd.get('pendidikan') || '').trim(),
          ktp, rekening, ijazah, pasfoto
        };
        return fetch(GAS_WEB_APP_URL, {
          method: 'POST',
          body: JSON.stringify(payload), // tanpa header Content-Type -> text/plain, tanpa preflight CORS
          signal: ctrl.signal
        });
      })
      .then(res=>{
        if(!res.ok) throw new Error('Server membalas HTTP ' + res.status);
        return res.json();
      })
      .then(json=>{
        if(json.result === 'success'){
          showMsg('ok', '✅ Pendaftaran berhasil dikirim! Admin LP3H Darussunah akan menghubungi Anda via WhatsApp ' + waBersih + '.');
          form.reset();
          document.querySelectorAll('.file-drop').forEach(d=>{
            d.classList.remove('filled','error');
            const f = d.querySelector('.fname'); if(f) f.textContent = f.dataset.default;
          });
          document.querySelectorAll('.file-note').forEach(n=>{ n.textContent=''; n.classList.remove('error'); });
        } else {
          throw new Error(json.message || 'Terjadi kesalahan.');
        }
      })
      .catch((err)=>{
        console.error(err);
        const alasan = err && err.name === 'AbortError'
          ? 'Koneksi terlalu lambat (lebih dari 2 menit).'
          : (err && err.message ? err.message : 'Koneksi bermasalah.');
        showMsg('err', '❌ Gagal mengirim data: ' + alasan + ' Silakan coba lagi, atau hubungi kami langsung via WhatsApp.');
      })
      .finally(()=>{
        clearTimeout(timer);
        btn.disabled = false;
        btn.textContent = originalLabel;
      });
    });
  })();
