/* Login Poki (Firebase Authentication + Firestore) */
(() => {
  const $ = id => document.getElementById(id);
  const SESI = 'poki-sesi';
  const STAF = ['Admin', 'Packing', 'Gudang'];
  let daftar = false, sibuk = false, auth, db;
  const CFG = window.FIREBASE_CONFIG || {};
  const pesan = (t, jenis = 'gagal') => {
    $('lgPesan').textContent = t ? `${{ gagal: '😿', sukses: '🎉', proses: '⏳' }[jenis]} ${t}` : '';
    $('lgPesan').className = `notice status ${jenis}`;
    if (t) $('lgPesan').scrollIntoView({ block: 'nearest' });
  };
  // Firestore yang belum dibuat membuat permintaan menggantung: batasi 15 detik
  const batas = janji => Promise.race([janji, new Promise((_, no) => setTimeout(() => no({ code: 'waktu-habis' }), 15000))]);
  const masuk = p => {
    const pelanggan = p?.role === 'Customer';
    document.body.classList.toggle('pelanggan', pelanggan);
    if (pelanggan) location.hash = 'toko';
    else if (location.hash === '#toko' && p) location.hash = 'hitung';
    document.body.classList.remove('terkunci');
    pesan('');
    document.dispatchEvent(new CustomEvent('poki-masuk', { detail: p }));
    if (p) window.poki?.toast(`Berhasil masuk. Halo, ${p.nama.split(' ')[0]}! 🐾`);
    $('btnProfil').hidden = !p;
  };
  const kunci = () => {
    document.body.classList.add('terkunci'); document.body.classList.remove('pelanggan'); $('btnProfil').hidden = true;
    document.dispatchEvent(new CustomEvent('poki-masuk', { detail: null }));
  };
  window.addEventListener('hashchange', () => { if (document.body.classList.contains('pelanggan') && !['#toko', '#profil'].includes(location.hash)) location.hash = 'toko'; });

  $('lgNama').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase(); });
  $('lgUser').addEventListener('input', e => { e.target.value = e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ''); });
  $('btnMata').addEventListener('click', () => {
    const lihat = $('lgPass').type === 'password';
    $('lgPass').type = lihat ? 'text' : 'password';
    $('btnMata').setAttribute('aria-pressed', String(lihat));
    $('btnMata').setAttribute('aria-label', lihat ? 'Sembunyikan password' : 'Tampilkan password');
  });
  const cekOwner = () => { $('lgKodeBox').hidden = !(daftar && $('lgRole').value === 'Owner'); };
  $('lgRole').addEventListener('change', cekOwner);
  $('btnGanti').addEventListener('click', () => {
    daftar = !daftar;
    document.querySelectorAll('.daftar').forEach(x => { x.hidden = !daftar; });
    $('loginJudul').textContent = daftar ? 'Buat akun' : 'Masuk ke Poki';
    $('btnLogin').textContent = daftar ? 'Daftar' : 'Masuk';
    $('btnGanti').textContent = daftar ? 'Sudah punya akun? Masuk' : 'Belum punya akun? Daftar';
    cekOwner(); pesan('');
  });

  const GALAT = {
    'auth/email-already-in-use': 'Username sudah dipakai.',
    'auth/invalid-credential': 'Username atau password salah.',
    'auth/network-request-failed': 'Tidak ada koneksi internet.',
    'auth/too-many-requests': 'Terlalu banyak percobaan. Coba lagi nanti.',
    'permission-denied': 'Ditolak Firestore. Cek kode Owner dan pastikan Rules terbaru sudah di-Publish.',
    'auth/operation-not-allowed': 'Email/Password belum diaktifkan di Firebase Authentication.',
    'auth/unauthorized-domain': 'Domain ini belum ditambahkan di Authorized domains.',
    'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'apiKey di firebase-config.js salah.',
    'auth/configuration-not-found': 'Authentication belum diaktifkan di Firebase.',
    'waktu-habis': 'Server tidak merespons. Cek internet dan pastikan Firestore Database sudah dibuat.'
  };

  $('loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (sibuk) return;
    if (!auth) return pesan('Firebase belum siap. Cek isi firebase-config.js dan koneksi internet.');
    const user = $('lgUser').value, pass = $('lgPass').value, nama = $('lgNama').value.trim().toUpperCase(), role = $('lgRole').value, kode = $('lgKode').value;
    if (!user || pass.length < 6) return pesan('Isi username dan password (minimal 6 karakter).');
    if (daftar && !nama) return pesan('Isi nama.');
    if (daftar && role === 'Owner' && !/^\d{6}$/.test(kode)) return pesan('Masukkan 6 angka kode Owner.');
    const email = `${user}@poki.app`; // username disimpan sebagai email semu
    sibuk = true; $('btnLogin').disabled = true; pesan(daftar ? 'Sedang mendaftarkan akun…' : 'Sedang masuk…', 'proses');
    let baru;
    try {
      if (daftar) {
        baru = (await batas(auth.createUserWithEmailAndPassword(email, pass))).user;
        if (role === 'Owner') await batas(db.doc(`ownerClaims/${baru.uid}`).set({ kode }));
        const staf = STAF.includes(role);
        await batas(db.doc(`users/${baru.uid}`).set({ nama, username: user, role, ...(staf ? { disetujui: false } : {}) }));
        sibuk = false;
        if (staf) {
          // karyawan baru belum boleh masuk sebelum di-ACC Owner
          await auth.signOut();
          $('btnGanti').click(); // kembali ke form Masuk
          pesan('Pendaftaran berhasil. Akun menunggu ACC Owner, setelah itu baru bisa masuk.', 'sukses');
        } else {
          pesan('Akun berhasil dibuat!', 'sukses');
          await muatProfil(baru); // Customer langsung masuk ke halaman belanja
        }
      } else {
        sibuk = false;
        await batas(auth.signInWithEmailAndPassword(email, pass));
      }
      $('lgPass').value = $('lgKode').value = '';
    } catch (err) {
      if (baru) await baru.delete().catch(() => {});
      pesan(GALAT[err.code] || `Gagal: ${err.code || err.message}`);
    }
    sibuk = false; $('btnLogin').disabled = false;
  });

  async function muatProfil(u) {
    let p = null;
    try { p = JSON.parse(localStorage.getItem(SESI)); } catch (e) { /* abaikan */ }
    if (p?.uid !== u.uid) p = null;
    try {
      const d = await batas(db.doc(`users/${u.uid}`).get());
      p = d.exists ? { ...d.data(), uid: u.uid } : null;
    } catch (e) { /* offline: pakai sesi tersimpan */ }
    if (p?.aktif === false) { await auth.signOut(); return pesan('Akses akun ini sudah dicabut oleh Owner.'); }
    if (p && STAF.includes(p.role) && p.disetujui === false) { await auth.signOut(); return pesan('Akun ini belum di-ACC Owner. Tunggu persetujuan Owner, lalu masuk lagi.'); }
    if (!p) { await auth.signOut(); return pesan('Profil akun tidak ditemukan. Akun ini mungkin sudah dihapus Owner, atau Firestore/Rules belum siap.'); }
    try { localStorage.setItem(SESI, JSON.stringify(p)); } catch (e) { /* abaikan */ }
    masuk(p);
  }

  $('btnGembok').addEventListener('click', async () => {
    if (sibuk) return;
    if (!auth) return pesan('Firebase belum siap.');
    const kode = await window.poki.popMinta('Masukkan 6 angka kode Developer', 'password');
    if (kode === null) return;
    sibuk = true; pesan('Membuka kunci…', 'proses');
    let u;
    try {
      u = (await batas(auth.signInAnonymously())).user;
      await batas(db.doc(`ownerClaims/${u.uid}`).set({ kode }));
      await batas(db.doc(`users/${u.uid}`).set({ nama: 'DEVELOPER', username: 'developer', role: 'Developer' }));
      await muatProfil(u);
    } catch (err) {
      if (u) await u.delete().catch(() => {});
      pesan(err.code === 'auth/admin-restricted-operation' ? 'Aktifkan provider Anonymous di Firebase Authentication.' : GALAT[err.code] || `Gagal: ${err.code}`);
    }
    sibuk = false;
  });
  $('btnLewati').addEventListener('click', () => masuk(null));

  const muat = n => new Promise((ok, gagal) => document.head.append(Object.assign(document.createElement('script'),
    { src: `https://www.gstatic.com/firebasejs/10.12.2/firebase-${n}-compat.js`, onload: ok, onerror: gagal })));

  (async () => {
    if (!CFG.apiKey) { $('btnLewati').hidden = false; return pesan('Firebase belum disambungkan.'); }
    try {
      await muat('app'); await muat('auth'); await muat('firestore');
      firebase.initializeApp(CFG);
      auth = firebase.auth(); db = firebase.firestore();
      auth.onAuthStateChanged(u => { if (!u) kunci(); else if (!sibuk) muatProfil(u); });
    } catch (e) { pesan('Firebase gagal dimuat. Cek internet lalu muat ulang.'); }
  })();
})();