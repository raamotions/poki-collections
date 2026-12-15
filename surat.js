/* Pengajuan cuti/sakit dan Kotak Surat Owner */
(() => {
  const $ = id => document.getElementById(id);
  const db = () => firebase.firestore();
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const BOS = ['Owner', 'Developer'];
  const rp = n => (n < 0 ? '-Rp' : 'Rp') + Math.abs(Math.round(n || 0)).toLocaleString('id-ID');
  // nomor WhatsApp -> format internasional tanpa tanda (62812...)
  const noWa = t => { const n = String(t ?? '').replace(/\D/g, ''); return n.startsWith('0') ? '62' + n.slice(1) : n.startsWith('8') ? '62' + n : n; };
  const waValid = n => /^62\d{8,13}$/.test(n);
  let saya = null, bukti = '';
  const kartu = (s, kelola) => `<div class="kary"><b>${esc(s.jenis)}: ${esc(s.nama)}</b> <span class="tag">${esc(s.status)}</span><small>${s.jenis === 'Kasbon' ? `${rp(s.nominal)} · ${esc(new Date(s.dibuat).toLocaleDateString('id-ID', { dateStyle: 'medium' }))}` : `${esc(s.dari)} s.d. ${esc(s.sampai)}`}</small>${s.jenis === 'Kasbon' ? (s.ket ? `<p>Alasan: ${esc(s.ket)}</p>` : '') : `<p>${esc(s.ket)}</p>`}
    ${s.bukti?.startsWith('data:image/') ? `<details><summary>Lihat bukti</summary><img class="bukti" src="${esc(s.bukti)}" alt="Bukti"></details>` : ''}
    ${kelola && s.status === 'Menunggu' ? `<div class="actions"><button class="btn btn-primary" data-id="${esc(s.id)}" data-putus="Disetujui">Setujui</button><button class="btn btn-danger" data-id="${esc(s.id)}" data-putus="Ditolak">Tolak</button></div>` : ''}
    ${kelola ? `<div class="actions"><button class="btn btn-danger btn-small" data-id="${esc(s.id)}" data-hapus-surat>Hapus</button></div>` : ''}</div>`;
  const urut = q => q.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => b.dibuat.localeCompare(a.dibuat));

  window.pokiAjukan = async (wadah, orang, gaji) => {
    const [o, q, gj] = await Promise.all([db().collection('owners').get(), db().collection('surat').where('uid', '==', orang.uid).get(), db().doc(`gaji/${orang.uid}`).get().catch(() => null)]);
    bukti = '';
    const owners = o.docs.map(d => ({ id: d.id, ...d.data() })).filter(x => x.role !== 'Developer' && x.nama !== 'DEVELOPER'), adaWa = owners.some(x => x.wa);
    const bln = new Date().toLocaleDateString('en-CA').slice(0, 7), maks = gj?.data?.()?.maxKasbon || 0; // batas total kasbon per bulan (0 = tanpa batas)
    const terpakai = q.docs.map(d => d.data()).filter(x => x.jenis === 'Kasbon' && x.status !== 'Ditolak' && (x.bulan || String(x.dibuat).slice(0, 7)) === bln).reduce((n, x) => n + (x.nominal || 0), 0);
    const sisaBatas = maks ? Math.max(0, maks - terpakai) : Infinity;
    const sisa = gaji ? gaji.terima : null; // Gaji Didapat saat ini (sudah dikurangi kasbon sebelumnya)
    wadah.innerHTML = `<section class="card"><h2>Kasbon</h2>
      <form class="kasbon">
        ${sisa == null ? '' : `<p class="hint">Gaji didapat bulan ini: <b>${rp(sisa)}</b>. Kasbon langsung dipotong dari Gaji Didapat.</p>`}
        ${maks ? `<p class="hint">Batas kasbon bulan ini <b>${rp(maks)}</b>, sisa yang bisa diajukan <b>${rp(sisaBatas)}</b>.</p>` : ''}
        <label>Berapa rupiah kasbonnya? <input name="nominal" inputmode="numeric" autocomplete="off" placeholder="Rp 0" required></label>
        <p class="hint kasbon-info" aria-live="polite"></p>
        <label>Alasan kasbon (opsional) <textarea name="ket" maxlength="300" placeholder="mis. keperluan keluarga"></textarea></label>
        <label>Kirim ke Owner <select name="ke">${owners.length ? owners.map(x => `<option value="${esc(x.id)}" ${x.id === (owners.find(y => y.wa) || owners[0]).id ? 'selected' : ''}>${esc(x.nama)}${x.wa ? '' : ' (belum isi nomor WA, masuk Kotak Surat saja)'}</option>`).join('') : '<option value="semua">Semua Owner (Kotak Surat)</option>'}</select></label>
        <p class="hint">Pengajuan masuk ke Kotak Surat Owner. Bila Owner itu sudah mengisi nomor WhatsApp, WhatsApp terbuka dengan pesan yang siap dikirim.</p>
        <div class="actions"><button class="btn btn-primary btn-block">Kirim Kasbon</button></div></form>
      <div id="kasbonWa"></div></section>
      <form class="card cuti"><h2>Ajukan cuti atau sakit</h2><div class="grid">
      <label>Jenis <select name="jenis"><option>Cuti</option><option>Sakit</option><option>Izin</option></select></label>
      <label>Kepada <select name="ke"><option value="semua">Semua Owner</option>${owners.map(x => `<option value="${esc(x.id)}">${esc(x.nama)}</option>`).join('')}</select></label>
      <label>Dari <input type="date" name="dari" required></label><label>Sampai <input type="date" name="sampai" required></label>
      <label class="wide">Penjelasan (opsional) <textarea name="ket" maxlength="500"></textarea></label>
      <label class="wide">Foto bukti atau surat dokter (opsional) <input type="file" name="bukti" accept="image/*"></label></div>
      <div class="actions"><button class="btn btn-primary btn-block">Kirim pengajuan</button></div></form>
      <section class="card"><h2>Pengajuan saya</h2>${urut(q).map(s => kartu(s)).join('') || '<p class="notice">Belum ada pengajuan.</p>'}</section>`;
    const f = wadah.querySelector('form.cuti');
    f.elements.bukti.addEventListener('change', async e => {
      bukti = '';
      const file = e.target.files[0];
      if (!file) return;
      try {
        const img = await createImageBitmap(file), k = Math.min(1, 1000 / Math.max(img.width, img.height));
        const c = Object.assign(document.createElement('canvas'), { width: img.width * k, height: img.height * k });
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        bukti = c.toDataURL('image/jpeg', 0.7);
      } catch (err) { window.poki.toast('Pakai foto JPG atau PNG.'); }
    });
    const kf = wadah.querySelector('form.kasbon');
    if (kf) {
      const nilai = () => Number(kf.elements.nominal.value.replace(/\D/g, ''));
      const info = kf.querySelector('.kasbon-info');
      const perbarui = () => {
        const n = nilai();
        info.innerHTML = !n ? '' : sisa == null ? `Kasbon: <b>${rp(n)}</b>`
          : `Kasbon <b>${rp(n)}</b>. Gaji didapat jadi <b>${rp(sisa - n)}</b>${sisa - n < 0 ? ' (minus)' : ''}.`;
      };
      kf.elements.nominal.addEventListener('input', e => { const n = e.target.value.replace(/\D/g, '').replace(/^0+/, ''); e.target.value = n ? 'Rp ' + Number(n).toLocaleString('id-ID') : ''; perbarui(); });
      kf.addEventListener('submit', async e => {
        e.preventDefault();
        const nominal = nilai(), ket = kf.elements.ket.value.trim(), ow = owners.find(x => x.id === kf.elements.ke.value);
        if (!(nominal > 0)) return window.poki.toast('Isi nominal kasbon.');
        if (maks && nominal > sisaBatas) return window.poki.toast(`Melebihi batas kasbon (${rp(maks)}). Sisa yang bisa diajukan ${rp(sisaBatas)}.`);
        const url = !ow?.wa ? '' : `https://wa.me/${ow.wa}?text=${encodeURIComponent(`Kak, ${orang.nama} ingin mengajukan Kasbon sebesar ${rp(nominal)}${ket ? `, alasan: ${ket}` : ''}. Terimakasih 🙏🏻`)}`;
        const tombol = kf.querySelector('.actions button'); tombol.disabled = true;
        const w = url ? window.open('', '_blank') : null; // dibuka sekarang (saat diketuk) supaya tidak diblokir browser; diarahkan ke WhatsApp setelah tersimpan
        try { await db().collection('surat').add({ jenis: 'Kasbon', ke: ow ? ow.id : 'semua', nominal, ket, bukti: '', uid: orang.uid, nama: orang.nama, status: 'Menunggu', dibuat: new Date().toISOString(), bulan: new Date().toLocaleDateString('en-CA').slice(0, 7) }); }
        catch (err) { w?.close(); window.poki.toast('Gagal mengirim. Cek internet.'); tombol.disabled = false; return; }
        window.poki.toast('Kasbon terkirim ke Kotak Surat 💌');
        if (window.pokiProfilUlang) await window.pokiProfilUlang(); else await window.pokiAjukan(wadah, orang, gaji);
        if (w) { w.opener = null; w.location.href = url; }
        else if (url) document.getElementById('kasbonWa')?.insertAdjacentHTML('beforeend', `<a class="btn btn-primary btn-block" href="${esc(url)}" target="_blank" rel="noopener">Kirim lewat WhatsApp ke ${esc(ow.nama)}</a>`);
      });
    }
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const v = Object.fromEntries(['jenis', 'ke', 'dari', 'sampai', 'ket'].map(n => [n, f.elements[n].value]));
      if (!v.dari || !v.sampai || v.sampai < v.dari) return window.poki.toast('Periksa tanggalnya.');
      const tombol = f.querySelector('button'); tombol.disabled = true;
      try {
        await db().collection('surat').add({ ...v, bukti, uid: orang.uid, nama: orang.nama, status: 'Menunggu', dibuat: new Date().toISOString() });
        window.poki.toast('Pengajuan terkirim 💌');
        await window.pokiAjukan(wadah, orang);
      } catch (err) { window.poki.toast('Gagal mengirim. Cek internet.'); tombol.disabled = false; }
    });
  };

  let surat = [], stopSurat = null;
  // Kotak Surat dipantau langsung: pengajuan baru dari karyawan muncul tanpa muat ulang
  async function kotak() {
    if (location.hash !== '#surat' || !BOS.includes(saya?.role)) { stopSurat?.(); stopSurat = null; return; }
    if (stopSurat) return;
    let siap = false;
    try {
      const saya_ = (await db().doc(`owners/${saya.uid}`).get()).data() || {};
      $('view-surat').innerHTML = `<section class="card"><h2>Nomor WhatsApp saya</h2><p class="hint">Dipakai karyawan untuk mengirim Kasbon ke Anda.</p>
        <div class="row"><input id="waNomor" inputmode="tel" placeholder="mis. 0812xxxxxxxx" value="${esc(saya_.wa ? '0' + saya_.wa.slice(2) : '')}" aria-label="Nomor WhatsApp"><button type="button" class="btn btn-primary btn-small" data-wa>Simpan</button></div></section>
      <section class="card"><h2>Kotak Surat</h2><div id="kotakList"><p class="notice">Memuat…</p></div></section>`;
    } catch (e) { $('view-surat').innerHTML = '<p class="status gagal">Surat gagal dimuat. Publish Rules terbaru.</p>'; return; }
    stopSurat = db().collection('surat').onSnapshot(q => {
      surat = urut(q).filter(s => saya.role === 'Developer' || s.ke === 'semua' || s.ke === saya.uid);
      const el = $('kotakList');
      if (!el) { stopSurat?.(); stopSurat = null; return; }
      el.innerHTML = surat.map(s => kartu(s, true)).join('') || '<p class="notice">Belum ada surat.</p>';
      if (siap) window.poki?.toast?.('Kotak Surat diperbarui.');
      siap = true;
    }, () => { $('view-surat').innerHTML = '<p class="status gagal">Surat gagal dimuat. Publish Rules terbaru.</p>'; stopSurat = null; });
  }
  $('view-surat').addEventListener('click', async e => {
    if (!e.target.closest('[data-wa]')) return;
    const n = noWa($('waNomor').value);
    if (!waValid(n)) return window.poki.toast('Nomor WhatsApp tidak valid. Contoh: 081234567890');
    try { await db().doc(`owners/${saya.uid}`).set({ nama: saya.nama, wa: n }, { merge: true }); window.poki.toast('Nomor WhatsApp tersimpan 🎉'); }
    catch (err) { window.poki.toast('Gagal menyimpan nomor.'); }
  });
  $('view-surat').addEventListener('click', async e => {
    const d = e.target.closest('button')?.dataset, s = d && surat.find(x => x.id === d.id);
    if (s && 'hapusSurat' in d) {
      if (!await window.poki.popTanya(`Hapus surat ${s.jenis} dari ${s.nama}?`)) return;
      try { await db().doc(`surat/${s.id}`).delete(); window.pokiCatat?.('hapus', 'Kotak Surat', `${s.jenis} ${s.nama}${s.nominal ? ' ' + rp(s.nominal) : ''}`); kotak(); }
      catch (err) { window.poki.toast('Gagal menghapus. Publish Rules terbaru.'); }
      return;
    }
    if (!s || !await window.poki.popTanya(`${d.putus === 'Disetujui' ? 'Setujui' : 'Tolak'} pengajuan ${s.nama}?`)) return;
    const batch = db().batch();
    batch.update(db().doc(`surat/${s.id}`), { status: d.putus });
    if (d.putus === 'Disetujui' && s.jenis !== 'Kasbon') { // tandai tiap tanggal di kalender
      const t = new Date(s.dari + 'T12:00');
      for (let i = 0; i < 90 && t.toLocaleDateString('en-CA') <= s.sampai; i++, t.setDate(t.getDate() + 1)) {
        const tgl = t.toLocaleDateString('en-CA');
        batch.set(db().doc(`harian/${s.uid}/hari/${tgl}`), { tgl, status: s.jenis }, { merge: true });
      }
    }
    try { await batch.commit(); window.pokiCatat?.('edit', 'Kotak Surat', `${d.putus === 'Disetujui' ? 'Menyetujui' : 'Menolak'} ${s.jenis} ${s.nama}${s.nominal ? ' ' + rp(s.nominal) : ''}`); kotak(); } catch (err) { window.poki.toast('Gagal menyimpan.'); }
  });

  document.addEventListener('poki-masuk', e => {
    saya = e.detail;
    const bos = BOS.includes(saya?.role);
    $('navSurat').hidden = !bos;
    stopSurat?.(); stopSurat = null;
    $('view-surat').innerHTML = '';
    if (bos && saya.role !== 'Developer') db().doc(`owners/${saya.uid}`).set({ nama: saya.nama, role: saya.role }, { merge: true }).catch(() => {}); // Developer tidak ditampilkan ke karyawan
    kotak();
  });
  window.addEventListener('hashchange', kotak);
})();
