/* Profil, absensi, jumlah scan, gaji */
(() => {
  const $ = id => document.getElementById(id);
  const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const BAWAAN = { masuk: '08:00', pulang: '17:00', hari: [1, 2, 3, 4, 5, 6] };
  let saya = null;
  const db = () => firebase.firestore();
  const sekarang = () => firebase.firestore.FieldValue.serverTimestamp();
  const tglKey = d => d.toLocaleDateString('en-CA'); // YYYY-MM-DD
  const bulanKey = () => tglKey(new Date()).slice(0, 7);
  const menit = t => { const [j, m] = t.split(':').map(Number); return j * 60 + m; };
  const menitHari = d => d.getHours() * 60 + d.getMinutes();
  const rp = n => 'Rp' + Math.round(n || 0).toLocaleString('id-ID');
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const isiAvatar = el => {
    const ada = saya?.foto?.startsWith('data:image/');
    el.style.backgroundImage = ada ? `url(${saya.foto})` : '';
    el.textContent = ada ? '' : (saya?.nama || '?')[0];
  };
  const stat = (label, nilai) => `<div class="stat">${label}<b>${nilai}</b></div>`;

  function kepala() {
    const c = $('btnProfil');
    isiAvatar(c.querySelector('.avatar')); isiAvatar($('pfAvatar'));
    c.querySelector('b').textContent = $('pfNama').textContent = saya?.nama || '';
    c.querySelector('small').textContent = $('pfRole').textContent = saya?.role || '';
    $('pfUser').textContent = saya ? '@' + saya.username : '';
  }

  async function karyawan() {
    const bln = bulanKey(), kini = new Date(), y = kini.getFullYear(), m = kini.getMonth();
    const [bn, j, g, s, a] = await Promise.all([
      db().doc(`bonus/${saya.uid}`).get(),
      db().doc('config/jadwal').get(), db().doc(`gaji/${saya.uid}`).get(), db().doc(`stats/${saya.uid}`).get(),
      db().collection(`absensi/${saya.uid}/hari`).where('tgl', '>=', `${bln}-01`).where('tgl', '<=', `${bln}-31`).get()]);
    const jadwal = { ...BAWAAN, ...j.data() }, absen = Object.fromEntries(a.docs.map(d => [d.id, d.data({ serverTimestamps: 'estimate' })]));
    const perHari = Math.max(1, menit(jadwal.pulang) - menit(jadwal.masuk));
    let kerja = 0, target = 0, sel = HARI.map(h => `<small>${h}</small>`).join('') + '<i></i>'.repeat(new Date(y, m, 1).getDay());
    for (let t = 1; t <= new Date(y, m + 1, 0).getDate(); t++) {
      const d = new Date(y, m, t), r = absen[tglKey(d)], wajib = jadwal.hari.includes(d.getDay());
      if (wajib) target += perHari;
      let warna = wajib && tglKey(d) < tglKey(kini) ? 'merah' : '';
      if (r) {
        const keluar = r.pulang?.toDate();
        if (keluar) kerja += Math.min(perHari, Math.max(0, (keluar - r.masuk.toDate()) / 60000));
        warna = keluar && menitHari(keluar) <= menit(jadwal.pulang) - 60 ? 'kuning' : 'hijau';
      }
      sel += `<span class="${warna}">${t}</span>`;
    }
    const gaji = g.data()?.nominal || 0, st = s.data() || {}, hariIni = absen[tglKey(kini)];
    const jam = n => (n / 60).toLocaleString('id-ID', { maximumFractionDigits: 1 });
    $('pfIsi').innerHTML = `<section class="card"><div class="stats">
      ${stat('Scan bulan ini', st['b' + bln] || 0)}${stat('Scan keseluruhan', st.total || 0)}
      ${stat('Gaji didapat', rp(target ? gaji * Math.min(1, kerja / target) : 0))}${stat('Gaji total', rp(gaji))}${stat('Bonus bulan ini', rp(bn.data()?.['b' + bln]?.nominal))}
      ${stat('Jam kerja / sebulan', `${jam(kerja)} / ${jam(target)} jam`)}</div>
      <div class="actions"><button class="btn btn-primary btn-block" data-absen="${hariIni ? 'pulang' : 'masuk'}" ${hariIni?.pulang ? 'disabled' : ''}>${!hariIni ? 'Absen masuk' : hariIni.pulang ? 'Absensi hari ini selesai' : 'Absen pulang'}</button></div></section>
      <section class="card"><h2>Kalender ${kini.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</h2><div class="kal">${sel}</div>
      <p class="hint">Hijau masuk, merah tidak masuk, kuning pulang 1 jam atau lebih sebelum ${esc(jadwal.pulang)}.</p></section>`;
  }

  async function render() {
    if (!saya || location.hash !== '#profil') return;
    kepala();
    $('pfIsi').innerHTML = '';
    if (saya.role === 'Customer') return;
    try { await (['Owner', 'Developer'].includes(saya.role) ? window.pokiBos($('pfIsi'), BAWAAN) : karyawan()); }
    catch (e) { $('pfIsi').innerHTML = '<p class="status gagal">Data profil gagal dimuat. Cek internet dan Publish Rules terbaru.</p>'; }
  }

  $('pfIsi').addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b?.dataset.absen) return;
    b.disabled = true;
    try {
      if (b.dataset.absen) {
        if (b.dataset.absen === 'pulang' && !await window.poki.popTanya('Absen pulang sekarang?')) { b.disabled = false; return; }
        const tgl = tglKey(new Date()), ref = db().doc(`absensi/${saya.uid}/hari/${tgl}`);
        await (b.dataset.absen === 'masuk' ? ref.set({ tgl, masuk: sekarang() }) : ref.update({ pulang: sekarang() }));
        window.poki.toast('Absensi tercatat 🐾');
        return render();
      }
    } catch (err) { window.poki.toast('Gagal menyimpan. Cek internet dan Rules.'); }
    b.disabled = false;
  });

  $('pfFoto').addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f || !saya) return;
    try {
      const img = await createImageBitmap(f), sisi = Math.min(img.width, img.height);
      const c = Object.assign(document.createElement('canvas'), { width: 240, height: 240 });
      c.getContext('2d').drawImage(img, (img.width - sisi) / 2, (img.height - sisi) / 2, sisi, sisi, 0, 0, 240, 240);
      const foto = c.toDataURL('image/jpeg', 0.8);
      await db().doc(`users/${saya.uid}`).update({ foto });
      saya.foto = foto; kepala();
    } catch (err) { window.poki.toast('Foto gagal disimpan.'); }
  });

  document.addEventListener('poki-masuk', e => { saya = e.detail; $('pfIsi').innerHTML = ''; kepala(); render(); });
  window.addEventListener('hashchange', render);
  document.addEventListener('poki-scan', () => {
    if (!saya) return;
    const tambah = firebase.firestore.FieldValue.increment(1);
    db().doc(`stats/${saya.uid}`).set({ total: tambah, ['b' + bulanKey()]: tambah }, { merge: true }).catch(() => {});
  });
})();