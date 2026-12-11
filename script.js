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
// Kolom 0 = non cashback, kolom 1 = cashback. Di atas tabel dipakai baris terakhir.
function ongkirBerat(kg, tabel, cashback) {
  if (!tabel || !tabel.length || !(kg > 0)) return 0;
  const i = Math.min(tabel.length - 1, Math.max(0, Math.ceil(kg - 1e-9) - 1));
  return tabel[i][cashback ? 1 : 0] || 0;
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
  const KUNCI = 'poki-hpp-v1', K_RULES = 'poki-rules-v2', K_KAT = 'poki-kategori', K_DATA = 'poki-data';
  const $ = id => document.getElementById(id);
  const OPSI = ['namaGrup', 'forwarder', 'metode', 'mataUang', 'kurs', 'uangDapat'];
  const MP = [['tiktok', 'TikTok'], ['shopee', 'Shopee'], ['langsung', 'Jual langsung']];
  const NAMA = Object.fromEntries(MP);
  const JI = Object.fromEntries(MP.map(([k], i) => [k, i]));
  const URUT_LAMA = ['shopee', 'tiktok', 'langsung']; // urutan kolom di data lama

  const BERAT = ['0 – 1 Kg', '1 – 2 Kg', '2 – 3 Kg', '3 – 4 Kg', '4 – 5 Kg'];
  const KIRIM_BAWAAN = [[3000, 3200], [3200, 3500], [5000, 5300], [7000, 7500], [7000, 7500]];
  const RULE_BAWAAN = {
    tiktok: { biaya: { admin: 8, ongkir: 7.5, aff: 8, kemasan: 1250, growth: 3.5, pph: 0.5 }, kirim: KIRIM_BAWAAN, toko: [] },
    shopee: { biaya: { admin: 8, ongkir: 4, aff: 0, kemasan: 1250, growth: 4, pph: 0.5 }, kirim: KIRIM_BAWAAN, toko: [] },
    langsung: { biaya: { lain: 0, kemasan: 1250 } }
  };
  // [kunci, label, jenis]  jenis: % atau rp
  const BIAYA_FIELD = {
    tiktok: [['admin', 'Admin (%)', '%'], ['ongkir', 'Ongkir (%)', '%'], ['aff', 'Affiliasi (%)', '%'], ['kemasan', 'Kemasan (Rp.)', 'rp'], ['growth', 'Growth Xtra (%)', '%'], ['pph', 'PPh 22 (%)', '%']],
    shopee: [['admin', 'Admin (%)', '%'], ['ongkir', 'Ongkir (%)', '%'], ['aff', 'Affiliasi (%)', '%'], ['kemasan', 'Kemasan (Rp.)', 'rp'], ['growth', 'Layanan (%)', '%'], ['pph', 'PPh 22 (%)', '%']],
    langsung: [['lain', 'Biaya lain (%)', '%'], ['kemasan', 'Kemasan (Rp.)', 'rp']]
  };

  const bawaan = Object.fromEntries(OPSI.map(id => [id, $(id).value]));
  let terakhir = null, opsiTerakhir = null, mpRules = 'tiktok';
  const terbuka = new Set();

  const baca = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const tulis = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* mode privat */ } };

  function muatRules() {
    const s = baca(K_RULES, {});
    const out = {};
    for (const k in RULE_BAWAAN) {
      const d = RULE_BAWAAN[k], x = s[k] || {};
      out[k] = { biaya: { ...d.biaya, ...(x.biaya || {}) } };
      if (d.kirim) {
        out[k].kirim = Array.isArray(x.kirim) && x.kirim.length === d.kirim.length && x.kirim.every(r => Array.isArray(r) && r.length === 2)
          ? x.kirim.map(r => [...r]) : d.kirim.map(r => [...r]);
        out[k].toko = Array.isArray(x.toko) ? x.toko.filter(t => t && t.id) : [];
      }
    }
    return out;
  }
  const rules = muatRules();
  let kategori = baca(K_KAT, ['Makanan Anjing', 'Aksesoris Anjing']);
  let grup = baca(K_DATA, []);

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
    const sym = el.dataset.k === 'harga' && $('mataUang').value === 'CNY' ? '¥ ' : 'Rp ';
    el.value = sym + bulat + (d.length ? ',' + d.join('').slice(0, 2) : '');
  }
  const formatSemua = () => document.querySelectorAll('input.uang').forEach(formatUang);

  // Input rupiah polos (tanpa simbol): 1250 -> 1.250
  function formatRp(el) {
    const d = el.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    el.value = d.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function isiKategori(sel, nilai) {
    const daftar = nilai && !kategori.includes(nilai) ? [...kategori, nilai] : kategori;
    sel.innerHTML = daftar.map(k => `<option>${esc(k)}</option>`).join('');
    sel.value = nilai || kategori[0];
  }

  // Sinkronisasi daftar toko bila dropdown tersedia di DOM
  function isiTokoSel() {
    for (const [k, id] of [['tiktok', 'tokoTiktok'], ['shopee', 'tokoShopee']]) {
      const sel = $(id);
      if (!sel) continue;
      const lama = sel.value, daftar = rules[k].toko;
      sel.innerHTML = '<option value="">Tanpa cashback (toko belum dipilih)</option>' +
        daftar.map(t => `<option value="${esc(t.id)}">${esc(t.nama || '(tanpa nama)')}${t.cashback ? ' · Cashback' : ''}</option>`).join('');
      sel.value = daftar.some(t => t.id === lama) ? lama : '';
    }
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
    el.querySelector('.tambahKat').addEventListener('click', () => {
      const baru = (prompt('Nama kategori baru:') || '').trim();
      if (!baru) return;
      if (!kategori.includes(baru)) { kategori.push(baru); tulis(K_KAT, kategori); }
      document.querySelectorAll('[data-k="kategori"]').forEach(s => isiKategori(s, s.value));
      el.querySelector('[data-k="kategori"]').value = baru;
      perbarui();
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
    tulis(KUNCI, { opsi: Object.fromEntries(OPSI.map(id => [id, $(id).value])), barang: bacaForm() });
  }

  /* ---------- Aturan biaya per marketplace ---------- */

  function aturan(k, berat, tokoId) {
    const r = rules[k], b = r.biaya;
    if (k === 'langsung') return { persen: [['Biaya lain', b.lain]], tetap: [['Kemasan', b.kemasan]] };
    const cashback = !!r.toko.find(t => t.id === tokoId)?.cashback;
    return {
      persen: [['Admin', b.admin], ['Ongkir', b.ongkir], ['Affiliasi', b.aff], [k === 'tiktok' ? 'Growth Xtra' : 'Layanan', b.growth], ['PPh 22', b.pph]],
      tetap: [['Kemasan', b.kemasan], ['Pengiriman', ongkirBerat(berat, r.kirim, cashback)]]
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
    if (opsi.mataUang === 'CNY' && !(opsi.kurs > 0)) return 'Isi kurs Yuan ke Rupiah.';
    if (!(opsi.dapat >= 0)) return 'Uang dapat tidak boleh minus.';
    return '';
  }

  function perbarui() {
    $('wrapKurs').hidden = $('mataUang').value !== 'CNY';
    simpan();

    const opsi = {
      forwarder: angka($('forwarder').value), biayaLain: 0,
      metode: $('metode').value, mataUang: $('mataUang').value, kurs: angka($('kurs').value),
      dapat: angka($('uangDapat').value),
      toko: { tiktok: '', shopee: '' }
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
    if (salah) { terakhir = null; return; }

    const h = hitung(barang, opsi);
    h.rows.forEach(r => r.jual = MP.map(([k]) => hargaJual(r.hpp, opsi.dapat, aturan(k, r.berat, opsi.toko[k]))));
    terakhir = h; opsiTerakhir = opsi;

    $('ringkasan').innerHTML = [
      ['Total modal barang', rp(h.tModal)],
      ['Biaya forwarder', rp(opsi.forwarder)],
      ['Total modal sampai gudang', rp(h.grand)],
      ['Total dus / volume', `${num(h.tDus)} dus · ${num(h.tCbm, 3)} m³`]
    ].map(([a, b]) => `<div class="stat">${a}<b>${b}</b></div>`).join('');

    $('hasilBarang').innerHTML = h.rows.map(r => kartu(r, opsi)).join('');
  }

  function namaToko(k, id) {
    const t = rules[k].toko?.find(x => x.id === id);
    return t ? (t.nama || '(tanpa nama)') + (t.cashback ? ' · Cashback' : ' · Non cashback') : '';
  }

  function kanal(j, i, r, opsi) {
    const k = MP[i][0];
    const toko = k === 'langsung' ? '' : namaToko(k, opsi.toko[k]);
    const baris = j.rincian.filter(([, v]) => v > 0).map(([l, v, p]) =>
      `<div><dt>${esc(l)}${p != null ? ` <small>${num(p, 2)}%</small>` : ''}${l === 'Pengiriman' ? ` <small>${num(r.berat, 2)} kg</small>` : ''}</dt><dd>${rp(v)}</dd></div>`).join('');
    return `<div class="kanal">
      <h4>${MP[i][1]}${toko ? `<small>${esc(toko)}</small>` : ''}</h4>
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
      $('dataList').innerHTML = '<p class="notice">Belum ada data. Hitung di Kalkulator lalu tekan "Simpan ke Data Produk".</p>';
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
        <button type="button" class="btn btn-danger btn-small" data-hapus="${g.id}">Hapus grup</button>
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
      rows: terakhir.rows.map(r => ({ nama: r.nama, kategori: r.kategori, qty: r.qty, hpp: r.hpp, jual: r.jual.map(j => j.harga) }))
    });
    tulis(K_DATA, grup);
    renderData();
    muat([]);
    buka('data');
  }

  /* ---------- Rules (acuan hitung per marketplace) ---------- */

  const tampilPersen = v => String(v).replace('.', ',');

  function renderRules() {
    const k = mpRules, r = rules[k];
    document.querySelectorAll('.mp').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mp === k)));

    const biaya = BIAYA_FIELD[k].map(([f, label, jenis]) => `
      <label>${label}
        <input data-r="biaya.${f}" class="${jenis === 'rp' ? 'rupiah' : ''}" inputmode="${jenis === 'rp' ? 'numeric' : 'decimal'}" value="${jenis === 'rp' ? num(r.biaya[f]) : tampilPersen(r.biaya[f])}">
      </label>`).join('');

    let html = `<h2 class="rtitle">Acuan Hitung · ${NAMA[k]}</h2>
      <h3 class="rh">Biaya</h3>
      <div class="rbox"><div class="rgrid">${biaya}</div></div>`;

    if (k !== 'langsung') {
      const kirim = BERAT.map((b, i) => `
        <span class="bt">${b}</span>
        <input data-r="kirim.${i}.0" class="rupiah" inputmode="numeric" value="${num(r.kirim[i][0])}" aria-label="${b} non cashback">
        <input data-r="kirim.${i}.1" class="rupiah" inputmode="numeric" value="${num(r.kirim[i][1])}" aria-label="${b} cashback">`).join('');
      const toko = r.toko.map(t => `
        <div class="rtoko">
          <input data-toko="${esc(t.id)}" value="${esc(t.nama)}" placeholder="Nama toko" aria-label="Nama toko">
          <label class="cb"><input type="checkbox" data-cb="${esc(t.id)}"${t.cashback ? ' checked' : ''}> Cashback</label>
          <button type="button" class="btn btn-danger rx" data-del="${esc(t.id)}" aria-label="Hapus toko">✕</button>
        </div>`).join('');
      html += `
        <h3 class="rh">Pengiriman per berat (Rp.)</h3>
        <div class="rbox"><div class="rkirim">
          <span class="th">Berat</span><span class="th">Non Cashback</span><span class="th">Cashback</span>${kirim}
        </div></div>
        <h3 class="rh">Toko</h3>
        <div class="rbox">
          ${toko || '<p class="notice">Belum ada toko. Tambah toko supaya bisa dipilih di Kalkulator.</p>'}
          <button type="button" class="btn btn-ghost btn-block" id="btnTokoBaru">+ Tambah toko</button>
        </div>`;
    }
    $('rulesBody').innerHTML = html;
  }

  function aturInput(t) {
    const r = rules[mpRules];
    if (t.dataset.r) {
      const [grp, a, b] = t.dataset.r.split('.');
      const v = angka(t.value);
      if (grp === 'biaya') r.biaya[a] = v; else r.kirim[+a][+b] = v;
    } else if (t.dataset.toko) {
      const x = r.toko.find(z => z.id === t.dataset.toko);
      if (x) x.nama = t.value;
    } else if (t.dataset.cb) {
      const x = r.toko.find(z => z.id === t.dataset.cb);
      if (x) x.cashback = t.checked;
    }
    tulis(K_RULES, rules);
    isiTokoSel();
  }

  function buka(v) {
    document.querySelectorAll('.view').forEach(x => x.hidden = x.id !== 'view-' + v);
    document.querySelectorAll('.tab').forEach(t => t.toggleAttribute('aria-current', t.dataset.view === v));
    document.querySelectorAll('.tab[aria-current]').forEach(t => t.setAttribute('aria-current', 'page'));
    window.scrollTo(0, 0);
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
    const url = URL.createObjectURL(new Blob(['\ufeff' + baris.map(b => b.join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'poki-hpp.csv' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const CONTOH = [
    { nama: 'Barang A', kategori: 'Makanan Anjing', harga: '15.400', qty: '1000', isi: '48', berat: '0,5', p: '41', l: '41', t: '21' },
    { nama: 'Barang B', kategori: 'Aksesoris Anjing', harga: '3.000', qty: '1000', isi: '500', berat: '0,2', p: '20', l: '20', t: '20' }
  ];

  function muat(barang, opsi = {}) {
    OPSI.forEach(id => $(id).value = opsi[id] ?? bawaan[id]);
    $('daftar').innerHTML = '';
    (barang.length ? barang : [{}]).forEach(tambah);
    formatSemua();
    perbarui();
  }

  $('hasilBarang').addEventListener('click', e => {
    const head = e.target.closest('.hpp-head');
    if (!head) return;
    const card = head.closest('[data-hpp-key]');
    const key = card?.dataset.hpp-key ?? card?.getAttribute('data-hpp-key');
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
    if (t.closest('#view-rules')) aturInput(t);
    else if (t.id === 'mataUang') document.querySelectorAll('[data-k="harga"]').forEach(formatUang);
    perbarui();
  });

  document.querySelectorAll('.mp').forEach(b => b.addEventListener('click', () => { mpRules = b.dataset.mp; renderRules(); }));
  $('rulesBody').addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const r = rules[mpRules];
    if (btn.id === 'btnTokoBaru') {
      r.toko.push({ id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), nama: '', cashback: false });
      tulis(K_RULES, rules); renderRules(); isiTokoSel();
      const semua = $('rulesBody').querySelectorAll('[data-toko]');
      semua[semua.length - 1].focus();
    } else if (btn.dataset.del) {
      if (!confirm('Hapus toko ini?')) return;
      r.toko = r.toko.filter(t => t.id !== btn.dataset.del);
      tulis(K_RULES, rules); renderRules(); isiTokoSel(); perbarui();
    }
  });

  document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => buka(t.dataset.view)));
  $('dataList').addEventListener('click', e => {
    const id = e.target.dataset.hapus;
    if (!id || !confirm('Hapus grup ini?')) return;
    grup = grup.filter(g => String(g.id) !== id);
    tulis(K_DATA, grup);
    renderData();
  });
  $('btnTambah').addEventListener('click', () => { tambah(); perbarui(); });
  $('btnContoh').addEventListener('click', () => {
    if (bacaForm().some(b => b.harga) && !confirm('Ganti data sekarang dengan contoh?')) return;
    muat(CONTOH, { forwarder: '6.000.000', uangDapat: '5.000' });
  });
  $('btnReset').addEventListener('click', () => { if (confirm('Hapus semua data di kalkulator?')) muat([]); });
  $('btnSubmit').addEventListener('click', submit);
  $('btnCsv').addEventListener('click', unduhCsv);
  $('btnCetak').addEventListener('click', () => window.print());

  isiTokoSel();
  renderRules();
  const data = baca(KUNCI, null);
  muat(Array.isArray(data?.barang) ? data.barang : [], data?.opsi);
  renderData();

  let prompt_;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt_ = e; $('btnInstall').hidden = false; });
  $('btnInstall').addEventListener('click', () => { prompt_.prompt(); $('btnInstall').hidden = true; });

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}