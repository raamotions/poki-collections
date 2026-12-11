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

// Bulatkan harga jual KE ATAS supaya margin tidak berkurang
function bulatkan(n) {
  const k = n >= 10000 ? 500 : 100;
  return Math.ceil(n / k - 1e-9) * k;
}

function hargaJual(hpp, marginPct, feePct) {
  const sisa = 1 - marginPct / 100 - feePct / 100;
  if (sisa <= 0) return null;
  const harga = bulatkan(hpp / sisa);
  const untung = harga * (1 - feePct / 100) - hpp;
  return { harga, untung, margin: untung / harga * 100 };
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
    // biaya lain (pajak, izin, dll.) dibagi menurut nilai barang
    r.lain = opsi.biayaLain * (r.modal / tModal);
    r.totalHpp = r.modal + r.ongkir + r.lain;
    r.hpp = r.totalHpp / r.qty;
  });

  return { rows, tCbm, tQty, tModal, tDus: total('dus'), grand: total('totalHpp') };
}

if (typeof module !== 'undefined') module.exports = { angka, bulatkan, hargaJual, hitung };

/* ---------- Tampilan ---------- */

if (typeof document !== 'undefined') {
  const KUNCI = 'poki-hpp-v1';
  const $ = id => document.getElementById(id);
  const OPSI = ['forwarder', 'metode', 'biayaLain', 'mataUang', 'kurs', 'fee', 'mHemat', 'mIdeal', 'mPremium'];
  const bawaan = Object.fromEntries(OPSI.map(id => [id, $(id).value]));
  let terakhir = null;

  const rp = n => 'Rp ' + Math.round(n).toLocaleString('id-ID');
  const rp2 = n => 'Rp ' + n.toLocaleString('id-ID', { maximumFractionDigits: 2 });
  const num = (n, d = 0) => n.toLocaleString('id-ID', { maximumFractionDigits: d });
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function tambah(data = {}) {
    const el = $('tplBarang').content.firstElementChild.cloneNode(true);
    el.querySelectorAll('[data-k]').forEach(i => { if (data[i.dataset.k] != null) i.value = data[i.dataset.k]; });
    el.querySelector('.hapus').addEventListener('click', () => {
      el.remove();
      if (!$('daftar').children.length) tambah();
      nomori(); perbarui();
    });
    $('daftar').appendChild(el);
    nomori();
  }

  function nomori() {
    [...$('daftar').children].forEach((el, i) => el.querySelector('.item-no').textContent = 'Barang ' + (i + 1));
  }

  const bacaForm = () => [...$('daftar').children].map(el =>
    Object.fromEntries([...el.querySelectorAll('[data-k]')].map(i => [i.dataset.k, i.value])));

  function simpan() {
    try {
      localStorage.setItem(KUNCI, JSON.stringify({
        opsi: Object.fromEntries(OPSI.map(id => [id, $(id).value])),
        barang: bacaForm()
      }));
    } catch (e) { /* mode privat: abaikan */ }
  }

  function validasi(barang, opsi) {
    if (!barang.length) return 'Isi data barang untuk melihat HPP.';
    for (const b of barang) {
      const n = `Barang ${b.no}: `;
      for (const [k, label] of [['harga', 'harga'], ['qty', 'jumlah pesan'], ['isi', 'isi per dus'], ['p', 'panjang'], ['l', 'lebar'], ['t', 'tinggi']]) {
        if (!(b[k] > 0)) return n + `lengkapi ${label} (angka lebih dari 0).`;
      }
      if (!Number.isInteger(b.qty) || !Number.isInteger(b.isi)) return n + 'jumlah pesan dan isi per dus harus bilangan bulat.';
    }
    if (!(opsi.forwarder >= 0) || $('forwarder').value.trim() === '') return 'Isi biaya forwarder (boleh 0).';
    if (!(opsi.biayaLain >= 0)) return 'Biaya lain tidak boleh minus.';
    if (opsi.mataUang === 'CNY' && !(opsi.kurs > 0)) return 'Isi kurs Yuan ke Rupiah.';
    if (!(opsi.fee >= 0 && opsi.fee < 100)) return 'Potongan marketplace harus 0 sampai di bawah 100%.';
    if (opsi.margin.some(m => !(m >= 0) || m + opsi.fee >= 100)) return 'Margin + potongan harus di bawah 100%.';
    return '';
  }

  function perbarui() {
    $('wrapKurs').hidden = $('mataUang').value !== 'CNY';
    simpan();

    const opsi = {
      forwarder: angka($('forwarder').value), biayaLain: angka($('biayaLain').value),
      metode: $('metode').value, mataUang: $('mataUang').value, kurs: angka($('kurs').value),
      fee: angka($('fee').value), margin: ['mHemat', 'mIdeal', 'mPremium'].map(id => angka($(id).value))
    };
    const barang = bacaForm()
      .map((b, i) => ({
        no: i + 1, nama: b.nama.trim() || 'Barang ' + (i + 1), kategori: b.kategori,
        harga: angka(b.harga), qty: angka(b.qty), isi: angka(b.isi),
        p: angka(b.p), l: angka(b.l), t: angka(b.t), pasar: angka(b.pasar),
        kosong: !['nama', 'harga', 'qty', 'isi', 'p', 'l', 't'].some(k => b[k].trim())
      }))
      .filter(b => !b.kosong);

    const salah = validasi(barang, opsi);
    $('pesan').textContent = salah;
    $('hasil').hidden = !!salah;
    if (salah) { terakhir = null; return; }

    const h = hitung(barang, opsi);
    h.rows.forEach(r => r.jual = opsi.margin.map(m => hargaJual(r.hpp, m, opsi.fee)));
    terakhir = h;

    $('ringkasan').innerHTML = [
      ['Total modal barang', rp(h.tModal)],
      ['Forwarder + biaya lain', rp(opsi.forwarder + opsi.biayaLain)],
      ['Total modal sampai gudang', rp(h.grand)],
      ['Total dus / volume', `${num(h.tDus)} dus · ${num(h.tCbm, 3)} m³`]
    ].map(([a, b]) => `<div class="stat">${a}<b>${b}</b></div>`).join('');

    $('hasilBarang').innerHTML = h.rows.map(kartu).join('');
  }

  function kartu(r) {
    const nama = ['Hemat', 'Ideal ★', 'Premium'];
    const harga = r.jual.map((j, i) =>
      `<div class="price${i === 1 ? ' best' : ''}">${nama[i]}<b>${rp(j.harga)}</b><span>untung ${rp(j.untung)}/pcs</span>${num(j.margin, 1)}% margin</div>`).join('');

    const catatan = [];
    if (r.sisaDus) catatan.push(`Dus terakhir tidak penuh (isi ${num(r.isi - r.sisaDus)} pcs). Volume dihitung ${num(r.dus)} dus utuh. Kalau supplier hanya menjual per dus penuh, pesan ${num(r.dus * r.isi)} pcs.`);
    if (r.pasar > 0) {
      const ideal = r.jual[1].harga;
      const selisih = (ideal - r.pasar) / r.pasar * 100;
      const batas = r.jual[0].harga;
      if (r.pasar < batas) catatan.push(`Harga pasar ${rp(r.pasar)} di bawah harga Hemat. Barang ini sulit bersaing, cek ulang modal atau supplier.`);
      else catatan.push(`Harga Ideal ${num(Math.abs(selisih), 1)}% ${selisih > 0 ? 'di atas' : 'di bawah'} harga pasar ${rp(r.pasar)}.`);
    }

    const baris = [
      ['Harga beli per pcs', rp2(r.hargaRp)],
      ['Forwarder per pcs', rp2(r.ongkir / r.qty)],
      ['Biaya lain per pcs', rp2(r.lain / r.qty)],
      ['Porsi forwarder', `${num(r.porsi * 100, 2)}% · ${rp(r.ongkir)}`],
      ['Jumlah dus', `${num(r.dus)} dus`],
      ['Volume', `${num(r.cbm, 4)} m³`],
      ['Total HPP', rp(r.totalHpp)],
      ['Untung jika habis (Ideal)', rp(r.jual[1].untung * r.qty)]
    ].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');

    return `<article class="result">
      <h3>${esc(r.nama)} <span class="tag">${esc(r.kategori)}</span></h3>
      <div class="hpp">HPP per pcs <b>${rp(r.hpp)}</b></div>
      <dl class="detail">${baris}</dl>
      <div class="prices">${harga}</div>
      ${catatan.map(c => `<p class="warn">${c}</p>`).join('')}
    </article>`;
  }

  function unduhCsv() {
    if (!terakhir) return;
    const d = n => String(Math.round(n * 100) / 100).replace('.', ',');
    const teks = s => {
      s = /^[=+\-@]/.test(s) ? "'" + s : s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const baris = [['Nama', 'Kategori', 'Qty', 'Dus', 'CBM', 'Harga beli/pcs', 'Forwarder/pcs', 'Biaya lain/pcs', 'HPP/pcs', 'Total HPP', 'Jual Hemat', 'Jual Ideal', 'Jual Premium']];
    terakhir.rows.forEach(r => baris.push([
      teks(r.nama), teks(r.kategori), r.qty, r.dus, String(+r.cbm.toFixed(6)).replace('.', ','),
      d(r.hargaRp), d(r.ongkir / r.qty), d(r.lain / r.qty), d(r.hpp), d(r.totalHpp), ...r.jual.map(j => j.harga)
    ]));
    const url = URL.createObjectURL(new Blob(['﻿' + baris.map(b => b.join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'poki-hpp.csv' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const CONTOH = [
    { nama: 'Barang A', kategori: 'Makanan Anjing', harga: '15.400', qty: '1000', isi: '48', p: '41', l: '41', t: '21' },
    { nama: 'Barang B', kategori: 'Aksesoris Anjing', harga: '3.000', qty: '1000', isi: '500', p: '20', l: '20', t: '20' }
  ];

  function muat(barang, opsi = {}) {
    OPSI.forEach(id => $(id).value = opsi[id] ?? bawaan[id]);
    $('daftar').innerHTML = '';
    (barang.length ? barang : [{}]).forEach(tambah);
    perbarui();
  }

  document.querySelector('main').addEventListener('input', perbarui);
  $('btnTambah').addEventListener('click', () => { tambah(); perbarui(); });
  $('btnContoh').addEventListener('click', () => {
    if (bacaForm().some(b => b.harga) && !confirm('Ganti data sekarang dengan contoh?')) return;
    muat(CONTOH, { forwarder: '6.000.000' });
  });
  $('btnReset').addEventListener('click', () => { if (confirm('Hapus semua data?')) muat([]); });
  $('btnCsv').addEventListener('click', unduhCsv);
  $('btnCetak').addEventListener('click', () => window.print());

  let data = null;
  try { data = JSON.parse(localStorage.getItem(KUNCI)); } catch (e) { /* data rusak: mulai baru */ }
  muat(Array.isArray(data?.barang) ? data.barang : [], data?.opsi);

  let prompt;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; $('btnInstall').hidden = false; });
  $('btnInstall').addEventListener('click', () => { prompt.prompt(); $('btnInstall').hidden = true; });

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
