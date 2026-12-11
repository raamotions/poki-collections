# Poki Collections — Kalkulator HPP

Menghitung HPP produk impor (makanan & aksesoris anjing), pembagian biaya forwarder, dan saran harga jual. Tanpa server; data tersimpan di browser.

## Menjalankan
- **Laptop (cepat):** ekstrak zip, klik dua kali `index.html`.
- **Smartphone + laptop:** unggah seluruh isi folder ke GitHub Pages (Settings → Pages → Deploy from a branch), lalu buka alamatnya.
  - Android (Chrome): tombol "Pasang aplikasi" atau menu ⋮ → Tambahkan ke layar utama.
  - iPhone (Safari): tombol Bagikan → Tambah ke Layar Utama.
  - Setelah pernah dibuka, aplikasi bisa dipakai offline.

Data HP dan laptop tersimpan terpisah (tidak tersinkron).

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