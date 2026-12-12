/* Etalase (Customer) dan kelola Marketplace (Admin/Owner) */
(() => {
  const $ = id => document.getElementById(id);
  let produk = [], stop = null, edit = null, foto = '';
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const rp = n => 'Rp' + Number(n || 0).toLocaleString('id-ID');
  const col = () => firebase.firestore().collection('etalase');
  const pesan = t => { $('mpPesan').textContent = t; };
  const kartu = (p, kelola) => `<article class="produk">
    ${p.foto?.startsWith('data:image/') ? `<img src="${esc(p.foto)}" alt="${esc(p.nama)}">` : '<div class="kosong">🐶</div>'}
    <h3>${esc(p.nama)}</h3><span class="harga">${rp(p.harga)}</span>
    <p>${esc([p.kategori, p.stok === null ? '' : p.stok > 0 ? `Stok ${p.stok}` : 'Habis'].filter(Boolean).join(', '))}</p>
    <p>${esc(p.deskripsi)}</p>
    ${kelola ? `<p>${p.tampil ? 'Tampil di etalase' : 'Disembunyikan'}</p><button class="btn btn-ghost btn-small" data-edit="${esc(p.id)}">Edit</button><button class="btn btn-danger btn-small" data-hapus="${esc(p.id)}">Hapus</button>` : ''}
  </article>`;

  function render() {
    const cari = $('tkCari').value.trim().toLowerCase();
    const tampil = produk.filter(p => p.tampil && `${p.nama} ${p.kategori}`.toLowerCase().includes(cari));
    $('tkGrid').innerHTML = tampil.map(p => kartu(p)).join('');
    $('tkPesan').textContent = tampil.length ? '' : 'Belum ada produk di etalase.';
    $('mpGrid').innerHTML = produk.map(p => kartu(p, true)).join('');
  }

  document.addEventListener('poki-masuk', e => {
    stop?.(); stop = null; produk = []; render();
    if (e.detail) stop = col().onSnapshot(
      s => { produk = s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => a.nama.localeCompare(b.nama)); render(); },
      () => { $('tkPesan').textContent = 'Etalase gagal dimuat. Cek Rules Firestore.'; });
  });
  $('tkCari').addEventListener('input', render);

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
    $('mpPratinjau').hidden = true;
    $('mpJudul').textContent = 'Tambah produk etalase';
  });

  $('mpForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (!window.firebase?.apps.length) return pesan('Firebase belum disambungkan.');
    const nama = $('mpNama').value.trim(), harga = Number($('mpHarga').value.replace(/\D/g, '')), stok = $('mpStok').value.replace(/\D/g, '');
    if (!nama || !harga) return pesan('Isi nama dan harga.');
    const data = { nama, harga, stok: stok === '' ? null : Number(stok), kategori: $('mpKat').value.trim(), deskripsi: $('mpDesk').value.trim(), tampil: $('mpTampil').checked, foto };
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

  $('mpGrid').addEventListener('click', async e => {
    const d = e.target.closest('button')?.dataset;
    const p = d && produk.find(x => x.id === (d.edit || d.hapus));
    if (!p) return;
    if (d.hapus) {
      if (await window.poki.popTanya(`Hapus "${p.nama}" dari etalase?`)) col().doc(p.id).delete().catch(() => window.poki.toast('Gagal menghapus.'));
      return;
    }
    $('mpForm').reset();
    edit = p.id; foto = p.foto || '';
    for (const [id, v] of [['mpNama', p.nama], ['mpHarga', p.harga], ['mpStok', p.stok ?? ''], ['mpKat', p.kategori], ['mpDesk', p.deskripsi]]) $(id).value = v;
    $('mpTampil').checked = p.tampil;
    if (foto) { $('mpPratinjau').src = foto; $('mpPratinjau').hidden = false; }
    $('mpJudul').textContent = 'Edit produk etalase';
    $('mpForm').scrollIntoView({ behavior: 'smooth' });
  });
})();
