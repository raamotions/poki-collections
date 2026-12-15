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
  const rp = n => (n < 0 ? '-Rp' : 'Rp') + Math.abs(Math.round(n || 0)).toLocaleString('id-ID');
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const isiAvatar = el => {
    const ada = saya?.foto?.startsWith('data:image/');
    el.style.backgroundImage = ada ? `url(${saya.foto})` : '';
    el.textContent = ada ? '' : (saya?.nama || '?')[0];
  };
  const stat = (label, nilai, info) => `<div class="stat"><span class="lbl">${label}${info ? `<button type="button" class="btn-info" data-info="${info}" aria-label="Lihat rincian ${label}" title="Rincian ${label}">?</button>` : ''}</span><b>${nilai}</b></div>`;
  const tglPendek = t => new Date(t + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  const cairKartu = k => k.cair?.length ? `<section class="card"><h2>Gaji dicairkan</h2>${k.cair.slice().reverse().map(x => `<div class="kary"><b>${rp(x.nominal)}</b><small>Gaji ${esc(tglPendek(x.dari))} s.d. ${esc(tglPendek(x.sampai))}</small></div>`).join('')}</section>` : '';
  let kSaya = null; // data gaji bulan ini untuk popup (?)

  function kepala() {
    const c = $('btnProfil');
    isiAvatar(c.querySelector('.avatar')); isiAvatar($('pfAvatar'));
    c.querySelector('b').textContent = $('pfNama').textContent = saya?.nama || '';
    c.querySelector('small').textContent = $('pfRole').textContent = saya?.role || '';
    $('pfUser').textContent = saya ? '@' + saya.username : '';
  }

  async function karyawan() {
    const bln = bulanKey();
    const [k, s] = await Promise.all([window.pokiSaya(saya, BAWAAN), db().doc(`stats/${saya.uid}`).get()]);
    kSaya = k;
    const st = s.data() || {}, r = k.baris.find(x => x.tgl === tglKey(new Date()));
    const jam = n => (n / 60).toLocaleString('id-ID', { maximumFractionDigits: 1 });
    $('pfIsi').innerHTML = `<section class="card"><div class="stats">
      ${stat('Scan bulan ini', st['b' + bln] || 0)}${stat('Scan keseluruhan', st.total || 0)}
      ${stat('Gaji didapat', rp(k.didapat), 'didapat')}${stat('Gaji total', rp(k.gajiTotal), 'total')}${stat('Cuti / Sakit / Alpha (hari)', `${k.cuti} / ${k.sakit} / ${k.alpa}`)}
      ${stat('Jam kerja / sebulan', `${jam(k.kerja)} / ${k.pr.tipe === 'freelance' ? 'bebas' : jam(k.target) + ' jam'}`)}</div>
      <div class="actions"><button class="btn btn-primary btn-block" data-absen="${r ? 'pulang' : 'masuk'}" ${r?.b ? 'disabled' : ''}>${!r ? 'Absen masuk' : r.b ? 'Absensi hari ini selesai' : 'Absen pulang'}</button></div></section>
      <section class="card"><h2>Kalender ${new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</h2>${k.kalender}
      <p class="hint">Hijau masuk, merah tidak masuk, kuning pulang cepat, biru ada keterangan.</p></section>${cairKartu(k)}<div id="ajuan"></div>`;
    await window.pokiAjukan($('ajuan'), saya, k);
  }

  async function render() {
    if (!saya || location.hash !== '#profil') return;
    kepala();
    $('pfIsi').innerHTML = '';
    if (saya.role === 'Customer') return;
    try { await (['Owner', 'Developer'].includes(saya.role) ? window.pokiBos($('pfIsi'), BAWAAN, saya.role) : karyawan()); }
    catch (e) { $('pfIsi').innerHTML = '<p class="status gagal">Data profil gagal dimuat. Cek internet dan Publish Rules terbaru.</p>'; }
  }

  window.pokiProfilUlang = () => render();
  $('pfIsi').addEventListener('click', async e => {
    const info = e.target.closest('[data-info]');
    if (info && kSaya) return window.pokiRincianGaji(kSaya, info.dataset.info);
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

  /* Notifikasi gaji dicairkan: muncul langsung saat Owner menekan Cairkan, dan sekali saat masuk bila belum pernah dilihat */
  let stopCair = null;
  function pantauCair() {
    stopCair?.(); stopCair = null;
    if (!saya || ['Owner', 'Developer', 'Customer'].includes(saya.role)) return;
    const kunci = 'pokiCairDilihat:' + saya.uid, baca = () => { try { return new Set(JSON.parse(localStorage.getItem(kunci) || '[]')); } catch (e) { return new Set(); } };
    stopCair = db().collection('pencairan').where('uid', '==', saya.uid).onSnapshot(s => {
      const lihat = baca(), batas = Date.now() - 7 * 864e5;
      const baru = s.docs.map(d => ({ ...d.data(), id: d.id })).filter(x => !lihat.has(x.id) && Date.parse(x.dibuat) > batas).sort((a, b) => a.dibuat.localeCompare(b.dibuat));
      if (!baru.length) return;
      try { localStorage.setItem(kunci, JSON.stringify([...lihat, ...baru.map(x => x.id)].slice(-100))); } catch (e) { /* abaikan */ }
      const d = document.createElement('dialog');
      d.className = 'pop lebar';
      d.innerHTML = `<div class="pop-ikon" aria-hidden="true">💸</div><h2>Gaji dicairkan</h2>${baru.map(x => `<div class="kary"><b>${rp(x.nominal)}</b><small>Gaji ${esc(tglPendek(x.dari))} s.d. ${esc(tglPendek(x.sampai))}</small></div>`).join('')}<div class="pop-aksi"><button class="btn btn-primary">Tutup</button></div>`;
      d.addEventListener('click', e => { if (e.target.closest('button') || e.target === d) d.close(); });
      d.addEventListener('close', () => d.remove());
      document.body.append(d); d.showModal();
      if (location.hash === '#profil') render();
    }, () => {});
  }

  document.addEventListener('poki-masuk', e => { saya = e.detail; $('pfIsi').innerHTML = ''; kepala(); render(); pantauCair(); });
  window.addEventListener('hashchange', render);
  document.addEventListener('poki-scan', () => {
    if (!saya) return;
    const tambah = firebase.firestore.FieldValue.increment(1);
    db().doc(`stats/${saya.uid}`).set({ total: tambah, ['b' + bulanKey()]: tambah }, { merge: true }).catch(() => {});
  });
})();