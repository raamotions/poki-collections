// Penerima webhook Fingerspot di Cloudflare Workers (paket gratis) -> Firestore Poki Collections
// Rahasia yang diisi di dashboard Cloudflare: FINGERSPOT_KEY (teks acak) dan SA_JSON (isi file kunci service account Firebase)

const POLA = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/;
let cache = { token: '', exp: 0 };

// "2026-12-13 08:01" (jam lokal mesin, dianggap WIB) -> { tgl, ms }
function bacaScan(teks) {
  const m = POLA.exec(String(teks || '').trim());
  if (!m) return null;
  const ms = Date.parse(`${m[1]}T${m[2]}:00+07:00`);
  return Number.isFinite(ms) ? { tgl: m[1], ms } : null;
}

// masuk = waktu paling awal, pulang = paling akhir (jika selisih minimal 2 menit)
function gabung(masukMs, pulangMs, ms) {
  const semua = [masukMs, pulangMs, ms].filter(Number.isFinite);
  const awal = Math.min(...semua), akhir = Math.max(...semua);
  return { masuk: awal, pulang: akhir - awal >= 120000 ? akhir : null };
}

function sama(a, b) {
  a = String(a); b = String(b);
  let beda = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) beda |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return beda === 0;
}

const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uTeks = s => b64u(new TextEncoder().encode(s));

async function ambilToken(sa) {
  if (cache.token && Date.now() < cache.exp - 60000) return cache.token;
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s/g, '')), c => c.charCodeAt(0));
  const kunci = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const iat = Math.floor(Date.now() / 1000);
  const isi = `${b64uTeks(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64uTeks(JSON.stringify({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 }))}`;
  const tanda = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kunci, new TextEncoder().encode(isi));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${isi}.${b64u(tanda)}` }) });
  if (!r.ok) throw new Error('token ' + r.status);
  const j = await r.json();
  cache = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return cache.token;
}

async function fs(sa, method, path, body, query = '') {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)/documents/${path}${query}`, {
    method, headers: { authorization: `Bearer ${await ambilToken(sa)}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  if (method === 'GET' && r.status === 404) return null;
  if (!r.ok) throw new Error(`firestore ${r.status}`);
  return r.json();
}

const teks = v => v == null ? { nullValue: null } : { stringValue: String(v) };
const waktu = ms => ({ timestampValue: new Date(ms).toISOString() });
const msDari = f => f?.timestampValue ? Date.parse(f.timestampValue) : undefined;
const aman = s => String(s ?? '').trim();

async function catat(sa, cloud, d) {
  const pin = aman(d.pin), w = bacaScan(d.scan);
  if (!/^[\w-]{1,20}$/.test(pin) || !w) return false;
  const peg = (await fs(sa, 'GET', `fingerPin/${pin}`))?.fields;
  const uid = peg?.uid?.stringValue || null;
  // id tetap -> kiriman ulang tidak membuat data dobel
  await fs(sa, 'PATCH', `fingerlog/${cloud}_${pin}_${aman(d.scan).replace(/\D/g, '')}`, { fields: {
    cloud_id: teks(cloud), pin: teks(pin), scan: teks(aman(d.scan)), tgl: teks(w.tgl), verify: teks(d.verify ?? ''), status_scan: teks(d.status_scan ?? ''),
    uid: teks(uid), nama: teks(peg?.nama?.stringValue || null), diterima: waktu(Date.now()) } });
  if (uid) { // sinkron ke absensi supaya kalender, jam kerja, dan gaji ikut terisi
    const path = `absensi/${uid}/hari/${w.tgl}`, ada = (await fs(sa, 'GET', path))?.fields || {};
    const g = gabung(msDari(ada.masuk), msDari(ada.pulang), w.ms);
    const isi = { tgl: teks(w.tgl), masuk: waktu(g.masuk) };
    if (g.pulang) isi.pulang = waktu(g.pulang);
    await fs(sa, 'PATCH', path, { fields: isi }, '?' + Object.keys(isi).map(k => `updateMask.fieldPaths=${k}`).join('&'));
  }
  return true;
}

export default {
  async fetch(req, env) {
    if (req.method !== 'POST') return new Response('POST saja', { status: 405 });
    if (!env.FINGERSPOT_KEY || !sama(new URL(req.url).searchParams.get('key') || '', env.FINGERSPOT_KEY)) return new Response('ditolak', { status: 401 });
    let b;
    try { b = await req.json(); } catch (e) { return new Response('JSON salah', { status: 400 }); }
    if (b.type !== 'attlog') return Response.json({ ok: true, diabaikan: b.type || null });
    try {
      const sa = JSON.parse(env.SA_JSON), cloud = aman(b.cloud_id || 'mesin').replace(/[^\w-]/g, '') || 'mesin';
      let simpan = 0;
      for (const d of Array.isArray(b.data) ? b.data : [b.data || {}]) if (await catat(sa, cloud, d)) simpan++;
      return Response.json({ ok: true, simpan });
    } catch (e) {
      console.error(e.message);
      return new Response('gagal', { status: 500 }); // Fingerspot bisa mengirim ulang
    }
  }
};
