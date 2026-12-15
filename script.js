'use strict';

/* ---------- Logika hitung (murni, bisa diuji) ---------- */

// Format Indonesia: 15.400 = lima belas ribu empat ratus; 12,5 = dua belas koma lima
function angka(teks) {
  let s = String(teks ?? '').trim().replace(/rp|¥|%|\s/gi, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

// Bulatkan harga jual KE ATAS supaya uang dapat tidak berkurang
function bulatkan(n) {
  const k = n >= 10000 ? 500 : 100;
  return Math.ceil(n / k - 1e-9) * k;
}

// Tarif pengiriman dari tabel berat: baris 0 = 0–1 kg, baris 1 = 1–2 kg, dst.
// Di atas tabel dipakai baris terakhir. (Data lama berbentuk [nonCashback, cashback]: kolom pertama dipakai.)
function ongkirBerat(kg, tabel) {
  if (!tabel || !tabel.length || !(kg > 0)) return 0;
  const i = Math.min(tabel.length - 1, Math.max(0, Math.ceil(kg - 1e-9) - 1));
  const v = tabel[i];
  return (Array.isArray(v) ? v[0] : v) || 0;
}

// Hitung mundur: harga jual agar setelah semua beban tetap dapat "dapat" per pcs.
// aturan = { persen: [[label, %], ...], tetap: [[label, Rp], ...] }
function hargaJual(hpp, dapat, aturan) {
  const pct = aturan.persen.reduce((a, [, v]) => a + v, 0) / 100;
  if (pct >= 1) return null;
  const tetap = aturan.tetap.reduce((a, [, v]) => a + v, 0);
  const harga = bulatkan((hpp + dapat + tetap) / (1 - pct));
  const rincian = [
    ...aturan.persen.map(([l, v]) => [l, harga * v / 100, v]),
    ...aturan.tetap.map(([l, v]) => [l, v, null])
  ];
  const potongan = rincian.reduce((a, r) => a + r[1], 0);
  return { harga, rincian, potongan, dapat: harga - potongan - hpp };
}

function hitung(barang, opsi) {
  const kurs = opsi.mataUang === 'CNY' ? opsi.kurs : 1;
  const rows = barang.map(b => {
    const dus = Math.ceil(b.qty / b.isi);
    const cbmDus = (b.p * b.l * b.t) / 1e6;
    return {
      ...b, dus, cbmDus,
      cbm: cbmDus * dus,
      hargaRp: b.harga * kurs,
      modal: b.harga * kurs * b.qty,
      sisaDus: dus * b.isi - b.qty
    };
  });
  const total = k => rows.reduce((a, r) => a + r[k], 0);
  const tCbm = total('cbm'), tQty = total('qty'), tModal = total('modal');

  rows.forEach(r => {
    const porsi = opsi.metode === 'qty' ? r.qty / tQty
      : opsi.metode === 'nilai' ? r.modal / tModal
      : r.cbm / tCbm;
    r.porsi = porsi;
    r.ongkir = opsi.forwarder * porsi;
    r.lain = (opsi.biayaLain || 0) * (r.modal / tModal);
    r.totalHpp = r.modal + r.ongkir + r.lain;
    r.hpp = r.totalHpp / r.qty;
  });

  return { rows, tCbm, tQty, tModal, tDus: total('dus'), grand: total('totalHpp') };
}

if (typeof module !== 'undefined') module.exports = { angka, bulatkan, ongkirBerat, hargaJual, hitung };

/* ---------- Tampilan ---------- */

if (typeof document !== 'undefined') {
  const KUNCI = 'poki-hpp-v1', K_RULES = 'poki-rules-v2', K_KAT = 'poki-kategori', K_DATA = 'poki-data', K_PO = 'poki-po', K_DB = 'poki-db', K_ADMIN = 'poki-admin', K_RETUR = 'poki-retur', K_SERI = 'poki-po-seri', K_JUAL = 'poki-jual', K_SCAN = 'poki-scan-barang';
  const $ = id => document.getElementById(id);
  /* ================= Popup cute (pengganti popup bawaan browser) ================= */
  function popup(teks, { batal, isian, bahaya } = {}) {
    return new Promise(selesai => {
      const d = document.createElement('dialog');
      d.className = 'pop';
      d.innerHTML = `<form method="dialog"><div class="pop-ikon" aria-hidden="true">${bahaya ? '🥺' : '🐶'}</div><p></p>${isian ? `<input type="${isian === 'password' ? 'password' : 'text'}" autocomplete="off">` : ''}<div class="pop-aksi">${batal ? '<button value="" class="btn btn-ghost" formnovalidate>Batal</button>' : ''}<button value="ya" class="btn btn-primary">${bahaya ? 'Ya, lanjut' : 'Oke'}</button></div></form>`;
      d.querySelector('p').textContent = teks;
      // tombol Enter memilih "Oke", bukan "Batal"
      d.querySelector('input')?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); d.close('ya'); } });
      d.addEventListener('close', () => {
        const ya = d.returnValue === 'ya';
        selesai(isian ? (ya ? d.querySelector('input').value : null) : ya);
        d.remove();
      });
      document.body.append(d);
      d.showModal();
    });
  }
  // Popup berisi beberapa isian (untuk Edit). fields: [{ k, label, nilai, opsi? }] -> objek nilai, atau null bila dibatalkan
  function popForm(judul, fields) {
    return new Promise(selesai => {
      const d = document.createElement('dialog');
      d.className = 'pop lebar';
      d.innerHTML = `<form method="dialog"><div class="pop-ikon" aria-hidden="true">✏️</div><p></p>${fields.map((f, i) => `<label>${esc(f.label)} ${f.opsi
        ? `<select data-i="${i}">${f.opsi.map(o => `<option ${o === f.nilai ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`
        : `<input data-i="${i}" value="${esc(f.nilai ?? '')}" autocomplete="off">`}</label>`).join('')}<div class="pop-aksi"><button value="" class="btn btn-ghost" formnovalidate>Batal</button><button value="ya" class="btn btn-primary">Simpan</button></div></form>`;
      d.querySelector('p').textContent = judul;
      d.addEventListener('close', () => {
        selesai(d.returnValue === 'ya' ? Object.fromEntries(fields.map((f, i) => [f.k, d.querySelector(`[data-i="${i}"]`).value])) : null);
        d.remove();
      });
      document.body.append(d);
      d.showModal();
    });
  }
  const popTanya = t => popup(t, { batal: true, bahaya: /hapus|ganti|ditimpa/i.test(t) });
  const popInfo = t => popup(t);
  const popMinta = t => popup(t, { batal: true, isian: true });
  window.poki = { popMinta: (t, jenis) => popup(t, { batal: true, isian: jenis || true }), popTanya, toast: t => toast(t) };
  // tombol Keluar: pakai popup cute, tanpa mengubah auth.js
  document.addEventListener('click', async e => {
    if (!e.target.closest('#btnKeluar')) return;
    e.stopImmediatePropagation();
    if (await popTanya('Keluar dari akun?')) firebase.auth().signOut();
  }, true);

  const OPSI = ['namaGrup', 'forwarder', 'metode', 'mataUang', 'kurs', 'uangDapat'];
  const MP = [['tiktok', 'TikTok'], ['shopee', 'Shopee'], ['lazada', 'Lazada'], ['langsung', 'Jual langsung']];
  const NAMA = Object.fromEntries(MP);
  const JI = Object.fromEntries(MP.map(([k], i) => [k, i]));
  const URUT_LAMA = ['shopee', 'tiktok', 'langsung']; // urutan kolom di data lama

  const BERAT = ['0 – 1 Kg', '1 – 2 Kg', '2 – 3 Kg', '3 – 4 Kg', '4 – 5 Kg'];
  const KIRIM_BAWAAN = [3000, 3200, 5000, 7000, 7000];
  const RULE_BAWAAN = {
    tiktok: { biaya: { admin: 8, ongkir: 7.5, aff: 8, kemasan: 1250, growth: 3.5, pph: 0.5 }, kirim: KIRIM_BAWAAN },
    shopee: { biaya: { admin: 8, ongkir: 4, aff: 0, kemasan: 1250, growth: 4, pph: 0.5 }, kirim: KIRIM_BAWAAN },
    // Lazada: angka awal perkiraan, samakan dengan Seller Center Lazada Anda di menu Rules
    lazada: { biaya: { admin: 8, ongkir: 4, aff: 0, kemasan: 1250, growth: 2, pph: 0.5 }, kirim: KIRIM_BAWAAN },
    langsung: { biaya: { lain: 0, kemasan: 1250 } }
  };
  // [kunci, label, jenis]  jenis: % atau rp
  const BIAYA_FIELD = {
    tiktok: [['admin', 'Admin (%)', '%'], ['ongkir', 'Ongkir (%)', '%'], ['aff', 'Affiliasi (%)', '%'], ['kemasan', 'Kemasan (Rp.)', 'rp'], ['growth', 'Growth Xtra (%)', '%'], ['pph', 'PPh 22 (%)', '%']],
    shopee: [['admin', 'Admin (%)', '%'], ['ongkir', 'Ongkir (%)', '%'], ['aff', 'Affiliasi (%)', '%'], ['kemasan', 'Kemasan (Rp.)', 'rp'], ['growth', 'Layanan (%)', '%'], ['pph', 'PPh 22 (%)', '%']],
    lazada: [['admin', 'Komisi / Admin (%)', '%'], ['ongkir', 'Ongkir (%)', '%'], ['aff', 'Affiliasi (%)', '%'], ['kemasan', 'Kemasan (Rp.)', 'rp'], ['growth', 'Biaya layanan / pembayaran (%)', '%'], ['pph', 'PPh 22 (%)', '%']],
    langsung: [['lain', 'Biaya lain (%)', '%'], ['kemasan', 'Kemasan (Rp.)', 'rp']]
  };

  const bawaan = Object.fromEntries(OPSI.map(id => [id, $(id).value]));
  let terakhir = null, opsiTerakhir = null, mpRules = 'tiktok';
  const terbuka = new Set();

  const baca = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const tulis = (k, v) => {
    try {
      const lama = localStorage.getItem(k);
      localStorage.setItem(k, JSON.stringify(v)); window.pokiTulis?.(k, v);
      try { window.pokiDiff?.(k, lama, v); } catch (e) { /* riwayat tidak boleh mengganggu penyimpanan */ }
      return true;
    } catch (e) { return false; /* mode privat / penuh */ }
  };
  const catat = (aksi, objek, detail) => { try { window.pokiCatat?.(aksi, objek, detail); } catch (e) { /* abaikan */ } };

  function muatRules() {
    const s = baca(K_RULES, {});
    const out = {};
    for (const k in RULE_BAWAAN) {
      const d = RULE_BAWAAN[k], x = s[k] || {};
      out[k] = { biaya: { ...d.biaya, ...(x.biaya || {}) } };
      if (d.kirim) {
        // data lama berisi [nonCashback, cashback] per baris: ambil kolom pertama
        const lama = Array.isArray(x.kirim) && x.kirim.length === d.kirim.length ? x.kirim.map(r => Array.isArray(r) ? r[0] : r) : null;
        out[k].kirim = lama && lama.every(v => typeof v === 'number' && v >= 0) ? lama : [...d.kirim];
      }
    }
    return out;
  }
  const rules = muatRules();
  let kategori = baca(K_KAT, ['Makanan Anjing', 'Aksesoris Anjing']);
  let grup = baca(K_DATA, []);
  const arr = k => { const v = baca(k, []); return Array.isArray(v) ? v : []; };
  let po = arr(K_PO), db = arr(K_DB);
  window.pokiDb = () => db; // dipakai menu Marketplace untuk saran produk
  const admin = { nama: 'Poki Collections', alamat: '', telp: '', email: '', tujuan: '', ...(baca(K_ADMIN, {}) || {}) };

  const rp = n => 'Rp ' + Math.round(n).toLocaleString('id-ID');
  const rp2 = n => 'Rp ' + n.toLocaleString('id-ID', { maximumFractionDigits: 2 });
  const num = (n, d = 0) => n.toLocaleString('id-ID', { maximumFractionDigits: d });
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Input uang: otomatis titik ribuan + simbol (Rp, atau ¥ untuk harga barang saat mata uang Yuan)
  function formatUang(el) {
    const s = el.value.replace(/[^\d,]/g, '');
    if (!s) { el.value = ''; return; }
    const [i, ...d] = s.split(',');
    const bulat = (i.replace(/^0+(?=\d)/, '') || '0').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const sym = (el.dataset.sim || (el.dataset.k === 'harga' && $('mataUang').value === 'CNY' ? '¥' : 'Rp')) + ' ';
    el.value = sym + bulat + (d.length ? ',' + d.join('').slice(0, 2) : '');
  }
  const formatSemua = () => document.querySelectorAll('input.uang').forEach(formatUang);

  // Input rupiah polos (tanpa simbol): 1250 -> 1.250
  function formatRp(el) {
    const d = el.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    el.value = d ? 'Rp ' + d.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '';
  }
  // dipakai file lain: kolom dengan class "rp-input" otomatis berformat "Rp 1.500.000" saat diketik
  window.pokiFormatRp = formatRp;
  window.pokiRpTeks = n => Number(n) > 0 ? 'Rp ' + Math.round(Number(n)).toLocaleString('id-ID') : '';
  document.addEventListener('input', e => { if (e.target.classList?.contains('rp-input')) formatRp(e.target); });

  function isiKategori(sel, nilai) {
    const daftar = nilai && !kategori.includes(nilai) ? [...kategori, nilai] : kategori;
    sel.innerHTML = daftar.map(k => `<option>${esc(k)}</option>`).join('');
    sel.value = nilai || kategori[0];
  }

  function tambah(data = {}) {
    const el = $('tplBarang').content.firstElementChild.cloneNode(true);
    isiKategori(el.querySelector('[data-k="kategori"]'), data.kategori);
    el.querySelectorAll('[data-k]').forEach(i => { if (data[i.dataset.k] != null) i.value = data[i.dataset.k]; });
    el.querySelectorAll('input.uang').forEach(formatUang);
    el.querySelector('.hapus').addEventListener('click', () => {
      el.remove();
      if (!$('daftar').children.length) tambah();
      nomori(); perbarui();
    });
    el.querySelector('.tambahKat').addEventListener('click', () => kategoriBaru(el.querySelector('[data-k="kategori"]')));
    el.querySelector('.simpanDb').addEventListener('click', () => dbDariItem(el));
    $('daftar').appendChild(el);
    nomori();
  }

  function nomori() {
    [...$('daftar').children].forEach((el, i) => el.querySelector('.item-no').textContent = 'Barang ' + (i + 1));
  }

  const bacaForm = () => [...$('daftar').children].map(el =>
    Object.fromEntries([...el.querySelectorAll('[data-k]')].map(i => [i.dataset.k, i.value])));

  function simpan() {
    tulis(KUNCI, { opsi: Object.fromEntries(OPSI.map(id => [id, $(id).value])), barang: bacaForm() });
  }

  /* ---------- Aturan biaya per marketplace ---------- */

  function aturan(k, berat) {
    const r = rules[k], b = r.biaya;
    if (k === 'langsung') return { persen: [['Biaya lain', b.lain]], tetap: [['Kemasan', b.kemasan]] };
    return {
      persen: [['Admin', b.admin], ['Ongkir', b.ongkir], ['Affiliasi', b.aff], [k === 'tiktok' ? 'Growth Xtra' : 'Layanan', b.growth], ['PPh 22', b.pph]],
      tetap: [['Kemasan', b.kemasan], ['Pengiriman', ongkirBerat(berat, r.kirim)]]
    };
  }

  function validasi(barang, opsi) {
    for (const k in rules) {
      const r = rules[k];
      const nilai = [...Object.values(r.biaya), ...(r.kirim ? r.kirim.flat() : [])];
      if (nilai.some(v => !(v >= 0))) return `Rules ${NAMA[k]}: isi semua biaya dengan angka 0 atau lebih.`;
      const persen = BIAYA_FIELD[k].filter(f => f[2] === '%').reduce((a, f) => a + r.biaya[f[0]], 0);
      if (persen >= 100) return `Rules ${NAMA[k]}: total persen harus di bawah 100%.`;
    }
    if (!barang.length) return 'Isi data barang untuk melihat HPP.';
    for (const b of barang) {
      const n = `Barang ${b.no}: `;
      for (const [k, label] of [['harga', 'harga'], ['qty', 'jumlah pesan'], ['isi', 'isi per dus'], ['berat', 'berat per pcs'], ['p', 'panjang'], ['l', 'lebar'], ['t', 'tinggi']]) {
        if (!(b[k] > 0)) return n + `lengkapi ${label} (angka lebih dari 0).`;
      }
      if (!Number.isInteger(b.qty) || !Number.isInteger(b.isi)) return n + 'jumlah pesan dan isi per dus harus bilangan bulat.';
    }
    if (!(opsi.forwarder >= 0) || $('forwarder').value.trim() === '') return 'Isi biaya forwarder (boleh 0).';
    if (opsi.mataUang === 'CNY' && !(opsi.kurs > 0)) return 'Kurs Yuan belum tersedia. Tunggu kurs otomatis, atau tekan ↻ saat online.';
    if (!(opsi.dapat >= 0)) return 'Uang dapat tidak boleh minus.';
    return '';
  }

  function perbarui() {
    $('wrapKurs').hidden = $('mataUang').value !== 'CNY';
    simpan();

    const opsi = {
      forwarder: angka($('forwarder').value), biayaLain: 0,
      metode: $('metode').value, mataUang: $('mataUang').value, kurs: angka($('kurs').value),
      dapat: angka($('uangDapat').value)
    };
    const barang = bacaForm()
      .map((b, i) => ({
        no: i + 1, nama: b.nama.trim() || 'Barang ' + (i + 1), kategori: b.kategori,
        harga: angka(b.harga), qty: angka(b.qty), isi: angka(b.isi), berat: angka(b.berat),
        p: angka(b.p), l: angka(b.l), t: angka(b.t), pasar: angka(b.pasar),
        kosong: !['nama', 'harga', 'qty', 'isi', 'berat', 'p', 'l', 't'].some(k => b[k].trim())
      }))
      .filter(b => !b.kosong);

    const salah = validasi(barang, opsi);
    $('pesan').textContent = salah;
    $('hasil').hidden = !!salah;
    $('rcPesan').textContent = salah ? `Rincian muncul setelah data lengkap. ${salah}` : '';
    document.querySelectorAll('.btn-info').forEach(b => b.classList.toggle('kosong', !!salah));
    if (salah) { terakhir = null; $('rincian').innerHTML = ''; return; }

    const h = hitung(barang, opsi);
    h.rows.forEach(r => r.jual = MP.map(([k]) => hargaJual(r.hpp, opsi.dapat, aturan(k, r.berat))));
    terakhir = h; opsiTerakhir = opsi;

    $('ringkasan').innerHTML = [
      ['Total modal barang', rp(h.tModal)],
      ['Biaya forwarder', rp(opsi.forwarder)],
      ['Total modal sampai gudang', rp(h.grand)],
      ['Total dus / volume', `${num(h.tDus)} dus · ${num(h.tCbm, 3)} m³`]
    ].map(([a, b]) => `<div class="stat">${a}<b>${b}</b></div>`).join('');

    $('hasilBarang').innerHTML = h.rows.map(r => kartu(r, opsi)).join('');
    renderRincian(h, opsi);
  }

  /* ---------- Rincian perhitungan (langkah demi langkah, angka isian dibuat tebal) ---------- */

  const B = t => `<b>${t}</b>`;                 // angka dari isian pengguna
  const H = t => `<span class="rc-h">${t}</span>`; // angka hasil hitungan / tarif Rules
  const langkah = (judul, rumus, isi, hasil) => `<div class="rc-step"><div class="rc-t">${judul}</div>` +
    `<div class="rc-f">${rumus}</div><div class="rc-s">${isi}${hasil ? ` = ${hasil}` : ''}</div></div>`;
  const tingkatBerat = kg => Math.min(BERAT.length - 1, Math.max(0, Math.ceil(kg - 1e-9) - 1));

  function rincianBarang(r, opsi, h, terbukaAwal) {
    const cny = opsi.mataUang === 'CNY', key = `${r.no}::${r.nama}`;
    const mulai = h.rows.length > 1 ? 'total semua barang' : 'barang ini';
    const s = [];
    s.push(langkah('1. Harga beli per pcs (Rp)', cny ? 'harga Yuan × kurs' : 'harga beli sesuai isian',
      cny ? `${B('¥ ' + num(r.harga, 2))} × ${B(rp(opsi.kurs))}` : B(rp2(r.harga)), H(rp2(r.hargaRp))));
    s.push(langkah('2. Modal barang', 'harga beli per pcs × jumlah pesan', `${H(rp2(r.hargaRp))} × ${B(num(r.qty))} pcs`, H(rp(r.modal))));
    s.push(langkah('3. Jumlah dus', 'jumlah pesan ÷ isi per dus, dibulatkan ke atas',
      `⌈${B(num(r.qty))} ÷ ${B(num(r.isi))}⌉ = ⌈${H(num(r.qty / r.isi, 2))}⌉`, `${H(num(r.dus))} dus`));
    s.push(langkah('4. Volume satu dus', 'panjang × lebar × tinggi (cm) ÷ 1.000.000',
      `${B(num(r.p, 2))} × ${B(num(r.l, 2))} × ${B(num(r.t, 2))} ÷ 1.000.000`, `${H(num(r.cbmDus, 6))} m³`));
    s.push(langkah('5. Volume seluruh dus', 'volume satu dus × jumlah dus', `${H(num(r.cbmDus, 6))} × ${H(num(r.dus))}`, `${H(num(r.cbm, 6))} m³`));
    const dasar = { cbm: ['volume barang ÷ total volume', `${H(num(r.cbm, 6))} ÷ ${H(num(h.tCbm, 6))} m³`],
      qty: ['pcs barang ÷ total pcs', `${B(num(r.qty))} ÷ ${H(num(h.tQty))} pcs`],
      nilai: ['modal barang ÷ total modal', `${H(rp(r.modal))} ÷ ${H(rp(h.tModal))}`] }[opsi.metode];
    s.push(langkah('6. Porsi forwarder', dasar[0], dasar[1], H(num(r.porsi * 100, 4) + '%')));
    s.push(langkah('7. Forwarder untuk barang ini', 'biaya forwarder × porsi', `${B(rp(opsi.forwarder))} × ${H(num(r.porsi * 100, 4) + '%')}`, H(rp(r.ongkir))));
    s.push(langkah('8. Forwarder per pcs', 'forwarder barang ÷ jumlah pesan', `${H(rp(r.ongkir))} ÷ ${B(num(r.qty))}`, H(rp2(r.ongkir / r.qty))));
    s.push(langkah('9. Total HPP', 'modal barang + forwarder barang', `${H(rp(r.modal))} + ${H(rp(r.ongkir))}`, H(rp(r.totalHpp))));
    s.push(langkah('10. HPP per pcs', 'total HPP ÷ jumlah pesan (sama dengan harga beli + forwarder per pcs)',
      `${H(rp(r.totalHpp))} ÷ ${B(num(r.qty))} &nbsp;|&nbsp; ${H(rp2(r.hargaRp))} + ${H(rp2(r.ongkir / r.qty))}`, H(rp(r.hpp))));
    return `<details class="rc-barang" data-rc="${esc(key)}"${terbukaAwal ? ' open' : ''}>
      <summary>${esc(r.nama)} <small>${esc(r.kategori)} · HPP per pcs ${H(rp(r.hpp))}</small></summary>
      ${s.join('')}
    </details>`;
  }

  document.querySelectorAll('.btn-info').forEach(b => b.addEventListener('click', () => {
    $('rcDialog').showModal();
    $('rcIsi').scrollTop = 0;
  }));
  $('rcTutup').addEventListener('click', () => $('rcDialog').close());
  $('rcDialog').addEventListener('click', e => { if (e.target === $('rcDialog')) $('rcDialog').close(); });

  function renderRincian(h, opsi) {
    const buka = new Map([...$('rincian').querySelectorAll('[data-rc]')].map(d => [d.dataset.rc, d.open]));
    const awal = !buka.size;
    const total = h.rows.length > 1
      ? `${langkah('Total semua barang', 'jumlahkan volume, pcs, dan modal tiap barang',
          `Volume ${h.rows.map(r => H(num(r.cbm, 6))).join(' + ')} = ${H(num(h.tCbm, 6) + ' m³')}<br>Pcs ${h.rows.map(r => B(num(r.qty))).join(' + ')} = ${H(num(h.tQty))}<br>Modal ${h.rows.map(r => H(rp(r.modal))).join(' + ')} = ${H(rp(h.tModal))}`, '')}` : '';
    const dasar = { cbm: 'volume (m³)', qty: 'jumlah pcs', nilai: 'nilai barang' }[opsi.metode];
    const ringkas = langkah('Modal sampai gudang', 'total modal barang + biaya forwarder',
      `${H(rp(h.tModal))} + ${B(rp(opsi.forwarder))}`, H(rp(h.grand))) +
      `<p class="hint">Forwarder ${B(rp(opsi.forwarder))} dibagi berdasarkan ${dasar}${opsi.mataUang === 'CNY' ? `, harga Yuan dikonversi dengan kurs ${B(rp(opsi.kurs))}` : ''}.</p>`;
    $('rincian').innerHTML = `<div class="rc-umum">${total}${ringkas}</div>` +
      h.rows.map((r, i) => rincianBarang(r, opsi, h, buka.has(`${r.no}::${r.nama}`) ? buka.get(`${r.no}::${r.nama}`) : awal && i === 0)).join('');
  }

  function kanal(j, i, r, opsi) {
    const k = MP[i][0];
    const baris = j.rincian.filter(([, v]) => v > 0).map(([l, v, p]) =>
      `<div><dt>${esc(l)}${p != null ? ` <small>${num(p, 2)}%</small>` : ''}${l === 'Pengiriman' ? ` <small>${num(r.berat, 2)} kg</small>` : ''}</dt><dd>${rp(v)}</dd></div>`).join('');
    return `<div class="kanal">
      <h4>${MP[i][1]}</h4>
      <b class="big">${rp(j.harga)}</b>
      <dl>
        ${baris}
        <div class="sum"><dt>Total beban</dt><dd>${rp(j.potongan)}</dd></div>
        <div><dt>HPP per pcs</dt><dd>${rp(r.hpp)}</dd></div>
        <div class="net"><dt>Uang dapat/pcs</dt><dd>${rp(j.dapat)}</dd></div>
      </dl>
    </div>`;
  }

  function kartu(r, opsi) {
    const key = `${r.no}::${r.nama}::${r.kategori}`;
    const isOpen = terbuka.has(key);
    const catatan = [];
    if (r.sisaDus) catatan.push(`Dus terakhir tidak penuh (isi ${num(r.isi - r.sisaDus)} pcs). Volume dihitung ${num(r.dus)} dus utuh. Kalau supplier hanya menjual per dus penuh, pesan ${num(r.dus * r.isi)} pcs.`);
    if (r.berat > BERAT.length) catatan.push(`Berat ${num(r.berat, 2)} kg melebihi tabel pengiriman (${BERAT.length} kg). Dipakai tarif baris terakhir, cek tarif aslinya di Seller Centre.`);
    if (r.pasar > 0) {
      const shopee = r.jual[JI.shopee].harga;
      const selisih = (shopee - r.pasar) / r.pasar * 100;
      catatan.push(`Harga Shopee ${num(Math.abs(selisih), 1)}% ${selisih > 0 ? 'di atas' : 'di bawah'} harga pasar ${rp(r.pasar)}.${selisih > 0 ? ' Pertimbangkan uang dapat lebih kecil atau cek ulang modal.' : ''}`);
    }

    const baris = [
      ['Harga beli per pcs', rp2(r.hargaRp)],
      ['Forwarder per pcs', rp2(r.ongkir / r.qty)],
      ['Porsi forwarder', `${num(r.porsi * 100, 2)}% · ${rp(r.ongkir)}`],
      ['Jumlah dus', `${num(r.dus)} dus`],
      ['Volume', `${num(r.cbm, 4)} m³`],
      ['Total HPP', rp(r.totalHpp)],
      ['Uang dapat jika habis (Shopee)', rp(r.jual[JI.shopee].dapat * r.qty)]
    ].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');

    return `<article class="result" data-hpp-key="${esc(key)}">
      <div class="hpp-head">
        <button type="button" class="hpp-toggle" aria-expanded="${isOpen ? 'true' : 'false'}" title="${isOpen ? 'Minimize keterangan produk' : 'Tampilkan keterangan produk'}">
          <span class="arrow">${isOpen ? '▾' : '▸'}</span>
          <h3>${esc(r.nama)} - ${esc(r.kategori)}</h3>
        </button>
        <div class="hpp-inline">HPP per pcs <b>${rp(r.hpp)}</b></div>
      </div>
      <div class="hpp-body"${isOpen ? '' : ' hidden'}>
        <dl class="detail">${baris}</dl>
        <div class="channels">${r.jual.map((j, i) => kanal(j, i, r, opsi)).join('')}</div>
        ${catatan.map(c => `<p class="warn">${c}</p>`).join('')}
      </div>
    </article>`;
  }

  /* ---------- Data Produk (grup per submit) ---------- */

  function renderData() {
    if (!grup.length) {
      $('dataList').innerHTML = '<p class="notice">Belum ada data. Hitung di Kalkulator lalu tekan "Simpan ke Data Barang".</p>';
      return;
    }
    $('dataList').innerHTML = grup.map((g, gi) => {
      const urut = g.urut || URUT_LAMA;
      return `
      <details class="result"${gi === 0 ? ' open' : ''}>
        <summary>${esc(g.nama)} <span class="tag">${g.rows.length} produk</span> <small>${esc(g.tanggal)} · modal ${rp(g.grand)} · uang dapat ${rp(g.dapat)}/pcs</small></summary>
        <div class="table-wrap"><table>
          <thead><tr><th>Nama</th><th>Kategori</th><th>Qty</th><th>HPP/pcs</th>${urut.map(k => `<th>${NAMA[k] || k}</th>`).join('')}</tr></thead>
          <tbody>${g.rows.map(r => `<tr><td>${esc(r.nama)}</td><td>${esc(r.kategori)}</td><td>${num(r.qty)}</td><td>${rp(r.hpp)}</td>${r.jual.map(j => `<td>${rp(j)}</td>`).join('')}</tr>`).join('')}</tbody>
        </table></div>
        <div class="actions">
          <button type="button" class="btn btn-primary btn-small" data-po="${g.id}">Buat PO</button>
          <button type="button" class="btn btn-ghost btn-small" data-ubah="${g.id}">Edit nama</button>
          <button type="button" class="btn btn-danger btn-small" data-hapus="${g.id}">Hapus grup</button>
        </div>
      </details>`;
    }).join('');
  }

  function submit() {
    if (!terakhir) return;
    const tanggal = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    grup.unshift({
      id: Date.now(), tanggal, urut: MP.map(m => m[0]),
      nama: $('namaGrup').value.trim() || 'Grup ' + tanggal,
      dapat: opsiTerakhir.dapat, grand: terakhir.grand,
      mata: opsiTerakhir.mataUang, kurs: opsiTerakhir.kurs, forwarder: opsiTerakhir.forwarder,
      rows: terakhir.rows.map(r => ({
        nama: r.nama, kategori: r.kategori, qty: r.qty, hpp: r.hpp, jual: r.jual.map(j => j.harga),
        // dipakai Pembuatan PO dan Packing
        harga: r.harga, isi: r.isi, dus: r.dus, p: r.p, l: r.l, t: r.t, berat: r.berat
      }))
    });
    tulis(K_DATA, grup);
    renderData();
    muat([]);
    pergi('data');
  }

  /* ---------- Rules (acuan hitung per marketplace) ---------- */

  const tampilPersen = v => String(v).replace('.', ',');

  function renderRules() {
    const k = mpRules, r = rules[k];
    document.querySelectorAll('.mp').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mp === k)));

    const biaya = BIAYA_FIELD[k].map(([f, label, jenis]) => `
      <label>${label}
        <input data-r="biaya.${f}" class="${jenis === 'rp' ? 'rupiah' : ''}" inputmode="${jenis === 'rp' ? 'numeric' : 'decimal'}" value="${jenis === 'rp' ? 'Rp ' + num(r.biaya[f]) : tampilPersen(r.biaya[f])}">
      </label>`).join('');

    let html = `<h2 class="rtitle">Acuan Hitung · ${NAMA[k]}</h2>
      <h3 class="rh">Biaya</h3>
      <div class="rbox"><div class="rgrid">${biaya}</div></div>`;

    if (k !== 'langsung') {
      const kirim = BERAT.map((b, i) => `
        <span class="bt">${b}</span>
        <input data-r="kirim.${i}" class="rupiah" inputmode="numeric" value="Rp ${num(r.kirim[i])}" aria-label="Tarif pengiriman ${b}">`).join('');
      html += `
        <h3 class="rh">Pengiriman per berat (Rp.)</h3>
        <div class="rbox"><div class="rkirim">
          <span class="th">Berat</span><span class="th">Tarif</span>${kirim}
        </div></div>`;
    }
    $('rulesBody').innerHTML = html;
  }

  function aturInput(t) {
    const r = rules[mpRules];
    if (t.dataset.r) {
      const [grp, a] = t.dataset.r.split('.');
      const v = angka(t.value);
      if (grp === 'biaya') r.biaya[a] = v; else r.kirim[+a] = v;
    }
    tulis(K_RULES, rules);
  }

  function unduhCsv() {
    if (!terakhir) return;
    const d = n => String(Math.round(n * 100) / 100).replace('.', ',');
    const teks = s => {
      s = /^[=+\-@]/.test(s) ? "'" + s : s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const baris = [['Nama', 'Kategori', 'Qty', 'Dus', 'CBM', 'Berat/pcs (kg)', 'Harga beli/pcs', 'Forwarder/pcs', 'Biaya lain/pcs', 'HPP/pcs', 'Total HPP',
      ...MP.flatMap(m => ['Jual ' + m[1], 'Beban ' + m[1], 'Dapat ' + m[1]])]];
    terakhir.rows.forEach(r => baris.push([
      teks(r.nama), teks(r.kategori), r.qty, r.dus, String(+r.cbm.toFixed(6)).replace('.', ','), d(r.berat),
      d(r.hargaRp), d(r.ongkir / r.qty), d(r.lain / r.qty), d(r.hpp), d(r.totalHpp),
      ...r.jual.flatMap(j => [j.harga, d(j.potongan), d(j.dapat)])
    ]));
    catat('unduh', 'Kalkulator', 'CSV hasil HPP (poki-hpp.csv)');
    const url = URL.createObjectURL(new Blob(['\ufeff' + baris.map(b => b.join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'poki-hpp.csv' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ---------- Kurs Yuan otomatis ---------- */
  const K_KURS = 'poki-kurs-cny'; // cache lokal saja, tidak ikut sinkron
  const KURS_SUMBER = [
    ['https://open.er-api.com/v6/latest/CNY', j => j?.rates?.IDR],
    ['https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/cny.json', j => j?.cny?.idr],
    ['https://latest.currency-api.pages.dev/v1/currencies/cny.json', j => j?.cny?.idr]
  ];
  let kursManual = false, kursJalan = null;
  const kursBaca = () => { try { return JSON.parse(localStorage.getItem(K_KURS)); } catch (e) { return null; } };
  async function kursAmbil() {
    for (const [url, ambil] of KURS_SUMBER) {
      try {
        const ac = new AbortController(), t = setTimeout(() => ac.abort(), 8000);
        const r = await fetch(url, { signal: ac.signal, cache: 'no-store' });
        clearTimeout(t);
        const v = Number(ambil(await r.json()));
        if (r.ok && Number.isFinite(v) && v > 100 && v < 100000) return Math.round(v * 100) / 100;
      } catch (e) { /* coba sumber berikutnya */ }
    }
    return null;
  }
  const kursTgl = ms => new Date(ms).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  // paksa = tombol ↻ (abaikan cache dan kembali ke kurs otomatis)
  async function kursOtomatis(paksa) {
    if ($('mataUang').value !== 'CNY') return;
    if (paksa) kursManual = false;
    if (kursManual) return;
    const info = $('kursInfo'), c = kursBaca();
    const pasang = v => { $('kurs').value = String(v).replace('.', ','); formatUang($('kurs')); perbarui(); };
    if (!paksa && c && Date.now() - c.waktu < 3600000) { pasang(c.nilai); info.textContent = `Kurs otomatis, diperbarui ${kursTgl(c.waktu)}.`; return; }
    info.textContent = 'Mengambil kurs terbaru…';
    const j = kursJalan = kursJalan || kursAmbil().finally(() => { kursJalan = null; });
    const v = await j;
    if (kursManual || $('mataUang').value !== 'CNY') return;
    if (v) {
      try { localStorage.setItem(K_KURS, JSON.stringify({ nilai: v, waktu: Date.now() })); } catch (e) { /* abaikan */ }
      pasang(v); info.textContent = `Kurs otomatis, diperbarui ${kursTgl(Date.now())}.`;
    } else if (c) {
      pasang(c.nilai); info.textContent = `Tidak bisa ambil kurs terbaru (offline?). Memakai kurs terakhir (${kursTgl(c.waktu)}).`;
    } else {
      info.textContent = 'Tidak bisa ambil kurs otomatis (offline?). Ketik kurs manual, atau tekan ↻ saat online.';
    }
  }
  $('btnKurs').addEventListener('click', () => kursOtomatis(true));

  function muat(barang, opsi = {}) {
    OPSI.forEach(id => $(id).value = opsi[id] ?? bawaan[id]);
    $('daftar').innerHTML = '';
    (barang.length ? barang : [{}]).forEach(tambah);
    formatSemua();
    perbarui();
    kursManual = false; kursOtomatis();
  }

  $('hasilBarang').addEventListener('click', e => {
    const head = e.target.closest('.hpp-head');
    if (!head) return;
    const card = head.closest('[data-hpp-key]');
    const key = card?.dataset.hppKey;
    if (!key) return;
    if (terbuka.has(key)) terbuka.delete(key);
    else terbuka.add(key);
    const isOpen = terbuka.has(key);
    const body = card.querySelector('.hpp-body');
    const btn = card.querySelector('.hpp-toggle');
    const arrow = card.querySelector('.arrow');
    if (body) body.hidden = !isOpen;
    if (btn) {
      btn.setAttribute('aria-expanded', String(isOpen));
      btn.title = isOpen ? 'Minimize keterangan produk' : 'Tampilkan keterangan produk';
    }
    if (arrow) arrow.textContent = isOpen ? '▾' : '▸';
  });

  document.querySelector('main').addEventListener('input', e => {
    const t = e.target;
    if (t.classList.contains('uang')) formatUang(t);
    if (t.classList.contains('rupiah')) formatRp(t);
    if (t.closest('#view-rules')) { aturInput(t); perbarui(); }
    else if (t.closest('#view-hitung')) {
      if (t.id === 'mataUang') { document.querySelectorAll('[data-k="harga"]').forEach(formatUang); kursOtomatis(); }
      if (t.id === 'kurs' && t.matches(':focus')) { kursManual = true; $('kursInfo').textContent = 'Kurs diisi manual. Tekan ↻ untuk kembali ke kurs otomatis.'; }
      perbarui();
    } else if (t.closest('#view-po')) poInput(t);
    else if (t.closest('#view-db')) dbInput(t);
    else if (t.closest('#view-admin')) adInput(t);
  });

  document.querySelectorAll('.mp').forEach(b => b.addEventListener('click', () => { mpRules = b.dataset.mp; renderRules(); }));
  $('dataList').addEventListener('click', async e => {
    const d = e.target.closest('button')?.dataset;
    if (!d) return;
    if (d.po) { poReset(); poSegarkan(); $('poGrup').value = d.po; poIsiDariGrup(d.po); pergi('po'); }
    else if (d.ubah) {
      const g = grup.find(x => String(x.id) === d.ubah);
      const v = g && await popForm('Edit nama grup barang', [{ k: 'nama', label: 'Nama grup', nilai: g.nama }]);
      if (!v?.nama.trim()) return;
      g.nama = v.nama.trim();
      tulis(K_DATA, grup);
      renderData();
    } else if (d.hapus && await popTanya('Hapus grup ini?')) {
      grup = grup.filter(g => String(g.id) !== d.hapus);
      tulis(K_DATA, grup);
      renderData();
    }
  });
  $('btnTambah').addEventListener('click', () => { tambah(); perbarui(); });
  $('btnReset').addEventListener('click', async () => { if (await popTanya('Hapus semua data di kalkulator?')) muat([]); });
  $('btnSubmit').addEventListener('click', submit);
  $('btnCsv').addEventListener('click', unduhCsv);
  $('btnCetak').addEventListener('click', () => { catat('cetak', 'Kalkulator', 'Cetak / PDF hasil HPP'); document.body.classList.remove('printing'); window.print(); });

  /* ================= Menu samping (kanan) & navigasi ================= */

  const SEMUA_KUNCI = [KUNCI, K_RULES, K_KAT, K_DATA, K_PO, K_DB, K_ADMIN, K_RETUR, K_SERI, K_JUAL, K_SCAN];
  const VIEWS = {
    surat: ['Owner', 'Kotak Surat'],
    riwayat: ['Owner', 'Riwayat'],
    profil: ['Akun', 'Profil'],
    toko: ['Etalase', 'Poki Collections'], mp: ['Admin', 'Marketplace'],
    hitung: ['Management', 'Kalkulator'], rules: ['Management', 'Rules'],
    data: ['Management', 'Data Barang'], po: ['Management', 'Pembuatan PO'],
    scan: ['Retur', 'Scan Retur'], admin: ['Admin', 'Profil & Backup'], jual: ['Admin', 'Penjualan'], packing: ['Packing', 'Packing List'], pkscan: ['Packing', 'Scan Barang'], db: ['Database Produk']
  };
  const sb = $('sidebar');

  function menuTampil(tampil) {
    sb.classList.toggle('open', tampil);
    $('sbBackdrop').hidden = !tampil;
    $('btnMenu').setAttribute('aria-expanded', String(tampil));
    if (tampil) $('btnTutupMenu').focus();
  }

  function buka(v) {
    if (!VIEWS[v]) v = 'hitung';
    document.querySelectorAll('.view').forEach(x => x.hidden = x.id !== 'view-' + v);
    document.querySelectorAll('.sidebar a[data-view]').forEach(a => {
      if (a.dataset.view === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    $('crumb').textContent = VIEWS[v].join(' › ');
    $('btnMenuNama').textContent = VIEWS[v][VIEWS[v].length - 1]; // tombol menu menampilkan halaman aktif
    // HP: submenu halaman aktif tetap terbuka. PC: dropdown ditutup.
    for (const [btn, id, judul] of SUBMENU) {
      const aktif = VIEWS[v][0] === judul;
      $(btn).classList.toggle('aktif', aktif);
      if (!hp.matches) subTampil(btn, id, false);
      else if (aktif) subTampil(btn, id, true);
    }
    kameraStop();
    ({ hitung: perbarui, data: renderData, po: () => { poSegarkan(); ssSegarkan(); }, packing: pfRender, db: dbSegarkan, admin: adSegarkan, scan: rtRender, jual: jlSegarkan, pkscan: sbRender })[v]?.();
    menuTampil(false);
    window.scrollTo(0, 0);
  }

  // pindah halaman lewat alamat (#), supaya tombol Back dan refresh tetap di halaman yang sama
  function pergi(v) { if (location.hash === '#' + v) buka(v); else location.hash = v; }

  $('btnMenu').addEventListener('click', () => menuTampil(true));
  $('btnTutupMenu').addEventListener('click', () => menuTampil(false));
  $('sbBackdrop').addEventListener('click', () => menuTampil(false));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && sb.classList.contains('open')) { menuTampil(false); $('btnMenu').focus(); }
  });
  const SUBMENU = [['btnMgmt', 'subMgmt', 'Management'], ['btnRetur', 'subRetur', 'Retur'], ['btnAdminMenu', 'subAdmin', 'Admin'], ['btnPack', 'subPack', 'Packing']];
  const hp = window.matchMedia('(max-width: 760px)');
  function subTampil(btn, id, tampil) {
    $(id).hidden = !tampil;
    $(id).style.left = hp.matches ? '' : $(btn).offsetLeft + 'px';
    $(btn).setAttribute('aria-expanded', String(tampil));
  }
  const tutupDropdown = kecuali => SUBMENU.forEach(([b, s]) => { if (b !== kecuali) subTampil(b, s, false); });
  SUBMENU.forEach(([btn, id]) => $(btn).addEventListener('click', () => {
    const buka_ = $(id).hidden;
    if (!hp.matches) tutupDropdown(btn);
    subTampil(btn, id, buka_);
  }));
  document.addEventListener('click', e => { if (!hp.matches && !e.target.closest('#sidebar')) tutupDropdown(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !hp.matches) tutupDropdown(); });
  sb.addEventListener('click', e => { if (e.target.closest('a') && !hp.matches) tutupDropdown(); });
  hp.addEventListener('change', () => { menuTampil(false); tutupDropdown(); });
  window.addEventListener('hashchange', () => buka(location.hash.slice(1)));

  /* ================= Pembantu umum ================= */

  const simMata = m => m === 'CNY' ? '¥' : 'Rp';
  const uangMata = (n, m) => simMata(m) + ' ' + n.toLocaleString('id-ID', { maximumFractionDigits: 2 });
  const angkaIn = n => n > 0 ? String(n).replace('.', ',') : '';
  // Database Produk memakai gram di layar; di penyimpanan tetap kg supaya Kalkulator dan Packing tidak berubah
  const kgKeGram = kg => Math.round((Number(kg) || 0) * 1000 * 100) / 100;
  const gramKeKg = g => Math.round(g * 1000) / 1e6;
  const dec = n => String(Math.round(n * 100) / 100).replace('.', ',');
  const idBaru = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const hariIni = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const tglIndo = iso => {
    const [y, m, d] = String(iso).split('-').map(Number);
    return y ? new Date(y, m - 1, d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  };
  const baris_ = teks => esc(teks).replace(/\n/g, '<br>');
  const csvSel = s => { s = String(s ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const namaFile = s => String(s).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

  let tToast;
  function toast(teks) {
    const t = $('toast');
    t.textContent = teks; t.hidden = false;
    clearTimeout(tToast);
    tToast = setTimeout(() => { t.hidden = true; }, 2600);
  }

  function kirimCsv(nama, baris) {
    catat('unduh', 'CSV', nama);
    const url = URL.createObjectURL(new Blob(['﻿' + baris.map(b => b.join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: nama });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Cetak dokumen (PO, Packing List): hanya isi #printArea yang keluar di kertas
  function cetakArea(html, label) {
    catat('cetak', 'Dokumen', label || (html.match(/<h[1-3][^>]*>(.*?)<\/h[1-3]>/) || [])[1]?.replace(/<[^>]+>/g, '') || 'Cetak dokumen (PO / Packing List)');
    const a = $('printArea');
    a.innerHTML = html;
    document.body.classList.add('printing');
    const bersih = () => { document.body.classList.remove('printing'); a.innerHTML = ''; window.removeEventListener('afterprint', bersih); };
    window.addEventListener('afterprint', bersih);
    window.print();
  }

  function docKop() {
    const isi = [admin.alamat && baris_(admin.alamat), [admin.telp, admin.email].filter(Boolean).map(esc).join(' · ')].filter(Boolean).join('<br>');
    return `<div class="doc-kop"><b>${esc(admin.nama || 'Poki Collections')}</b>${isi ? '<br>' + isi : ''}</div>`;
  }

  async function kategoriBaru(sel) {
    const baru = (await popMinta('Nama kategori baru:') || '').trim();
    if (!baru) return;
    const ada = kategori.find(k => k.toLowerCase() === baru.toLowerCase());
    if (!ada) { kategori.push(baru); tulis(K_KAT, kategori); }
    document.querySelectorAll('select[data-k="kategori"], #dbKategori').forEach(s => isiKategori(s, s.value));
    sel.value = ada || baru;
    if (sel.id === 'dbKategori') dbExpTampil();
    if (sel.closest('#view-hitung')) perbarui();
  }

  /* ================= Database Produk ================= */

  let dbEdit = null, dbPopup = false, dbDialog = null, dbSlot = null, dbFotoIsi = '';
  const fotoOk = f => typeof f === 'string' && f.startsWith('data:image/');
  const dbFotoTampil = () => {
    const p = $('dbFotoPrev');
    p.style.backgroundImage = fotoOk(dbFotoIsi) ? `url(${dbFotoIsi})` : '';
    p.textContent = fotoOk(dbFotoIsi) ? '' : '🐶';
    $('btnDbFotoHapus').hidden = !fotoOk(dbFotoIsi);
  };
  /* Exp date: hanya untuk kategori Makanan Anjing */
  const adaExp = kat => String(kat || '').trim().toLowerCase() === 'makanan anjing';
  const dbExpTampil = () => { $('dbExpBox').hidden = !adaExp($('dbKategori').value); };
  // terima tanggal Excel (angka seri / Date) atau teks (2026-12-31, 31/12/2026, 31-12-2026) -> YYYY-MM-DD, '' bila tak terbaca
  function tglExp(v) {
    if (v instanceof Date && !isNaN(v)) return v.toISOString().slice(0, 10);
    const t = String(v ?? '').trim();
    if (!t) return '';
    if (/^\d{5}(\.\d+)?$/.test(t) && +t > 20000 && +t < 80000) return new Date(Math.round((+t - 25569) * 864e5)).toISOString().slice(0, 10);
    let m = t.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/), y, mo, d;
    if (m) [y, mo, d] = [m[1], m[2], m[3]];
    else if ((m = t.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2}|\d{4})$/))) [d, mo, y] = [m[1], m[2], m[3].length === 2 ? '20' + m[3] : m[3]];
    else return '';
    const iso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`, c = new Date(iso + 'T00:00:00Z');
    return !isNaN(c) && c.toISOString().slice(0, 10) === iso ? iso : '';
  }
  const tglTampil = iso => iso ? iso.split('-').reverse().join('/') : '–';
  const expLewat = iso => !!iso && iso < new Date().toLocaleDateString('en-CA');
  const formKosong = b => ['nama', 'harga', 'qty', 'isi', 'berat', 'p', 'l', 't', 'pasar'].every(k => !String(b[k] ?? '').trim());

  // SKU: MAINAJGBLN-VVVCCC (VVV = varian, CCC = warna; 001 = Random)
  let skuManual = false;
  const POLA_SKU = /^([\p{L}\p{N}]+)-(\d{3})(\d{3})$/u;
  const kecil = t => String(t || '').trim().toLowerCase();

  function skuDasar(nama) {
    const kata = String(nama).toUpperCase().match(/[\p{L}\p{N}]+/gu) || [];
    return kata.map((k, i) => {
      if (!i) return k.slice(0, 4);
      const x = k.replace(/N(?=[B-DF-HJ-NP-TV-Z])/g, '');
      return (x[0] + x.slice(1).replace(/[AIUEO]/g, '')).slice(0, 3);
    }).join('');
  }

  function dbSkuBaru(nama, varian, warna, sumber = db) {
    const dasar = skuDasar(nama);
    if (!dasar) return '';
    const lain = sumber.filter(x => x.id !== dbEdit).map(x => ({ x, m: String(x.sku).toUpperCase().match(POLA_SKU) })).filter(o => o.m);
    const sedasar = lain.filter(o => o.m[1] === dasar);
    let c = 1;
    if (kecil(warna) && kecil(warna) !== 'random') {
      const ada = lain.find(o => kecil(o.x.warna) === kecil(warna));
      c = ada ? +ada.m[3] : lain.reduce((m, o) => Math.max(m, +o.m[3]), 1) + 1;
    }
    let v = 0;
    if (kecil(varian)) {
      const ada = sedasar.find(o => kecil(o.x.nama) === kecil(nama) && kecil(o.x.varian) === kecil(varian));
      v = ada ? +ada.m[2] : sedasar.reduce((m, o) => Math.max(m, +o.m[2]), 0) + 1;
    }
    const buat = () => `${dasar}-${String(v).padStart(3, '0')}${String(c).padStart(3, '0')}`;
    // nama berbeda dengan singkatan sama: geser nomor varian
    while (sedasar.some(o => o.x.sku.toUpperCase() === buat() && kecil(o.x.nama) !== kecil(nama))) v++;
    return buat();
  }

  // Ubah SKU otomatis versi lama (PK-0001) ke format baru
  function skuUbahLama() {
    const lama = db.filter(x => /^PK-\d+$/i.test(x.sku || '')).reverse();
    for (const x of lama) {
      dbEdit = x.id;
      let sku = dbSkuBaru(x.nama, x.varian, x.warna);
      // nama kembar: naikkan nomor varian sampai unik
      while (sku && db.some(y => y !== x && y.sku === sku)) sku = sku.replace(/-(\d{3})/, (_, v) => '-' + String(+v + 1).padStart(3, '0'));
      if (sku) { x.sku = sku; x.warna = x.warna || 'Random'; }
    }
    dbEdit = null;
    if (lama.length) tulis(K_DB, db);
  }

  function dbIsiForm(x = {}) {
    dbEdit = x.id || null;
    $('dbSku').value = x.sku || '';
    $('dbNama').value = x.nama || '';
    $('dbVarian').value = x.varian || '';
    $('dbWarna').value = x.warna === 'Random' ? '' : x.warna || '';
    skuManual = !!x.sku;
    isiKategori($('dbKategori'), x.kategori);
    $('dbExp').value = x.exp || '';
    dbExpTampil();
    $('dbSupplier').value = x.supplier || '';
    $('dbMata').value = x.mata === 'CNY' ? 'CNY' : 'IDR';
    $('dbHarga').dataset.sim = simMata($('dbMata').value);
    $('dbHarga').value = angkaIn(x.harga);
    formatUang($('dbHarga'));
    [['dbIsi', 'isi'], ['dbP', 'p'], ['dbL', 'l'], ['dbT', 't']].forEach(([id, k]) => $(id).value = angkaIn(x[k]));
    $('dbBerat').value = angkaIn(kgKeGram(x.berat));
    dbFotoIsi = fotoOk(x.foto) ? x.foto : ''; $('dbFoto').value = ''; dbFotoTampil();
    $('dbJudul').textContent = dbEdit ? 'Edit produk' : 'Tambah produk';
    $('btnDbSimpan').textContent = dbEdit ? 'Simpan perubahan' : 'Simpan produk';
    $('btnDbBatal').hidden = !(dbEdit || dbPopup);
    $('btnDbBatal').textContent = dbPopup ? 'Batal' : 'Batal edit';
    $('dbPesan').textContent = '';
  }

  // Form produk yang sama dibuka sebagai popup (Edit, atau + Tambah produk dari card Daftar produk)
  function dbBukaPopup(x) {
    if (dbDialog) return;
    const sec = $('dbJudul').closest('section');
    dbPopup = true;
    dbIsiForm(x || {});
    dbSlot = document.createElement('div'); dbSlot.hidden = true;
    sec.before(dbSlot);
    dbDialog = document.createElement('dialog');
    dbDialog.className = 'form-pop';
    dbDialog.append(sec);
    dbDialog.addEventListener('close', () => {
      dbSlot.replaceWith(sec);
      dbDialog.remove(); dbDialog = null; dbPopup = false;
      dbIsiForm();
    });
    document.body.append(dbDialog);
    dbDialog.showModal();
    $('dbNama').focus();
  }

  function dbSimpan() {
    const rec = {
      nama: $('dbNama').value.trim(), varian: $('dbVarian').value.trim(), warna: $('dbWarna').value.trim() || 'Random', kategori: $('dbKategori').value, exp: adaExp($('dbKategori').value) ? $('dbExp').value : '', supplier: $('dbSupplier').value.trim(), mata: $('dbMata').value,
      harga: angka($('dbHarga').value), isi: angka($('dbIsi').value), berat: gramKeKg(angka($('dbBerat').value)),
      p: angka($('dbP').value), l: angka($('dbL').value), t: angka($('dbT').value), foto: dbFotoIsi
    };
    const sku = $('dbSku').value.trim() || (dbEdit && db.find(x => x.id === dbEdit)?.sku) || dbSkuBaru(rec.nama, rec.varian, rec.warna);
    const salah = !rec.nama ? 'Isi nama produk.'
      : ['harga', 'isi', 'berat', 'p', 'l', 't'].some(k => !(rec[k] >= 0)) ? 'Harga, isi, berat dan dimensi harus berupa angka 0 atau lebih.'
      : !Number.isInteger(rec.isi) ? 'Isi per dus harus bilangan bulat.'
      : db.some(x => x.id !== dbEdit && String(x.sku).toLowerCase() === sku.toLowerCase()) ? `SKU "${sku}" sudah dipakai produk lain.` : '';
    $('dbPesan').textContent = salah;
    if (salah) return;
    if (dbEdit) db = db.map(x => x.id === dbEdit ? { ...x, ...rec, sku } : x);
    else db.unshift({ id: idBaru(), sku, ...rec });
    if (!tulis(K_DB, db)) { $('dbPesan').textContent = 'Gagal menyimpan: penyimpanan browser penuh atau diblokir.'; return; }
    if (dbDialog) dbDialog.close(); else dbIsiForm(); // di popup: tutup, form dikembalikan ke card dan dikosongkan
    isiDbSel(); dbRender();
    toast('Produk tersimpan.');
  }

  // dari satu baris di Kalkulator
  async function dbDariItem(el) {
    const b = Object.fromEntries([...el.querySelectorAll('[data-k]')].map(i => [i.dataset.k, i.value]));
    const nama = b.nama.trim();
    if (!nama) return toast('Isi nama barang dulu.');
    const rec = { nama, kategori: b.kategori, mata: $('mataUang').value,
      harga: angka(b.harga) || 0, isi: angka(b.isi) || 0, berat: angka(b.berat) || 0, p: angka(b.p) || 0, l: angka(b.l) || 0, t: angka(b.t) || 0 };
    const ada = db.find(x => String(x.nama).toLowerCase() === nama.toLowerCase());
    if (ada) {
      if (!await popTanya(`"${ada.nama}" sudah ada di Database Produk. Perbarui datanya?`)) return;
      Object.assign(ada, rec);
    } else db.unshift({ id: idBaru(), sku: dbSkuBaru(nama), supplier: '', warna: 'Random', ...rec });
    tulis(K_DB, db); isiDbSel();
    toast('Tersimpan ke Database Produk.');
  }

  async function dbKeKalkulator(id) {
    const x = db.find(d => String(d.id) === String(id));
    if (!x) return;
    if (x.mata && x.mata !== $('mataUang').value && x.harga > 0) {
      if (bacaForm().some(b => b.harga.trim())) {
        return await popInfo(`Harga produk ini dalam ${x.mata === 'CNY' ? 'Yuan' : 'Rupiah'}, sedangkan kalkulator memakai ${x.mata === 'CNY' ? 'Rupiah' : 'Yuan'} dan sudah berisi harga. Samakan mata uangnya atau kosongkan dulu kalkulator.`);
      }
      $('mataUang').value = x.mata;
      $('wrapKurs').hidden = x.mata !== 'CNY';
      document.querySelectorAll('[data-k="harga"]').forEach(formatUang);
      kursOtomatis();
    }
    if (bacaForm().every(formKosong)) $('daftar').innerHTML = '';
    tambah({ nama: x.nama, kategori: x.kategori, harga: angkaIn(x.harga), isi: angkaIn(x.isi), berat: angkaIn(x.berat), p: angkaIn(x.p), l: angkaIn(x.l), t: angkaIn(x.t) });
    nomori(); perbarui(); pergi('hitung');
    toast('Ditambahkan ke Kalkulator. Isi jumlah pesan.');
  }

  function isiDbSel() {
    const sel = $('dbPilih'), lama = sel.value;
    sel.innerHTML = `<option value="">${db.length ? 'Pilih dari Database Produk…' : 'Database Produk masih kosong'}</option>` +
      db.map(x => `<option value="${esc(x.id)}">${esc(x.sku)} · ${esc(x.nama)}</option>`).join('');
    sel.value = db.some(x => String(x.id) === lama) ? lama : '';
    $('btnDariDb').disabled = !db.length;
  }

  function dbRender() {
    const q = $('dbCari').value.trim().toLowerCase();
    const daftar = db.filter(x => !q || `${x.sku} ${x.nama} ${x.kategori} ${x.supplier}`.toLowerCase().includes(q));
    $('dbJumlah').textContent = db.length ? (q ? `${daftar.length} / ${db.length}` : String(db.length)) : '';
    $('dbBody').innerHTML = daftar.length ? daftar.map(x => `<tr class="db-baris" data-id="${esc(x.id)}" tabindex="0" title="Klik untuk membuka">
      <td class="kiri"><button type="button" class="sku-salin" data-sku="${esc(x.sku)}" title="Klik untuk menyalin">${esc(x.sku)} ⧉</button></td><td class="kiri">${kodeSku(x.sku)}</td><td class="kiri"><div class="db-nama"><span class="db-foto"${fotoOk(x.foto) ? ` style="background-image:url(${esc(x.foto)})"` : ''}>${fotoOk(x.foto) ? '' : '🐶'}</span><span>${esc([x.nama, x.varian, x.warna].filter(Boolean).join(' · '))}</span></div></td><td class="kiri">${esc(x.kategori)}</td><td class="kiri">${adaExp(x.kategori) && x.exp ? `${tglTampil(x.exp)}${expLewat(x.exp) ? ' <span class="tag">Kedaluwarsa</span>' : ''}` : '–'}</td><td class="kiri">${esc(x.supplier || '–')}</td>
      <td class="kanan">${x.harga > 0 ? uangMata(x.harga, x.mata) : '–'}</td>
      <td class="kanan">${x.isi > 0 ? num(x.isi) : '–'}</td>
      <td class="kanan">${x.p > 0 && x.l > 0 && x.t > 0 ? `${num(x.p, 2)} × ${num(x.l, 2)} × ${num(x.t, 2)}` : '–'}</td>
      <td class="kanan">${x.berat > 0 ? num(kgKeGram(x.berat), 2) + ' g' : '–'}</td>
</tr>`).join('')
      : `<tr><td colspan="10" class="kiri notice">${db.length ? 'Tidak ada yang cocok.' : 'Belum ada produk. Isi formulir atau pakai "Simpan ke Database" di Kalkulator.'}</td></tr>`;
  }

  /* ---------- Barcode (Code 128) dan QR untuk SKU ---------- */
  const kodeCache = new Map();
  function svgBarcode(sku) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    try { JsBarcode(svg, String(sku), { format: 'CODE128', displayValue: false, margin: 0, height: 40, width: 2 }); } catch (e) { return ''; }
    const w = svg.getAttribute('width') || '100', h = svg.getAttribute('height') || '40';
    if (!svg.getAttribute('viewBox')) svg.setAttribute('viewBox', `0 0 ${parseFloat(w)} ${parseFloat(h)}`);
    // panjang selalu sama untuk semua SKU: batang direntangkan merata ke lebar tetap
    ['width', 'height', 'style'].forEach(a => svg.removeAttribute(a));
    svg.setAttribute('preserveAspectRatio', 'none');
    return svg.outerHTML;
  }
  function svgQr(sku) {
    try { const q = qrcode(0, 'M'); q.addData(String(sku)); q.make(); return q.createSvgTag({ cellSize: 4, margin: 16, scalable: true }); } catch (e) { return ''; }
  }
  function kodeSku(sku) {
    if (!sku) return '–';
    if (!kodeCache.has(sku)) kodeCache.set(sku, { bc: svgBarcode(sku), qr: svgQr(sku) });
    const k = kodeCache.get(sku);
    return `<div class="kode"><span class="kode-bc" data-sku="${esc(sku)}" role="img" aria-label="Barcode ${esc(sku)}">${k.bc}</span><span class="kode-qr" data-sku="${esc(sku)}" role="img" aria-label="QR ${esc(sku)}">${k.qr}</span></div>`;
  }
  // klik Barcode / QR di tabel: tampil besar beserta SKU
  function bukaKode(sku, jenis) {
    kodeSku(sku);
    const k = kodeCache.get(sku), x = db.find(d => d.sku === sku);
    if (!k) return;
    const d = document.createElement('dialog');
    d.className = 'pop lebar kode-pop';
    d.innerHTML = `<h2>${jenis === 'qr' ? 'QR Code' : 'Barcode'}</h2><div class="kode-besar ${jenis}">${jenis === 'qr' ? k.qr : k.bc}</div>
      <p class="kode-sku">${esc(sku)}</p>${x ? `<small>${esc([x.nama, x.varian, x.warna && x.warna !== 'Random' ? x.warna : ''].filter(Boolean).join(' · '))}</small>` : ''}
      <div class="pop-aksi"><button class="btn btn-primary">Tutup</button></div>`;
    d.addEventListener('click', e => { if (e.target.closest('button') || e.target === d) d.close(); });
    d.addEventListener('close', () => d.remove());
    document.body.append(d); d.showModal();
  }
  function cetakLabel(daftar) {
    const ada = daftar.filter(x => x.sku);
    if (!ada.length) return toast('Belum ada produk dengan SKU.');
    cetakArea(`<div class="label-grid">${ada.map(x => {
      const k = kodeSku(x.sku);
      return `<div class="label">${k}<b>${esc(x.sku)}</b><small>${esc([x.nama, x.varian, x.warna && x.warna !== 'Random' ? x.warna : ''].filter(Boolean).join(' '))}</small></div>`;
    }).join('')}</div>`, ada.length === 1 ? `Cetak label ${ada[0].sku}` : `Cetak ${ada.length} label produk`);
  }
  $('btnDbLabel').addEventListener('click', () => {
    const q = $('dbCari').value.trim().toLowerCase();
    cetakLabel(db.filter(x => !q || `${x.sku} ${x.nama} ${x.kategori} ${x.supplier}`.toLowerCase().includes(q)));
  });

  function dbSegarkan() { isiDbSel(); dbRender(); }

  /* ---------- Upload massal (Excel / PDF) ---------- */
  const KOLOM_DB = {
    sku: ['sku', 'kode', 'kode produk', 'kode barang', 'seller sku', 'nomor sku', 'no sku'],
    nama: ['nama produk', 'nama', 'produk', 'nama barang', 'product name', 'item name', 'barang'],
    varian: ['varian', 'variant', 'variasi', 'ukuran'],
    warna: ['warna', 'color', 'colour'],
    kategori: ['kategori', 'category', 'jenis'],
    exp: ['exp date', 'exp', 'expired', 'expired date', 'tanggal exp', 'tgl exp', 'kadaluarsa', 'kedaluwarsa', 'tanggal kadaluarsa', 'tanggal kedaluwarsa', 'expiry date'],
    supplier: ['supplier', 'pemasok', 'toko'],
    mata: ['mata uang', 'currency', 'matauang'],
    harga: ['harga', 'harga beli', 'harga modal', 'price', 'harga (rp)', 'harga (¥)', 'harga satuan'],
    isi: ['isi per dus', 'isi/dus', 'isi dus', 'isi', 'pcs per dus', 'qty per carton', 'isi per karton'],
    berat: ['berat', 'berat per pcs', 'berat (gram)', 'berat (g)', 'berat (gr)', 'berat gram', 'berat (kg)', 'berat/pcs', 'weight'],
    p: ['panjang', 'panjang (cm)', 'p', 'length'],
    l: ['lebar', 'lebar (cm)', 'l', 'width'],
    t: ['tinggi', 'tinggi (cm)', 't', 'height']
  };
  let dbMassal = [];
  const dbMassalPesan = (t, jenis = '') => { $('dbMassalPesan').textContent = t; $('dbMassalPesan').className = 'notice ' + jenis; };
  const namaProduk = x => [x.nama, x.varian, x.warna && x.warna !== 'Random' ? x.warna : ''].filter(Boolean).join(' · ');

  function dbPetakan(baris) {
    const norm = v => String(v ?? '').trim().toLowerCase();
    const cari = (judul, k) => judul.findIndex(j => KOLOM_DB[k].includes(j));
    const h = baris.slice(0, 20).findIndex(r => { const j = r.map(norm); return cari(j, 'nama') >= 0 && Object.keys(KOLOM_DB).some(k => k !== 'nama' && cari(j, k) >= 0); });
    if (h < 0) throw new Error('Judul kolom tidak ditemukan. Baris judul minimal berisi Nama Produk dan satu kolom lain (mis. SKU atau Harga).');
    const judul = baris[h].map(norm), c = Object.fromEntries(Object.keys(KOLOM_DB).map(k => [k, cari(judul, k)]));
    const teks = (r, k) => c[k] >= 0 ? String(r[c[k]] ?? '').trim() : '';
    const num_ = (r, k) => { const t = teks(r, k); return t === '' ? 0 : angka(t); };
    const rows = [];
    for (const r of baris.slice(h + 1)) {
      if (!r.some(x => String(x ?? '').trim())) continue;
      const mata = /cny|yuan|rmb|¥/i.test(teks(r, 'mata')) || /¥/.test(teks(r, 'harga')) ? 'CNY' : 'IDR';
      const x = { sku: teks(r, 'sku').toUpperCase(), nama: teks(r, 'nama'), varian: teks(r, 'varian'), warna: teks(r, 'warna') || 'Random', kategori: teks(r, 'kategori'), exp: c.exp >= 0 ? tglExp(r[c.exp]) : '', expAsal: c.exp >= 0 ? String(r[c.exp] ?? '').trim() : '', supplier: teks(r, 'supplier'), mata,
        harga: num_(r, 'harga'), isi: num_(r, 'isi'), berat: gramKeKg(num_(r, 'berat') * (/kg/.test(judul[c.berat] || '') ? 1000 : 1)), p: num_(r, 'p'), l: num_(r, 'l'), t: num_(r, 't'), salah: '', pakai: true };
      x.salah = !x.nama && !x.sku ? 'Nama kosong'
        : ['harga', 'isi', 'berat', 'p', 'l', 't'].some(k => !(x[k] >= 0)) ? 'Ada angka yang salah'
        : !Number.isInteger(x.isi) ? 'Isi per dus harus bilangan bulat'
        : x.expAsal && !x.exp && adaExp(x.kategori || kategori[0]) ? 'Format Exp date tidak terbaca' : '';
      if (x.salah) x.pakai = false;
      rows.push(x);
    }
    return rows;
  }

  // Tentukan SKU tiap baris: yang diisi dipakai, yang kosong dibuat otomatis dari nama + varian + warna
  function dbSiapkan() {
    const kerja = db.map(x => ({ ...x })), ada = new Map(kerja.map(x => [String(x.sku).toLowerCase(), x]));
    const dipakai = new Set();
    const aktif = dbMassal.filter(m => !m.salah);
    aktif.forEach(m => { m.status = ''; m.cocok = null; m.otomatis = false; });
    // 1) SKU yang diisi
    for (const m of aktif.filter(m => m.sku)) {
      const key = m.sku.toLowerCase(), lama = ada.get(key);
      if (dipakai.has(key)) { m.salah = 'SKU dobel di file'; m.pakai = false; continue; }
      if (!lama && !m.nama) { m.salah = 'Nama kosong'; m.pakai = false; continue; }
      dipakai.add(key); m.cocok = lama || null;
      if (!lama) { const o = { id: '_', sku: m.sku, nama: m.nama, varian: m.varian, warna: m.warna }; kerja.push(o); ada.set(key, o); }
    }
    // 2) SKU kosong: produk yang sama (nama, varian, warna) memakai SKU yang sudah ada, selain itu buat baru
    for (const m of aktif.filter(m => !m.sku && !m.salah)) {
      const sama = kerja.find(x => kecil(x.nama) === kecil(m.nama) && kecil(x.varian) === kecil(m.varian) && kecil(x.warna || 'Random') === kecil(m.warna));
      if (sama && dipakai.has(String(sama.sku).toLowerCase())) { m.salah = 'Produk sama sudah ada di file'; m.pakai = false; continue; }
      if (sama) { m.sku = sama.sku; m.cocok = db.find(x => x.sku === sama.sku) || null; dipakai.add(String(sama.sku).toLowerCase()); m.otomatis = !m.cocok; continue; }
      m.sku = dbSkuBaru(m.nama, m.varian, m.warna, kerja);
      m.otomatis = true;
      if (!m.sku) { m.salah = 'SKU tidak bisa dibuat dari nama ini'; m.pakai = false; continue; }
      dipakai.add(m.sku.toLowerCase());
      kerja.push({ id: '_', sku: m.sku, nama: m.nama, varian: m.varian, warna: m.warna });
    }
    aktif.forEach(m => { if (!m.salah) m.status = m.cocok ? 'Perbarui produk yang ada' : m.otomatis ? 'Baru · SKU dibuat otomatis' : 'Baru'; });
  }

  function dbMassalRender() {
    $('dbMassal').hidden = !dbMassal.length;
    $('dbMassalBody').innerHTML = dbMassal.map((m, i) => `<tr${m.salah ? ' class="salah"' : ''}>
      <td class="kiri"><input type="checkbox" data-m="${i}"${m.pakai ? ' checked' : ''}${m.salah ? ' disabled' : ''} aria-label="Simpan ${esc(m.nama)}"></td>
      <td class="kiri">${m.sku ? esc(m.sku) : '–'}</td><td class="kiri">${esc(namaProduk(m) || '–')}</td><td class="kiri">${esc(m.kategori || '–')}</td><td class="kiri">${m.exp && adaExp(m.kategori || m.cocok?.kategori || kategori[0]) ? tglTampil(m.exp) : '–'}</td><td class="kiri">${esc(m.supplier || '–')}</td>
      <td class="kanan">${m.harga > 0 ? uangMata(m.harga, m.mata) : '–'}</td><td class="kanan">${m.isi > 0 ? num(m.isi) : '–'}</td><td class="kanan">${m.berat > 0 ? num(kgKeGram(m.berat), 2) : '–'}</td>
      <td class="kanan">${m.p > 0 && m.l > 0 && m.t > 0 ? `${num(m.p, 2)}×${num(m.l, 2)}×${num(m.t, 2)}` : '–'}</td>
      <td class="kiri">${esc(m.salah || m.status || '')}</td></tr>`).join('');
    const n = dbMassal.filter(m => m.pakai && !m.salah).length;
    $('dbMassalSimpan').textContent = `Simpan ${n} produk terpilih`;
    $('dbMassalSimpan').disabled = !n;
  }

  async function dbBacaFile(files) {
    const B = window.pokiBerkas;
    if (!B) return dbMassalPesan('Fitur upload belum siap, muat ulang halaman.', 'error');
    const baru = [];
    for (const f of files) {
      const pdf = /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
      if (!pdf && !/\.(xlsx|xls|csv)$/i.test(f.name)) { dbMassalPesan(`"${f.name}" dilewati: pakai .xlsx, .xls, .csv, atau .pdf.`, 'error'); continue; }
      if (f.size > 10e6) { dbMassalPesan(`"${f.name}" terlalu besar (maksimal 10 MB).`, 'error'); continue; }
      try {
        dbMassalPesan(`Membaca ${f.name}…`);
        const buf = await f.arrayBuffer();
        const judul = j => j.some(t => KOLOM_DB.nama.includes(t)) && j.some(t => Object.keys(KOLOM_DB).some(k => k !== 'nama' && KOLOM_DB[k].includes(t)));
        baru.push(...dbPetakan(pdf ? await B.barisPdf(buf, judul) : await B.barisExcel(buf)));
      } catch (err) { return dbMassalPesan(`${f.name}: ${err.message || 'gagal dibaca.'}`, 'error'); }
    }
    if (!baru.length) return dbMassalPesan('Tidak ada baris produk yang terbaca.', 'error');
    dbMassal = [...dbMassal, ...baru];
    dbSiapkan(); dbMassalRender();
    const salah = dbMassal.filter(m => m.salah).length, auto = dbMassal.filter(m => m.otomatis && !m.salah).length;
    dbMassalPesan(`${baru.length} baris terbaca${auto ? `, ${auto} SKU dibuat otomatis` : ''}${salah ? `, ${salah} bermasalah (tidak ikut disimpan)` : ''}. Periksa tabel lalu tekan Simpan.`, 'sukses');
  }

  function dbMassalSimpan() {
    const pilih = dbMassal.filter(m => m.pakai && !m.salah);
    if (!pilih.length) return;
    let baru = 0, ubah = 0;
    const lamaDb = db, lamaKat = [...kategori];
    const salinan = db.map(x => ({ ...x }));
    for (const m of pilih) {
      const lama = m.cocok && salinan.find(x => x.id === m.cocok.id);
      const kat = m.kategori || lama?.kategori || kategori[0];
      if (!kategori.some(k => k.toLowerCase() === kat.toLowerCase())) kategori.push(kat);
      const rec = { nama: m.nama, varian: m.varian, warna: m.warna, kategori: kategori.find(k => k.toLowerCase() === kat.toLowerCase()), exp: m.exp, supplier: m.supplier, mata: m.mata, harga: m.harga, isi: m.isi, berat: m.berat, p: m.p, l: m.l, t: m.t };
      if (!adaExp(rec.kategori)) rec.exp = ''; // exp date hanya untuk Makanan Anjing
      if (lama) {
        if (!adaExp(rec.kategori)) lama.exp = '';
        for (const [k, v] of Object.entries(rec)) if (v !== '' && v !== 0 && !(k === 'warna' && v === 'Random' && lama.warna)) lama[k] = v;
        ubah++;
      } else { salinan.unshift({ id: idBaru(), sku: m.sku, ...rec }); baru++; }
    }
    db = salinan;
    if (!tulis(K_DB, db) || !tulis(K_KAT, kategori)) {
      db = lamaDb; kategori.length = 0; kategori.push(...lamaKat);
      return dbMassalPesan('Gagal menyimpan: penyimpanan browser penuh atau diblokir.', 'error');
    }
    document.querySelectorAll('select[data-k="kategori"], #dbKategori').forEach(s => isiKategori(s, s.value));
    dbMassal = []; dbMassalRender(); dbSegarkan();
    dbMassalPesan(`Selesai: ${baru} produk baru, ${ubah} diperbarui.`, 'sukses');
    toast('Produk massal tersimpan.');
  }

  const dbDrop = $('dbDrop');
  dbDrop.addEventListener('click', () => $('dbFileMassal').click());
  dbDrop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('dbFileMassal').click(); } });
  for (const n of ['dragenter', 'dragover']) dbDrop.addEventListener(n, e => { e.preventDefault(); dbDrop.classList.add('isi'); });
  for (const n of ['dragleave', 'drop']) dbDrop.addEventListener(n, e => { e.preventDefault(); dbDrop.classList.remove('isi'); });
  dbDrop.addEventListener('drop', e => dbBacaFile([...e.dataTransfer.files]));
  $('dbFileMassal').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; dbBacaFile(f); });
  $('dbMassalBody').addEventListener('change', e => { const i = e.target.dataset.m; if (i !== undefined) { dbMassal[i].pakai = e.target.checked; dbMassalRender(); } });
  $('dbMassalSimpan').addEventListener('click', dbMassalSimpan);
  $('dbMassalBatal').addEventListener('click', () => { dbMassal = []; dbMassalRender(); dbMassalPesan(''); });



  function dbInput(t) {
    if (t.id !== 'dbCari') $('dbPesan').textContent = '';
    if (t.id === 'dbSku') skuManual = !!t.value.trim();
    if (['dbNama', 'dbVarian', 'dbWarna'].includes(t.id) && !skuManual) $('dbSku').value = dbSkuBaru($('dbNama').value, $('dbVarian').value, $('dbWarna').value);
    if (t.id === 'dbMata') { $('dbHarga').dataset.sim = simMata(t.value); formatUang($('dbHarga')); }
    else if (t.id === 'dbCari') dbRender();
  }

  $('dbKategori').addEventListener('change', dbExpTampil);
  $('btnDbKat').addEventListener('click', () => kategoriBaru($('dbKategori')));
  $('btnDbSimpan').addEventListener('click', dbSimpan);
  // foto dipotong persegi dan dikecilkan supaya data tetap ringan (ikut tersinkron ke cloud)
  $('dbFoto').addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const img = await createImageBitmap(f), sisi = Math.min(img.width, img.height);
      const c = Object.assign(document.createElement('canvas'), { width: 240, height: 240 }), g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, 240, 240);
      g.drawImage(img, (img.width - sisi) / 2, (img.height - sisi) / 2, sisi, sisi, 0, 0, 240, 240);
      dbFotoIsi = c.toDataURL('image/jpeg', 0.7);
      $('dbPesan').textContent = '';
    } catch (err) { $('dbPesan').textContent = 'Foto tidak terbaca. Pakai file JPG atau PNG.'; }
    dbFotoTampil();
  });
  $('dbFotoPrev').addEventListener('click', () => $('dbFoto').click());
  $('btnDbFotoHapus').addEventListener('click', () => { dbFotoIsi = ''; $('dbFoto').value = ''; dbFotoTampil(); });
  $('btnDbBatal').addEventListener('click', () => { if (dbDialog) dbDialog.close(); else dbIsiForm(); });
  $('btnDbTambah').addEventListener('click', () => dbBukaPopup());
  $('btnDariDb').addEventListener('click', () => { if ($('dbPilih').value) dbKeKalkulator($('dbPilih').value); else toast('Pilih produk dulu.'); });
  // Klik satu produk di daftar: popup detail berisi tombol Ke Kalkulator, Edit, Hapus
  function dbBukaDetail(x) {
    const d = document.createElement('dialog');
    d.className = 'pop db-detail';
    const baris = [
      ['SKU', x.sku], ['Kategori', x.kategori],
      adaExp(x.kategori) && x.exp ? ['Exp date', tglTampil(x.exp)] : null,
      ['Supplier', x.supplier], ['Harga', x.harga > 0 ? uangMata(x.harga, x.mata) : ''],
      ['Isi per dus', x.isi > 0 ? num(x.isi) + ' pcs' : ''],
      ['Dimensi dus', x.p > 0 && x.l > 0 && x.t > 0 ? `${num(x.p, 2)} × ${num(x.l, 2)} × ${num(x.t, 2)} cm` : ''],
      ['Berat per pcs', x.berat > 0 ? num(kgKeGram(x.berat), 2) + ' g' : '']
    ].filter(Boolean).filter(r => r[1]);
    d.innerHTML = `<button type="button" class="pop-x" data-tutup aria-label="Tutup">✕</button>
      <span class="db-foto-besar"${fotoOk(x.foto) ? ` style="background-image:url(${esc(x.foto)})"` : ''}>${fotoOk(x.foto) ? '' : '🐶'}</span>
      <h3></h3>
      <dl>${baris.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      <div class="db-detail-aksi">
        <button type="button" class="btn btn-primary" data-aksi="db-calc">Ke Kalkulator</button>
        <button type="button" class="btn btn-ghost" data-aksi="db-edit">Edit</button>
        <button type="button" class="btn btn-danger" data-aksi="db-hapus">Hapus</button>
      </div>`;
    d.querySelector('h3').textContent = [x.nama, x.varian, x.warna].filter(Boolean).join(' · ');
    d.addEventListener('click', async e => {
      const b = e.target.closest('button[data-aksi]');
      if (b) {
        d.close();
        if (b.dataset.aksi === 'db-calc') dbKeKalkulator(x.id);
        else if (b.dataset.aksi === 'db-edit') dbBukaPopup(x);
        else if (await popTanya(`Hapus "${x.nama}" dari Database Produk?`)) {
          db = db.filter(y => y !== x);
          tulis(K_DB, db);
          if (dbEdit === x.id) dbIsiForm();
          dbSegarkan();
        }
        return;
      }
      d.close(); // klik di mana saja (selain tombol aksi) menutup popup
    });
    d.addEventListener('close', () => d.remove());
    document.body.append(d);
    d.showModal();
  }

  $('dbBody').addEventListener('click', e => {
    const kd = e.target.closest('.kode-bc, .kode-qr');
    if (kd?.dataset.sku) return bukaKode(kd.dataset.sku, kd.classList.contains('kode-qr') ? 'qr' : 'bc');
    if (e.target.closest('.sku-salin')) return; // tombol salin SKU tetap hanya menyalin
    const x = db.find(d => String(d.id) === e.target.closest('tr[data-id]')?.dataset.id);
    if (x) dbBukaDetail(x);
  });
  $('dbBody').addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.target.closest('button')) return;
    const x = db.find(d => String(d.id) === e.target.closest('tr[data-id]')?.dataset.id);
    if (x) dbBukaDetail(x);
  });

  /* ================= Pembuatan PO ================= */

  let poEdit = null;

  // Format: PO-Supplier-YYYYMMDD0001. Nomor urut terpisah untuk tiap supplier.
  let pdfPo = [];
  const POLA_PO = /^PO-(.+)-\d{8}(\d{4,})$/;
  const seriKunci = nomor => { const m = String(nomor).match(POLA_PO); return m ? [m[1].toLowerCase(), +m[2]] : null; };
  function poNomorBaru(iso, supplier) {
    const nama = String(supplier || '').replace(/[^\p{L}\p{N}]+/gu, '');
    if (!nama) return '';
    const kunci = nama.toLowerCase();
    const maks = [...po, ...pdfPo].reduce((m, x) => { const k = seriKunci(x.nomor); return k && k[0] === kunci ? Math.max(m, k[1]) : m; }, baca(K_SERI, {})[kunci] || 0);
    return `PO-${nama}-${(iso || hariIni()).replace(/-/g, '')}${String(maks + 1).padStart(4, '0')}`;
  }
  function seriCatat(nomor) {
    const k = seriKunci(nomor);
    if (!k) return;
    const s = baca(K_SERI, {});
    s[k[0]] = Math.max(s[k[0]] || 0, k[1]);
    tulis(K_SERI, s);
  }
  const poNomorIsi = () => { if (!poEdit) $('poNomor').value = poNomorBaru($('poTanggal').value, $('poSupplier').value); };

  function poSimbol() {
    document.querySelectorAll('#poItems [data-p="harga"]').forEach(i => { i.dataset.sim = simMata($('poMata').value); formatUang(i); });
  }

  function poBaris(d = {}) {
    const el = document.createElement('fieldset');
    el.className = 'item po-line';
    el.dataset.kat = d.kategori || '';
    el.dataset.isi = d.isi || '';
    el.innerHTML = `<div class="grid">
      <label class="wide">Nama barang <input data-p="nama" value="${esc(d.nama || '')}"></label>
      <label>Qty (pcs) <input data-p="qty" inputmode="numeric" value="${esc(d.qty ?? '')}"></label>
      <label>Harga satuan <input data-p="harga" class="uang" inputmode="decimal" value="${esc(angkaIn(d.harga))}"></label>
      <div class="po-sum">Jumlah <b data-p="jumlah">–</b></div>
      <button type="button" class="btn btn-danger btn-small" data-aksi="po-hapus-baris">Hapus baris</button>
    </div>`;
    $('poItems').appendChild(el);
    poSimbol();
  }

  function poBaca() {
    return [...$('poItems').children].map(el => {
      const f = k => el.querySelector(`[data-p="${k}"]`).value;
      return { nama: f('nama').trim(), kategori: el.dataset.kat, isi: Number(el.dataset.isi) || 0,
        qty: angka(f('qty')), harga: angka(f('harga')), kosong: !f('nama').trim() && !f('qty').trim() && !f('harga').trim() };
    });
  }

  function poHitung() {
    const mata = $('poMata').value;
    let total = 0;
    [...$('poItems').children].forEach(el => {
      const q = angka(el.querySelector('[data-p="qty"]').value) || 0, h = angka(el.querySelector('[data-p="harga"]').value) || 0;
      total += q * h;
      el.querySelector('[data-p="jumlah"]').textContent = uangMata(q * h, mata);
    });
    $('poTotal').textContent = uangMata(total, mata);
  }

  function poIsiDariGrup(id) {
    const g = grup.find(x => String(x.id) === String(id));
    if (!g) return;
    $('poMata').value = g.mata === 'CNY' ? 'CNY' : 'IDR';
    $('poItems').innerHTML = '';
    g.rows.forEach(r => poBaris({ nama: r.nama, kategori: r.kategori, isi: r.isi, qty: r.qty, harga: r.harga }));
    if (!g.rows.length) poBaris();
    poSimbol(); poHitung();
    if (g.rows.some(r => !(r.harga > 0))) toast('Grup lama: harga belum tersimpan, isi harga satuan secara manual.');
  }

  function poSegarkan() {
    const sel = $('poGrup'), lama = sel.value;
    sel.innerHTML = '<option value="">— isi manual, atau pilih grup —</option>' +
      grup.map(g => `<option value="${esc(g.id)}">${esc(g.nama)} · ${esc(g.tanggal)}</option>`).join('');
    sel.value = grup.some(g => String(g.id) === lama) ? lama : '';
    poRenderDaftar();
  }

  function poReset() {
    poEdit = null;
    $('poGrup').value = '';
    ['poKontak', 'poCatatan'].forEach(id => $(id).value = '');
    $('poSupplier').value = admin.tujuan;
    $('poMata').value = 'IDR';
    $('poTanggal').value = hariIni();
    poNomorIsi();
    $('poItems').innerHTML = '';
    poBaris(); poHitung();
    $('poPesan').textContent = '';
    $('poJudulForm').textContent = 'Buat PO baru';
    $('btnPoSimpan').textContent = 'Simpan PO';
    $('btnPoBatal').hidden = true;
  }

  function poMuat(p) {
    poReset();
    poEdit = p.id;
    $('poNomor').value = p.nomor; $('poTanggal').value = p.tanggal; $('poSupplier').value = p.supplier;
    $('poKontak').value = p.kontak || ''; $('poCatatan').value = p.catatan || ''; $('poMata').value = p.mata === 'CNY' ? 'CNY' : 'IDR';
    $('poItems').innerHTML = '';
    p.items.forEach(i => poBaris(i));
    poSimbol(); poHitung();
    $('poJudulForm').textContent = 'Edit PO';
    $('btnPoSimpan').textContent = 'Simpan perubahan';
    $('btnPoBatal').hidden = false;
    window.scrollTo(0, 0);
  }

  function poSimpan() {
    const nomor = $('poNomor').value.trim(), supplier = $('poSupplier').value.trim();
    const items = poBaca().filter(i => !i.kosong);
    let salah = '';
    if (!nomor) salah = 'Isi nomor PO.';
    else if (po.some(x => x.id !== poEdit && String(x.nomor).toLowerCase() === nomor.toLowerCase())) salah = `Nomor PO "${nomor}" sudah dipakai.`;
    else if (!$('poTanggal').value) salah = 'Isi tanggal PO.';
    else if (!supplier) salah = 'Isi nama supplier.';
    else if (!items.length) salah = 'Tambahkan minimal satu barang.';
    else {
      for (const [n, i] of items.entries()) {
        if (!i.nama) { salah = `Baris ${n + 1}: isi nama barang.`; break; }
        if (!(i.qty > 0) || !Number.isInteger(i.qty)) { salah = `Baris ${n + 1}: qty harus bilangan bulat lebih dari 0.`; break; }
        if (!(i.harga > 0)) { salah = `Baris ${n + 1}: isi harga satuan.`; break; }
      }
    }
    $('poPesan').textContent = salah;
    if (salah) return;

    const lama = po.find(x => x.id === poEdit);
    const g = grup.find(x => String(x.id) === $('poGrup').value);
    const rec = {
      id: lama ? lama.id : idBaru(), nomor, tanggal: $('poTanggal').value, supplier, kontak: $('poKontak').value.trim(),
      mata: $('poMata').value, catatan: $('poCatatan').value.trim(), grupNama: g ? g.nama : (lama?.grupNama || ''),
      items: items.map(({ nama, kategori, isi, qty, harga }) => ({ nama, kategori, isi, qty, harga })),
      dibuat: lama ? lama.dibuat : Date.now()
    };
    const baru = lama ? po.map(x => x.id === rec.id ? rec : x) : [rec, ...po];
    if (!tulis(K_PO, baru)) { $('poPesan').textContent = 'Gagal menyimpan: penyimpanan browser penuh atau diblokir.'; return; }
    po = baru;
    seriCatat(nomor);
    poReset(); poSegarkan();
    toast(`PO ${nomor} tersimpan.`);
  }

  const poTotalNilai = p => p.items.reduce((a, i) => a + i.qty * i.harga, 0);

  function poRenderDaftar() {
    $('poDaftar').innerHTML = po.length ? po.map(p => `<article class="result">
      <div class="po-head"><b>${esc(p.nomor)}</b> <span class="tag">${esc(tglIndo(p.tanggal))}</span></div>
      <p class="hint">${esc(p.supplier)} · ${p.items.length} barang${p.grupNama ? ' · dari ' + esc(p.grupNama) : ''}</p>
      <div class="hpp-inline">Total <b>${uangMata(poTotalNilai(p), p.mata)}</b></div>
      <div class="actions">
        <button type="button" class="btn btn-primary btn-small" data-aksi="po-cetak" data-id="${esc(p.id)}">Cetak / PDF</button>
        <button type="button" class="btn btn-ghost btn-small" data-aksi="po-csv" data-id="${esc(p.id)}">CSV</button>
        <button type="button" class="btn btn-ghost btn-small" data-aksi="po-edit" data-id="${esc(p.id)}">Edit</button>
        <button type="button" class="btn btn-danger btn-small" data-aksi="po-hapus" data-id="${esc(p.id)}">Hapus</button>
      </div></article>`).join('') : '<p class="notice">Belum ada PO.</p>';
  }

  function poDokumen(p) {
    const baris = p.items.map((i, n) => `<tr><td class="kanan">${n + 1}</td><td class="kiri">${esc(i.nama)}</td><td class="kiri">${esc(i.kategori || '')}</td>
      <td class="kanan">${num(i.qty)}</td><td class="kanan">${uangMata(i.harga, p.mata)}</td><td class="kanan">${uangMata(i.qty * i.harga, p.mata)}</td></tr>`).join('');
    return `<div class="doc">
      <div class="doc-top"><div><h1>PURCHASE ORDER</h1><p>No. <b>${esc(p.nomor)}</b><br>Tanggal ${esc(tglIndo(p.tanggal))}</p></div>${docKop()}</div>
      <p><b>Kepada:</b><br>${esc(p.supplier)}${p.kontak ? '<br>' + baris_(p.kontak) : ''}</p>
      <table><thead><tr><th class="kanan">No</th><th class="kiri">Nama barang</th><th class="kiri">Kategori</th><th class="kanan">Qty (pcs)</th><th class="kanan">Harga</th><th class="kanan">Jumlah</th></tr></thead>
      <tbody>${baris}</tbody>
      <tfoot><tr><td colspan="5" class="kanan"><b>Total</b></td><td class="kanan"><b>${uangMata(poTotalNilai(p), p.mata)}</b></td></tr></tfoot></table>
      ${p.catatan ? `<p><b>Catatan:</b><br>${baris_(p.catatan)}</p>` : ''}
      <div class="ttd"><div>Dibuat oleh<span>${esc(admin.nama)}</span></div><div>Disetujui supplier<span>&nbsp;</span></div></div>
    </div>`;
  }

  function poCsv(p) {
    const baris = [['Nomor PO', 'Tanggal', 'Supplier', 'Nama barang', 'Kategori', 'Qty (pcs)', 'Harga', 'Jumlah', 'Mata uang'].map(csvSel)];
    p.items.forEach(i => baris.push([csvSel(p.nomor), p.tanggal, csvSel(p.supplier), csvSel(i.nama), csvSel(i.kategori || ''), i.qty, dec(i.harga), dec(i.qty * i.harga), p.mata]));
    kirimCsv('poki-' + namaFile(p.nomor) + '.csv', baris);
  }

  async function poInput(t) {
    $('poPesan').textContent = '';
    if (t.id === 'poGrup') {
      if (!t.value) return;
      if (poBaca().some(i => !i.kosong) && !await popTanya('Ganti barang yang sudah diisi dengan isi grup ini?')) { t.value = ''; return; }
      poIsiDariGrup(t.value);
      return;
    }
    if (t.id === 'poSupplier' || t.id === 'poTanggal') poNomorIsi();
    if (t.id === 'poMata') poSimbol();
    poHitung();
  }

  $('btnPoBaris').addEventListener('click', () => { poBaris(); poHitung(); });
  $('btnPoSimpan').addEventListener('click', poSimpan);
  $('btnPoBatal').addEventListener('click', () => { poReset(); poSegarkan(); });
  $('poItems').addEventListener('click', e => {
    const b = e.target.closest('[data-aksi="po-hapus-baris"]');
    if (!b) return;
    b.closest('.po-line').remove();
    if (!$('poItems').children.length) poBaris();
    poHitung();
  });
  $('poDaftar').addEventListener('click', async e => {
    const b = e.target.closest('button[data-aksi]');
    const p = b && po.find(x => x.id === b.dataset.id);
    if (!p) return;
    if (b.dataset.aksi === 'po-cetak') cetakArea(poDokumen(p));
    else if (b.dataset.aksi === 'po-csv') poCsv(p);
    else if (b.dataset.aksi === 'po-edit') poMuat(p);
    else if (b.dataset.aksi === 'po-hapus' && await popTanya(`Hapus PO ${p.nomor}?`)) {
      po = po.filter(x => x !== p);
      tulis(K_PO, po);
      if (poEdit === p.id) poReset();
      poSegarkan();
    }
  });

  /* ================= PO dari screenshot ================= */

  let ssGambar = [];

  // PDF disimpan di IndexedDB karena terlalu besar untuk localStorage
  const pdfDb = (mode, aksi) => new Promise((ok, gagal) => {
    const buka_ = indexedDB.open('poki-pdf', 1);
    buka_.onupgradeneeded = () => buka_.result.createObjectStore('po', { keyPath: 'id' });
    buka_.onerror = () => gagal(buka_.error);
    buka_.onsuccess = () => {
      const tx = buka_.result.transaction('po', mode), req = aksi(tx.objectStore('po'));
      tx.oncomplete = () => { buka_.result.close(); ok(req.result); };
      tx.onabort = () => { buka_.result.close(); gagal(tx.error); };
    };
  });

  function ssPesan(teks, salah) { $('ssPesan').textContent = teks; $('ssPesan').classList.toggle('error', !!salah); }
  const ssNomorIsi = () => { $('ssNomor').value = poNomorBaru($('ssTanggal').value, $('ssTujuan').value); };

  async function ssSegarkan() {
    try { pdfPo = (await pdfDb('readonly', t => t.getAll())).sort((a, b) => b.dibuat - a.dibuat); }
    catch (e) { ssPesan('Penyimpanan PDF tidak bisa dibuka di browser ini.', true); }
    if (!$('ssTanggal').value) $('ssTanggal').value = hariIni();
    if (!$('ssTujuan').value) $('ssTujuan').value = admin.tujuan;
    ssNomorIsi();
    poNomorIsi();
    $('ssBody').innerHTML = pdfPo.map(p => `<tr><td>${esc(p.nomor)}</td><td>${esc(p.tujuan)}</td><td>${p.halaman}</td><td><button type="button" class="btn btn-primary btn-small" data-ss="unduh" data-id="${esc(p.id)}">Unduh PDF</button><button type="button" class="btn btn-danger btn-small" data-ss="hapus" data-id="${esc(p.id)}">Hapus</button></td></tr>`).join('')
      || '<tr><td colspan="4">Belum ada PDF. Unggah screenshot lalu tekan Submit PO.</td></tr>';
  }

  function ssTampil() {
    $('ssDaftar').innerHTML = ssGambar.map((g, i) => `<figure><img src="${g.url}" alt="Halaman ${i + 1}"><figcaption>Hal. ${i + 1}
      <span><button type="button" class="btn btn-ghost btn-small" data-naik="${i}" aria-label="Majukan halaman"${i ? '' : ' disabled'}>←</button>
      <button type="button" class="btn btn-danger btn-small" data-buang="${i}" aria-label="Hapus gambar">✕</button></span></figcaption></figure>`).join('');
  }

  function ssTambah(files) {
    for (const f of files) if (f.type.startsWith('image/')) ssGambar.push({ file: f, url: URL.createObjectURL(f) });
    ssPesan('');
    ssTampil();
  }

  // Satu screenshot = satu halaman A4 (200 dpi), dengan kop nomor PO di atas
  async function ssHalaman(g, no, info) {
    const img = new Image();
    img.src = g.url;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: 1654, height: 2339 }), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#000'; x.font = 'bold 40px system-ui, sans-serif';
    x.fillText(info.nomor, 60, 90, 750);
    x.font = '30px system-ui, sans-serif';
    x.fillText(`Ditujukan untuk: ${info.tujuan}`, 60, 140, 1530);
    x.textAlign = 'right';
    x.fillText(`${admin.nama}  |  ${tglIndo(info.tanggal)}  |  Hal. ${no}/${ssGambar.length}`, 1594, 90, 750);
    x.fillRect(60, 165, 1534, 3);
    const atas = 200, s = Math.min(1614 / img.width, (2339 - atas - 40) / img.height);
    const w = img.width * s, h = img.height * s;
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, (1654 - w) / 2, atas + (2339 - atas - 40 - h) / 2, w, h);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.92));
    return new Uint8Array(await blob.arrayBuffer());
  }

  // Penulis PDF sederhana: tiap halaman berisi satu gambar JPEG penuh
  function buatPdf(halaman) {
    const bagian = [], posisi = [];
    let panjang = 0;
    const tulisB = d => { const b = typeof d === 'string' ? new TextEncoder().encode(d) : d; bagian.push(b); panjang += b.length; };
    const objek = (n, kamus, isi) => {
      posisi[n] = panjang;
      tulisB(`${n} 0 obj\n${kamus}\n`);
      if (isi) { tulisB('stream\n'); tulisB(isi); tulisB('\nendstream\n'); }
      tulisB('endobj\n');
    };
    tulisB('%PDF-1.4\n');
    objek(1, '<< /Type /Catalog /Pages 2 0 R >>');
    objek(2, `<< /Type /Pages /Count ${halaman.length} /Kids [${halaman.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
    halaman.forEach((jpg, i) => {
      const n = 3 + i * 3, gambar = 'q 595 0 0 842 0 0 cm /G Do Q';
      objek(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${n + 1} 0 R /Resources << /XObject << /G ${n + 2} 0 R >> >> >>`);
      objek(n + 1, `<< /Length ${gambar.length} >>`, gambar);
      objek(n + 2, `<< /Type /XObject /Subtype /Image /Width 1654 /Height 2339 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>`, jpg);
    });
    const xref = panjang, total = posisi.length;
    tulisB(`xref\n0 ${total}\n0000000000 65535 f \n${posisi.slice(1).map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob(bagian, { type: 'application/pdf' });
  }

  function ssUnduh(p) {
    catat('unduh', 'PO (PDF)', p.nomor);
    const url = URL.createObjectURL(p.blob);
    Object.assign(document.createElement('a'), { href: url, download: p.nomor.replace(/[\\/:*?"<>|]/g, '-') + '.pdf' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  $('ssFile').addEventListener('change', e => { ssTambah(e.target.files); e.target.value = ''; });
  document.addEventListener('paste', e => { if (location.hash === '#po' && e.clipboardData.files.length) ssTambah(e.clipboardData.files); });
  ['ssTanggal', 'ssTujuan'].forEach(id => $(id).addEventListener('input', ssNomorIsi));
  $('ssDaftar').addEventListener('click', e => {
    const d = e.target.closest('button')?.dataset;
    if (!d) return;
    if (d.naik) { const i = +d.naik; [ssGambar[i - 1], ssGambar[i]] = [ssGambar[i], ssGambar[i - 1]]; }
    else URL.revokeObjectURL(ssGambar.splice(+d.buang, 1)[0].url);
    ssTampil();
  });
  $('btnSsSubmit').addEventListener('click', async () => {
    const tanggal = $('ssTanggal').value, tujuan = $('ssTujuan').value.trim();
    if (!tanggal) return ssPesan('Isi tanggal PO.', true);
    if (!poNomorBaru(tanggal, tujuan)) return ssPesan('Isi PO ditujukan untuk.', true);
    if (!ssGambar.length) return ssPesan('Unggah minimal satu screenshot.', true);
    $('btnSsSubmit').disabled = true;
    ssPesan('Membuat PDF…');
    try {
      const info = { nomor: poNomorBaru(tanggal, tujuan), tanggal, tujuan }, halaman = [];
      for (const [i, g] of ssGambar.entries()) halaman.push(await ssHalaman(g, i + 1, info));
      const p = { ...info, id: idBaru(), dibuat: Date.now(), halaman: halaman.length, blob: buatPdf(halaman) };
      await pdfDb('readwrite', t => t.put(p));
      seriCatat(info.nomor);
      ssGambar.forEach(g => URL.revokeObjectURL(g.url));
      ssGambar = [];
      ssTampil();
      await ssSegarkan();
      ssPesan(`${p.nomor} tersimpan di Data PDF.`);
      ssUnduh(p);
    } catch (e) {
      ssPesan('Gagal membuat PDF. Cek format gambar dan sisa penyimpanan perangkat.', true);
    }
    $('btnSsSubmit').disabled = false;
  });
  $('ssBody').addEventListener('click', async e => {
    const d = e.target.closest('button')?.dataset;
    const p = d && pdfPo.find(x => x.id === d.id);
    if (!p) return;
    if (d.ss === 'unduh') ssUnduh(p);
    else if (await popTanya(`Hapus PDF ${p.nomor}?`)) { await pdfDb('readwrite', t => t.delete(p.id)); ssSegarkan(); }
  });

  /* ================= Scan Retur ================= */

  let retur = arr(K_RETUR);
  const waktuIndo = iso => new Date(iso).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' });
  const rtTersaring = () => retur.filter(r => String(r.resi).includes($('rtCari').value.trim().toUpperCase()));

  function rtRender() {
    const hari = new Date().toDateString();
    $('rtJumlah').textContent = `${retur.length} total, ${retur.filter(r => new Date(r.waktu).toDateString() === hari).length} hari ini`;
    $('rtBody').innerHTML = rtTersaring().map(r => `<tr><td>${esc(waktuIndo(r.waktu))}</td><td>${esc(r.resi)}</td><td class="kiri">${esc(r.asal)}</td><td class="kiri">${esc(r.kondisi)}</td><td class="kiri">${esc(r.catatan)}</td><td><button type="button" class="btn btn-ghost btn-small" data-edit="${esc(r.id)}">Edit</button><button type="button" class="btn btn-danger btn-small" data-id="${esc(r.id)}">Hapus</button></td></tr>`).join('')
      || `<tr><td colspan="6">${retur.length ? 'Resi tidak ditemukan.' : 'Belum ada retur. Scan resi pertama di atas.'}</td></tr>`;
  }

  function rtPesan(teks, salah) {
    $('rtPesan').textContent = teks;
    $('rtPesan').classList.toggle('error', !!salah);
    bunyi(!salah);
    if (navigator.vibrate) navigator.vibrate(salah ? [80, 60, 80] : 80);
  }

  function rtSimpan(teks) {
    const resi = String(teks).trim().toUpperCase();
    if (!resi) return rtPesan('Isi nomor resi dulu.', true);
    const lama = retur.find(r => r.resi === resi);
    if (lama) return rtPesan(`Resi ${resi} sudah discan pada ${waktuIndo(lama.waktu)}.`, true);
    retur.unshift({ id: idBaru(), resi, waktu: new Date().toISOString(), asal: $('rtAsal').value, kondisi: $('rtKondisi').value, catatan: $('rtCatatan').value.trim() });
    if (!tulis(K_RETUR, retur)) { retur.shift(); return rtPesan('Gagal menyimpan: penyimpanan browser penuh atau diblokir.', true); }
    $('rtCatatan').value = '';
    rtRender();
    rtPesan(`Resi ${resi} tersimpan.`);
    document.dispatchEvent(new Event('poki-scan'));
  }

  function rtDariKolom() { rtSimpan($('rtResi').value); $('rtResi').value = ''; $('rtResi').focus(); }
  $('btnRtSimpan').addEventListener('click', rtDariKolom);
  // scanner USB/Bluetooth mengetik resi lalu menekan Enter
  $('rtResi').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); rtDariKolom(); } });
  $('rtCari').addEventListener('input', rtRender);
  $('rtBody').addEventListener('click', async e => {
    const ubah = e.target.closest('button')?.dataset.edit;
    if (ubah) {
      const r = retur.find(x => x.id === ubah);
      const v = r && await popForm(`Edit retur ${r.resi}`, [{ k: 'resi', label: 'Nomor resi', nilai: r.resi },
        { k: 'asal', label: 'Asal', nilai: r.asal, opsi: [...new Set([...['TikTok', 'Shopee', 'Lazada', 'Reseller', 'Jual Langsung'], r.asal])] },
        { k: 'kondisi', label: 'Kondisi barang', nilai: r.kondisi, opsi: [...new Set([...['Belum dicek', 'Baik', 'Rusak', 'Tidak lengkap'], r.kondisi])] },
        { k: 'catatan', label: 'Catatan', nilai: r.catatan }]);
      if (!v) return;
      const resi = v.resi.trim().toUpperCase();
      if (!resi) return toast('Nomor resi tidak boleh kosong.');
      if (retur.some(x => x !== r && x.resi === resi)) return toast(`Resi ${resi} sudah ada di Retur.`);
      Object.assign(r, { resi, asal: v.asal, kondisi: v.kondisi, catatan: v.catatan.trim() });
      tulis(K_RETUR, retur); rtRender();
      return;
    }
    const id = e.target.closest('button')?.dataset.id;
    if (!id || !await popTanya('Hapus data retur ini?')) return;
    retur = retur.filter(r => r.id !== id);
    tulis(K_RETUR, retur);
    rtRender();
  });
  $('btnRtCsv').addEventListener('click', () => kirimCsv(`poki-retur-${hariIni()}.csv`, [
    ['Waktu', 'Resi', 'Asal', 'Kondisi', 'Catatan'],
    ...rtTersaring().map(r => [waktuIndo(r.waktu), r.resi, r.asal, r.kondisi, r.catatan])
  ].map(b => b.map(csvSel))));

  /* ================= Suara scan ================= */
  let audio = null;
  function bunyiSiap() { // browser hanya mengizinkan suara setelah ada sentuhan / tombol
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audio ||= new AC();
    if (audio.state === 'suspended') audio.resume();
  }
  ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, bunyiSiap));
  function nada(f1, f2, mulai, lama) {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + mulai;
    o.type = 'triangle';
    o.frequency.setValueAtTime(f1, t);
    o.frequency.exponentialRampToValueAtTime(f2, t + lama);
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.4, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + lama);
    o.connect(g).connect(audio.destination);
    o.start(t); o.stop(t + lama);
  }
  function bunyi(ok) {
    bunyiSiap();
    if (audio) {
      if (ok) nada(1400, 1900, 0, 0.35);                                  // tiitt
      else { nada(700, 620, 0, 0.16); nada(420, 260, 0.19, 0.3); }        // te-tott
    }
    if (!window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(ok ? 'berhasil!' : 'gagal');
    u.lang = 'id-ID'; u.pitch = 1.8; u.rate = 1.05;
    speechSynthesis.cancel();
    setTimeout(() => speechSynthesis.speak(u), ok ? 380 : 520);
  }

  let kamera = null, kameraProses = false, kodeAkhir = '', kodeLihat = 0, lampu = false;
  const muatPustaka = () => window.Html5Qrcode ? Promise.resolve() : new Promise((ok, gagal) => {
    const s = Object.assign(document.createElement('script'), { src: 'vendor/html5-qrcode.min.js', onload: ok });
    s.onerror = () => { s.remove(); gagal(); };
    document.head.append(s);
  });

  let kameraUi = null;
  function kameraUiSet(buka) {
    if (!kameraUi) return;
    $(kameraUi.kotak).hidden = !buka;
    $(kameraUi.kotak + 'Aksi').hidden = !buka;
    $(kameraUi.tombol).hidden = buka;
    lampuUi(false);
  }
  function lampuUi(nyala) {
    lampu = nyala;
    const b = $(kameraUi.kotak + 'Aksi').querySelector('[data-aksi="lampu"]');
    b.textContent = nyala ? 'Matikan lampu' : 'Nyalakan lampu';
    b.setAttribute('aria-pressed', String(nyala));
  }
  async function lampuGanti() {
    if (!kamera || kameraProses) return;
    try {
      const t = kamera.getRunningTrackCameraCapabilities().torchFeature();
      if (!t.isSupported()) return toast('Lampu kamera tidak didukung di perangkat/browser ini.');
      await t.apply(!lampu);
      lampuUi(!lampu);
    } catch (e) { toast('Lampu kamera tidak bisa dinyalakan.'); }
  }

  async function kameraStop() {
    if (!kamera || kameraProses) return;
    const k = kamera;
    kamera = null;
    try { await k.stop(); k.clear(); } catch (e) { /* sudah berhenti */ }
    kameraUiSet(false);
  }

  async function kameraMulai(ui) {
    kameraProses = true;
    kameraUi = ui;
    kameraUiSet(true);
    bunyiSiap();
    try {
      await muatPustaka();
      kamera = new Html5Qrcode(ui.kotak);
      kodeAkhir = '';
      await kamera.start({ facingMode: 'environment' },
        { fps: 10, qrbox: (w, h) => ({ width: Math.floor(w * 0.85), height: Math.floor(h * 0.5) }) },
        kode => {
          // kode yang sama diterima lagi setelah sempat hilang 2,5 detik dari kamera
          const baru = kode !== kodeAkhir || Date.now() - kodeLihat > 2500;
          kodeAkhir = kode; kodeLihat = Date.now();
          if (baru) ui.terima(kode);
        });
    } catch (e) {
      kamera = null;
      kameraUiSet(false);
      toast('Kamera tidak bisa dibuka. Izinkan akses kamera dan pakai alamat https, atau ketik resinya.');
    }
    kameraProses = false;
    if (location.hash !== ui.hash) kameraStop();
  }
  for (const ui of [
    { hash: '#scan', tombol: 'btnRtKamera', kotak: 'rtKamera', terima: rtSimpan },
    { hash: '#pkscan', tombol: 'btnSbKamera', kotak: 'sbKamera', terima: k => sbSimpan(k) }
  ]) {
    $(ui.tombol).addEventListener('click', () => { if (!kameraProses && !kamera) kameraMulai(ui); });
    $(ui.kotak + 'Aksi').addEventListener('click', e => {
      const aksi = e.target.closest('button')?.dataset.aksi;
      if (aksi === 'tutup') kameraStop(); else if (aksi === 'lampu') lampuGanti();
    });
  }

  /* ================= Penjualan ================= */

  let jual = arr(K_JUAL), jlItem = [], jlEdit = null, hasilScan = arr(K_SCAN);
  // data lama: penjualan yang sudah bertanda "dipacking" dipindahkan ke daftar hasil scan
  const sudahAda = new Set(hasilScan.map(s => s.resi));
  for (const x of jual) if (x.dipacking && !sudahAda.has(x.resi)) hasilScan.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), resi: x.resi, waktu: x.dipacking });
  if (hasilScan.length > sudahAda.size) { hasilScan.sort((a, b) => b.waktu.localeCompare(a.waktu)); tulis(K_SCAN, hasilScan); }
  const rapi = t => String(t).trim().toUpperCase();
  const rincian = x => `<ul class="rinci">${x.items.map(i => `<li><b>${i.qty}×</b> ${esc(i.nama)} <small>${esc(i.sku)}</small></li>`).join('')}</ul>`;
  const info = x => `${esc(x.asal)} · ${esc(x.pembeli || 'tanpa nama')} · ${tglIndo(x.tanggal)}`;

  function jlTampilItem() {
    $('jlItems').innerHTML = jlItem.map((i, n) => `<p class="jl-item"><span><b>${i.qty}×</b> ${esc(i.nama)} <small>${esc(i.sku)}</small></span><button type="button" class="btn btn-danger btn-small" data-n="${n}" aria-label="Hapus produk">✕</button></p>`).join('');
  }

  function jlReset() {
    jlEdit = null; jlItem = [];
    ['jlResi', 'jlPembeli'].forEach(id => $(id).value = '');
    $('jlTanggal').value = hariIni();
    $('jlQty').value = 1;
    $('jlPesan').textContent = '';
    $('jlJudul').textContent = 'Tambah penjualan';
    $('btnJlBatal').hidden = true;
    jlTampilItem();
  }

  function jlSegarkan() {
    $('jlProduk').innerHTML = db.map(x => `<option value="${esc(x.id)}">${esc([x.nama, x.varian, x.warna].filter(Boolean).join(' · '))} (${esc(x.sku)})</option>`).join('')
      || '<option value="">Database Produk masih kosong</option>';
    if (!$('jlTanggal').value) $('jlTanggal').value = hariIni();
    const discan = new Set(hasilScan.map(s => s.resi));
    $('jlBody').innerHTML = jual.map(x => `<tr><td>${esc(x.resi)}</td><td class="kiri">${info(x)}${rincian(x)}</td><td class="kiri">${discan.has(x.resi) ? '<span class="tag hijau">Sudah discan</span>' : 'Belum discan'}</td><td><button type="button" class="btn btn-ghost btn-small" data-jl="edit" data-id="${esc(x.id)}">Edit</button><button type="button" class="btn btn-danger btn-small" data-jl="hapus" data-id="${esc(x.id)}">Hapus</button></td></tr>`).join('')
      || '<tr><td colspan="4">Belum ada penjualan.</td></tr>';
  }

  $('btnJlTambah').addEventListener('click', () => {
    const p = db.find(x => x.id === $('jlProduk').value), qty = Math.floor(+$('jlQty').value);
    if (!p || !(qty > 0)) return void ($('jlPesan').textContent = 'Pilih produk dan isi jumlah. Produk ditambah di menu Database Produk.');
    const ada = jlItem.find(i => i.sku === p.sku);
    if (ada) ada.qty += qty;
    else jlItem.push({ sku: p.sku, nama: [p.nama, p.varian, p.warna].filter(Boolean).join(' · '), qty });
    $('jlPesan').textContent = '';
    $('jlQty').value = 1;
    jlTampilItem();
  });
  $('jlItems').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) { jlItem.splice(+b.dataset.n, 1); jlTampilItem(); }
  });
  $('btnJlSimpan').addEventListener('click', () => {
    const resi = rapi($('jlResi').value), salah = t => void ($('jlPesan').textContent = t);
    if (!resi) return salah('Isi nomor resi.');
    if (!jlItem.length) return salah('Tekan "+ Tambah produk" minimal satu kali.');
    if (jual.some(x => x.resi === resi && x.id !== jlEdit)) return salah(`Resi ${resi} sudah ada di Penjualan.`);
    const lama = jual.find(x => x.id === jlEdit);
    const rec = { id: jlEdit || idBaru(), resi, tanggal: $('jlTanggal').value || hariIni(), asal: $('jlAsal').value, pembeli: $('jlPembeli').value.trim(), items: jlItem, dipacking: lama?.dipacking || '' };
    const baru = lama ? jual.map(x => x === lama ? rec : x) : [rec, ...jual];
    if (!tulis(K_JUAL, baru)) return salah('Gagal menyimpan: penyimpanan browser penuh atau diblokir.');
    jual = baru;
    jlReset(); jlSegarkan();
    toast('Penjualan tersimpan.');
  });
  $('btnJlBatal').addEventListener('click', jlReset);
  $('jlBody').addEventListener('click', async e => {
    const d = e.target.closest('button')?.dataset, x = d && jual.find(j => j.id === d.id);
    if (!x) return;
    if (d.jl === 'edit') {
      jlReset();
      jlEdit = x.id; jlItem = x.items.map(i => ({ ...i }));
      for (const [id, v] of [['jlResi', x.resi], ['jlTanggal', x.tanggal], ['jlAsal', x.asal], ['jlPembeli', x.pembeli]]) $(id).value = v;
      $('jlJudul').textContent = 'Edit penjualan';
      $('btnJlBatal').hidden = false;
      jlTampilItem();
      $('jlJudul').scrollIntoView({ behavior: 'smooth' });
    } else if (await popTanya(`Hapus penjualan ${x.resi}?`)) {
      jual = jual.filter(j => j !== x);
      tulis(K_JUAL, jual);
      if (jlEdit === x.id) jlReset();
      jlSegarkan();
    }
  });

  /* ================= Upload data penjualan (Excel) ================= */

  const PLATFORM = { shopee: 'Shopee', tiktok: 'TikTok', lazada: 'Lazada', reseller: 'Reseller' };
  // Pembaca file Excel per platform. Diisi setelah format datanya diketahui:
  // PEMBACA.shopee = (buffer, namaFile) => [{ resi, tanggal: 'YYYY-MM-DD', pembeli, items: [{ sku, nama, qty }] }]
  const PEMBACA = {};

  // Pembaca umum: mencari kolom lewat nama judulnya (Shopee, TikTok, Lazada memakai nama berbeda).
  const KOLOM = {
    resi: ['no. resi', 'no resi', 'nomor resi', 'resi', 'tracking id', 'tracking number', 'tracking no', 'trackingcode', 'tracking code', 'awb', 'nomor awb', 'no. awb'],
    pembeli: ['username (pembeli)', 'username pembeli', 'buyer username', 'buyer name', 'customername', 'customer name', 'nama pembeli', 'nama penerima', 'recipient'],
    tanggal: ['waktu pesanan dibuat', 'created time', 'createtime', 'create time', 'tanggal pesanan', 'order date', 'waktu pesanan'],
    produk: ['nama produk', 'product name', 'itemname', 'item name'],
    sku: ['nomor referensi sku', 'seller sku', 'sellersku', 'sku induk', 'sku'],
    qty: ['jumlah', 'quantity', 'qty']
  };
  const muatXlsx = () => window.XLSX ? Promise.resolve() : new Promise((ok, gagal) => document.head.append(Object.assign(document.createElement('script'),
    { src: 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js', onload: ok, onerror: () => gagal(new Error('Pustaka Excel gagal dimuat. Cek internet.')) })));
  const tglDari = v => {
    if (v instanceof Date && !isNaN(v)) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
    const t = String(v ?? ''), a = t.match(/(\d{4})-(\d{2})-(\d{2})/), b = t.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
    return a ? a[0] : b ? `${b[3]}-${b[2].padStart(2, '0')}-${b[1].padStart(2, '0')}` : '';
  };
  async function bacaExcel(buffer) {
    await muatXlsx();
    const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
    const norm = v => String(v).trim().toLowerCase();
    const cari = (judul, nama) => { const i = judul.findIndex(j => KOLOM[nama].includes(j)); return i >= 0 ? i : judul.findIndex(j => nama === 'resi' && /resi|tracking|awb/.test(j)); };
    let h = rows.slice(0, 15).findIndex(r => cari(r.map(norm), 'resi') >= 0);
    if (h < 0) throw new Error(`Kolom resi tidak ditemukan. Judul kolom yang terbaca: ${(rows[0] || []).filter(Boolean).slice(0, 8).join(', ') || '(kosong)'}`);
    const judul = rows[h].map(norm), c = Object.fromEntries(Object.keys(KOLOM).map(k => [k, cari(judul, k)]));
    const peta = new Map();
    for (const r of rows.slice(h + 1)) {
      const resi = rapi(r[c.resi] ?? '');
      if (!resi) continue;
      const item = { sku: String(r[c.sku] ?? '').trim(), nama: String(r[c.produk] ?? '').trim() || '(tanpa nama produk)', qty: Math.max(1, Math.floor(+r[c.qty]) || 1) };
      const ada = peta.get(resi);
      if (ada) ada.items.push(item);
      else peta.set(resi, { resi, tanggal: c.tanggal >= 0 ? tglDari(r[c.tanggal]) : '', pembeli: c.pembeli >= 0 ? r[c.pembeli] : '', items: [item] });
    }
    return [...peta.values()];
  }
  PEMBACA.shopee = PEMBACA.tiktok = PEMBACA.lazada = PEMBACA.reseller = bacaExcel;
  let upAsal = '';

  const upPesan = (t, jenis = '') => { for (const id of ['upPesan', 'pfPesan']) { $(id).textContent = t; $(id).className = 'notice ' + jenis; } };

  // gabungkan baris hasil baca ke Penjualan; resi yang sudah ada dilewati
  function upImpor(baris, asal) {
    const ada = new Set(jual.map(x => x.resi));
    const baru = [];
    for (const r of baris) {
      const resi = rapi(r.resi || '');
      if (!resi || ada.has(resi)) continue;
      ada.add(resi);
      baru.push({ id: idBaru(), resi, tanggal: r.tanggal || hariIni(), asal, pembeli: String(r.pembeli || '').trim(), items: Array.isArray(r.items) ? r.items : [], dipacking: '' });
    }
    if (baru.length && !tulis(K_JUAL, [...baru, ...jual])) return upPesan('Gagal menyimpan: penyimpanan browser penuh atau diblokir.', 'error');
    jual = [...baru, ...jual];
    jlSegarkan();
    const lewat = baris.length - baru.length;
    sbRender(); pfRender();
    const cocok = hasilScan.filter(x => jual.some(j => j.resi === x.resi)).length;
    upPesan(`${baru.length} pesanan ${asal} ditambahkan${lewat ? `, ${lewat} dilewati (resi kosong atau sudah ada)` : ''}. Hasil scan yang cocok: ${cocok} dari ${hasilScan.length}.`, 'sukses');
  }

  async function upProses(file, kunci = upAsal) {
    if (!file) return;
    if (!kunci) return upPesan('Pilih dulu Shopee, TikTok, atau Lazada.', 'error');
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) return upPesan('File harus berformat .xlsx, .xls, atau .csv.', 'error');
    if (file.size > 10e6) return upPesan('File terlalu besar (maksimal 10 MB).', 'error');
    const asal = PLATFORM[kunci];
    if (!PEMBACA[kunci]) return upPesan(`File "${file.name}" (${asal}) sudah diterima, tetapi cara membaca data ${asal} belum dipasang.`, 'error');
    try {
      upPesan('Membaca file…');
      upImpor(await PEMBACA[kunci](await file.arrayBuffer(), file.name), asal);
    } catch (e) { upPesan(`File ${asal} gagal dibaca. ${e.message || 'Pastikan formatnya sesuai.'}`, 'error'); }
  }

  document.querySelectorAll('[data-up]').forEach(b => b.addEventListener('click', () => {
    upAsal = upAsal === b.dataset.up ? '' : b.dataset.up;
    document.querySelectorAll('[data-up]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.up === upAsal)));
    upPesan(upAsal ? `Data ${PLATFORM[upAsal]} dipilih. Sekarang upload filenya.` : '');
  }));
  const upDrop = $('upDrop');
  upDrop.addEventListener('click', () => $('upFile').click());
  upDrop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('upFile').click(); } });
  for (const n of ['dragenter', 'dragover']) upDrop.addEventListener(n, e => { e.preventDefault(); upDrop.classList.add('isi'); });
  for (const n of ['dragleave', 'drop']) upDrop.addEventListener(n, e => { e.preventDefault(); upDrop.classList.remove('isi'); });
  upDrop.addEventListener('drop', e => upProses(e.dataTransfer.files[0]));
  $('upFile').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; upProses(f); });

  /* ================= Scan Barang ================= */

  // Scan langsung tersimpan. Pencocokan dengan Penjualan terjadi saat daftar ditampilkan.
  function sbRender() {
    const peta = new Map(jual.map(x => [x.resi, x]));
    const cocok = hasilScan.filter(s => peta.has(s.resi)).length;
    $('sbJumlah').textContent = `${hasilScan.length} resi · ${cocok} cocok`;
    $('sbDaftar').innerHTML = hasilScan.map(s => {
      const x = peta.get(s.resi);
      return `<div class="${x ? 'packed' : 'scan-polos'}"><span class="sb-baris"><b>${x ? '✓ ' : ''}${esc(s.resi)}</b><span><button type="button" class="btn btn-ghost btn-small" data-sb-edit="${esc(s.id)}" aria-label="Edit resi ${esc(s.resi)}">Edit</button><button type="button" class="btn btn-danger btn-small" data-sb-hapus="${esc(s.id)}" aria-label="Hapus resi ${esc(s.resi)}">✕</button></span></span>
        <div>discan ${waktuIndo(s.waktu)}${x ? ` · ${info(x)}` : ''}</div>${x ? rincian(x) : ''}</div>`;
    }).join('') || '<p class="notice">Belum ada resi yang discan.</p>';
  }

  function sbSimpan(teks) {
    const resi = rapi(teks);
    if (!resi) return;
    if (hasilScan.some(s => s.resi === resi)) {
      bunyi(false);
      if (navigator.vibrate) navigator.vibrate([80, 60, 80]);
      return toast(`Resi ${resi} sudah pernah discan.`);
    }
    hasilScan.unshift({ id: idBaru(), resi, waktu: new Date().toISOString() });
    if (!tulis(K_SCAN, hasilScan)) { hasilScan.shift(); return toast('Gagal menyimpan.'); }
    document.dispatchEvent(new Event('poki-scan'));
    bunyi(true);
    if (navigator.vibrate) navigator.vibrate(80);
    toast(`Resi ${resi} tersimpan.`);
    sbRender();
  }
  const sbDariKolom = () => { const v = $('sbResi').value; $('sbResi').value = ''; sbSimpan(v); $('sbResi').focus(); };
  $('btnSbCek').addEventListener('click', sbDariKolom);
  $('sbResi').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); sbDariKolom(); } });
  $('sbDaftar').addEventListener('click', async e => {
    const ubah = e.target.closest('[data-sb-edit]')?.dataset.sbEdit, u = ubah && hasilScan.find(x => x.id === ubah);
    if (u) {
      const v = await popForm('Edit resi hasil scan', [{ k: 'resi', label: 'Nomor resi', nilai: u.resi }]);
      const resi = v && rapi(v.resi);
      if (!resi) return;
      if (hasilScan.some(x => x !== u && x.resi === resi)) return toast(`Resi ${resi} sudah pernah discan.`);
      u.resi = resi;
      tulis(K_SCAN, hasilScan); sbRender();
      return;
    }
    const id = e.target.closest('[data-sb-hapus]')?.dataset.sbHapus, s = hasilScan.find(x => x.id === id);
    if (!s || !await popTanya(`Hapus hasil scan ${s.resi}?`)) return;
    hasilScan = hasilScan.filter(x => x !== s);
    tulis(K_SCAN, hasilScan);
    sbRender();
  });


  /* ================= Packing List: folder per marketplace ================= */

  const PF_PLAT = [['tiktok', 'TikTok'], ['shopee', 'Shopee'], ['lazada', 'Lazada'], ['reseller', 'Reseller']];
  const PF_STATUS = [['diproses', 'Diproses', 'belum discan'], ['kurir', 'Di Kurir', 'sudah discan'], ['dikirim', 'Dikirim', 'berhasil terkirim'], ['retur', 'Retur', 'masuk ke menu Retur']];
  let pfPlat = 'tiktok', pfStatus = 'diproses';
  const pfKunci = asal => ({ TikTok: 'tiktok', Shopee: 'shopee', Lazada: 'lazada' })[asal] || 'reseller'; // Reseller dan Jual Langsung
  const pfStatusDari = (x, scan, ret) => ret.has(x.resi) ? 'retur' : x.dikirim ? 'dikirim' : scan.has(x.resi) ? 'kurir' : 'diproses';

  function pfRender() {
    const scan = new Set(hasilScan.map(s => s.resi)), ret = new Set(retur.map(r => r.resi));
    const hit = Object.fromEntries(PF_PLAT.map(([p]) => [p, { diproses: 0, kurir: 0, dikirim: 0, retur: 0 }]));
    const semua = jual.map(x => ({ x, p: pfKunci(x.asal), s: pfStatusDari(x, scan, ret) }));
    semua.forEach(d => hit[d.p][d.s]++);
    const jumlah = p => Object.values(hit[p]).reduce((a, b) => a + b, 0);
    $('pfPlat').innerHTML = PF_PLAT.map(([p, n]) => `<button type="button" class="fd fd-p" role="tab" aria-selected="${p === pfPlat}" data-pfp="${p}"><span aria-hidden="true">${p === pfPlat ? '📂' : '📁'}</span> ${n} <span class="fd-n">${jumlah(p)}</span></button>`).join('');
    $('pfSub').innerHTML = PF_STATUS.map(([s, n]) => `<button type="button" class="fd fd-s" role="tab" aria-selected="${s === pfStatus}" data-pfs="${s}"><span aria-hidden="true">${s === pfStatus ? '📂' : '📁'}</span> ${n} <span class="fd-n">${hit[pfPlat][s]}</span></button>`).join('');
    const namaP = PF_PLAT.find(a => a[0] === pfPlat)[1], st = PF_STATUS.find(a => a[0] === pfStatus);
    $('pfDropJudul').textContent = `Tarik file Excel ${namaP} ke sini`;
    $('pfJudul').textContent = `${namaP} › ${st[1]} (${st[2]})`;
    const q = $('pfCari').value.trim().toLowerCase();
    const baris = semua.filter(d => d.p === pfPlat && d.s === pfStatus && (!q || `${d.x.resi} ${d.x.pembeli} ${d.x.items.map(i => i.sku + ' ' + i.nama).join(' ')}`.toLowerCase().includes(q)));
    const aksi = {
      diproses: id => `<button type="button" class="btn btn-ghost btn-small" data-pf="scan" data-id="${id}">Tandai discan</button>`,
      kurir: id => `<button type="button" class="btn btn-primary btn-small" data-pf="kirim" data-id="${id}">Dikirim</button><button type="button" class="btn btn-danger btn-small" data-pf="retur" data-id="${id}">Retur</button>`,
      dikirim: id => `<button type="button" class="btn btn-ghost btn-small" data-pf="balik" data-id="${id}">Kembali ke Di Kurir</button><button type="button" class="btn btn-danger btn-small" data-pf="retur" data-id="${id}">Retur</button>`,
      retur: () => '<a class="btn btn-ghost btn-small" href="#scan">Buka Scan Retur</a>'
    }[pfStatus];
    $('pfBody').innerHTML = baris.map(d => `<tr><td class="kiri"><b>${esc(d.x.resi)}</b></td><td class="kiri">${info(d.x)}${rincian(d.x)}</td><td class="kanan">${aksi(esc(d.x.id))}</td></tr>`).join('')
      || `<tr><td colspan="3" class="kiri">${q ? 'Tidak ada yang cocok.' : `Folder ${st[1]} masih kosong.${pfStatus === 'diproses' ? ' Tarik file Excel ke kotak di atas.' : ''}`}</td></tr>`;
    $('pfSemua').hidden = !(pfStatus === 'kurir' && baris.length);
  }

  function pfSimpan(k, data) {
    if (!tulis(k, data)) return toast('Gagal menyimpan: penyimpanan browser penuh atau diblokir.');
    pfRender(); jlSegarkan(); sbRender(); rtRender();
  }

  $('pfPlat').addEventListener('click', e => { const b = e.target.closest('[data-pfp]'); if (b) { pfPlat = b.dataset.pfp; pfRender(); } });
  $('pfSub').addEventListener('click', e => { const b = e.target.closest('[data-pfs]'); if (b) { pfStatus = b.dataset.pfs; pfRender(); } });
  $('pfCari').addEventListener('input', pfRender);
  $('pfBody').addEventListener('click', e => {
    const b = e.target.closest('button[data-pf]');
    const x = b && jual.find(j => j.id === b.dataset.id);
    if (!x) return;
    const aksi = b.dataset.pf;
    if (aksi === 'scan') {
      if (!hasilScan.some(s => s.resi === x.resi)) hasilScan.unshift({ id: idBaru(), resi: x.resi, waktu: new Date().toISOString() });
      pfSimpan(K_SCAN, hasilScan);
    } else if (aksi === 'kirim') { x.dikirim = new Date().toISOString(); pfSimpan(K_JUAL, jual); }
    else if (aksi === 'balik') { x.dikirim = ''; pfSimpan(K_JUAL, jual); }
    else if (aksi === 'retur') {
      if (!retur.some(r => r.resi === x.resi)) retur.unshift({ id: idBaru(), resi: x.resi, waktu: new Date().toISOString(), asal: x.asal, kondisi: 'Belum dicek', catatan: 'Dari Packing List' });
      pfSimpan(K_RETUR, retur);
      toast(`Resi ${x.resi} masuk ke menu Retur.`);
    }
  });
  $('pfSemua').addEventListener('click', async () => {
    const scan = new Set(hasilScan.map(s => s.resi)), ret = new Set(retur.map(r => r.resi));
    const target = jual.filter(x => pfKunci(x.asal) === pfPlat && pfStatusDari(x, scan, ret) === 'kurir');
    if (!target.length || !await popTanya(`Tandai ${target.length} pesanan di Di Kurir sebagai Dikirim?`)) return;
    const waktu = new Date().toISOString();
    target.forEach(x => { x.dikirim = waktu; });
    pfSimpan(K_JUAL, jual);
  });
  const pfDrop = $('pfDrop');
  pfDrop.addEventListener('click', () => $('pfFile').click());
  pfDrop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('pfFile').click(); } });
  for (const n of ['dragenter', 'dragover']) pfDrop.addEventListener(n, e => { e.preventDefault(); pfDrop.classList.add('isi'); });
  for (const n of ['dragleave', 'drop']) pfDrop.addEventListener(n, e => { e.preventDefault(); pfDrop.classList.remove('isi'); });
  pfDrop.addEventListener('drop', e => { pfStatus = 'diproses'; upProses(e.dataTransfer.files[0], pfPlat); });
  $('pfFile').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; pfStatus = 'diproses'; upProses(f, pfPlat); });

  async function salin(teks) {
    try { await navigator.clipboard.writeText(teks); }
    catch (e) {
      const t = Object.assign(document.createElement('textarea'), { value: teks });
      document.body.append(t); t.select();
      const ok = document.execCommand('copy');
      t.remove();
      if (!ok) return toast('Gagal menyalin SKU.');
    }
    toast(`${teks} disalin`);
  }
  $('dbBody').addEventListener('click', e => { const b = e.target.closest('[data-sku]'); if (b) salin(b.dataset.sku); });

  /* ================= Admin ================= */

  function adSegarkan() {
    document.querySelectorAll('[data-ad]').forEach(i => i.value = admin[i.dataset.ad] ?? '');
    let byte = 0;
    try { for (const k of SEMUA_KUNCI) byte += (localStorage.getItem(k) || '').length * 2; } catch (e) { /* abaikan */ }
    $('adInfo').textContent = `Tersimpan di perangkat ini: ${grup.length} grup barang · ${po.length} PO · ${db.length} produk · ${retur.length} retur · sekitar ${num(byte / 1024, 1)} KB`;
  }

  function adInput(t) {
    if (!t.dataset.ad) return;
    admin[t.dataset.ad] = t.value;
    tulis(K_ADMIN, admin);
  }

  const bentukCocok = (k, v) => {
    const obj = x => x && typeof x === 'object' && !Array.isArray(x);
    if (k === K_KAT) return Array.isArray(v) && v.every(x => typeof x === 'string');
    if (k === K_DATA) return Array.isArray(v) && v.every(g => obj(g) && Array.isArray(g.rows));
    if (k === K_PO) return Array.isArray(v) && v.every(p => obj(p) && Array.isArray(p.items));
    if (k === K_JUAL) return Array.isArray(v) && v.every(x => obj(x) && Array.isArray(x.items));
    if (k === K_RETUR || k === K_SCAN) return Array.isArray(v) && v.every(obj);
    if (k === K_DB) return Array.isArray(v) && v.every(obj);
    return obj(v);
  };

  $('btnBackup').addEventListener('click', () => {
    catat('unduh', 'Backup', 'Unduh backup data (JSON)');
    const data_ = {};
    for (const k of SEMUA_KUNCI) { const v = baca(k, null); if (v !== null) data_[k] = v; }
    const url = URL.createObjectURL(new Blob([JSON.stringify({ app: 'poki-collections', versi: 1, dibuat: new Date().toISOString(), data: data_ })], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: `poki-backup-${hariIni()}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  $('btnRestore').addEventListener('click', () => $('fileRestore').click());
  $('fileRestore').addEventListener('change', async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > 8e6) return await popInfo('File terlalu besar untuk backup Poki.');
    let j;
    try { j = JSON.parse(await f.text()); } catch (err) { return await popInfo('File ini bukan backup Poki yang valid.'); }
    if (j?.app !== 'poki-collections' || !j.data || typeof j.data !== 'object') return await popInfo('File ini bukan backup Poki yang valid.');
    const isi = Object.entries(j.data).filter(([k]) => SEMUA_KUNCI.includes(k));
    if (!isi.length) return await popInfo('Backup ini tidak berisi data.');
    const rusak = isi.find(([k, v]) => !bentukCocok(k, v));
    if (rusak) return await popInfo(`Data "${rusak[0]}" di file ini rusak, pemulihan dibatalkan.`);
    if (!await popTanya(`Pulihkan ${isi.length} bagian data dari file ini? Data yang ada di perangkat ini dan di cloud akan ditimpa.`)) return;
    for (const [k, v] of isi) if (!tulis(k, v)) return await popInfo('Gagal menyimpan: penyimpanan browser penuh atau diblokir.');
    try { await window.pokiSinkron?.kirimSemua(); } catch (err) { /* tetap lanjut; antrian dikirim saat login berikutnya */ }
    location.reload();
  });
  $('btnHapusSemua').addEventListener('click', async () => {
    if (!await popTanya('Hapus SEMUA data (grup barang, PO, database produk, retur, rules, profil) di perangkat ini DAN di cloud? Tidak bisa dibatalkan. Sebaiknya unduh backup dulu.')) return;
    try { await window.pokiSinkron?.hapusSemua(); } catch (err) { return await popInfo('Gagal menghapus data di cloud. Tidak ada yang dihapus.'); }
    try { localStorage.removeItem('poki-sync-antri'); localStorage.removeItem('poki-sync-pernah'); } catch (err) { /* abaikan */ }
    try { SEMUA_KUNCI.forEach(k => localStorage.removeItem(k)); } catch (err) { /* abaikan */ }
    try { indexedDB.deleteDatabase('poki-pdf'); } catch (err) { /* abaikan */ }
    setTimeout(() => location.reload(), 300);
  });

  // Dipanggil sinkron.js setelah data dari cloud ditulis ke penyimpanan perangkat
  function muatUlang() {
    Object.assign(rules, muatRules());
    kategori = baca(K_KAT, ['Makanan Anjing', 'Aksesoris Anjing']);
    grup = baca(K_DATA, []);
    po = arr(K_PO); db = arr(K_DB); retur = arr(K_RETUR); jual = arr(K_JUAL); hasilScan = arr(K_SCAN);
    Object.assign(admin, { nama: 'Poki Collections', alamat: '', telp: '', email: '', tujuan: '', ...(baca(K_ADMIN, {}) || {}) });
    document.querySelectorAll('select[data-k="kategori"], #dbKategori').forEach(s => isiKategori(s, s.value));
    renderRules(); renderData(); isiDbSel(); dbRender(); poSegarkan(); pfRender(); adSegarkan(); rtRender(); jlSegarkan(); sbRender(); perbarui();
  }
  window.pokiData = { kunci: SEMUA_KUNCI.filter(k => k !== KUNCI), muatUlang };

  renderRules();
  const data = baca(KUNCI, null);
  muat(Array.isArray(data?.barang) ? data.barang : [], data?.opsi);
  renderData();
  skuUbahLama();
  isiDbSel(); dbIsiForm(); poSegarkan(); poReset();
  buka(location.hash.slice(1) || 'hitung');

  let prompt_;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt_ = e; $('btnInstall').hidden = false; });
  $('btnInstall').addEventListener('click', () => { prompt_.prompt(); $('btnInstall').hidden = true; });

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}