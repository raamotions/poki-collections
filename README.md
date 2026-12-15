# Poki Collections — Kalkulator HPP

Menghitung HPP produk impor (makanan & aksesoris anjing), pembagian biaya forwarder, dan saran harga jual. Data usaha disimpan di browser dan otomatis disalin ke Firestore saat login, sehingga HP dan laptop sama.

## Menjalankan
- **Laptop (cepat):** ekstrak zip, klik dua kali `index.html`.
- **Smartphone + laptop:** unggah seluruh isi folder ke GitHub Pages (Settings → Pages → Deploy from a branch), lalu buka alamatnya.
  - Android (Chrome): tombol "Pasang aplikasi" atau menu ⋮ → Tambahkan ke layar utama.
  - iPhone (Safari): tombol Bagikan → Tambah ke Layar Utama.
  - Setelah pernah dibuka, aplikasi bisa dipakai offline.

## Sinkronisasi Firestore (penting)
Login memakai Firebase proyek `poki-collections-a0240` (lihat `firebase-config.js`). Username diubah menjadi email semu `username@poki.app`, jadi bukan email Gmail. Pemilik proyek Firebase adalah akun Google yang membuatnya di console.firebase.google.com.
Sebelumnya hanya akun, absensi, gaji, surat, dan etalase yang ada di Firestore. Kalkulator, Rules, Data Barang, PO, Database Produk, Retur, Penjualan, Scan Barang, dan Profil usaha hanya di localStorage tiap browser, itu sebabnya HP dan laptop berbeda.
Sekarang `sinkron.js` menyalin data itu ke koleksi `bisnis`:
- Login pertama di perangkat yang sudah berisi data: data perangkat dan cloud digabung berdasarkan id (tidak ada yang hilang). Rules atau Profil usaha yang berbeda akan ditanyakan.
- Setelah itu tiap perubahan naik ke cloud dalam ±1 detik dan muncul di perangkat lain tanpa muat ulang. Bila dua perangkat mengubah data yang sama bersamaan, yang terakhir menyimpan menang.
- **Publish `firestore.rules` terbaru** di Firebase Console (Firestore → Rules), ada aturan baru untuk `bisnis`. Tanpa itu status di Admin → Profil & Backup akan menampilkan "Ditolak Firestore".
- Tidak ikut disinkron: draf isian Kalkulator dan file PDF di Data PDF (tetap di perangkat).

## Revisi terbaru (Gaji, Kasbon, Riwayat)
- **Publish `firestore.rules` terbaru** (ada aturan baru: hapus karyawan, edit/hapus absensi, hapus surat, koleksi `riwayat` dan `kodeRiwayat`). Tanpa itu tombol baru akan gagal dengan pesan "Cek Rules".
- **Akun karyawan**: tanda (?) di *Gaji didapat* dan *Gaji total* membuka rincian.
  - Gaji total = gaji pokok + semua bonus (Kerajinan, Lembur, Penjualan, dst).
  - Gaji didapat = gaji pokok sesuai kehadiran + upah lembur + bonus − kasbon (yang belum ditolak).
- **Kasbon**: isi nominal (otomatis `Rp 1.500.000`), alasan (opsional), pilih Owner. Langsung memotong Gaji Didapat dan tidak bisa melebihi Gaji Didapat. Bila Owner ditolak, potongan kembali. WhatsApp ke nomor Owner terpilih terbuka otomatis.
- **Owner & Developer** (Profil → Karyawan → Kelola): edit nama, tambah/edit/hapus absensi, ubah jumlah scan, **Hapus karyawan ini** (menghapus profil, absensi, gaji, bonus, jadwal, surat). Akun login-nya tetap ada di Firebase Authentication; hapus manual di Console bila username ingin dipakai lagi. Data Barang, Retur, Scan Barang, PO, Penjualan, Database Produk, dan Kotak Surat bisa diedit/dihapus langsung di menunya masing-masing.
- **Riwayat** (menu hanya untuk Owner & Developer): mencatat hapus, edit, unduh, cetak oleh karyawan dan Owner. Aktivitas Developer tidak dicatat. Menghapus riwayat meminta kode 4 digit, diperiksa Firestore Rules (ubah kode di `firestore.rules`, bagian `kodeRiwayat`). Data baru (mis. tiap resi scan) tidak dicatat; ubah `CATAT_TAMBAH` di `riwayat.js` bila ingin ikut dicatat.

