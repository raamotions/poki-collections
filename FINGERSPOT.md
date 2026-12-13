# Sambungan Fingerspot → Poki Collections

Alur: mesin Fingerspot → server Fingerspot (fingerspot.io) → webhook (Cloud Function) → Firestore → halaman Profil Owner.
Setiap scan juga mengisi absensi karyawan (masuk = scan paling awal, pulang = scan paling akhir), jadi kalender dan gaji ikut terisi.

## Yang perlu disiapkan
1. Mesin terdaftar di portal https://developer.fingerspot.io (login customer). Catat `cloud_id` mesin.
2. Project Firebase `poki-collections-a0240` dinaikkan ke paket **Blaze** (Cloud Functions tidak jalan di paket gratis Spark).

## Pasang penerima webhook
Di laptop (butuh Node.js 20):

    npm i -g firebase-tools
    firebase login
    firebase init functions        # pilih project poki-collections-a0240, JavaScript
    # ganti isi folder functions/ dengan index.js, waktu.js, package.json dari paket ini
    cd functions && npm install && cd ..
    firebase functions:secrets:set FINGERSPOT_KEY    # isi dengan teks acak panjang (rahasia)
    firebase deploy --only functions

Setelah deploy muncul URL fungsi `fingerspot`.

## Sambungkan ke Fingerspot
Di portal Fingerspot, ubah **Webhook URL** mesin menjadi:

    URL_FUNGSI?key=ISI_FINGERSPOT_KEY

## Aplikasi
1. Publish `firestore.rules` yang baru (Firebase Console → Firestore → Rules).
2. Ganti `karyawan.js`, `index.html`, `sw.js` di folder proyek lalu hard refresh.
3. Profil (Owner) → Karyawan → Kelola → isi **PIN fingerprint** (nomor ID karyawan di mesin) → Simpan.
4. Uji: scan jari di mesin, buka Profil Owner → kartu "Absen fingerprint".

## Catatan
- Scan dari PIN yang belum dipetakan tetap tampil sebagai "PIN n, belum dipetakan". Setelah dipetakan, tampil dengan nama (absensinya mulai terisi untuk scan berikutnya).
- Jam scan dari mesin dianggap WIB.
- Dokumentasi Fingerspot yang saya baca tidak menyebut tanda tangan webhook, jadi pengamanannya memakai `key` rahasia di URL. Jangan bagikan URL itu.
