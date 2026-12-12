/* Login Poki (Firebase Authentication + Firestore) */
// 1) TEMPEL konfigurasi dari Firebase Console di sini
const firebaseConfig = {
  apiKey: "AIzaSyBkZfuBpsFiFCJ8pLWRy_Ow0KcUKP-FIb0",
  authDomain: "poki-collections.firebaseapp.com",
  projectId: "poki-collections",
  storageBucket: "poki-collections.firebasestorage.app",
  messagingSenderId: "376421079629",
  appId: "1:376421079629:web:c64325b54ddefe6eb99a04"
};

(() => {
  const $ = id => document.getElementById(id);
  const SESI = 'poki-sesi';
  let daftar = false, sibuk = false, auth, db;
  const pesan = t => { $('lgPesan').textContent = t; };
  const masuk = p => {
    document.body.classList.remove('terkunci');
    $('btnKeluar').hidden = !p;
    if (p) $('btnKeluar').textContent = `Keluar (${p.nama.split(' ')[0]}, ${p.role})`;
  };
  const kunci = () => { document.body.classList.add('terkunci'); $('btnKeluar').hidden = true; };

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
    'permission-denied': 'Kode Owner salah atau Rules Firestore belum dipasang.'
  };

  $('loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (!auth || sibuk) return;
    const user = $('lgUser').value, pass = $('lgPass').value, nama = $('lgNama').value.trim().toUpperCase(), role = $('lgRole').value, kode = $('lgKode').value;
    if (!user || pass.length < 6) return pesan('Isi username dan password (minimal 6 karakter).');
    if (daftar && !nama) return pesan('Isi nama.');
    if (daftar && role === 'Owner' && !/^\d{6}$/.test(kode)) return pesan('Masukkan 6 angka kode Owner.');
    const email = `${user}@poki.app`; // username disimpan sebagai email semu
    sibuk = true; $('btnLogin').disabled = true; pesan('');
    let baru;
    try {
      if (daftar) {
        baru = (await auth.createUserWithEmailAndPassword(email, pass)).user;
        if (role === 'Owner') await db.doc(`ownerClaims/${baru.uid}`).set({ kode });
        await db.doc(`users/${baru.uid}`).set({ nama, username: user, role });
        sibuk = false;
        await muatProfil(baru);
      } else {
        sibuk = false;
        await auth.signInWithEmailAndPassword(email, pass);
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
      const d = await db.doc(`users/${u.uid}`).get();
      p = d.exists ? { ...d.data(), uid: u.uid } : null;
    } catch (e) { /* offline: pakai sesi tersimpan */ }
    if (!p) { pesan('Profil akun tidak ditemukan.'); return auth.signOut(); }
    try { localStorage.setItem(SESI, JSON.stringify(p)); } catch (e) { /* abaikan */ }
    masuk(p);
  }

  $('btnKeluar').addEventListener('click', () => { if (confirm('Keluar dari akun?')) auth.signOut(); });
  $('btnLewati').addEventListener('click', () => masuk(null));

  const muat = n => new Promise((ok, gagal) => document.head.append(Object.assign(document.createElement('script'),
    { src: `https://www.gstatic.com/firebasejs/10.12.2/firebase-${n}-compat.js`, onload: ok, onerror: gagal })));

  (async () => {
    if (!FIREBASE_CONFIG.apiKey) { $('btnLewati').hidden = false; return pesan('Firebase belum disambungkan.'); }
    try {
      await muat('app'); await muat('auth'); await muat('firestore');
      firebase.initializeApp(FIREBASE_CONFIG);
      auth = firebase.auth(); db = firebase.firestore();
      auth.onAuthStateChanged(u => { if (!u) kunci(); else if (!sibuk) muatProfil(u); });
    } catch (e) { pesan('Firebase gagal dimuat. Cek internet lalu muat ulang.'); }
  })();
})();
