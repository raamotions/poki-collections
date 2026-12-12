/* Pengajuan cuti/sakit dan Kotak Surat Owner */
(() => {
  const $ = id => document.getElementById(id);
  const db = () => firebase.firestore();
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const BOS = ['Owner', 'Developer'];
  let saya = null, bukti = '';
  const kartu = (s, kelola) => `<div class="kary"><b>${esc(s.jenis)}: ${esc(s.nama)}</b> <span class="tag">${esc(s.status)}</span><small>${esc(s.dari)} s.d. ${esc(s.sampai)}</small><p>${esc(s.ket)}</p>
    ${s.bukti?.startsWith('data:image/') ? `<details><summary>Lihat bukti</summary><img class="bukti" src="${esc(s.bukti)}" alt="Bukti"></details>` : ''}
    ${kelola && s.status === 'Menunggu' ? `<div class="actions"><button class="btn btn-primary" data-id="${esc(s.id)}" data-putus="Disetujui">Setujui</button><button class="btn btn-danger" data-id="${esc(s.id)}" data-putus="Ditolak">Tolak</button></div>` : ''}</div>`;
  const urut = q => q.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => b.dibuat.localeCompare(a.dibuat));

  window.pokiAjukan = async (wadah, orang) => {
    const [o, q] = await Promise.all([db().collection('owners').get(), db().collection('surat').where('uid', '==', orang.uid).get()]);
    bukti = '';
    wadah.innerHTML = `<form class="card"><h2>Ajukan cuti atau sakit</h2><div class="grid">
      <label>Jenis <select name="jenis"><option>Cuti</option><option>Sakit</option><option>Izin</option></select></label>
      <label>Kepada <select name="ke"><option value="semua">Semua Owner</option>${o.docs.map(d => `<option value="${esc(d.id)}">${esc(d.data().nama)}</option>`).join('')}</select></label>
      <label>Dari <input type="date" name="dari" required></label><label>Sampai <input type="date" name="sampai" required></label>
      <label class="wide">Penjelasan (opsional) <textarea name="ket" maxlength="500"></textarea></label>
      <label class="wide">Foto bukti atau surat dokter (opsional) <input type="file" name="bukti" accept="image/*"></label></div>
      <div class="actions"><button class="btn btn-primary btn-block">Kirim pengajuan</button></div></form>
      <section class="card"><h2>Pengajuan saya</h2>${urut(q).map(s => kartu(s)).join('') || '<p class="notice">Belum ada pengajuan.</p>'}</section>`;
    const f = wadah.querySelector('form');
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

  let surat = [];
  async function kotak() {
    if (location.hash !== '#surat' || !BOS.includes(saya?.role)) return;
    try {
      surat = urut(await db().collection('surat').get()).filter(s => saya.role === 'Developer' || s.ke === 'semua' || s.ke === saya.uid);
      $('view-surat').innerHTML = `<section class="card"><h2>Kotak Surat</h2>${surat.map(s => kartu(s, true)).join('') || '<p class="notice">Belum ada surat.</p>'}</section>`;
    } catch (e) { $('view-surat').innerHTML = '<p class="status gagal">Surat gagal dimuat. Publish Rules terbaru.</p>'; }
  }
  $('view-surat').addEventListener('click', async e => {
    const d = e.target.closest('button')?.dataset, s = d && surat.find(x => x.id === d.id);
    if (!s || !await window.poki.popTanya(`${d.putus === 'Disetujui' ? 'Setujui' : 'Tolak'} pengajuan ${s.nama}?`)) return;
    const batch = db().batch();
    batch.update(db().doc(`surat/${s.id}`), { status: d.putus });
    if (d.putus === 'Disetujui') { // tandai tiap tanggal di kalender
      const t = new Date(s.dari + 'T12:00');
      for (let i = 0; i < 90 && t.toLocaleDateString('en-CA') <= s.sampai; i++, t.setDate(t.getDate() + 1)) {
        const tgl = t.toLocaleDateString('en-CA');
        batch.set(db().doc(`harian/${s.uid}/hari/${tgl}`), { tgl, status: s.jenis }, { merge: true });
      }
    }
    try { await batch.commit(); kotak(); } catch (err) { window.poki.toast('Gagal menyimpan.'); }
  });

  document.addEventListener('poki-masuk', e => {
    saya = e.detail;
    const bos = BOS.includes(saya?.role);
    $('navSurat').hidden = !bos;
    $('view-surat').innerHTML = '';
    if (bos) db().doc(`owners/${saya.uid}`).set({ nama: saya.nama }).catch(() => {});
    kotak();
  });
  window.addEventListener('hashchange', kotak);
})();
