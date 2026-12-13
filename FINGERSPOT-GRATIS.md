# Sambungan Fingerspot, versi gratis (tanpa kartu kredit)

Alur: mesin Fingerspot → server Fingerspot → **Cloudflare Worker** (gratis) → Firestore (paket Spark, gratis) → Profil Owner.
Tidak perlu paket Blaze dan tidak perlu menginstal apa pun di laptop. Semua lewat browser.

Folder `functions/` dari jawaban sebelumnya TIDAK dipakai lagi. Abaikan.

## Bagian A. Kunci akses Firebase (gratis)
1. Firebase Console → proyek Poki Collections → ikon ⚙ → **Project settings** → tab **Service accounts**.
2. Klik **Generate new private key** → file `.json` terunduh.
3. Simpan baik-baik. File ini punya akses penuh ke database. **Jangan upload ke GitHub, jangan dikirim ke siapa pun.**

## Bagian B. Pasang penerima di Cloudflare (gratis)
1. Daftar di https://dash.cloudflare.com/sign-up (email saja).
2. Menu **Workers & Pages** → **Create** → **Create Worker** → beri nama `poki-fingerspot` → **Deploy**.
3. Klik **Edit code**, hapus isinya, tempel seluruh isi `worker.js`, lalu **Deploy**.
4. Buka Worker itu → **Settings** → **Variables and Secrets** → **Add**, tambahkan dua variabel bertipe **Secret**:
   - `FINGERSPOT_KEY` : teks acak panjang buatan Anda sendiri (huruf dan angka saja, mis. 30 karakter).
   - `SA_JSON` : buka file `.json` dari Bagian A dengan Notepad, salin SELURUH isinya, tempel.
   Lalu **Deploy** lagi.
5. Catat alamat Worker (di halaman Worker), bentuknya `https://poki-fingerspot.NAMAANDA.workers.dev`.

Nama menu di Cloudflare bisa sedikit berbeda dari tulisan di atas.

## Bagian C. Sambungkan ke Fingerspot
Di portal developer.fingerspot.io, ubah **Webhook URL** mesin menjadi:

    https://poki-fingerspot.NAMAANDA.workers.dev/?key=ISI_FINGERSPOT_KEY

## Bagian D. Aplikasi
1. Firebase Console → Firestore Database → **Rules** → tempel isi `firestore.rules` → **Publish**.
2. Ganti `karyawan.js`, `index.html`, `sw.js` di proyek, upload ke GitHub, lalu hard refresh.
3. Profil (Owner) → Karyawan → Kelola → isi **PIN fingerprint** (nomor ID karyawan di mesin) → Simpan.

## Bagian E. Tes
Dari laptop (Command Prompt), pakai PIN yang BELUM dipetakan agar absensi asli tidak terisi:

    curl -X POST "https://poki-fingerspot.NAMAANDA.workers.dev/?key=ISI_FINGERSPOT_KEY" -H "content-type: application/json" -d "{\"type\":\"attlog\",\"cloud_id\":\"TES\",\"data\":{\"pin\":\"999\",\"scan\":\"2026-12-13 08:00\",\"verify\":\"1\",\"status_scan\":\"0\"}}"

Jawaban `{"ok":true,"simpan":1}` berarti sambungan Cloudflare → Firestore berhasil.
Ganti tanggalnya dengan hari ini, lalu cek kartu "Absen fingerprint" di Profil Owner. Setelah itu scan jari asli di mesin.
Data tes bisa dihapus lewat Firebase Console (koleksi `fingerlog`).

## Batas gratis
- Cloudflare Workers gratis: 100.000 permintaan per hari. Satu scan = satu permintaan.
- Firestore Spark punya kuota baca/tulis harian gratis; untuk puluhan karyawan jauh dari habis.