- **Aktivitas web karyawan** (Profil Owner/Developer): bulatan hijau = sedang membuka web, merah = tidak, plus waktu terakhir dibuka dan grafik batang menit aktif per jam (langsung). Dicatat `aktif.js` tiap menit selama tab terlihat, hanya untuk Admin/Packing/Gudang. Perlu Publish `firestore.rules` terbaru (koleksi `presence` dan `pakai`).
- Kasbon boleh melebihi Gaji Didapat; hasilnya tampil minus, kecuali Owner mengisi **Maksimal kasbon** di card karyawan (Kelola). Batas ini berlaku untuk total kasbon per bulan (belum ditolak); karyawan yang melebihinya ditolak saat mengajukan. 0/kosong = tanpa batas.
- **Cairkan gaji** (Owner & Developer, Kelola per karyawan): isi nominal, tanggal gaji dari sampai tanggal, klik Cairkan. Gaji total dan Gaji didapat karyawan langsung berkurang (dihitung pada bulan tanggal pencairan), dan karyawan mendapat notifikasi "Gaji dicairkan" berisi periode dan nominal. Pencairan yang keliru bisa **Batalkan**. Perlu Publish `firestore.rules` terbaru (koleksi `pencairan`, batas `maxKasbon`).
- Kartu **Bonus bulan ini** di akun karyawan diganti **Cuti / Sakit / Alpha (hari)**. Alpha = status Alpa dari Owner + hari kerja yang sudah lewat tanpa absen dan tanpa keterangan.

- **Gabung otomatis antar akun**: sebelum menyimpan ke cloud, aplikasi membaca isi cloud terbaru lalu menggabungkannya (berdasarkan id) dengan data perangkat ini, sehingga data yang diinput akun lain tidak lagi tertimpa. Data yang sengaja dihapus di perangkat ini tidak dimunculkan lagi. Bila dua orang mengubah **record yang sama**, versi yang terakhir menyimpan menang.
- **Realtime**: data usaha dan Etalase tampil langsung di semua akun. Kotak Surat dan kartu Karyawan di profil Owner (absensi, kasbon, cuti/sakit, pencairan) ikut diperbarui langsung tanpa memuat ulang; isian yang sedang diketik tidak terhapus. Pemberitahuan menyebut siapa yang mengubah data.
- **Database Produk**: **Edit** dan **+ Tambah produk** (di card Daftar produk) membuka formulir sebagai popup. Klik Barcode atau QR di tabel untuk melihatnya besar beserta SKU. Barcode dan QR selalu mengikuti SKU terbaru. Tombol "Isi contoh" di Kalkulator sudah dihapus.
- **Foto produk** (Database Produk, form Tambah/Edit): upload foto produk; tanpa foto tampil ikon anjing 🐶. Foto dipotong persegi dan dikecilkan (240 px) agar ringan, tersimpan di data produk dan ikut tersinkron.
- **Database Produk**: berat per pcs diisi dalam **gram** (tersimpan sebagai kg di belakang layar, jadi Kalkulator dan Packing tetap benar). Upload massal: kolom Berat dibaca sebagai gram, kecuali judulnya "Berat (kg)".

## Menu
Di PC, menu berada di bar atas. Di HP, sidebar kanan dibuka lewat tombol **Menu** di header.

- **Management**
  - **Kalkulator**: hitung HPP dan harga jual. Kartu **Rincian perhitungan** di bawah Daftar barang menunjukkan setiap langkah dengan angka kasus Anda (angka tebal = isian Anda). Barang bisa diambil dari Database Produk (**+ Dari Database**) atau disimpan ke sana (**Simpan ke Database**).
  - **Rules**: biaya TikTok, Shopee, Lazada, dan jual langsung. Tanpa pilihan cashback/non-cashback: satu tarif pengiriman per berat. Angka awal Lazada hanya perkiraan, samakan dengan Seller Center Lazada Anda.
  - **Data Barang**: satu kali "Simpan" menjadi satu grup. Dari sini bisa langsung **Buat PO** atau **Packing**.
  - **Pembuatan PO**: ambil barang dari grup (atau isi manual), isi supplier, harga satuan boleh diubah, lalu simpan, cetak/PDF, CSV, edit, hapus. Nomor otomatis `PO-Supplier-YYYYMMDD0001`.
