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

// Hitung mundur: harga jual agar setelah potongan marketplace tetap dapat "dapat" per pcs
function hargaJual(hpp, dapat, rule) {
  const pct = (rule.komisi + rule.layanan) / 100;
  if (pct >= 1) return null;
  const harga = bulatkan((hpp + dapat + rule.tetap) / (1 - pct));
  const potongan = harga * pct + rule.tetap;
  return { harga, potongan, dapat: harga - potongan - hpp };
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
    r.lain = opsi.biayaLain * (r.modal / tModal);
    r.totalHpp = r.modal + r.ongkir + r.lain;
    r.hpp = r.totalHpp / r.qty;
  });

  return { rows, tCbm, tQty, tModal, tDus: total('dus'), grand: total('totalHpp') };
}

if (typeof module !== 'undefined') module.exports = { angka, bulatkan, hargaJual, hitung };

/* ---------- Tampilan ---------- */

if (typeof document !== 'undefined') {
  const KUNCI = 'poki-hpp-v1', K_RULES = 'poki-rules', K_KAT = 'poki-kategori', K_DATA = 'poki-data';
  const $ = id => document.getElementById(id);
  const OPSI = ['namaGrup', 'forwarder', 'metode', 'biayaLain', 'mataUang', 'kurs', 'uangDapat'];
  const MP = [['shopee', 'Shopee'], ['tiktok', 'TikTok'], ['langsung', 'Jual langsung']];
  const FIELD = ['komisi', 'layanan', 'tetap'];
  const RULE_BAWAAN = { shopee: { komisi: 8, layanan: 4, tetap: 0 }, tiktok: { komisi: 8, layanan: 4, tetap: 0 } };
  const bawaan = Object.fromEntries(OPSI.map(id => [id, $(id).value]));
  let terakhir = null, opsiTerakhir = null;

  const baca = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const tulis = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* mode privat */ } };
  const simpanan = baca(K_RULES, {});
  const rules = Object.fromEntries(Object.keys(RULE_BAWAAN).map(k => [k, { ...RULE_BAWAAN[k], ...simpanan[k] }]));
  const ruleOf = k => rules[k] || { komisi: 0, layanan: 0, tetap: 0 };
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

  function bacaRules() {
    for (const k in rules) for (const f of FIELD) rules[k][f] = angka($(`r-${k}-${f}`).value);
    tulis(K_RULES, rules);
  }

  function validasi(barang, opsi) {
    for (const k in rules) {
      if (FIELD.some(f => !(rules[k][f] >= 0))) return `Rules ${k}: isi biaya dengan angka 0 atau lebih.`;
      if (rules[k].komisi + rules[k].layanan >= 100) return `Rules ${k}: total persen harus di bawah 100%.`;
    }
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
    if (!(opsi.dapat >= 0)) return 'Uang dapat tidak boleh minus.';
    return '';
  }

  function perbarui() {
    $('wrapKurs').hidden = $('mataUang').value !== 'CNY';
    simpan();
    bacaRules();

    const opsi = {
      forwarder: angka($('forwarder').value), biayaLain: angka($('biayaLain').value),
      metode: $('metode').value, mataUang: $('mataUang').value, kurs: angka($('kurs').value),
      dapat: angka($('uangDapat').value)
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
    h.rows.forEach(r => r.jual = MP.map(([k]) => hargaJual(r.hpp, opsi.dapat, ruleOf(k))));
    terakhir = h; opsiTerakhir = opsi;

    $('ringkasan').innerHTML = [
      ['Total modal barang', rp(h.tModal)],
      ['Forwarder + biaya lain', rp(opsi.forwarder + opsi.biayaLain)],
      ['Total modal sampai gudang', rp(h.grand)],
      ['Total dus / volume', `${num(h.tDus)} dus · ${num(h.tCbm, 3)} m³`]
    ].map(([a, b]) => `<div class="stat">${a}<b>${b}</b></div>`).join('');

    $('hasilBarang').innerHTML = h.rows.map(kartu).join('');
  }

  function kartu(r) {
    const harga = r.jual.map((j, i) =>
      `<div class="price${i === 0 ? ' best' : ''}">${MP[i][1]}<b>${rp(j.harga)}</b><span>dapat ${rp(j.dapat)}/pcs</span>potongan ${rp(j.potongan)}</div>`).join('');

    const catatan = [];
    if (r.sisaDus) catatan.push(`Dus terakhir tidak penuh (isi ${num(r.isi - r.sisaDus)} pcs). Volume dihitung ${num(r.dus)} dus utuh. Kalau supplier hanya menjual per dus penuh, pesan ${num(r.dus * r.isi)} pcs.`);
    if (r.pasar > 0) {
      const shopee = r.jual[0].harga;
      const selisih = (shopee - r.pasar) / r.pasar * 100;
      catatan.push(`Harga Shopee ${num(Math.abs(selisih), 1)}% ${selisih > 0 ? 'di atas' : 'di bawah'} harga pasar ${rp(r.pasar)}.${selisih > 0 ? ' Pertimbangkan uang dapat lebih kecil atau cek ulang modal.' : ''}`);
    }

    const baris = [
      ['Harga beli per pcs', rp2(r.hargaRp)],
      ['Forwarder per pcs', rp2(r.ongkir / r.qty)],
      ['Biaya lain per pcs', rp2(r.lain / r.qty)],
      ['Porsi forwarder', `${num(r.porsi * 100, 2)}% · ${rp(r.ongkir)}`],
      ['Jumlah dus', `${num(r.dus)} dus`],
      ['Volume', `${num(r.cbm, 4)} m³`],
      ['Total HPP', rp(r.totalHpp)],
      ['Uang dapat jika habis (Shopee)', rp(r.jual[0].dapat * r.qty)]
    ].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');

    return `<article class="result">
      <h3>${esc(r.nama)} <span class="tag">${esc(r.kategori)}</span></h3>
      <div class="hpp">HPP per pcs <b>${rp(r.hpp)}</b></div>
      <dl class="detail">${baris}</dl>
      <div class="prices">${harga}</div>
      ${catatan.map(c => `<p class="warn">${c}</p>`).join('')}
    </article>`;
  }

  /* ---------- Data Produk (grup per submit) ---------- */

  function renderData() {
    if (!grup.length) {
      $('dataList').innerHTML = '<p class="notice">Belum ada data. Hitung di Kalkulator lalu tekan "Simpan ke Data Produk".</p>';
      return;
    }
    $('dataList').innerHTML = grup.map((g, gi) => `
      <details class="result"${gi === 0 ? ' open' : ''}>
        <summary>${esc(g.nama)} <span class="tag">${g.rows.length} produk</span> <small>${esc(g.tanggal)} · modal ${rp(g.grand)} · uang dapat ${rp(g.dapat)}/pcs</small></summary>
        <div class="table-wrap"><table>
          <thead><tr><th>Nama</th><th>Kategori</th><th>Qty</th><th>HPP/pcs</th>${MP.map(m => `<th>${m[1]}</th>`).join('')}</tr></thead>
          <tbody>${g.rows.map(r => `<tr><td>${esc(r.nama)}</td><td>${esc(r.kategori)}</td><td>${num(r.qty)}</td><td>${rp(r.hpp)}</td>${r.jual.map(j => `<td>${rp(j)}</td>`).join('')}</tr>`).join('')}</tbody>
        </table></div>
        <button type="button" class="btn btn-danger btn-small" data-hapus="${g.id}">Hapus grup</button>
      </details>`).join('');
  }

  function submit() {
    if (!terakhir) return;
    const tanggal = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    grup.unshift({
      id: Date.now(), tanggal,
      nama: $('namaGrup').value.trim() || 'Grup ' + tanggal,
      dapat: opsiTerakhir.dapat, grand: terakhir.grand,
      rows: terakhir.rows.map(r => ({ nama: r.nama, kategori: r.kategori, qty: r.qty, hpp: r.hpp, jual: r.jual.map(j => j.harga) }))
    });
    tulis(K_DATA, grup);
    renderData();
    muat([]);
    buka('data');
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
    const baris = [['Nama', 'Kategori', 'Qty', 'Dus', 'CBM', 'Harga beli/pcs', 'Forwarder/pcs', 'Biaya lain/pcs', 'HPP/pcs', 'Total HPP', ...MP.map(m => 'Jual ' + m[1])]];
    terakhir.rows.forEach(r => baris.push([
      teks(r.nama), teks(r.kategori), r.qty, r.dus, String(+r.cbm.toFixed(6)).replace('.', ','),
      d(r.hargaRp), d(r.ongkir / r.qty), d(r.lain / r.qty), d(r.hpp), d(r.totalHpp), ...r.jual.map(j => j.harga)
    ]));
    const url = URL.createObjectURL(new Blob(['\ufeff' + baris.map(b => b.join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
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
    formatSemua();
    perbarui();
  }

  // isi form Rules
  for (const k in rules) for (const f of FIELD) $(`r-${k}-${f}`).value = String(rules[k][f]).replace('.', ',');

  document.querySelector('main').addEventListener('input', e => {
    if (e.target.classList.contains('uang')) formatUang(e.target);
    if (e.target.id === 'mataUang') document.querySelectorAll('[data-k="harga"]').forEach(formatUang);
    perbarui();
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