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
    Harga jual      = (HPP + uang dapat + biaya per pesanan) / (1 − admin% − layanan%),
                      dibulatkan ke atas (tarif Shopee/TikTok diatur di menu Rules)
                      (kelipatan Rp100, atau Rp500 mulai Rp10.000)

## Hitung Harga (tab "Hitung Harga")
Form per marketplace (TikTok / Shopee). Pilih produk dari hasil kalkulator atau isi HPP manual.

    Pengiriman      = bulatkan ke atas (berat × minimum pesan) × tarif kirim per kg (menu Rules)
    Biaya persen    = admin + ongkir + affiliasi + campaign (+ Additional %)
    Dasar per pcs   = HPP × (1 + ROI%) + (kemasan + pengiriman + Additional Rp + uang diinginkan) / minimum pesan
    Harga jual      = Dasar / (1 − biaya persen), dibulatkan ke atas, lalu + Adjustment (jika dicentang)

Klik kotak hijau untuk menyalin harga. "Submit" menyimpan ke Data Produk → Riwayat Hitung Harga.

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