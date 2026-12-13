// Penerima webhook Fingerspot (fingerspot.io) -> Firestore Poki Collections
const crypto = require('crypto');
const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const admin = require('firebase-admin');
const { bacaScan, gabung } = require('./waktu');

admin.initializeApp();
const db = admin.firestore();
const KUNCI = defineSecret('FINGERSPOT_KEY');

const sama = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

async function catat(cloud, d) {
  const pin = String(d.pin ?? '').trim();
  const w = bacaScan(d.scan);
  if (!pin || !w) return false;
  const ts = admin.firestore.Timestamp.fromMillis(w.ms);

  const peg = (await db.doc(`fingerPin/${pin}`).get()).data() || null;
  // id tetap -> kiriman ulang dari Fingerspot tidak membuat data dobel
  await db.doc(`fingerlog/${cloud}_${pin}_${String(d.scan).replace(/\D/g, '')}`).set({
    cloud_id: cloud, pin, scan: String(d.scan).trim(), tgl: w.tgl,
    verify: String(d.verify ?? ''), status_scan: String(d.status_scan ?? ''),
    uid: peg?.uid || null, nama: peg?.nama || null,
    diterima: admin.firestore.FieldValue.serverTimestamp()
  });

  // sinkron ke absensi supaya kalender, jam kerja, dan gaji ikut terisi
  if (peg?.uid) {
    const ref = db.doc(`absensi/${peg.uid}/hari/${w.tgl}`);
    await db.runTransaction(async t => {
      const a = (await t.get(ref)).data() || {};
      const g = gabung(a.masuk?.toMillis(), a.pulang?.toMillis(), w.ms);
      const isi = { tgl: w.tgl, masuk: admin.firestore.Timestamp.fromMillis(g.masuk) };
      if (g.pulang) isi.pulang = admin.firestore.Timestamp.fromMillis(g.pulang);
      t.set(ref, isi, { merge: true });
    });
  }
  return true;
}

exports.fingerspot = onRequest({ region: 'asia-southeast2', secrets: [KUNCI], maxInstances: 5 }, async (req, res) => {
  if (req.method !== 'POST') return res.status(405).send('POST saja');
  if (!sama(req.query.key || '', KUNCI.value())) return res.status(401).send('ditolak');
  const b = req.body || {};
  if (b.type !== 'attlog') return res.status(200).json({ ok: true, diabaikan: b.type || null });
  try {
    const daftar = Array.isArray(b.data) ? b.data : [b.data || {}];
    let simpan = 0;
    for (const d of daftar) if (await catat(String(b.cloud_id || 'mesin'), d)) simpan++;
    res.status(200).json({ ok: true, simpan });
  } catch (e) {
    console.error(e);
    res.status(500).send('gagal'); // Fingerspot bisa mengirim ulang
  }
});
