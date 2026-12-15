/* Sinkronisasi data Poki ke Firestore (koleksi "bisnis").
   Sebelumnya Kalkulator, Rules, Data Barang, PO, Database Produk, Retur, Penjualan, Scan Barang, dan Profil usaha
   hanya ada di localStorage tiap browser, sehingga HP dan laptop berbeda. Sekarang semuanya disalin ke Firestore
   dan diperbarui langsung di semua perangkat yang login. */
(() => {
  const $ = id => document.getElementById(id);
  const POTONG = 250000;          // karakter per dokumen (batas dokumen Firestore ±1 MiB)
  const TUNDA = 400;              // ms menunggu ketikan berhenti sebelum mengirim
  const K_ANTRI = 'poki-sync-antri', K_PERNAH = 'poki-sync-pernah', K_DASAR = 'poki-sync-dasar';
  const NAMA = { 'poki-rules-v2': 'Rules', 'poki-kategori': 'Kategori', 'poki-data': 'Data Barang', 'poki-po': 'Pembuatan PO', 'poki-db': 'Database Produk',
    'poki-admin': 'Profil usaha', 'poki-retur': 'Retur', 'poki-po-seri': 'Nomor PO', 'poki-jual': 'Penjualan', 'poki-scan-barang': 'Scan Barang' };

  let saya = null, stop = null, aktif = false, menerapkan = false, awal = true, terakhir = null, kerja = Promise.resolve();
  const nCloud = new Map(), tunda = new Map(), olehCloud = new Map();
  let cloudAkhir = new Map();

  const col = () => firebase.firestore().collection('bisnis');
  const kunci = () => window.pokiData?.kunci || [];
  const lokal = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const simpanLokal = (k, t) => { try { localStorage.setItem(k, t); return true; } catch (e) { return false; } };
  const antri = () => { try { return new Set(JSON.parse(localStorage.getItem(K_ANTRI)) || []); } catch (e) { return new Set(); } };
  const simpanAntri = s => { try { localStorage.setItem(K_ANTRI, JSON.stringify([...s])); } catch (e) { /* abaikan */ } };
  // id data yang terakhir sama dengan cloud: yang hilang dari perangkat ini sesudahnya berarti sengaja dihapus di sini
  const dasar = () => { try { return JSON.parse(localStorage.getItem(K_DASAR)) || {}; } catch (e) { return {}; } };
  const catatDasar = (k, teks) => {
    try { const v = JSON.parse(teks); if (!punyaId(v)) return; const d = dasar(); d[k] = v.map(x => String(x.id)); localStorage.setItem(K_DASAR, JSON.stringify(d)); } catch (e) { /* abaikan */ }
  };
  const jam = d => d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

  function status(t, jenis = '') {
    const el = $('adSinkron');
    if (el) { el.textContent = t; el.className = 'notice ' + jenis; }
  }
  function tampil() {
    if (!aktif) return;
    const u = firebase.auth().currentUser, proyek = firebase.app().options.projectId;
    status(`☁️ Tersinkron ke Firestore. Login: ${u?.email || 'Developer (anonim)'} · Proyek Firebase: ${proyek}${terakhir ? ` · terakhir ${jam(terakhir)}` : ''}`, 'sukses');
  }

  // ---- membaca / menulis ke cloud (data besar dipecah jadi beberapa dokumen) ----
  function kumpulkan(snap) {
    const meta = new Map(), potong = new Map();
    snap.forEach(d => {
      const i = d.id.indexOf('~');
      if (i < 0) { meta.set(d.id, d.data()); olehCloud.set(d.id, d.data().oleh || ''); }
      else {
        const k = d.id.slice(0, i);
        if (!potong.has(k)) potong.set(k, []);
        potong.get(k)[+d.id.slice(i + 1)] = d.data().s;
      }
    });
    const out = new Map();
    for (const [k, m] of meta) {
      const p = potong.get(k) || [], n = m.n || 0;
      nCloud.set(k, n);
      if (n && Array.from({ length: n }, (_, i) => typeof p[i] === 'string').every(Boolean)) out.set(k, p.slice(0, n).join(''));
    }
    return out;
  }

  /* Menggabungkan data perangkat ini dengan isi cloud TERBARU sebelum menulis, supaya yang diinput akun lain tidak tertimpa.
     Hanya daftar bernomor id (Data Barang, PO, Produk, Retur, Penjualan, Scan) yang digabung; data lain tetap yang terakhir menyimpan. */
  function gabungKirim(k, lokalTeks, cloudTeks) {
    if (cloudTeks == null || cloudTeks === lokalTeks) return lokalTeks;
    let a, b;
    try { a = JSON.parse(lokalTeks); b = JSON.parse(cloudTeks); } catch (e) { return lokalTeks; }
    if (k === 'poki-po-seri') { const g = gabung(k, a, b, true); return g === undefined ? lokalTeks : JSON.stringify(g); }
    if (!(punyaId(a) && punyaId(b))) return lokalTeks;
    const idA = new Set(a.map(x => String(x.id))), dihapus = new Set((dasar()[k] || []).filter(i => !idA.has(i)));
    return JSON.stringify(gabung(k, a, b, true).filter(x => idA.has(String(x.id)) || !dihapus.has(String(x.id))));
  }

  async function kirim(k, teks) {
    const f = firebase.firestore();
    const hasil = await f.runTransaction(async tx => {
      const meta = await tx.get(col().doc(k)), n0 = meta.exists ? meta.data().n || 0 : 0;
      let cloudTeks = null;
      if (n0) {
        const ps = await Promise.all(Array.from({ length: n0 }, (_, i) => tx.get(col().doc(`${k}~${i}`))));
        if (ps.every(p => p.exists)) cloudTeks = ps.map(p => p.data().s).join('');
      }
      const akhir = gabungKirim(k, teks, cloudTeks), bagian = [];
      for (let i = 0; i < akhir.length; i += POTONG) bagian.push(akhir.slice(i, i + POTONG));
      if (!bagian.length) bagian.push('');
      bagian.forEach((s, i) => tx.set(col().doc(`${k}~${i}`), { s }));
      for (let i = bagian.length; i < n0; i++) tx.delete(col().doc(`${k}~${i}`));
      tx.set(col().doc(k), { n: bagian.length, oleh: saya?.nama || '', waktu: firebase.firestore.FieldValue.serverTimestamp() });
      return { akhir, n: bagian.length };
    });
    nCloud.set(k, hasil.n);
    return hasil.akhir;
  }

  async function kirimKunci(k) {
    tunda.delete(k);
    const teks = lokal(k);
    if (teks == null || !aktif) return;
    try {
      const akhir = await kirim(k, teks);
      if (akhir !== teks && lokal(k) === teks && simpanLokal(k, akhir)) { // ada data akun lain yang ikut tergabung
        menerapkan = true;
        try { window.pokiData?.muatUlang(); } finally { menerapkan = false; }
        window.poki?.toast('Data dari akun lain digabung dengan data Anda.');
      }
      if (lokal(k) === akhir) { const a = antri(); a.delete(k); simpanAntri(a); catatDasar(k, akhir); }
      terakhir = new Date(); tampil();
    } catch (e) {
      status(e.code === 'permission-denied' ? 'Ditolak Firestore. Publish firestore.rules terbaru dulu (lihat README).' : 'Gagal mengirim ke cloud. Akan dicoba lagi saat ada perubahan atau tekan Sinkronkan sekarang.', 'error');
    }
  }

  // dipanggil script.js setiap kali data disimpan
  window.pokiTulis = k => {
    if (menerapkan || !kunci().includes(k)) return;
    const a = antri(); a.add(k); simpanAntri(a);
    if (!aktif) return;
    clearTimeout(tunda.get(k));
    tunda.set(k, setTimeout(() => kirimKunci(k), TUNDA));
  };

  // ---- menggabungkan data perangkat dan cloud tanpa menghilangkan apa pun ----
  const punyaId = v => Array.isArray(v) && v.every(x => x && typeof x === 'object' && x.id != null);
  function gabung(k, a, b, lokalMenang) {
    if (Array.isArray(a) && Array.isArray(b)) {
      if (a.every(x => typeof x === 'string') && b.every(x => typeof x === 'string')) return [...new Set([...b, ...a])];
      if (punyaId(a) && punyaId(b)) {
        const idA = new Map(a.map(x => [String(x.id), x])), idB = new Set(b.map(x => String(x.id)));
        return [...a.filter(x => !idB.has(String(x.id))), ...b.map(x => lokalMenang && idA.has(String(x.id)) ? idA.get(String(x.id)) : x)];
      }
    }
    if (k === 'poki-po-seri' && a && b && typeof a === 'object' && typeof b === 'object') {
      const o = { ...b };
      for (const s in a) o[s] = Math.max(o[s] || 0, a[s] || 0);
      return o;
    }
    return undefined; // tidak bisa digabung otomatis
  }

  async function cocokkan(cloud, paksaGabung = false) {
    const pernah = lokal(K_PERNAH) === '1' && !paksaGabung, a = antri(), ubah = [], naik = [];
    for (const k of kunci()) {
      const l = lokal(k), c = cloud.get(k);
      if (c == null && l == null) continue;
      if (c == null) { naik.push(k); continue; }
      if (l === c) { a.delete(k); catatDasar(k, c); continue; }
      if (l == null) { simpanLokal(k, c); catatDasar(k, c); ubah.push(k); continue; }
      const kotor = a.has(k);
      if (pernah && !kotor) { simpanLokal(k, c); catatDasar(k, c); ubah.push(k); continue; } // cloud lebih baru
      let x, y;
      try { x = JSON.parse(l); y = JSON.parse(c); } catch (e) { x = y = undefined; }
      let g = x === undefined ? undefined : gabung(k, x, y, kotor);
      if (g === undefined) {
        const pakaiCloud = await window.poki.popTanya(`Data "${NAMA[k] || k}" di perangkat ini berbeda dengan di cloud. Pakai data dari cloud? (Batal = pakai milik perangkat ini, cloud diperbarui.)`);
        g = pakaiCloud ? y : x;
      }
      const t = JSON.stringify(g);
      if (t !== l) { simpanLokal(k, t); ubah.push(k); }
      if (t !== c) naik.push(k);
      else { a.delete(k); catatDasar(k, c); }
    }
    simpanAntri(a);
    simpanLokal(K_PERNAH, '1');
    for (const k of naik) await kirimKunci(k);
    if (ubah.length) { menerapkan = true; try { window.pokiData?.muatUlang(); } finally { menerapkan = false; } }
    terakhir = new Date(); tampil();
    return ubah.length;
  }

  function terapkanPerubahan(cloud) {
    const a = antri(), ubah = [];
    for (const k of kunci()) {
      const c = cloud.get(k);
      if (c == null || c === lokal(k) || tunda.has(k)) continue;
      if (a.has(k)) { kirimKunci(k); continue; } // ada perubahan lokal yang belum terkirim: gabungkan dengan cloud, jangan diabaikan
      if (simpanLokal(k, c)) { catatDasar(k, c); ubah.push(k); }
    }
    if (ubah.length) {
      menerapkan = true;
      try { window.pokiData?.muatUlang(); } finally { menerapkan = false; }
      const siapa = [...new Set(ubah.map(k => olehCloud.get(k)).filter(Boolean))];
      window.poki?.toast(`Data diperbarui${siapa.length ? ' oleh ' + siapa.join(', ') : ' dari perangkat lain'}: ${ubah.map(k => NAMA[k] || k).join(', ')}`);
    }
    terakhir = new Date(); tampil();
  }

  function berhenti() {
    stop?.(); stop = null; aktif = false; awal = true;
    tunda.forEach(clearTimeout); tunda.clear();
    cloudAkhir = new Map();
  }

  function mulai(p) {
    berhenti();
    saya = p;
    if (!p || p.role === 'Customer' || !window.firebase?.apps?.length) {
      status(p ? 'Akun Customer tidak memakai data usaha.' : 'Belum masuk. Data hanya tersimpan di perangkat ini.');
      return;
    }
    status('Menyambung ke cloud…');
    aktif = true;
    stop = col().onSnapshot(snap => {
      if (snap.metadata.hasPendingWrites) return; // gema dari tulisan kita sendiri
      const cloud = kumpulkan(snap);
      cloudAkhir = cloud;
      kerja = kerja.then(async () => {
        try { if (awal) { awal = false; await cocokkan(cloud); } else terapkanPerubahan(cloud); }
        catch (e) { status('Sinkronisasi gagal: ' + (e.message || e.code), 'error'); }
      });
    }, e => {
      aktif = false;
      status(e.code === 'permission-denied'
        ? 'Ditolak Firestore. Publish firestore.rules terbaru (ada aturan baru untuk koleksi "bisnis"), atau akun ini belum diberi akses menu.'
        : 'Gagal tersambung ke cloud. Cek internet.', 'error');
    });
  }

  // ---- dipakai tombol di Profil & Backup ----
  window.pokiSinkron = {
    sekarang: () => { if (!aktif) return window.poki.toast('Belum tersambung ke cloud.'); kerja = kerja.then(() => cocokkan(cloudAkhir, true)).catch(e => status('Sinkronisasi gagal: ' + (e.message || e.code), 'error')); return kerja; },
    // setelah Pulihkan dari file: kirim isi perangkat ini ke cloud lebih dulu
    async kirimSemua() { if (!aktif) return; for (const k of kunci()) if (lokal(k) != null) await kirimKunci(k); },
    // Hapus semua data: salinan cloud ikut dihapus, kalau tidak data akan kembali saat login berikutnya
    async hapusSemua() {
      if (!aktif) return;
      const snap = await col().get(), b = firebase.firestore().batch();
      snap.forEach(d => b.delete(d.ref));
      await b.commit();
    }
  };

  document.addEventListener('click', e => { if (e.target.closest('#btnSinkron')) window.pokiSinkron.sekarang(); });
  document.addEventListener('poki-masuk', e => mulai(e.detail));
})();
