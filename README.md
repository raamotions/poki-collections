# Poki Collections — Kalkulator HPP

Menghitung HPP produk impor (makanan & aksesoris anjing), pembagian biaya forwarder, dan saran harga jual. Tanpa server; data tersimpan di browser.

## Menjalankan
- **Laptop (cepat):** ekstrak zip, klik dua kali `index.html`.
- **Smartphone + laptop:** unggah seluruh isi folder ke GitHub Pages (Settings → Pages → Deploy from a branch), lalu buka alamatnya.
  - Android (Chrome): tombol "Pasang aplikasi" atau menu ⋮ → Tambahkan ke layar utama.
  - iPhone (Safari): tombol Bagikan → Tambah ke Layar Utama.
  - Setelah pernah dibuka, aplikasi bisa dipakai offline.

Data HP dan laptop tersimpan terpisah (tidak tersinkron).

## Menu
Di PC, menu berada di bar atas. Di HP, sidebar kanan dibuka lewat tombol **Menu** di header.

- **Management**
  - **Kalkulator**: hitung HPP dan harga jual. Barang bisa diambil dari Database Produk (**+ Dari Database**) atau disimpan ke sana (**Simpan ke Database**).
  - **Rules**: biaya TikTok, Shopee, dan jual langsung.
  - **Data Barang**: satu kali "Simpan" menjadi satu grup. Dari sini bisa langsung **Buat PO** atau **Packing**.
  - **Pembuatan PO**: ambil barang dari grup (atau isi manual), isi supplier, harga satuan boleh diubah, lalu simpan, cetak/PDF, CSV, edit, hapus. Nomor otomatis `PO-Supplier-YYYYMMDD0001`.
- **Retur → Scan Retur**: catat resi retur dengan kamera (perlu alamat https), scanner USB/Bluetooth, atau ketik manual. Resi ganda ditolak. Data ikut dalam backup.
- **PO dari screenshot** (di Pembuatan PO): unggah gambar, Submit, lalu PDF bernama `PO-Supplier-YYYYMMDD0001.pdf` tersimpan di Data PDF. PDF tidak ikut backup JSON, jadi simpan file unduhannya.
- **Admin**: profil usaha (kop PO dan Packing List, PO ditujukan untuk) dan backup/pulihkan data (JSON).
- **Admin → Penjualan**: selain input manual, ada kotak upload Excel (pilih Shopee, TikTok, atau Lazada, lalu tarik file). Resi yang sudah ada dilewati.
- **Packing → Scan Barang**: scan langsung tersimpan tanpa dicocokkan. Resi yang ada di Penjualan berwarna hijau, yang belum ada tetap polos.
- **Packing**: packing list per grup. Dus diberi nomor berurutan, dus terakhir berisi sisa pcs, lengkap dengan volume dan berat produk.
- **Database Produk**: daftar produk tetap (SKU otomatis `MAINAJGBLN-000001`: 3 angka varian + 3 angka warna, 001 = Random; kategori, supplier, harga, isi dus, dimensi, berat).

Grup yang disimpan dengan versi lama belum punya data harga, isi dus, dimensi, dan berat. PO tetap bisa dibuat (harga diisi manual), tetapi Packing meminta grup dihitung ulang dan disimpan lagi.

Semua data (grup, PO, produk, rules, profil) tersimpan di browser per perangkat. Gunakan **Admin → Unduh backup** untuk memindahkan atau mengamankannya.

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
Tiap produk menampilkan harga jual TikTok, Shopee, dan Jual langsung beserta rinciannya.
Semua angka diatur di menu **Rules** (satu tab per marketplace).

    Biaya persen (TikTok/Shopee) = admin + ongkir + affiliasi + growth/layanan + PPh 22   (% dari harga jual)
    Biaya tetap                  = kemasan + pengiriman per berat
    Pengiriman                   = tarif tabel berat (0–1, 1–2, … 5 kg) sesuai berat per pcs,
                                   kolom Cashback atau Non Cashback mengikuti toko yang dipilih
    Jual langsung                = biaya lain (%) + kemasan
    Uang dapat/pcs               = harga jual − semua beban − HPP

Daftar toko (dengan centang Cashback) diisi di Rules, lalu dipilih di Kalkulator bagian 3.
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