- **Retur → Scan Retur**: catat resi retur dengan kamera (perlu alamat https), scanner USB/Bluetooth, atau ketik manual. Resi ganda ditolak. Data ikut dalam backup.
- **PO dari screenshot** (di Pembuatan PO): unggah gambar, Submit, lalu PDF bernama `PO-Supplier-YYYYMMDD0001.pdf` tersimpan di Data PDF. PDF tidak ikut backup JSON, jadi simpan file unduhannya.
- **Admin**: profil usaha (kop PO dan Packing List, PO ditujukan untuk) dan backup/pulihkan data (JSON).
- **Admin → Penjualan**: selain input manual, ada kotak upload Excel (pilih Shopee, TikTok, atau Lazada, lalu tarik file). Resi yang sudah ada dilewati.
- **Packing → Scan Barang**: scan langsung tersimpan tanpa dicocokkan. Resi yang ada di Penjualan berwarna hijau, yang belum ada tetap polos.
- **Packing**: packing list per grup. Dus diberi nomor berurutan, dus terakhir berisi sisa pcs, lengkap dengan volume dan berat produk.
- **Admin → Marketplace**: tambah produk etalase dengan SKU. Ketik nama atau SKU, saran muncul dari Database Produk. Untuk banyak produk sekaligus, tarik file Excel (.xlsx/.xls/.csv) atau PDF tabel ke kotak Tambah massal, periksa pratinjau, lalu simpan. SKU yang sama diperbarui, bukan digandakan.
- **Packing → Packing List**: folder TikTok, Shopee, Lazada, Reseller; tiap folder berisi Diproses (belum discan), Di Kurir (sudah discan di Scan Barang), Dikirim (tombol Dikirim), dan Retur (masuk ke menu Retur). Tarik file Excel pesanan ke kotak di folder untuk mengisi Diproses.
- **Database Produk → Upload data massal**: tarik file Excel atau PDF berisi SKU, Nama Produk, Varian, Warna, Kategori, Supplier, Mata Uang, Harga, Isi per Dus, Berat, Panjang, Lebar, Tinggi. SKU yang diisi dipakai apa adanya (SKU yang sudah ada diperbarui), SKU yang kosong dibuat otomatis dari nama, varian, dan warna. Ada pratinjau sebelum disimpan.
- Tombol **Menu** di HP menampilkan nama halaman yang sedang dibuka.
- **Database Produk** juga membuat Barcode (Code 128, lebar sama) dan QR dari tiap SKU, plus cetak label (satu produk atau semua).
- **Database Produk**: daftar produk tetap (SKU otomatis `MAINAJGBLN-000001`: 3 angka varian + 3 angka warna, 001 = Random; kategori, supplier, harga, isi dus, dimensi, berat).

Grup yang disimpan dengan versi lama belum punya data harga, isi dus, dimensi, dan berat. PO tetap bisa dibuat (harga diisi manual), tetapi Packing meminta grup dihitung ulang dan disimpan lagi.

Data tersimpan di browser dan disalin ke Firestore. **Admin → Unduh backup** tetap berguna sebagai cadangan.

## Rumus
    Jumlah dus      = bulatkan ke atas (qty / isi per dus)
    Volume (m³)     = p × l × t (cm) / 1.000.000 × jumlah dus
    Porsi forwarder = volume barang / total volume
    Forwarder/pcs   = forwarder × porsi / qty
    Biaya lain/pcs  = biaya lain × (modal barang / total modal) / qty
    HPP/pcs         = harga beli + forwarder/pcs + biaya lain/pcs
    Harga jual      = (HPP + uang dapat + biaya tetap) / (1 − total biaya persen),
                      dibulatkan ke atas (kelipatan Rp100, atau Rp500 mulai Rp10.000)

## Rincian beban per marketplace (di Hasil HPP)
Tiap produk menampilkan harga jual TikTok, Shopee, Lazada, dan Jual langsung beserta rinciannya.
Semua angka diatur di menu **Rules** (satu tab per marketplace).

    Biaya persen (TikTok/Shopee/Lazada) = admin + ongkir + affiliasi + growth/layanan + PPh 22   (% dari harga jual)
    Biaya tetap                         = kemasan + pengiriman per berat
    Pengiriman                          = tarif tabel berat (0–1, 1–2, … 5 kg) sesuai berat per pcs
    Jual langsung                = biaya lain (%) + kemasan
    Uang dapat/pcs               = harga jual − semua beban − HPP

Berat per pcs (kg) diisi pada tiap barang. Berat di atas 5 kg memakai tarif baris terakhir.

## Contoh (forwarder Rp6.000.000)
| | Barang A | Barang B |
|---|---|---|
| Dus | 21 | 2 |
| Volume | 0,741321 m³ | 0,016 m³ |
| Porsi forwarder | 97,89% | 2,11% |
| Forwarder/pcs | Rp5.873,24 | Rp126,76 |
| **HPP/pcs** | **Rp21.273** | **Rp3.127** |

Total modal sampai gudang: Rp24.400.000.

## Catatan
- Tarif forwarder dianggap total untuk satu pengiriman. Tanyakan apakah sudah termasuk bea masuk, pajak, dan karantina; jika belum, isi di "Biaya lain".
- Forwarder yang menagih berdasarkan berat (kg) belum dihitung oleh aplikasi ini.
- Impor makanan hewan memerlukan izin dan sertifikat kesehatan dari negara asal. Pastikan sebelum memesan.
- Setelah mengubah file, naikkan versi `CACHE` di `sw.js`.
- Berat di Packing adalah berat produk saja, belum termasuk dus dan kemasan.