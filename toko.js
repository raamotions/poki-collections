/* Etalase (Customer) dan kelola Marketplace (Admin/Owner) */
(() => {
  const $ = id => document.getElementById(id);
  let produk = [], stop = null, edit = null, foto = '', saya = null, keranjang = [];
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const rp = n => 'Rp' + Number(n || 0).toLocaleString('id-ID');
  const col = () => firebase.firestore().collection('etalase');
  const pesan = t => { $('mpPesan').textContent = t; };
  const kartu = (p, kelola) => `<article class="produk">
    ${p.foto?.startsWith('data:image/') ? `<img src="${esc(p.foto)}" alt="${esc(p.nama)}">` : '<div class="kosong">🐶</div>'}
    <h3>${esc(p.nama)}</h3>${p.sku ? `<p>SKU ${esc(p.sku)}</p>` : ''}<span class="harga">${rp(p.harga)}</span>
    <p>${esc([p.kategori, p.stok === null ? '' : p.stok > 0 ? `Stok ${p.stok}` : 'Habis'].filter(Boolean).join(', '))}</p>
    <p>${esc(p.deskripsi)}</p>
    ${kelola ? `<p>${p.tampil ? 'Tampil di etalase' : 'Disembunyikan'}</p><button class="btn btn-ghost btn-small" data-edit="${esc(p.id)}">Edit</button><button class="btn btn-danger btn-small" data-hapus="${esc(p.id)}">Hapus</button>` : ''}
  </article>`;

  /* ---------- Etalase: peran, kartu, popup detail, keranjang ---------- */
  // Boleh ubah etalase sama dengan Rules: Owner/Developer, atau karyawan yang diberi menu Marketplace
  const bisaEdit = () => !!saya && (['Owner', 'Developer'].includes(saya.role) || (saya.aktif !== false && Array.isArray(saya.menu) && saya.menu.includes('mp')));
  const mode = () => !saya || saya.role === 'Customer' ? 'pelanggan' : bisaEdit() ? 'edit' : 'lihat';
  const adaFoto = p => p.foto?.startsWith('data:image/');
  const habis = p => p.stok !== null && p.stok !== undefined && p.stok <= 0;
  const maks = p => p.stok === null || p.stok === undefined ? 99 : p.stok;
  const infoStok = p => [p.kategori, p.stok === null || p.stok === undefined ? '' : p.stok > 0 ? `Stok ${p.stok}` : 'Habis'].filter(Boolean).join(', ');

  const kartuToko = p => `<article class="produk klik" data-id="${esc(p.id)}" tabindex="0" role="button" aria-label="Buka ${esc(p.nama)}">
    ${adaFoto(p) ? `<img src="${esc(p.foto)}" alt="${esc(p.nama)}" loading="lazy">` : '<div class="kosong">🐶</div>'}
    <h3>${esc(p.nama)}</h3><span class="harga">${rp(p.harga)}</span>
    <p>${esc(infoStok(p))}</p>
    ${mode() === 'pelanggan' ? `<button type="button" class="btn btn-primary btn-small tk-pesan" data-pesan="${esc(p.id)}"${habis(p) ? ' disabled' : ''}>${habis(p) ? 'Habis' : '+ Pesan'}</button>` : ''}
  </article>`;

  const kKey = () => `poki-keranjang-${saya?.uid || 'tamu'}`;
  function muatKeranjang() {
    try { const v = JSON.parse(localStorage.getItem(kKey())); keranjang = Array.isArray(v) ? v.filter(x => x && typeof x.id === 'string' && x.qty > 0) : []; }
    catch (e) { keranjang = []; }
  }
  function simpanKeranjang() {
    try { localStorage.setItem(kKey(), JSON.stringify(keranjang)); } catch (e) { /* mode privat: keranjang hanya di halaman ini */ }
    const n = keranjang.reduce((t, x) => t + x.qty, 0);
    $('kerN').textContent = n; $('btnKeranjang').classList.toggle('isi', n > 0);
  }
  // baris keranjang yang produknya masih tampil di etalase, jumlah dibatasi stok
  const barisKeranjang = () => keranjang.map(x => ({ p: produk.find(p => p.id === x.id && p.tampil), qty: x.qty })).filter(x => x.p && !habis(x.p)).map(x => ({ ...x, qty: Math.min(x.qty, maks(x.p)) }));
  function tambahKeranjang(p, n = 1) {
    const ada = keranjang.find(x => x.id === p.id), sekarang = ada?.qty || 0, baru = Math.min(sekarang + n, maks(p));
    if (habis(p)) { window.poki.toast('Stok habis.'); return false; }
    if (baru <= sekarang) { window.poki.toast(`Stok ${p.nama} tinggal ${maks(p)}.`); return false; }
    if (ada) ada.qty = baru; else keranjang.push({ id: p.id, qty: baru });
    simpanKeranjang();
    window.poki.toast(`${p.nama} masuk keranjang 🛒`);
    return true;
  }

  function popupDasar(kelas, isi) {
    const d = document.createElement('dialog');
    d.className = `pop db-detail tk-detail ${kelas}`;
    d.innerHTML = `<button type="button" class="pop-x" data-tutup aria-label="Tutup">✕</button>${isi}`;
    d.addEventListener('close', () => d.remove());
    document.body.append(d); d.showModal();
    return d;
  }

  function bukaDetail(p) {
    const m = mode(); let qty = 1;
    const baris = [['SKU', p.sku], ['Kategori', p.kategori], ['Stok', p.stok === null || p.stok === undefined ? '' : p.stok > 0 ? String(p.stok) : 'Habis'],
      m === 'edit' ? ['Status', p.tampil ? 'Tampil di etalase' : 'Disembunyikan'] : null].filter(r => r && r[1]);
    const d = popupDasar('tk-produk', `${adaFoto(p) ? `<img class="tk-foto" src="${esc(p.foto)}" alt="${esc(p.nama)}">` : '<div class="tk-foto">🐶</div>'}
      <div class="tk-isi"><h3>${esc(p.nama)}</h3><span class="harga">${rp(p.harga)}</span>
      ${baris.length ? `<dl>${baris.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}
      ${p.deskripsi ? `<p class="tk-desk">${esc(p.deskripsi).replace(/\n/g, '<br>')}</p>` : ''}
      ${m === 'pelanggan' ? `<div class="tk-aksi"><span class="tk-qty"><button type="button" class="btn btn-ghost btn-small" data-qty="-1" aria-label="Kurangi">−</button><b data-nilai>1</b><button type="button" class="btn btn-ghost btn-small" data-qty="1" aria-label="Tambah">+</button></span>
          <button type="button" class="btn btn-primary" data-tambah${habis(p) ? ' disabled' : ''}>${habis(p) ? 'Stok habis' : 'Tambah ke keranjang'}</button></div>` : ''}
      ${m === 'edit' ? '<div class="tk-aksi"><button type="button" class="btn btn-ghost" data-edit-p>Edit</button><button type="button" class="btn btn-danger" data-hapus-p>Hapus</button></div>' : ''}</div>`);
    d.addEventListener('click', async e => {
      if (e.target === d || e.target.closest('[data-tutup]')) return d.close();
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.qty) { qty = Math.min(Math.max(1, qty + Number(b.dataset.qty)), Math.max(1, maks(p))); d.querySelector('[data-nilai]').textContent = qty; }
      else if ('tambah' in b.dataset) { if (tambahKeranjang(p, qty)) d.close(); }
      else if ('editP' in b.dataset) { d.close(); mulaiEdit(p, true); }
      else if ('hapusP' in b.dataset) {
        d.close();
        if (await window.poki.popTanya(`Hapus "${p.nama}" dari etalase?`)) col().doc(p.id).delete().catch(() => window.poki.toast('Gagal menghapus.'));
      }
    });
  }

  function bukaKeranjang() {
    const d = popupDasar('tk-kranjang', '<div class="tk-isi" id="kerIsi"></div>');
    const isi = () => {
      const l = barisKeranjang(), total = l.reduce((t, x) => t + x.p.harga * x.qty, 0), box = d.querySelector('#kerIsi');
      box.innerHTML = `<h3>Keranjang</h3>${l.length ? l.map(x => `<div class="ker-baris" data-id="${esc(x.p.id)}">
          ${adaFoto(x.p) ? `<img src="${esc(x.p.foto)}" alt="">` : '<span class="kosong">🐶</span>'}
          <div><b>${esc(x.p.nama)}</b><small>${rp(x.p.harga)}</small>
            <span class="tk-qty"><button type="button" class="btn btn-ghost btn-small" data-k="-1" aria-label="Kurangi">−</button><b>${x.qty}</b><button type="button" class="btn btn-ghost btn-small" data-k="1" aria-label="Tambah">+</button></span></div>
          <div class="ker-kanan"><b>${rp(x.p.harga * x.qty)}</b><button type="button" class="btn btn-ghost btn-small" data-k="hapus" aria-label="Hapus dari keranjang">Hapus</button></div></div>`).join('')
        + `<div class="stat po-total"><span>Total</span><b>${rp(total)}</b></div>
          <div class="tk-aksi"><button type="button" class="btn btn-ghost" data-k="kosong">Kosongkan</button><button type="button" class="btn btn-primary" data-tutup>Lanjut belanja</button></div>`
        : '<p class="notice">Keranjang masih kosong. Tekan "+ Pesan" pada produk.</p>'}`;
    };
    isi();
    d.addEventListener('click', e => {
      if (e.target === d) return d.close();
      const b = e.target.closest('[data-k]');
      if (!b) return;
      if (b.dataset.k === 'kosong') keranjang = [];
      else {
        const id = b.closest('.ker-baris').dataset.id, it = keranjang.find(x => x.id === id), p = produk.find(x => x.id === id);
        if (!it || !p) return;
        if (b.dataset.k === 'hapus') keranjang = keranjang.filter(x => x !== it);
        else { const n = Math.min(Math.max(1, Math.min(it.qty, maks(p)) + Number(b.dataset.k)), maks(p)); if (n === Math.min(it.qty, maks(p)) && b.dataset.k === '1') window.poki.toast(`Stok tinggal ${maks(p)}.`); it.qty = n; }
      }
      simpanKeranjang(); isi();
    });
  }

  /* ---------- Banner geser (halaman belanja) dan kelolanya (Marketplace) ---------- */
  let banner = [], stopBn = null, bnFoto = '', bnWaktu = null;
  const colBn = () => firebase.firestore().collection('banner');
  const bnPesan = t => { $('bnPesan').textContent = t; };
  const bnAktif = () => banner.filter(b => b.tampil && b.foto?.startsWith('data:image/'));

  function bnGeser(i) {
    const t = $('bnTrack'), w = t.clientWidth;
    if (w > 0) t.scrollTo({ left: w * i, behavior: 'smooth' });
  }
  function bnIndeks() { const t = $('bnTrack'); return t.clientWidth ? Math.round(t.scrollLeft / t.clientWidth) : 0; }
  function bnMulai() {
    clearInterval(bnWaktu); bnWaktu = null;
    if (bnAktif().length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    bnWaktu = setInterval(() => {
      if (document.hidden || $('view-toko').hidden) return;
      bnGeser((bnIndeks() + 1) % bnAktif().length);
    }, 4500);
  }
  function renderBanner() {
    const l = bnAktif(), t = $('bnTrack');
    $('bnSlider').hidden = !l.length;
    t.innerHTML = l.map(b => `<figure class="bn-slide"><img src="${esc(b.foto)}" alt="${esc(b.teks || 'Banner')}">${b.teks ? `<figcaption>${esc(b.teks)}</figcaption>` : ''}</figure>`).join('');
    $('bnDots').innerHTML = l.length > 1 ? l.map((_, i) => `<button type="button" data-i="${i}" aria-label="Banner ${i + 1}"></button>`).join('') : '';
    bnTitik(); bnMulai();
    // daftar kelola
    $('bnDaftar').innerHTML = banner.map((b, i) => `<div class="bn-item" data-id="${esc(b.id)}">
      ${b.foto?.startsWith('data:image/') ? `<img src="${esc(b.foto)}" alt="">` : '<span></span>'}
      <div><b>${esc(b.teks || 'Tanpa teks')}</b><br><small>${b.tampil ? 'Tampil' : 'Disembunyikan'} · urutan ${i + 1}</small></div>
      <div class="actions"><button type="button" class="btn btn-ghost btn-small" data-bn="naik"${i === 0 ? ' disabled' : ''} aria-label="Naikkan">↑</button><button type="button" class="btn btn-ghost btn-small" data-bn="turun"${i === banner.length - 1 ? ' disabled' : ''} aria-label="Turunkan">↓</button>
      <button type="button" class="btn btn-ghost btn-small" data-bn="tampil">${b.tampil ? 'Sembunyikan' : 'Tampilkan'}</button><button type="button" class="btn btn-danger btn-small" data-bn="hapus">Hapus</button></div></div>`).join('')
      || '<p class="hint">Belum ada banner. Halaman belanja tanpa banner.</p>';
  }
  function bnTitik() {
    const i = bnIndeks();
    $('bnDots').querySelectorAll('button').forEach((b, j) => b.classList.toggle('aktif', j === i));
  }

  function render() {
    const cari = $('tkCari').value.trim().toLowerCase();
    const tampil = produk.filter(p => p.tampil && `${p.nama} ${p.kategori} ${p.sku || ''}`.toLowerCase().includes(cari));
    const pel = mode() === 'pelanggan';
    $('btnKeranjang').hidden = !pel;
    $('tkGrid').innerHTML = tampil.map(kartuToko).join('');
    $('tkPesan').textContent = tampil.length ? '' : 'Belum ada produk di etalase.';
    $('mpGrid').innerHTML = produk.map(p => kartu(p, true)).join('');
  }

  document.addEventListener('poki-masuk', e => {
    stopBn?.(); stopBn = null; banner = []; renderBanner();
    if (e.detail) stopBn = colBn().onSnapshot(s => { banner = s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => (a.urut ?? 0) - (b.urut ?? 0)); renderBanner(); }, () => {});
    stop?.(); stop = null; produk = []; saya = e.detail; muatKeranjang(); simpanKeranjang(); render();
    if (e.detail) stop = col().onSnapshot(
      s => { produk = s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => a.nama.localeCompare(b.nama)); render(); },
      () => { $('tkPesan').textContent = 'Etalase gagal dimuat. Cek Rules Firestore.'; });
  });
  $('tkCari').addEventListener('input', render);
  $('btnKeranjang').addEventListener('click', bukaKeranjang);
  $('bnTrack').addEventListener('scroll', bnTitik, { passive: true });
  $('bnDots').addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) { bnGeser(Number(b.dataset.i)); bnMulai(); } });
  // sentuh atau arahkan kursor = jeda geser otomatis
  $('bnSlider').addEventListener('pointerenter', () => { clearInterval(bnWaktu); bnWaktu = null; });
  $('bnSlider').addEventListener('pointerleave', bnMulai);
  $('bnSlider').addEventListener('touchend', () => setTimeout(bnMulai, 3000), { passive: true });

  // upload gambar banner: dipotong rasio 3:1 dan diperkecil supaya muat di satu dokumen Firestore
  $('bnFoto').addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const img = await createImageBitmap(f), W = 1200, H = 400, r = Math.max(W / img.width, H / img.height);
      const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      g.drawImage(img, (W - img.width * r) / 2, (H - img.height * r) / 2, img.width * r, img.height * r);
      bnFoto = c.toDataURL('image/jpeg', 0.75);
      $('bnPratinjau').src = bnFoto; $('bnPratinjau').hidden = false; bnPesan('');
    } catch (err) { bnFoto = ''; bnPesan('Gambar tidak bisa dibaca. Pakai JPG atau PNG.'); }
  });
  $('bnTambah').addEventListener('click', async () => {
    if (!window.firebase?.apps.length) return bnPesan('Firebase belum disambungkan.');
    if (!bnFoto) return bnPesan('Pilih gambar banner dulu.');
    $('bnTambah').disabled = true; bnPesan('Menyimpan…');
    try {
      await Promise.race([colBn().add({ foto: bnFoto, teks: $('bnTeks').value.trim(), tampil: true, urut: banner.reduce((m, b) => Math.max(m, b.urut ?? 0), 0) + 1 }),
        new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 15000))]);
      bnFoto = ''; $('bnFoto').value = ''; $('bnTeks').value = ''; $('bnPratinjau').hidden = true; bnPesan('');
      window.poki.toast('Banner ditambahkan 🎉');
    } catch (err) { bnPesan(err.code === 'permission-denied' ? 'Gagal: akun ini belum diizinkan mengubah banner. Publish Rules terbaru.' : 'Gagal menyimpan. Cek koneksi internet.'); }
    $('bnTambah').disabled = false;
  });
  $('bnDaftar').addEventListener('click', async e => {
    const b = e.target.closest('button[data-bn]'), i = banner.findIndex(x => x.id === b?.closest('.bn-item')?.dataset.id);
    if (!b || i < 0) return;
    const x = banner[i];
    try {
      if (b.dataset.bn === 'hapus') { if (await window.poki.popTanya('Hapus banner ini?')) await colBn().doc(x.id).delete(); }
      else if (b.dataset.bn === 'tampil') await colBn().doc(x.id).update({ tampil: !x.tampil });
      else {
        const y = banner[i + (b.dataset.bn === 'naik' ? -1 : 1)];
        if (!y) return;
        // tukar urutan; nilai dibuat berbeda dulu bila kebetulan sama
        const [u1, u2] = (x.urut ?? i) === (y.urut ?? 0) ? [i, i + (b.dataset.bn === 'naik' ? -1 : 1)] : [x.urut, y.urut];
        const bt = firebase.firestore().batch();
        bt.update(colBn().doc(x.id), { urut: u2 }); bt.update(colBn().doc(y.id), { urut: u1 });
        await bt.commit();
      }
    } catch (err) { window.poki.toast('Gagal mengubah banner.'); }
  });
  $('tkGrid').addEventListener('click', e => {
    const pesan_ = e.target.closest('[data-pesan]');
    if (pesan_) { e.stopPropagation(); const p = produk.find(x => x.id === pesan_.dataset.pesan); if (p) tambahKeranjang(p); return; }
    const p = produk.find(x => x.id === e.target.closest('.produk[data-id]')?.dataset.id);
    if (p) bukaDetail(p);
  });
  $('tkGrid').addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.target.closest('button')) return;
    const p = produk.find(x => x.id === e.target.closest('.produk[data-id]')?.dataset.id);
    if (p) bukaDetail(p);
  });

  // foto diperkecil agar muat di satu dokumen Firestore
  $('mpFoto').addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const img = await createImageBitmap(f);
      const s = Math.min(1, 800 / Math.max(img.width, img.height));
      const c = Object.assign(document.createElement('canvas'), { width: img.width * s, height: img.height * s });
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      foto = c.toDataURL('image/jpeg', 0.75);
      $('mpPratinjau').src = foto; $('mpPratinjau').hidden = false;
    } catch (err) { pesan('Foto tidak bisa dibaca. Pakai JPG atau PNG.'); }
  });

  $('mpForm').addEventListener('reset', () => {
    edit = null; foto = ''; pesan('');
    tutupSaran();
    $('mpPratinjau').hidden = true;
    $('mpJudul').textContent = 'Tambah produk etalase';
  });

  $('mpForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (!window.firebase?.apps.length) return pesan('Firebase belum disambungkan.');
    const nama = $('mpNama').value.trim(), harga = Number($('mpHarga').value.replace(/\D/g, '')), stok = $('mpStok').value.replace(/\D/g, '');
    if (!nama || !harga) return pesan('Isi nama dan harga.');
    const sku = $('mpSku').value.trim().toUpperCase();
    if (sku && produk.some(p => p.id !== edit && String(p.sku || '').toUpperCase() === sku)) return pesan(`SKU ${sku} sudah ada di etalase. Edit produk yang lama, atau pakai SKU lain.`);
    const data = { nama, sku, harga, stok: stok === '' ? null : Number(stok), kategori: $('mpKat').value.trim(), deskripsi: $('mpDesk').value.trim(), tampil: $('mpTampil').checked, foto };
    $('mpSimpan').disabled = true; pesan('Menyimpan…');
    try {
      await Promise.race([edit ? col().doc(edit).set(data) : col().add(data),
        new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 15000))]);
      $('mpForm').reset();
      window.poki.toast('Produk tersimpan 🎉');
    } catch (err) {
      pesan(err.code === 'permission-denied' ? 'Gagal: akun ini belum diizinkan mengubah etalase.' : 'Gagal menyimpan. Cek koneksi internet.');
    }
    $('mpSimpan').disabled = false;
  });


  /* ---------- Saran produk dari Database Produk (ketik nama atau SKU) ---------- */
  const dbProduk = () => (window.pokiDb?.() || []).filter(x => x && x.nama);
  const namaLengkap = x => [x.nama, x.varian, x.warna && x.warna !== 'Random' ? x.warna : ''].filter(Boolean).join(' ');
  const SARAN = [['mpSku', 'mpSaranSku'], ['mpNama', 'mpSaranNama']];
  const tutupSaran = () => SARAN.forEach(([i, l]) => { $(l).hidden = true; $(i).setAttribute('aria-expanded', 'false'); });

  function tampilSaran(idInput, idList) {
    const q = $(idInput).value.trim().toLowerCase();
    const cocok = dbProduk().filter(x => !q || `${x.sku} ${namaLengkap(x)} ${x.kategori || ''}`.toLowerCase().includes(q)).slice(0, 8);
    tutupSaran();
    const ul = $(idList);
    ul.innerHTML = cocok.map((x, i) => `<li role="option" data-id="${esc(x.id)}" id="${idList}-${i}"><b>${esc(x.sku)}</b> ${esc(namaLengkap(x))}<small>${esc(x.kategori || '')}</small></li>`).join('');
    ul.hidden = !cocok.length;
    $(idInput).setAttribute('aria-expanded', String(!!cocok.length));
  }

  function pilihSaran(id) {
    const x = dbProduk().find(d => String(d.id) === String(id));
    if (!x) return;
    $('mpSku').value = x.sku || '';
    $('mpNama').value = namaLengkap(x).slice(0, 80);
    if (!$('mpKat').value.trim() && x.kategori) $('mpKat').value = x.kategori;
    tutupSaran();
    pesan('Data diambil dari Database Produk. Isi harga jual dan stok.');
    $('mpHarga').focus();
  }

  for (const [idInput, idList] of SARAN) {
    const el = $(idInput), ul = $(idList);
    el.addEventListener('input', () => tampilSaran(idInput, idList));
    el.addEventListener('focus', () => tampilSaran(idInput, idList));
    el.addEventListener('blur', () => setTimeout(tutupSaran, 150));
    el.addEventListener('keydown', e => {
      const li = [...ul.children];
      if (ul.hidden || !li.length) return;
      let i = li.findIndex(x => x.classList.contains('aktif'));
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        li[i]?.classList.remove('aktif');
        i = e.key === 'ArrowDown' ? (i + 1) % li.length : (i - 1 + li.length) % li.length;
        li[i].classList.add('aktif'); li[i].scrollIntoView({ block: 'nearest' });
        el.setAttribute('aria-activedescendant', li[i].id);
      } else if (e.key === 'Enter' && i >= 0) { e.preventDefault(); pilihSaran(li[i].dataset.id); }
      else if (e.key === 'Escape') tutupSaran();
    });
    // mousedown (bukan click) supaya terjadi sebelum input kehilangan fokus
    ul.addEventListener('mousedown', e => { const li = e.target.closest('li'); if (li) { e.preventDefault(); pilihSaran(li.dataset.id); } });
  }

  /* ---------- Tambah massal: tarik file Excel atau PDF ---------- */
  const KOLOM = {
    sku: ['sku', 'kode', 'kode produk', 'kode barang', 'seller sku', 'sku induk', 'nomor sku'],
    nama: ['nama produk', 'nama', 'produk', 'nama barang', 'product name', 'item name', 'barang', 'title'],
    harga: ['harga', 'harga jual', 'harga satuan', 'harga (rp)', 'price', 'selling price'],
    stok: ['stok', 'stock', 'qty', 'jumlah', 'quantity'],
    kategori: ['kategori', 'category', 'jenis'],
    deskripsi: ['deskripsi', 'description', 'keterangan', 'catatan']
  };
  let massal = [];
  const massalPesan = (t, jenis = '') => { pesan(t); $('mpPesan').className = 'notice ' + jenis; };

  // Format Indonesia: 15.400 = lima belas ribu empat ratus; 12,5 = dua belas koma lima
  function angka(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
    let s = String(v ?? '').trim().replace(/rp|\s/gi, '');
    if (!s) return NaN;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }

  const muatSkrip = (src, ada) => ada() ? Promise.resolve() : new Promise((ok, gagal) => document.head.append(Object.assign(document.createElement('script'),
    { src, onload: ok, onerror: () => gagal(new Error('Pustaka gagal dimuat. Cek koneksi internet.')) })));
  const muatXlsx = () => muatSkrip('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js', () => window.XLSX);
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  const muatPdf = async () => {
    await muatSkrip(PDFJS + 'pdf.min.js', () => window.pdfjsLib);
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
  };

  async function barisExcel(buf) {
    await muatXlsx();
    const wb = XLSX.read(buf, { type: 'array' });
    return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
  }

  // PDF -> baris sel: kelompokkan teks per baris (posisi y), lalu pisahkan kolom dari celah antar teks (posisi x)
  async function barisPdf(buf, adaJudul) {
    await muatPdf();
    const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
    const hasil = [];
    for (let h = 1; h <= pdf.numPages; h++) {
      const isi = (await (await pdf.getPage(h)).getTextContent()).items.filter(i => String(i.str).trim());
      const garis = [];
      for (const i of isi) {
        const y = i.transform[5];
        let g = garis.find(z => Math.abs(z.y - y) <= 3);
        if (!g) garis.push(g = { y, item: [] });
        g.item.push({ x: i.transform[4], w: i.width, s: i.str });
      }
      garis.sort((a, b) => b.y - a.y);
      for (const g of garis) {
        g.item.sort((a, b) => a.x - b.x);
        const sel = []; let cur = '', akhir = null, x0 = 0;
        for (const i of g.item) {
          const celah = akhir === null ? 0 : i.x - akhir;
          if (cur && celah > 8) { sel.push({ x: x0, s: cur.trim() }); cur = ''; }
          if (!cur) x0 = i.x;
          cur += (cur && celah > 1 ? ' ' : '') + i.s;
          akhir = i.x + i.w;
        }
        if (cur.trim()) sel.push({ x: x0, s: cur.trim() });
        // satu sel saja: mungkin dipisah tab, "|" atau dua spasi
        if (sel.length === 1 && /\t|\||\s{2,}/.test(sel[0].s)) hasil.push(sel[0].s.split(/\t|\||\s{2,}/).map(x => ({ x: -1, s: x.trim() })).filter(c => c.s));
        else hasil.push(sel);
      }
    }
    // Sel kosong tidak muncul di PDF, jadi tempatkan tiap teks ke kolom judul yang posisinya paling dekat di kirinya
    const norm = c => c.s.toLowerCase();
    const h = hasil.findIndex(r => r.length > 1 && r.every(c => c.x >= 0) && (adaJudul ? adaJudul(r.map(norm))
      : r.some(c => KOLOM.harga.includes(norm(c))) && r.some(c => KOLOM.nama.includes(norm(c)) || KOLOM.sku.includes(norm(c)))));
    if (h < 0) return hasil.map(r => r.map(c => c.s));
    const mulai = hasil[h].map(c => c.x);
    return hasil.map((r, i) => {
      if (i <= h || r.some(c => c.x < 0)) return r.map(c => c.s);
      const baris = mulai.map(() => '');
      for (const c of r) {
        let k = 0;
        mulai.forEach((x, j) => { if (x <= c.x + 4) k = j; });
        baris[k] = (baris[k] ? baris[k] + ' ' : '') + c.s;
      }
      return baris;
    });
  }

  window.pokiBerkas = { barisExcel, barisPdf }; // dipakai juga oleh upload massal Database Produk

  function petakan(baris) {
    const norm = v => String(v ?? '').trim().toLowerCase();
    const cari = (judul, k) => judul.findIndex(j => KOLOM[k].includes(j));
    const h = baris.slice(0, 20).findIndex(r => {
      const j = r.map(norm);
      return (cari(j, 'nama') >= 0 || cari(j, 'sku') >= 0) && cari(j, 'harga') >= 0;
    });
    if (h < 0) throw new Error('Judul kolom tidak ditemukan. Butuh minimal kolom Nama Produk (atau SKU) dan Harga di baris judul.');
    const judul = baris[h].map(norm), c = Object.fromEntries(Object.keys(KOLOM).map(k => [k, cari(judul, k)]));
    const ambil = (r, k) => c[k] >= 0 ? String(r[c[k]] ?? '').trim() : '';
    const daftar = dbProduk();
    const out = [];
    for (const r of baris.slice(h + 1)) {
      if (!r.some(x => String(x ?? '').trim())) continue;
      let sku = ambil(r, 'sku').toUpperCase(), nama = ambil(r, 'nama'), kategori = ambil(r, 'kategori');
      const cocok = daftar.find(x => sku && String(x.sku).toUpperCase() === sku)
        || daftar.find(x => nama && [x.nama, namaLengkap(x)].some(t => t.toLowerCase() === nama.toLowerCase()));
      if (cocok) { sku = sku || cocok.sku; nama = nama || namaLengkap(cocok); kategori = kategori || cocok.kategori || ''; }
      const harga = angka(r[c.harga]), stokTeks = ambil(r, 'stok'), stok = stokTeks === '' ? null : Math.floor(angka(stokTeks));
      const salah = !nama ? 'Nama kosong' : !(harga > 0) ? 'Harga kosong atau salah' : stok !== null && !(stok >= 0) ? 'Stok salah' : '';
      out.push({ sku, nama: nama.slice(0, 80), harga: salah ? 0 : Math.round(harga), stok: stok !== null && stok >= 0 ? stok : null, kategori: kategori.slice(0, 40),
        deskripsi: ambil(r, 'deskripsi').slice(0, 500), db: !!cocok, salah, pakai: !salah });
    }
    return out;
  }

  function renderMassal() {
    $('mpMassal').hidden = !massal.length;
    const ada = new Set(produk.map(p => String(p.sku || '').toUpperCase()).filter(Boolean));
    // SKU yang sama muncul lebih dari sekali di file: baris terakhir yang dipakai
    const terakhirDi = new Map();
    massal.forEach((m, i) => { if (m.pakai && m.sku) terakhirDi.set(m.sku.toUpperCase(), i); });
    const digantikan = (m, i) => m.pakai && m.sku && terakhirDi.get(m.sku.toUpperCase()) !== i;
    $('mpMassalBody').innerHTML = massal.map((m, i) => `<tr${m.salah ? ' class="salah"' : ''}>
      <td class="kiri"><input type="checkbox" data-m="${i}"${m.pakai ? ' checked' : ''}${m.salah ? ' disabled' : ''} aria-label="Simpan ${esc(m.nama)}"></td>
      <td class="kiri">${esc(m.sku || '–')}</td><td class="kiri">${esc(m.nama || '–')}</td><td class="kiri">${esc(m.kategori || '–')}</td>
      <td class="kanan">${m.harga ? rp(m.harga) : '–'}</td><td class="kanan">${m.stok === null ? '–' : m.stok}</td>
      <td class="kiri">${m.salah ? esc(m.salah) : digantikan(m, i) ? 'SKU dobel di file, dipakai baris terakhir' : m.sku && ada.has(m.sku.toUpperCase()) ? 'Perbarui yang ada' : m.db ? 'Baru · cocok Database Produk' : 'Baru'}</td></tr>`).join('');
    const n = massal.filter((m, i) => m.pakai && !digantikan(m, i)).length;
    $('mpMassalSimpan').textContent = `Simpan ${n} produk terpilih`;
    $('mpMassalSimpan').disabled = !n;
  }

  async function bacaFileMassal(files) {
    const baru = [];
    for (const f of files) {
      const pdf = /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
      if (!pdf && !/\.(xlsx|xls|csv)$/i.test(f.name)) { massalPesan(`"${f.name}" dilewati: pakai .xlsx, .xls, .csv, atau .pdf.`, 'error'); continue; }
      if (f.size > 10e6) { massalPesan(`"${f.name}" terlalu besar (maksimal 10 MB).`, 'error'); continue; }
      try {
        massalPesan(`Membaca ${f.name}…`);
        const buf = await f.arrayBuffer();
        baru.push(...petakan(pdf ? await barisPdf(buf) : await barisExcel(buf)));
      } catch (err) { massalPesan(`${f.name}: ${err.message || 'gagal dibaca.'}`, 'error'); return; }
    }
    if (!baru.length) return massalPesan('Tidak ada baris produk yang terbaca.', 'error');
    massal = [...massal, ...baru];
    renderMassal();
    const salah = massal.filter(m => m.salah).length;
    massalPesan(`${baru.length} baris terbaca${salah ? `, ${salah} bermasalah (tidak ikut disimpan)` : ''}. Periksa tabel lalu tekan Simpan.`, 'sukses');
  }

  async function simpanMassal() {
    if (!window.firebase?.apps.length) return massalPesan('Firebase belum disambungkan.', 'error');
    // SKU kembar dalam satu file: ambil baris terakhir saja
    const akhir = new Map();
    massal.forEach((m, i) => { if (m.pakai && !m.salah && m.sku) akhir.set(m.sku.toUpperCase(), i); });
    const pilih = massal.filter((m, i) => m.pakai && !m.salah && (!m.sku || akhir.get(m.sku.toUpperCase()) === i));
    if (!pilih.length) return;
    $('mpMassalSimpan').disabled = true; massalPesan('Menyimpan…');
    const peta = new Map(produk.filter(p => p.sku).map(p => [String(p.sku).toUpperCase(), p]));
    let baru = 0, ubah = 0;
    try {
      for (let i = 0; i < pilih.length; i += 400) {
        const b = firebase.firestore().batch();
        for (const m of pilih.slice(i, i + 400)) {
          const ada = m.sku ? peta.get(m.sku.toUpperCase()) : null;
          const isi = { nama: m.nama, sku: m.sku, harga: m.harga, kategori: m.kategori, deskripsi: m.deskripsi };
          if (m.stok !== null) isi.stok = m.stok;
          if (ada) { b.set(col().doc(ada.id), isi, { merge: true }); ubah++; }
          else { b.set(col().doc(), { stok: null, tampil: true, foto: '', ...isi }); baru++; }
        }
        await Promise.race([b.commit(), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 20000))]);
      }
      massal = []; renderMassal();
      massalPesan(`Selesai: ${baru} produk baru, ${ubah} diperbarui.`, 'sukses');
      window.poki.toast('Produk massal tersimpan 🎉');
    } catch (err) {
      massalPesan(err.code === 'permission-denied' ? 'Gagal: akun ini belum diizinkan mengubah etalase.' : 'Gagal menyimpan. Cek koneksi internet.', 'error');
      $('mpMassalSimpan').disabled = false;
    }
  }

  const drop = $('mpDrop');
  drop.addEventListener('click', () => $('mpFileMassal').click());
  drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('mpFileMassal').click(); } });
  for (const n of ['dragenter', 'dragover']) drop.addEventListener(n, e => { e.preventDefault(); drop.classList.add('isi'); });
  for (const n of ['dragleave', 'drop']) drop.addEventListener(n, e => { e.preventDefault(); drop.classList.remove('isi'); });
  drop.addEventListener('drop', e => bacaFileMassal([...e.dataTransfer.files]));
  $('mpFileMassal').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; bacaFileMassal(f); });
  $('mpMassalBody').addEventListener('change', e => { const i = e.target.dataset.m; if (i !== undefined) { massal[i].pakai = e.target.checked; renderMassal(); } });
  $('mpMassalSimpan').addEventListener('click', simpanMassal);
  $('mpMassalBatal').addEventListener('click', () => { massal = []; renderMassal(); massalPesan(''); });

  // isi form Marketplace dengan produk; dari popup Etalase, pindah dulu ke halaman Marketplace
  function mulaiEdit(p, pindah) {
    $('mpForm').reset();
    edit = p.id; foto = p.foto || '';
    for (const [id, v] of [['mpNama', p.nama], ['mpSku', p.sku || ''], ['mpHarga', p.harga], ['mpStok', p.stok ?? ''], ['mpKat', p.kategori], ['mpDesk', p.deskripsi]]) $(id).value = v;
    window.pokiFormatRp($('mpHarga'));
    $('mpTampil').checked = p.tampil;
    if (foto) { $('mpPratinjau').src = foto; $('mpPratinjau').hidden = false; }
    $('mpJudul').textContent = 'Edit produk etalase';
    if (pindah) location.hash = 'mp';
    setTimeout(() => $('mpForm').scrollIntoView({ behavior: 'smooth' }), pindah ? 120 : 0);
  }

  $('mpGrid').addEventListener('click', async e => {
    const d = e.target.closest('button')?.dataset;
    const p = d && produk.find(x => x.id === (d.edit || d.hapus));
    if (!p) return;
    if (d.hapus) {
      if (await window.poki.popTanya(`Hapus "${p.nama}" dari etalase?`)) col().doc(p.id).delete().catch(() => window.poki.toast('Gagal menghapus.'));
      return;
    }
    mulaiEdit(p);
  });
})();
