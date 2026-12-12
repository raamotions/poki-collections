/* Panel Owner: karyawan, akses menu, gaji, bonus, slip */
(() => {
  const $ = id => document.getElementById(id);
  const STAF = ['Admin', 'Packing', 'Gudang'], HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const MENU = { hitung: 'Kalkulator', rules: 'Rules', data: 'Data Barang', po: 'Pembuatan PO', scan: 'Scan Retur', pkscan: 'Scan Barang', packing: 'Packing List', db: 'Database Produk', jual: 'Penjualan', admin: 'Profil & Backup', mp: 'Marketplace', toko: 'Etalase' };
  const db = () => firebase.firestore();
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const rp = n => 'Rp' + Math.round(n || 0).toLocaleString('id-ID');
  const angka = t => Number(String(t).replace(/\D/g, ''));
  const menit = t => { const [j, m] = t.split(':').map(Number); return j * 60 + m; };
  const jm = n => `${Math.floor(n / 60)}j ${Math.round(n % 60)}m`;
  const jam = d => d ? d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-';
  let bulan = new Date().toLocaleDateString('en-CA').slice(0, 7), jadwal, data = [];

  function hitung(absen) {
    const [y, m] = bulan.split('-').map(Number), perHari = Math.max(1, menit(jadwal.pulang) - menit(jadwal.masuk));
    let target = 0, kerja = 0;
    for (let t = 1; t <= new Date(y, m, 0).getDate(); t++) if (jadwal.hari.includes(new Date(y, m - 1, t).getDay())) target += perHari;
    const baris = absen.map(r => {
      const a = r.masuk?.toDate(), b = r.pulang?.toDate(), lama = a && b ? Math.max(0, (b - a) / 60000) : 0;
      kerja += Math.min(perHari, lama);
      return { tgl: r.tgl, a, b, lama };
    });
    return { baris, target, kerja, total: baris.reduce((n, r) => n + r.lama, 0) };
  }
  const gajiDidapat = k => k.target ? k.gaji * Math.min(1, k.kerja / k.target) : 0;

  window.pokiBos = async (wadah, bawaan) => {
    const [j, u] = await Promise.all([db().doc('config/jadwal').get(), db().collection('users').where('role', 'in', STAF).get()]);
    jadwal = { ...bawaan, ...j.data() };
    data = await Promise.all(u.docs.map(async d => {
      const [g, bn, a] = await Promise.all([db().doc(`gaji/${d.id}`).get(), db().doc(`bonus/${d.id}`).get(),
        db().collection(`absensi/${d.id}/hari`).where('tgl', '>=', `${bulan}-01`).where('tgl', '<=', `${bulan}-31`).get()]);
      const k = { ...d.data(), id: d.id, gaji: g.data()?.nominal || 0, bonus: bn.data()?.['b' + bulan] || { nominal: 0, ket: '' } };
      return Object.assign(k, hitung(a.docs.map(x => x.data())));
    }));
    const cek = (kelas, nilai, label, on) => `<label class="cb"><input type="checkbox" class="${kelas}" value="${nilai}" ${on ? 'checked' : ''}>${label}</label>`;
    wadah.innerHTML = `<div id="bosBox">
      <section class="card"><h2>Jam kerja</h2><div class="grid">
        <label>Jam masuk <input type="time" id="jdMasuk" value="${esc(jadwal.masuk)}"></label>
        <label>Jam pulang <input type="time" id="jdPulang" value="${esc(jadwal.pulang)}"></label></div>
        <div class="pilihan">${HARI.map((h, i) => cek('jdHari', i, h, jadwal.hari.includes(i))).join('')}</div>
        <button class="btn btn-ghost" data-aksi="jadwal">Simpan jam kerja</button></section>
      <section class="card"><h2>Karyawan (${data.length})</h2>
        <label>Periode <input type="month" id="bosBulan" value="${bulan}"></label>
        <div class="pilihan">${cek('semua', '', 'Pilih semua', false)}<button class="btn btn-primary btn-small" data-aksi="slipPilih">Unduh slip terpilih</button></div>
        ${data.map((k, i) => `<div class="kary" data-i="${i}">
          <div class="kary-atas">${cek('pilih', i, '', false)}<div><b>${esc(k.nama)}</b> <span class="tag">${esc(k.role)}</span>${k.aktif === false ? ' <span class="tag">Akses dicabut</span>' : ''}
            <small>${k.baris.length} hari, ${jm(k.total)}. Terima ${rp(gajiDidapat(k) + k.bonus.nominal)}</small></div></div>
          <details><summary>Kelola</summary>
            <div class="table-wrap"><table><tr><th>Tanggal</th><th>Masuk</th><th>Pulang</th><th>Lama</th></tr>
              ${k.baris.map(r => `<tr><td>${esc(r.tgl)}</td><td>${jam(r.a)}</td><td>${jam(r.b)}</td><td>${jm(r.lama)}</td></tr>`).join('') || '<tr><td colspan="4">Belum ada absensi.</td></tr>'}</table></div>
            <label>Role utama <select class="kRole">${STAF.map(r => `<option ${r === k.role ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
            <p class="hint">Role tambahan</p><div class="pilihan">${STAF.map(r => cek('kLain', r, r, k.roleLain?.includes(r))).join('')}</div>
            <p class="hint">Akses menu</p><div class="pilihan">${Object.entries(MENU).map(([v, l]) => cek('kMenu', v, l, !k.menu || k.menu.includes(v))).join('')}</div>
            <div class="grid"><label>Gaji per bulan <input class="kGaji" inputmode="numeric" value="${k.gaji || ''}"></label>
              <label>Bonus periode ini <input class="kBonus" inputmode="numeric" value="${k.bonus.nominal || ''}"></label>
              <label class="wide">Keterangan bonus <input class="kKet" value="${esc(k.bonus.ket)}"></label></div>
            <div class="actions"><button class="btn btn-primary" data-aksi="simpan">Simpan</button><button class="btn btn-ghost" data-aksi="slip">Unduh slip</button>
              <button class="btn btn-danger" data-aksi="akses">${k.aktif === false ? 'Pulihkan akses' : 'Cabut akses'}</button></div>
          </details></div>`).join('') || '<p class="notice">Belum ada karyawan terdaftar.</p>'}
      </section></div>`;
    const box = $('bosBox'), ulang = () => window.pokiBos(wadah, bawaan);
    box.addEventListener('change', e => {
      if (e.target.id === 'bosBulan' && e.target.value) { bulan = e.target.value; ulang(); }
      if (e.target.classList.contains('semua')) box.querySelectorAll('.pilih').forEach(x => { x.checked = e.target.checked; });
    });
    box.addEventListener('click', async e => {
      const b = e.target.closest('button[data-aksi]');
      if (!b) return;
      const el = b.closest('.kary'), k = el && data[el.dataset.i], aksi = b.dataset.aksi;
      const nilai = s => [...el.querySelectorAll(s + ':checked')].map(x => x.value);
      b.disabled = true;
      try {
        if (aksi === 'slip') await slip([k]);
        else if (aksi === 'slipPilih') {
          const pilih = [...box.querySelectorAll('.pilih:checked')].map(x => data[x.value]);
          if (pilih.length) await slip(pilih); else window.poki.toast('Centang karyawan dulu.');
        } else {
          if (aksi === 'jadwal') {
            await db().doc('config/jadwal').set({ masuk: $('jdMasuk').value, pulang: $('jdPulang').value, hari: [...box.querySelectorAll('.jdHari:checked')].map(x => +x.value) });
          } else if (aksi === 'akses') {
            if (!await window.poki.popTanya(`${k.aktif === false ? 'Pulihkan' : 'Cabut'} akses ${k.nama}?`)) { b.disabled = false; return; }
            await db().doc(`users/${k.id}`).update({ aktif: k.aktif === false });
          } else {
            const batch = db().batch(), role = el.querySelector('.kRole').value;
            batch.update(db().doc(`users/${k.id}`), { role, roleLain: nilai('.kLain').filter(r => r !== role), menu: nilai('.kMenu') });
            batch.set(db().doc(`gaji/${k.id}`), { nominal: angka(el.querySelector('.kGaji').value) });
            batch.set(db().doc(`bonus/${k.id}`), { ['b' + bulan]: { nominal: angka(el.querySelector('.kBonus').value), ket: el.querySelector('.kKet').value.trim() } }, { merge: true });
            await batch.commit();
          }
          window.poki.toast('Tersimpan 🎉');
          return ulang();
        }
      } catch (err) { window.poki.toast('Gagal. Cek internet dan Rules.'); }
      b.disabled = false;
    });
  };

  const pustaka = () => window.jspdf ? Promise.resolve() : new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'),
    { src: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', onload: ok, onerror: no })));

  async function slip(daftar) {
    await pustaka();
    const [y, m] = bulan.split('-');
    const periode = new Date(y, m - 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    for (const k of daftar) {
      const p = new window.jspdf.jsPDF({ format: 'a5' });
      p.setFillColor(249, 115, 22); p.rect(0, 0, 148, 28, 'F');
      p.setTextColor(255); p.setFontSize(17); p.text('Poki Collections', 12, 13); p.setFontSize(11); p.text(`Slip Gaji ${periode}`, 12, 21);
      p.setTextColor(40); let t = 40;
      const baris = (a, b) => { p.text(a, 12, t); p.text(String(b), 136, t, { align: 'right' }); t += 8; };
      baris('Nama', k.nama); baris('Role', [k.role, ...(k.roleLain || [])].join(', '));
      baris('Hari masuk', k.baris.length); baris('Jam kerja / target', `${jm(k.kerja)} / ${jm(k.target)}`);
      p.line(12, t - 4, 136, t - 4); t += 3;
      baris('Gaji total', rp(k.gaji)); baris('Gaji didapat', rp(gajiDidapat(k))); baris(`Bonus ${k.bonus.ket}`.slice(0, 40), rp(k.bonus.nominal));
      p.setFontSize(13); p.setFont(undefined, 'bold'); t += 3; baris('Diterima', rp(gajiDidapat(k) + k.bonus.nominal));
      p.save(`Slip Gaji-${k.nama}-${k.role}-${m}-${y}.pdf`.replace(/[\\/:*?"<>|]/g, ''));
      await new Promise(ok => setTimeout(ok, 500));
    }
  }

  /* Batasi menu sesuai izin Owner */
  let izin = null;
  function jaga() {
    const v = location.hash.slice(1) || 'hitung';
    if (izin && v !== 'profil' && !izin.includes(v)) location.hash = izin[0] || 'profil';
  }
  document.addEventListener('poki-masuk', e => {
    const p = e.detail;
    izin = p && STAF.includes(p.role) && Array.isArray(p.menu) ? p.menu : null;
    document.querySelectorAll('.sidebar a[data-view]').forEach(a => { a.style.display = !izin || izin.includes(a.dataset.view) ? '' : 'none'; });
    document.querySelectorAll('.sidebar .sb-sub').forEach(s => {
      const induk = document.querySelector(`[aria-controls="${s.id}"]`);
      induk.style.display = [...s.querySelectorAll('a')].some(a => a.style.display !== 'none') ? '' : 'none';
    });
    jaga();
  });
  window.addEventListener('hashchange', jaga);
})();