/* Riwayat aktivitas: hapus, edit, unduh, cetak oleh karyawan dan Owner.
   - Aktivitas Developer TIDAK dicatat (dan tidak bisa dilihat siapa pun).
   - Hanya Owner dan Developer yang bisa membuka menu Riwayat.
   - Menghapus riwayat butuh kode 4 digit; kodenya diperiksa Firestore Rules (bukan di aplikasi). */
(() => {
  const $ = id => document.getElementById(id);
  const BOS = ['Owner', 'Developer'];
  const db = () => firebase.firestore();
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const CATAT_TAMBAH = false;   // true = data baru (mis. tiap resi yang discan) juga dicatat; bawaan: tidak, supaya riwayat tidak penuh
  const MAKS = 500, GABUNG = 5; // jumlah riwayat yang dimuat; lebih dari ini dalam satu aksi digabung jadi satu baris
  const AKSI = { hapus: ['🗑️', 'Hapus'], edit: ['✏️', 'Edit'], unduh: ['⬇️', 'Unduh'], cetak: ['🖨️', 'Cetak'], tambah: ['➕', 'Tambah'], pulihkan: ['♻️', 'Pulihkan'] };
  let saya = null, daftar = [];

  const bolehCatat = () => saya && !['Developer', 'Customer'].includes(saya.role);
  const rapi = t => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);

  /* ---------- mencatat ---------- */
  const terakhir = new Map(); // cegah baris kembar saat mengetik (mis. Profil usaha)
  window.pokiCatat = (aksi, objek, detail = '') => {
    if (!bolehCatat() || !window.firebase?.apps?.length) return;
    const kunci = `${aksi}|${objek}|${detail}`, kini = Date.now();
    if (kini - (terakhir.get(kunci) || 0) < 60000 && aksi === 'edit') return;
    terakhir.set(kunci, kini);
    const tgl = new Date().toLocaleDateString('en-CA');
    db().collection('riwayat').add({ aksi, objek: rapi(objek), detail: rapi(detail), uid: saya.uid, nama: saya.nama, role: saya.role, tgl, waktu: firebase.firestore.FieldValue.serverTimestamp() })
      .catch(() => { /* tidak boleh mengganggu pekerjaan; abaikan bila offline / Rules belum di-Publish */ });
  };

  /* ---------- membandingkan data lama dan baru (dipanggil script.js setiap menyimpan) ---------- */
  const NAMA = (...a) => a.filter(Boolean).join(' · ');
  const KUNCI = {
    'poki-data': ['Data Barang', x => x.nama],
    'poki-po': ['Pembuatan PO', x => x.nomor],
    'poki-db': ['Database Produk', x => NAMA(x.sku, x.nama)],
    'poki-retur': ['Retur', x => x.resi],
    'poki-jual': ['Penjualan', x => x.resi],
    'poki-scan-barang': ['Scan Barang', x => x.resi]
  };
  const OBJEK = { 'poki-rules-v2': 'Rules', 'poki-admin': 'Profil usaha' };
  const ubahKolom = (a, b) => Object.keys({ ...a, ...b }).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
  const ringkas = (l, n = 3) => l.slice(0, n).join(', ') + (l.length > n ? `, +${l.length - n} lainnya` : '');

  window.pokiDiff = (k, lamaTeks, baru) => {
    if (!bolehCatat()) return;
    let lama;
    try { lama = lamaTeks == null ? undefined : JSON.parse(lamaTeks); } catch (e) { return; }
    if (OBJEK[k]) {
      if (lama && baru && !Array.isArray(baru) && JSON.stringify(lama) !== JSON.stringify(baru)) window.pokiCatat('edit', OBJEK[k], `Diubah: ${ubahKolom(lama, baru).join(', ')}`);
      return;
    }
    const peta = KUNCI[k];
    if (!peta || !Array.isArray(baru)) return;
    const [objek, nama] = peta, A = Array.isArray(lama) ? lama : [];
    if (!A.every(x => x && typeof x === 'object') || !baru.every(x => x && typeof x === 'object')) return;
    const id = x => String(x.id), idLama = new Map(A.map(x => [id(x), x])), idBaru = new Map(baru.map(x => [id(x), x]));
    const hapus = A.filter(x => !idBaru.has(id(x))), tambah = baru.filter(x => !idLama.has(id(x)));
    const edit = baru.filter(x => idLama.has(id(x)) && JSON.stringify(idLama.get(id(x))) !== JSON.stringify(x));
    const tulis = (aksi, l, tambahan) => {
      if (!l.length) return;
      if (l.length > GABUNG) window.pokiCatat(aksi, objek, `${l.length} item: ${ringkas(l.map(nama))}`);
      else l.forEach(x => window.pokiCatat(aksi, objek, tambahan ? tambahan(x) : nama(x)));
    };
    tulis('hapus', hapus);
    tulis('edit', edit, x => `${nama(x)} (diubah: ${ubahKolom(idLama.get(id(x)), x).join(', ')})`);
    if (CATAT_TAMBAH) tulis('tambah', tambah);
  };

  /* ---------- tampilan menu Riwayat ---------- */
  const waktu = d => d ? d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '…';
  const kartu = r => `<div class="kary rw-baris" data-id="${esc(r.id)}"><div class="kary-atas"><span class="rw-ikon" aria-hidden="true">${(AKSI[r.aksi] || ['•'])[0]}</span>
    <div><b>${esc(r.nama)}</b> <span class="tag">${esc(r.role)}</span> <span class="tag ${r.aksi === 'hapus' ? 'merah' : ''}">${esc((AKSI[r.aksi] || [0, r.aksi])[1])}</span>
      <small>${esc(r.objek)}${r.detail ? ' — ' + esc(r.detail) : ''}</small><small>${esc(waktu(r.waktu))}</small></div></div>
    <div class="actions"><button type="button" class="btn btn-danger btn-small" data-rw-hapus="${esc(r.id)}">Hapus</button></div></div>`;

  const tampil = () => {
    const q = ($('rwCari')?.value || '').toLowerCase(), a = $('rwAksi')?.value || '', p = $('rwPelaku')?.value || '';
    const l = daftar.filter(r => (!a || r.aksi === a) && (!p || r.uid === p) && (!q || `${r.nama} ${r.role} ${r.objek} ${r.detail}`.toLowerCase().includes(q)));
    $('rwDaftar').innerHTML = l.map(kartu).join('') || '<p class="notice">Tidak ada riwayat.</p>';
    $('rwJumlah').textContent = `${l.length} dari ${daftar.length} riwayat`;
    $('rwHapusSemua').hidden = !l.length;
    $('rwHapusSemua').dataset.n = l.length;
    return l;
  };

  async function muat() {
    if (location.hash !== '#riwayat') return;
    const v = $('view-riwayat');
    if (!BOS.includes(saya?.role)) { v.innerHTML = ''; if (saya) location.hash = '#hitung'; return; }
    v.innerHTML = '<section class="card"><p class="notice">Memuat riwayat…</p></section>';
    try {
      const q = await db().collection('riwayat').orderBy('waktu', 'desc').limit(MAKS).get({ source: 'server' }).catch(() => db().collection('riwayat').orderBy('waktu', 'desc').limit(MAKS).get());
      daftar = q.docs.map(d => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id })).map(r => ({ ...r, waktu: r.waktu?.toDate?.() }));
      const pelaku = [...new Map(daftar.map(r => [r.uid, r.nama])).entries()];
      v.innerHTML = `<section class="card"><h2>Riwayat aktivitas</h2>
        <p class="hint">Mencatat siapa yang menghapus, mengedit, mengunduh, atau mencetak data. Menghapus riwayat butuh kode 4 digit.</p>
        <div class="grid"><label>Jenis <select id="rwAksi"><option value="">Semua</option>${Object.entries(AKSI).map(([k, [, n]]) => `<option value="${k}">${n}</option>`).join('')}</select></label>
          <label>Pelaku <select id="rwPelaku"><option value="">Semua</option>${pelaku.map(([u, n]) => `<option value="${esc(u)}">${esc(n)}</option>`).join('')}</select></label>
          <label class="wide">Cari <input id="rwCari" placeholder="nama, menu, resi, nomor PO…"></label></div>
        <p class="hint" id="rwJumlah"></p>
        <div class="actions"><button type="button" class="btn btn-ghost" id="rwMuat">Muat ulang</button><button type="button" class="btn btn-danger" id="rwHapusSemua" hidden>Hapus yang tampil</button></div>
        <div id="rwDaftar"></div></section>`;
      tampil();
    } catch (e) {
      v.innerHTML = `<section class="card"><p class="status gagal">Riwayat gagal dimuat. ${e.code === 'permission-denied' ? 'Publish firestore.rules terbaru dulu.' : 'Cek internet.'}</p></section>`;
    }
  }

  // kode diperiksa Firestore Rules: dokumen "kodeRiwayat" hanya bisa ditulis bila kodenya benar, dan berlaku 2 menit
  async function hapusRiwayat(daftarHapus) {
    if (!daftarHapus.length) return;
    const kode = await window.poki.popMinta(`Masukkan kode 4 digit untuk menghapus ${daftarHapus.length} riwayat`, 'password');
    if (kode === null) return;
    if (!/^\d{4}$/.test(kode.trim())) return window.poki.toast('Kode harus 4 angka.');
    try { await db().doc(`kodeRiwayat/${saya.uid}`).set({ kode: kode.trim(), t: firebase.firestore.FieldValue.serverTimestamp() }); }
    catch (e) { return window.poki.toast(e.code === 'permission-denied' ? 'Kode salah. Riwayat tidak dihapus.' : 'Gagal. Cek internet.'); }
    try {
      for (let i = 0; i < daftarHapus.length; i += 10) {
        const b = db().batch();
        daftarHapus.slice(i, i + 10).forEach(r => b.delete(db().doc(`riwayat/${r.id}`)));
        await b.commit();
      }
      window.poki.toast(`${daftarHapus.length} riwayat dihapus.`);
    } catch (e) { window.poki.toast('Gagal menghapus riwayat.'); }
    db().doc(`kodeRiwayat/${saya.uid}`).delete().catch(() => {});
    muat();
  }

  $('view-riwayat').addEventListener('input', e => { if (e.target.id === 'rwCari') tampil(); });
  $('view-riwayat').addEventListener('change', e => { if (e.target.id === 'rwAksi' || e.target.id === 'rwPelaku') tampil(); });
  $('view-riwayat').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'rwMuat') muat();
    else if (b.id === 'rwHapusSemua') hapusRiwayat(tampil());
    else if (b.dataset.rwHapus) hapusRiwayat(daftar.filter(r => r.id === b.dataset.rwHapus));
  });

  document.addEventListener('poki-masuk', e => {
    saya = e.detail;
    $('navRiwayat').hidden = !BOS.includes(saya?.role);
    $('view-riwayat').innerHTML = ''; daftar = [];
    muat();
  });
  window.addEventListener('hashchange', muat);
})();
