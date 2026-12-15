/* Denyut aktivitas karyawan: dicatat tiap menit selama web terbuka dan tab terlihat.
   presence/{uid}      -> nama, role, last (terakhir aktif)
   pakai/{uid}/hari/{tgl} -> h00..h23 = jumlah menit aktif pada jam itu (grafik batang per jam)
   Developer dan Owner tidak dicatat; hanya Admin, Packing, Gudang. */
(() => {
  const STAF = ['Admin', 'Packing', 'Gudang'];
  let saya = null, timer = null;
  const denyut = () => {
    if (!saya || document.hidden || !navigator.onLine || !window.firebase?.apps?.length) return;
    const d = new Date(), f = firebase.firestore(), V = firebase.firestore.FieldValue;
    const tgl = d.toLocaleDateString('en-CA'), jam = 'h' + String(d.getHours()).padStart(2, '0');
    const b = f.batch();
    b.set(f.doc(`presence/${saya.uid}`), { nama: saya.nama, role: saya.role, last: V.serverTimestamp() });
    b.set(f.doc(`pakai/${saya.uid}/hari/${tgl}`), { tgl, [jam]: V.increment(1) }, { merge: true });
    b.commit().catch(() => { /* Rules belum di-Publish / offline: abaikan */ });
  };
  document.addEventListener('poki-masuk', e => {
    clearInterval(timer); timer = null;
    saya = e.detail && STAF.includes(e.detail.role) && e.detail.aktif !== false ? e.detail : null;
    if (!saya) return;
    denyut(); timer = setInterval(denyut, 60000);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) denyut(); });
})();
