/* Panel Owner: karyawan, akses menu, gaji, bonus, slip */
(() => {
  const $ = id => document.getElementById(id);
  const STAF = ['Admin', 'Packing', 'Gudang'], HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const MENU = { hitung: 'Kalkulator', rules: 'Rules', data: 'Data Barang', po: 'Pembuatan PO', scan: 'Scan Retur', pkscan: 'Scan Barang', packing: 'Packing List', db: 'Database Produk', jual: 'Penjualan', admin: 'Profil & Backup', mp: 'Marketplace', toko: 'Etalase' };
  const db = () => firebase.firestore();
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const rp = n => (n < 0 ? '-Rp' : 'Rp') + Math.abs(Math.round(n || 0)).toLocaleString('id-ID');
  const angka = t => Number(String(t).replace(/\D/g, ''));
  const menit = t => { const [j, m] = t.split(':').map(Number); return j * 60 + m; };
  const jm = n => `${Math.floor(n / 60)}j ${Math.round(n % 60)}m`;
  const jam = d => d ? d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-';
  let bulan = new Date().toLocaleDateString('en-CA').slice(0, 7), jadwal, data = [];
  let stopAkt = null, stopTik = null, stopFg = null, fgLog = [], pinData = []; // fingerprint: langganan log, log hari terpilih, pemetaan PIN

  const hariIni = () => new Date().toLocaleDateString('en-CA');
  const tanggal = () => { const [y, m] = bulan.split('-').map(Number); return Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => `${bulan}-${String(i + 1).padStart(2, '0')}`); };
  // jadwal seseorang pada satu tanggal; null berarti tidak ada kewajiban masuk
  function shift(pr, tgl) {
    const d = new Date(tgl + 'T00:00').getDay();
    if (pr.tipe === 'freelance') return null;
    if (pr.tipe === 'sendiri') return pr.hari.includes(d) ? pr : null;
    return jadwal.hari.includes(d) ? jadwal.khusus?.[d] || jadwal : null;
  }
  function hitung(absen, harian, pr) {
    let target = 0, kerja = 0, total = 0, lembur = 0; const hari = {}, baris = [];
    for (const tgl of tanggal()) {
      const s = shift(pr, tgl), per = s ? Math.max(0, menit(s.pulang) - menit(s.masuk)) : 0, r = absen[tgl], h = harian[tgl] || {};
      const a = r?.masuk?.toDate(), b = r?.pulang?.toDate(), lama = a && b ? Math.max(0, (b - a) / 60000) : 0;
      target += per; total += lama;
      if (h.status === 'Cuti' || h.status === 'Sakit') kerja += per;
      else {
        kerja += pr.tipe === 'freelance' || h.lembur ? lama : Math.min(per, lama);
        if (pr.tipe !== 'freelance' && h.lembur) lembur += Math.max(0, lama - per); // bagian di atas jam kerja = lembur
      }
      if (r) baris.push({ tgl, a, b, lama });
      const cepat = s && b && b.getHours() * 60 + b.getMinutes() <= menit(s.pulang) - 60;
      const warna = h.status ? 'biru' : r ? (cepat ? 'kuning' : 'hijau') : s && tgl < hariIni() ? 'merah' : '';
      hari[tgl] = { per, lama, warna, status: h.status || '', lembur: !!h.lembur, hadir: !!r };
    }
    let cuti = 0, sakit = 0, alpa = 0; // keterangan bulan ini (Alpha = status Alpa atau hari kerja lewat tanpa absen dan tanpa keterangan)
    for (const x of Object.values(hari)) { if (x.status === 'Cuti') cuti++; else if (x.status === 'Sakit') sakit++; else if (x.status === 'Alpa' || (!x.status && x.warna === 'merah')) alpa++; }
    return { baris, target, kerja, total, lembur, hari, cuti, sakit, alpa };
  }
  const gajiDidapat = k => k.pr.tipe === 'freelance' ? k.gaji * k.kerja / 60 : k.target ? k.gaji * k.kerja / k.target : 0; // gaji pokok + lembur sesuai jam kerja
  const daftarBonus = b => b?.item || (b?.nominal ? [b] : []);
  const jumlah = l => l.reduce((n, x) => n + x.nominal, 0);
  const tglPendek = t => new Date(t + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  const bulanSurat = s => s.bulan || new Date(s.dibuat).toLocaleDateString('en-CA').slice(0, 7);
  /* Rumus gaji (dipakai profil karyawan, slip, dan daftar Owner):
       Gaji total  = gaji pokok penuh + semua bonus - gaji yang sudah dicairkan
       Gaji didapat = gaji pokok sesuai kehadiran + upah lembur + semua bonus - kasbon (yang belum ditolak) - gaji yang sudah dicairkan */
  function hitungGaji(k) {
    const fl = k.pr.tipe === 'freelance';
    k.pokokPenuh = fl ? k.gaji * k.kerja / 60 : k.gaji;
    k.upahLembur = fl || !k.target ? 0 : k.gaji * k.lembur / k.target;
    k.pokokReg = fl ? k.pokokPenuh : gajiDidapat(k) - k.upahLembur;
    k.potongan = fl ? 0 : Math.max(0, k.gaji - k.pokokReg);
    k.totalBonus = jumlah(k.bonus);
    k.totalKasbon = jumlah(k.kasbon);
    k.totalCair = jumlah(k.cair);
    k.gajiTotal = k.pokokPenuh + k.totalBonus - k.totalCair;
    k.terima = k.pokokReg + k.upahLembur + k.totalBonus - k.totalKasbon - k.totalCair;
  }
  function kalender(isi) {
    const [y, m] = bulan.split('-').map(Number);
    return `<div class="kal">${HARI.map(h => `<small>${h}</small>`).join('')}${'<i></i>'.repeat(new Date(y, m - 1, 1).getDay())}${tanggal().map((t, i) => isi(t, i + 1)).join('')}</div>`;
  }
  const petaBulan = async path => Object.fromEntries((await db().collection(path).where('tgl', '>=', `${bulan}-01`).where('tgl', '<=', `${bulan}-31`).get()).docs.map(d => [d.id, d.data({ serverTimestamps: 'estimate' })]));
  async function ambil(id, orang) {
    const [g, bn, p, a, h, sr, st, pc] = await Promise.all([db().doc(`gaji/${id}`).get(), db().doc(`bonus/${id}`).get(), db().doc(`jadwal/${id}`).get(),
      petaBulan(`absensi/${id}/hari`), petaBulan(`harian/${id}/hari`),
      db().collection('surat').where('uid', '==', id).get().catch(() => ({ docs: [] })), db().doc(`stats/${id}`).get().catch(() => null), db().collection('pencairan').where('uid', '==', id).get().catch(() => ({ docs: [] }))]);
    const k = { ...orang, id, gaji: g.data()?.nominal || 0, maxKasbon: g.data()?.maxKasbon || 0, bonus: daftarBonus(bn.data()?.['b' + bulan]), pr: { tipe: 'ikut', hari: [], masuk: '08:00', pulang: '17:00', ...p.data() } };
    Object.assign(k, hitung(a, h, k.pr));
    k.kasbon = sr.docs.map(d => ({ ...d.data(), id: d.id })).filter(x => x.jenis === 'Kasbon' && x.status !== 'Ditolak' && bulanSurat(x) === bulan)
      .sort((x, y) => x.dibuat.localeCompare(y.dibuat));
    k.cair = pc.docs.map(d => ({ ...d.data(), id: d.id })).filter(x => (x.bulan || String(x.dibuat).slice(0, 7)) === bulan)
      .sort((x, y) => x.dibuat.localeCompare(y.dibuat)); // gaji yang sudah dicairkan pada periode ini
    k.scan = st?.data?.() || {};
    hitungGaji(k);
    return k;
  }
  // dipakai halaman profil karyawan
  window.pokiSaya = async (orang, bawaan) => {
    bulan = hariIni().slice(0, 7);
    jadwal = { ...bawaan, ...(await db().doc('config/jadwal').get()).data() };
    const k = await ambil(orang.uid, orang);
    return { ...k, didapat: k.terima, kalender: kalender((t, n) => `<span class="${k.hari[t].warna}">${n}</span>`) };
  };
  /* Popup (?) rincian Gaji Didapat / Gaji Total */
  const baris_ = (ket, nilai, jenis, sub) => `<div class="rg-baris ${jenis}"><span>${ket}${sub ? `<small>${sub}</small>` : ''}</span><b>${jenis === 'kurang' ? '−' : jenis === 'tambah' ? '+' : ''}${rp(nilai)}</b></div>`;
  window.pokiRincianGaji = (k, jenis) => {
    const fl = k.pr.tipe === 'freelance', periode = new Date(bulan + '-01T00:00').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    const pokok = fl ? baris_('Upah per jam × jam kerja', k.pokokPenuh, 'tambah', `${rp(k.gaji)}/jam × ${jm(k.kerja)}`) : baris_('Gaji pokok', k.gaji, 'tambah', 'Gaji tetap per bulan');
    const bonus = k.bonus.map(x => baris_(`Bonus ${esc(x.ket)}`, x.nominal, 'tambah')).join('');
    const cair = k.cair.map(x => baris_('Gaji dicairkan', x.nominal, 'kurang', `Gaji ${tglPendek(x.dari)} s.d. ${tglPendek(x.sampai)}`)).join('');
    let isi;
    if (jenis === 'total') {
      isi = `<p class="hint">Sumber Gaji total ${periode}: gaji pokok ditambah semua bonus, dikurangi gaji yang sudah dicairkan. <b>Belum</b> dipotong kurang jam kerja atau kasbon.</p>
        <h3 class="rg-judul">Sumber gaji</h3>${pokok}${bonus || '<p class="hint">Belum ada bonus bulan ini.</p>'}
        ${cair ? `<h3 class="rg-judul">Pengurangan</h3>${cair}` : ''}
        <div class="rg-total"><span>Gaji total</span><b>${rp(k.gajiTotal)}</b></div>`;
    } else {
      isi = `<p class="hint">Gaji didapat ${periode}: dihitung dari kehadiran, lembur, bonus, lalu dikurangi kasbon.</p>
        <h3 class="rg-judul">Pertambahan</h3>${pokok}
        ${k.upahLembur > 0 ? baris_('Upah lembur', k.upahLembur, 'tambah', `${jm(k.lembur)} di atas jam kerja`) : ''}${bonus}
        <h3 class="rg-judul">Pengurangan</h3>
        ${cair}
        ${k.potongan > 0 ? baris_('Kurang jam kerja', k.potongan, 'kurang', `Kerja ${jm(k.kerja - k.lembur)} dari target ${jm(k.target)}`) : ''}
        ${k.kasbon.map(x => baris_(`Kasbon ${new Date(x.dibuat).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}${x.status === 'Menunggu' ? ' (menunggu)' : ''}`, x.nominal, 'kurang', x.ket ? esc(x.ket) : '')).join('')}
        ${k.potongan > 0 || k.kasbon.length || k.cair.length ? '' : '<p class="hint">Belum ada pengurangan bulan ini.</p>'}
        <div class="rg-total"><span>Gaji didapat</span><b>${rp(k.terima)}</b></div>
        <p class="hint">Cuti dan sakit tetap dihitung. Kasbon yang ditolak Owner tidak dipotong. Gaji yang sudah dicairkan ikut mengurangi.</p>`;
    }
    const d = document.createElement('dialog');
    d.className = 'pop lebar';
    d.innerHTML = `<h2>${jenis === 'total' ? 'Gaji total' : 'Gaji didapat'}</h2>${isi}<div class="pop-aksi"><button class="btn btn-primary">Tutup</button></div>`;
    d.addEventListener('click', e => { if (e.target.closest('button') || e.target === d) d.close(); });
    d.addEventListener('close', () => d.remove());
    document.body.append(d); d.showModal();
  };

  const barisBonus = (b = { ket: '', nominal: '' }) => `<div class="bonus-baris"><input class="kKet" list="jenisBonus" placeholder="Jenis bonus" value="${esc(b.ket)}"><input class="kBonus rp-input" inputmode="numeric" placeholder="Rp 0" value="${window.pokiRpTeks(b.nominal)}"><button type="button" class="btn btn-danger btn-small" data-aksi="hapusBonus" aria-label="Hapus bonus">✕</button></div>`;

  function bukaHari(tgl, ulang) {
    const d = document.createElement('dialog');
    d.className = 'pop lebar';
    d.innerHTML = `<h2>${new Date(tgl + 'T00:00').toLocaleDateString('id-ID', { dateStyle: 'full' })}</h2>${data.map((k, i) => { const h = k.hari[tgl]; return `<div class="kary" data-i="${i}"><b>${esc(k.nama)}</b><small>Kerja ${jm(h.lama)} / seharusnya ${k.pr.tipe === 'freelance' ? 'bebas' : jm(h.per)}</small>
      <div class="pilihan"><label class="cb"><input type="checkbox" class="hLembur" ${h.lembur ? 'checked' : ''}>Lembur</label>
      <select class="hStatus">${['', 'Cuti', 'Sakit', 'Izin', 'Alpa'].map(s => `<option value="${s}" ${s === h.status ? 'selected' : ''}>${s || 'Tanpa keterangan'}</option>`).join('')}</select></div></div>`; }).join('') || '<p>Belum ada karyawan.</p>'}
      <div class="pop-aksi"><button class="btn btn-ghost">Tutup</button><button class="btn btn-primary" data-ok>Simpan</button></div>`;
    d.addEventListener('click', async e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-ok')) {
        const batch = db().batch();
        d.querySelectorAll('.kary').forEach(el => batch.set(db().doc(`harian/${data[el.dataset.i].id}/hari/${tgl}`), { tgl, lembur: el.querySelector('.hLembur').checked, status: el.querySelector('.hStatus').value }));
        try { await batch.commit(); } catch (err) { return window.poki.toast('Gagal menyimpan. Cek Rules.'); }
        ulang();
      }
      d.close();
    });
    d.addEventListener('close', () => d.remove());
    document.body.append(d); d.showModal();
  }

  /* Absen fingerprint (Fingerspot): log masuk dari Cloud Function, dibaca Owner secara langsung */
  const STATUS = { 0: 'Masuk', 1: 'Pulang', 2: 'Istirahat masuk', 3: 'Istirahat keluar' };
  function fgTampil() {
    const el = $('fgDaftar');
    if (!el) { stopFg?.(); stopFg = null; return; }
    const tgl = $('fgTgl').value, uidDari = p => pinData.find(x => x.pin === p)?.uid;
    const grup = new Map();
    for (const l of fgLog) (grup.get(l.pin) || grup.set(l.pin, []).get(l.pin)).push(l);
    const baris = [...grup].map(([pin, ls]) => {
      ls.sort((a, b) => a.scan.localeCompare(b.scan));
      const uid = uidDari(pin) || ls[0].uid, orang = data.find(x => x.id === uid);
      return { pin, uid, nama: orang?.nama || ls[0].nama || '', ls };
    }).sort((a, b) => a.ls[0].scan.localeCompare(b.ls[0].scan));
    const hadir = new Set([...baris.map(r => r.uid), ...data.filter(x => x.hari[tgl]?.hadir).map(x => x.id)]);
    const belum = data.filter(x => x.aktif !== false && !hadir.has(x.id)).map(x => x.nama);
    $('fgRingkas').textContent = `Sudah absen ${data.length - belum.length} dari ${data.length} karyawan.${belum.length ? ' Belum: ' + belum.join(', ') + '.' : ''}`;
    el.innerHTML = baris.length ? `<table><tr><th>Nama</th><th>Jam scan</th></tr>${baris.map(r => `<tr><td>${r.nama ? esc(r.nama) : `PIN ${esc(r.pin)} <span class="tag">belum dipetakan</span>`}</td>
      <td>${r.ls.map(l => `${esc(l.scan.slice(11, 16))}${STATUS[l.status_scan] ? ` <small>${STATUS[l.status_scan]}</small>` : ''}`).join('<br>')}</td></tr>`).join('')}</table>` : '<p class="notice">Belum ada scan fingerprint pada tanggal ini.</p>';
  }
  function fgMulai() {
    stopFg?.(); stopFg = null; fgLog = [];
    const tgl = $('fgTgl')?.value;
    if (!tgl) return;
    stopFg = db().collection('fingerlog').where('tgl', '==', tgl).onSnapshot(
      s => { fgLog = s.docs.map(d => d.data()); fgTampil(); },
      () => { if ($('fgDaftar')) $('fgDaftar').innerHTML = '<p class="status gagal">Log fingerprint gagal dimuat. Publish Rules terbaru.</p>'; });
  }

  /* "Ikut jadwal toko": hari & jam terkunci mengikuti card Jam kerja. Jadwal sendiri tetap tersimpan terpisah. */
  const infoToko = () => {
    const sama = jadwal.hari.filter(d => !jadwal.khusus?.[d]), beda = jadwal.hari.filter(d => jadwal.khusus?.[d]);
    return `Mengikuti jam kerja toko: ${jadwal.hari.length ? sama.map(d => HARI[d]).join(', ') + ` ${jadwal.masuk}–${jadwal.pulang}` : 'belum ada hari kerja'}`
      + (beda.length ? '; ' + beda.map(d => `${HARI[d]} ${jadwal.khusus[d].masuk}–${jadwal.khusus[d].pulang}`).join('; ') : '') + '. Ubah lewat card "Jam kerja" di atas.';
  };
  function terapkanJadwal(el) {
    const tipe = el.querySelector('.kTipe').value, ikut = tipe === 'ikut', hariEl = [...el.querySelectorAll('.kHari')];
    const masuk = el.querySelector('.kMasuk'), pulang = el.querySelector('.kPulang');
    const baca = () => ({ hari: hariEl.filter(x => x.checked).map(x => +x.value), masuk: masuk.value, pulang: pulang.value });
    if (el._tampil !== 'ikut') el._sendiri = baca(); // yang tampil adalah jadwal sendiri: simpan dulu sebelum ditimpa
    const isi = j => { hariEl.forEach(x => { x.checked = j.hari.includes(+x.value); }); masuk.value = j.masuk; pulang.value = j.pulang; };
    isi(ikut ? jadwal : el._sendiri);
    el._tampil = ikut ? 'ikut' : 'sendiri';
    [...hariEl, masuk, pulang].forEach(x => { x.disabled = ikut; });
    el.querySelector('.kInfo').textContent = ikut ? infoToko() : tipe === 'sendiri' ? 'Atur hari dan jam kerja khusus karyawan ini.' : 'Freelance tidak memakai jadwal tetap; jam dihitung dari absensi.';
  }

  /* Aktivitas web karyawan: status online, terakhir dibuka, grafik menit aktif per jam (langsung, via onSnapshot) */
  const dua = n => String(n).padStart(2, '0');
  function aktMulai(box) {
    stopAkt?.(); clearInterval(stopTik);
    const tgl = $('aktTgl').value || hariIni(), pres = {}, pakai = {}, subs = [];
    const dot = () => {
      let on = 0;
      for (const k of data) {
        const last = pres[k.id]?.last?.toDate?.(), aktif = !!last && Date.now() - last < 150000, d = box.querySelector(`[data-dot="${k.id}"]`);
        if (!d) continue;
        on += aktif;
        d.className = 'dot ' + (aktif ? 'on' : 'off');
        d.title = aktif ? 'Sedang membuka web' : 'Tidak sedang membuka web';
        box.querySelector(`[data-status="${k.id}"]`).textContent = aktif ? 'Sedang aktif di web' : last ? `Terakhir dibuka ${last.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}` : 'Belum pernah membuka web';
      }
      $('aktRingkas').textContent = `${on} dari ${data.length} karyawan sedang aktif.`;
    };
    const grafik = id => {
      const el = box.querySelector(`[data-grafik="${id}"]`);
      if (!el) return;
      const p = pakai[id] || {}, n = Array.from({ length: 24 }, (_, i) => Math.min(60, p['h' + dua(i)] || 0)), jamKini = new Date().getHours();
      el.innerHTML = `<div class="gf-bar">${n.map((v, i) => `<span class="${tgl === hariIni() && i === jamKini ? 'kini' : ''}" title="${dua(i)}.00 — ${v} menit aktif" style="height:${v ? Math.max(8, v / 60 * 100) : 2}%"></span>`).join('')}</div>
        <div class="gf-sumbu">${[0, 6, 12, 18, 23].map(h => `<span>${dua(h)}</span>`).join('')}</div><small>Total aktif ${jm(n.reduce((a, b) => a + b, 0))} pada ${tgl}</small>`;
    };
    subs.push(db().collection('presence').onSnapshot(s => { s.docs.forEach(d => { pres[d.id] = d.data({ serverTimestamps: 'estimate' }); }); dot(); },
      () => { $('aktRingkas').textContent = 'Aktivitas gagal dimuat. Publish Rules terbaru.'; }));
    for (const k of data) subs.push(db().doc(`pakai/${k.id}/hari/${tgl}`).onSnapshot(s => { pakai[k.id] = s.data() || {}; grafik(k.id); }, () => {}));
    data.forEach(k => grafik(k.id));
    stopTik = setInterval(() => { if (!document.body.contains(box)) { stopAkt?.(); clearInterval(stopTik); } else dot(); }, 15000);
    stopAkt = () => { subs.forEach(u => u()); stopAkt = null; };
  }

  const tabelAbsen = k => `<tr><th>Tanggal</th><th>Masuk</th><th>Pulang</th><th>Lama</th><th></th></tr>
    ${k.baris.map(r => `<tr><td>${esc(r.tgl)}</td><td>${jam(r.a)}</td><td>${jam(r.b)}</td><td>${jm(r.lama)}</td><td><button type="button" class="btn btn-ghost btn-small" data-aksi="absenEdit" data-absen="${esc(r.tgl)}">Edit</button><button type="button" class="btn btn-danger btn-small" data-aksi="absenHapus" data-absen="${esc(r.tgl)}">Hapus</button></td></tr>`).join('') || '<tr><td colspan="5">Belum ada absensi.</td></tr>'}`;
  const ringkasK = k => `${k.baris.length} hari, ${jm(k.total)}. Terima ${rp(k.terima)}`;
  const daftarCair = k => k.cair.length ? `<p class="hint">Sudah dicairkan periode ini</p>${k.cair.map(x => `<div class="cair-baris"><span>${esc(tglPendek(x.dari))} s.d. ${esc(tglPendek(x.sampai))}<small>${rp(x.nominal)}</small></span><button type="button" class="btn btn-danger btn-small" data-aksi="batalCair" data-cair="${esc(x.id)}">Batalkan</button></div>`).join('')}` : '';
  const infoKasbon = k => `Kasbon bulan ini ${rp(k.totalKasbon)}${k.maxKasbon ? `, sisa batas ${rp(Math.max(0, k.maxKasbon - k.totalKasbon))}` : ''}. Karyawan tidak bisa mengajukan kasbon di atas batas ini. Tekan Simpan untuk menyimpan.`;

  /* Kartu Karyawan diperbarui langsung (absensi, kasbon, cuti/sakit, pencairan) tanpa menghapus isian yang sedang diketik Owner */
  let stopLive = null, tundaLive = null;
  function liveMulai(box) {
    stopLive?.();
    const subs = [];
    const segar = () => {
      clearTimeout(tundaLive);
      tundaLive = setTimeout(async () => {
        if (!document.body.contains(box)) return stopLive?.();
        try {
          const baru = await Promise.all(data.map(k => ambil(k.id, k)));
          if (!document.body.contains(box)) return;
          data = baru;
          box.querySelectorAll('.kary[data-i]').forEach(el => {
            const k = data[el.dataset.i];
            if (!k) return;
            el.querySelector('.kary-atas small').textContent = ringkasK(k);
            const t = el.querySelector('.tabel-absen'); if (t) t.innerHTML = tabelAbsen(k);
            const c = el.querySelector('.cair-daftar'); if (c) c.innerHTML = daftarCair(k);
            const h = el.querySelector('.info-kasbon'); if (h) h.textContent = infoKasbon(k);
          });
        } catch (e) { /* percobaan berikutnya saat ada perubahan lagi */ }
      }, 700);
    };
    const pantau = ref => { let awal = true; subs.push(ref.onSnapshot(() => { if (awal) { awal = false; return; } segar(); }, () => {})); };
    pantau(db().collection('surat')); pantau(db().collection('pencairan'));
    for (const k of data) {
      pantau(db().collection(`absensi/${k.id}/hari`).where('tgl', '>=', `${bulan}-01`).where('tgl', '<=', `${bulan}-31`));
      pantau(db().collection(`harian/${k.id}/hari`).where('tgl', '>=', `${bulan}-01`).where('tgl', '<=', `${bulan}-31`));
    }
    stopLive = () => { subs.forEach(u => u()); clearTimeout(tundaLive); stopLive = null; };
  }

  // Developer melihat semua akun (Owner, karyawan, pelanggan); hanya tampilan, tidak ada tombol ubah
  let sayaRole = '', akunSemua = [];
  const URUT_AKUN = { Owner: 0, Admin: 1, Packing: 2, Gudang: 3, Customer: 4 };
  // Pendaftar karyawan yang menunggu ACC: tombol Setujui/Tolak hanya untuk Owner
  function kartuMenunggu(l) {
    const owner = sayaRole === 'Owner';
    if (!l.length && !owner) return '';
    return `<section class="card" id="kartuAcc"><h2>Menunggu ACC${l.length ? ` (${l.length})` : ''}</h2>
      ${l.length ? l.map(x => `<div class="kary akun-baris"><div class="kary-atas"><div><b>${esc(x.nama)}</b> <span class="tag">${esc(x.role)}</span><small>@${esc(x.username || '-')}</small></div></div>
        ${owner ? `<div class="actions"><button type="button" class="btn btn-primary btn-small" data-acc="${esc(x.id)}">Setujui</button><button type="button" class="btn btn-danger btn-small" data-tolak="${esc(x.id)}">Tolak</button></div>`
        : '<small>Hanya Owner yang bisa menyetujui.</small>'}</div>`).join('')
      : '<p class="notice">Tidak ada pendaftar karyawan yang menunggu.</p>'}
      <p class="hint">Karyawan yang baru mendaftar belum bisa masuk ke Poki sebelum Owner menyetujui. Tolak = akun dihapus.</p></section>`;
  }

  // Developer menghapus akun apa pun dari daftar Semua akun. Data terkait karyawan/Owner ikut dibersihkan.
  async function hapusAkun(x) {
    const ref = [], ambilSemua = async q => (await q.get()).forEach(d => ref.push(d.ref));
    if (STAF.includes(x.role)) {
      await Promise.all([ambilSemua(db().collection(`absensi/${x.id}/hari`)), ambilSemua(db().collection(`harian/${x.id}/hari`)), ambilSemua(db().collection(`pakai/${x.id}/hari`)),
        ambilSemua(db().collection('surat').where('uid', '==', x.id)), ambilSemua(db().collection('pencairan').where('uid', '==', x.id)), ambilSemua(db().collection('fingerPin').where('uid', '==', x.id))]);
      ref.push(...['gaji', 'bonus', 'jadwal', 'stats', 'presence'].map(c => db().doc(`${c}/${x.id}`)));
    } else if (x.role === 'Owner') ref.push(db().doc(`owners/${x.id}`));
    for (let i = 0; i < ref.length; i += 400) { const b = db().batch(); ref.slice(i, i + 400).forEach(r => b.delete(r)); await b.commit(); }
    await db().doc(`users/${x.id}`).delete(); // terakhir, supaya bila gagal di tengah jalan akun masih bisa dihapus ulang
  }

  function kartuSemuaAkun(snap) {
    if (!snap) return '<section class="card"><h2>Semua akun</h2><p class="notice">Daftar akun gagal dimuat. Cek internet dan Publish Rules terbaru.</p></section>';
    const l = akunSemua = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(x => x.role !== 'Developer')
      .sort((a, b) => (URUT_AKUN[a.role] ?? 9) - (URUT_AKUN[b.role] ?? 9) || String(a.nama).localeCompare(String(b.nama)));
    const grup = fn => l.filter(fn), owner = grup(x => x.role === 'Owner'), staf = grup(x => STAF.includes(x.role)), plg = grup(x => x.role === 'Customer');
    const baris = x => `<div class="kary akun-baris"><div class="kary-atas"><div><b>${esc(x.nama)}</b> <span class="tag">${esc(x.role)}</span>${x.aktif === false ? ' <span class="tag">Akses dicabut</span>' : ''}${x.disetujui === false ? ' <span class="tag">Menunggu ACC Owner</span>' : ''}
      <small>@${esc(x.username || '-')}${x.roleLain?.length ? ' · role tambahan: ' + esc(x.roleLain.join(', ')) : ''}</small></div>
      <button type="button" class="btn btn-danger btn-small akun-hapus" data-hapus-akun="${esc(x.id)}">Hapus</button></div></div>`;
    const bag = (judul, isi) => isi.length ? `<h3 class="rg-judul">${judul} (${isi.length})</h3>${isi.map(baris).join('')}` : '';
    return `<section class="card" id="semuaAkun"><h2>Semua akun (${l.length})</h2>
      <p class="hint">Tampilan Developer: ${owner.length} Owner, ${staf.length} karyawan, ${plg.length} pelanggan. Tombol Hapus menghapus akun beserta datanya dan tidak bisa dibatalkan. Gaji, absensi, dan akses karyawan ada di bagian bawah.</p>
      ${bag('Owner', owner)}${bag('Karyawan', staf)}
      ${plg.length ? `<details><summary>Pelanggan (${plg.length})</summary>${plg.map(baris).join('')}</details>` : ''}
      ${l.length ? '' : '<p class="notice">Belum ada akun.</p>'}</section>`;
  }

  window.pokiBos = async (wadah, bawaan, peran) => {
    if (peran) sayaRole = peran;
    stopLive?.();
    stopAkt?.(); clearInterval(stopTik);
    const dev = sayaRole === 'Developer';
    const [j, u, pn, semuaAkun] = await Promise.all([db().doc('config/jadwal').get(), db().collection('users').where('role', 'in', STAF).get(),
      db().collection('fingerPin').get().catch(() => ({ docs: [] })), dev ? db().collection('users').get().catch(() => null) : null]);
    pinData = pn.docs.map(d => ({ pin: d.id, uid: d.data().uid }));
    jadwal = { ...bawaan, ...j.data() };
    const menunggu = u.docs.filter(d => d.data().disetujui === false).map(d => ({ id: d.id, ...d.data() }));
    data = await Promise.all(u.docs.filter(d => d.data().disetujui !== false).map(d => ambil(d.id, d.data())));
    const cek = (kelas, nilai, label, on) => `<label class="cb"><input type="checkbox" class="${kelas}" value="${nilai}" ${on ? 'checked' : ''}>${label}</label>`;
    wadah.innerHTML = `<div id="bosBox">${kartuMenunggu(menunggu)}${dev ? kartuSemuaAkun(semuaAkun) : ''}<datalist id="jenisBonus"><option>Kerajinan</option><option>Penjualan</option><option>Lembur</option></datalist>
      <section class="card"><h2>Absen fingerprint</h2>
        <label>Tanggal <input type="date" id="fgTgl" value="${hariIni()}"></label>
        <p class="hint" id="fgRingkas"></p><div class="table-wrap" id="fgDaftar"><p class="notice">Memuat…</p></div>
        <p class="hint">Data masuk otomatis dari mesin Fingerspot. Isi PIN fingerprint tiap karyawan di menu Kelola.</p></section>
      <section class="card"><h2>Jam kerja</h2><div class="grid">
        <label>Jam masuk <input type="time" id="jdMasuk" value="${esc(jadwal.masuk)}"></label>
        <label>Jam pulang <input type="time" id="jdPulang" value="${esc(jadwal.pulang)}"></label></div>
        <p class="hint">Hari kerja. Isi jam di bawah hanya untuk hari yang jamnya berbeda.</p>
        ${HARI.map((h, i) => `<div class="jd-hari">${cek('jdHari', i, h, jadwal.hari.includes(i))}<input type="time" class="jdM" data-d="${i}" aria-label="Jam masuk ${h}" value="${jadwal.khusus?.[i]?.masuk || ''}"><input type="time" class="jdP" data-d="${i}" aria-label="Jam pulang ${h}" value="${jadwal.khusus?.[i]?.pulang || ''}"></div>`).join('')}
        <button class="btn btn-ghost" data-aksi="jadwal">Simpan jam kerja</button></section>
      <section class="card"><h2>Kalender</h2>${kalender((t, n) => `<button type="button" data-tgl="${t}" class="${t === hariIni() ? 'kini' : ''}">${n}<em>${data.filter(k => k.hari[t].hadir).length || ''}</em></button>`)}<p class="hint">Ketuk tanggal untuk mengatur lembur, cuti, atau sakit. Angka kecil = jumlah yang masuk.</p></section>
      <section class="card" id="aktBox"><h2>Aktivitas web karyawan</h2>
        <label>Tanggal grafik <input type="date" id="aktTgl" value="${hariIni()}"></label>
        <p class="hint" id="aktRingkas"></p>
        ${data.map(k => `<div class="kary akt" data-akt="${esc(k.id)}">
          <div class="kary-atas"><span class="dot" data-dot="${esc(k.id)}" role="img" aria-label="Status"></span>
            <div><b>${esc(k.nama)}</b> <span class="tag">${esc(k.role)}</span>${k.aktif === false ? ' <span class="tag">Akses dicabut</span>' : ''}
              <small data-status="${esc(k.id)}">Memuat…</small></div></div>
          <div class="grafik" data-grafik="${esc(k.id)}"></div></div>`).join('') || '<p class="notice">Belum ada karyawan terdaftar.</p>'}
        <p class="hint">Batang = menit aktif dalam satu jam (maksimal 60). Bulatan hijau = sedang membuka web, merah = tidak. Diperbarui langsung.</p></section>
      <section class="card"><h2>Karyawan (${data.length})</h2>
        <label>Periode <input type="month" id="bosBulan" value="${bulan}"></label>
        <div class="pilihan">${cek('semua', '', 'Pilih semua', false)}<button class="btn btn-primary btn-small" data-aksi="slipPilih">Unduh slip terpilih</button></div>
        ${data.map((k, i) => `<div class="kary" data-i="${i}">
          <div class="kary-atas">${cek('pilih', i, '', false)}<div><b>${esc(k.nama)}</b> <span class="tag">${esc(k.role)}</span>${k.aktif === false ? ' <span class="tag">Akses dicabut</span>' : ''}
            <small>${ringkasK(k)}</small></div></div>
          <details><summary>Kelola</summary>
            <div class="table-wrap"><table class="tabel-absen">${tabelAbsen(k)}</table></div>
            <button type="button" class="btn btn-ghost btn-small" data-aksi="absenTambah">+ Tambah absensi</button>
            <label>Nama <input class="kNama" value="${esc(k.nama)}" autocapitalize="characters"></label>
            <div class="grid"><label>Scan bulan ini <input class="kScanB" inputmode="numeric" value="${k.scan['b' + bulan] || 0}"></label><label>Scan keseluruhan <input class="kScanT" inputmode="numeric" value="${k.scan.total || 0}"></label></div>
            <label>Role utama <select class="kRole">${STAF.map(r => `<option ${r === k.role ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
            <p class="hint">Role tambahan</p><div class="pilihan">${STAF.map(r => cek('kLain', r, r, k.roleLain?.includes(r))).join('')}</div>
            <p class="hint">Jadwal kerja</p><select class="kTipe" aria-label="Jenis jadwal">${[['ikut', 'Ikut jadwal toko'], ['sendiri', 'Jadwal sendiri'], ['freelance', 'Freelance']].map(([v, l]) => `<option value="${v}" ${k.pr.tipe === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
            <div class="pilihan">${HARI.map((h, d) => cek('kHari', d, h, k.pr.hari.includes(d))).join('')}</div>
            <div class="grid"><label>Jam masuk <input type="time" class="kMasuk" value="${k.pr.masuk}"></label><label>Jam pulang <input type="time" class="kPulang" value="${k.pr.pulang}"></label></div>
            <p class="hint kInfo"></p>
            <p class="hint">Akses menu</p><div class="pilihan">${Object.entries(MENU).map(([v, l]) => cek('kMenu', v, l, !k.menu || k.menu.includes(v))).join('')}</div>
            <label>PIN fingerprint (nomor ID di mesin) <input class="kPin" inputmode="numeric" value="${esc(pinData.find(p => p.uid === k.id)?.pin || '')}"></label>
            <label>Gaji per bulan (Freelance: upah per jam) <input class="kGaji rp-input" inputmode="numeric" placeholder="Rp 0" value="${window.pokiRpTeks(k.gaji)}"></label>
            <label>Maksimal kasbon (total per bulan, kosongkan = tanpa batas) <input class="kMaxKasbon rp-input" inputmode="numeric" placeholder="Rp 0" value="${window.pokiRpTeks(k.maxKasbon)}"></label>
            <p class="hint info-kasbon">${infoKasbon(k)}</p>
            <p class="hint">Bonus periode ini</p><div class="bonus-daftar">${k.bonus.map(barisBonus).join('')}</div>
            <button type="button" class="btn btn-ghost btn-small" data-aksi="tambahBonus">+ Tambah bonus</button>
            <div class="cair-box"><p class="hint"><b>Cairkan gaji</b></p>
              <label>Nominal yang dicairkan <input class="cNominal rp-input" inputmode="numeric" placeholder="Rp 0"></label>
              <div class="grid"><label>Gaji dari tanggal <input type="date" class="cDari"></label><label>Sampai tanggal <input type="date" class="cSampai"></label></div>
              <button type="button" class="btn btn-primary btn-block" data-aksi="cairkan">Cairkan</button>
              <p class="hint">Langsung mengurangi Gaji total dan Gaji didapat karyawan, dan muncul notifikasi di akunnya.</p>
              <div class="cair-daftar">${daftarCair(k)}</div></div>
            <div class="actions"><button class="btn btn-primary" data-aksi="simpan">Simpan</button><button class="btn btn-ghost" data-aksi="slip">Unduh slip</button>
              <button class="btn btn-danger" data-aksi="akses">${k.aktif === false ? 'Pulihkan akses' : 'Cabut akses'}</button></div>
            <button type="button" class="btn btn-danger btn-block hapus-karyawan" data-aksi="hapusKaryawan">Hapus karyawan ini</button>
          </details></div>`).join('') || '<p class="notice">Belum ada karyawan terdaftar.</p>'}
      </section></div>`;
    const box = $('bosBox'), ulang = () => window.pokiBos(wadah, bawaan, sayaRole);
    box.querySelectorAll('.kary[data-i]').forEach(terapkanJadwal);
    $('fgTgl').addEventListener('change', fgMulai);
    fgMulai();
    aktMulai(box);
    liveMulai(box);
    $('aktTgl').addEventListener('change', () => aktMulai(box));
    box.addEventListener('change', e => {
      if (e.target.id === 'bosBulan' && e.target.value) { bulan = e.target.value; ulang(); }
      if (e.target.classList.contains('kTipe')) terapkanJadwal(e.target.closest('.kary'));
      if (e.target.classList.contains('semua')) box.querySelectorAll('.pilih').forEach(x => { x.checked = e.target.checked; });
    });
    box.addEventListener('click', async e => {
      const acc = e.target.closest('button[data-acc], button[data-tolak]');
      if (acc) {
        if (sayaRole !== 'Owner') return; // Developer tidak bisa ACC
        const id = acc.dataset.acc || acc.dataset.tolak, x = menunggu.find(m => m.id === id);
        if (!x) return;
        if (acc.dataset.tolak && !await window.poki.popTanya(`Tolak dan hapus pendaftaran ${x.nama} (${x.role})?`)) return;
        acc.disabled = true;
        try {
          if (acc.dataset.acc) await db().doc(`users/${id}`).update({ disetujui: true });
          else await db().doc(`users/${id}`).delete();
          window.pokiCatat?.(acc.dataset.acc ? 'edit' : 'hapus', 'Pendaftaran karyawan', `${x.nama} (${x.role}) ${acc.dataset.acc ? 'disetujui' : 'ditolak'}`);
          window.poki.toast(acc.dataset.acc ? `${x.nama} disetujui 🎉` : 'Pendaftaran ditolak.');
          return ulang();
        } catch (err) { window.poki.toast('Gagal. Cek internet dan publish Rules terbaru.'); acc.disabled = false; }
        return;
      }
      const hapus = e.target.closest('button[data-hapus-akun]');
      if (hapus) {
        if (sayaRole !== 'Developer') return;
        const x = akunSemua.find(a => a.id === hapus.dataset.hapusAkun);
        if (!x || !await window.poki.popTanya(`Hapus akun ${x.nama} (${x.role})? Data terkait ikut terhapus dan tidak bisa dibatalkan.`)) return;
        hapus.disabled = true;
        try { await hapusAkun(x); window.poki.toast('Akun dihapus.'); return ulang(); }
        catch (err) { window.poki.toast('Gagal menghapus. Publish Rules terbaru dulu.'); hapus.disabled = false; }
        return;
      }
      const hr = e.target.closest('button[data-tgl]');
      if (hr) return bukaHari(hr.dataset.tgl, ulang);
      const b = e.target.closest('button[data-aksi]');
      if (!b) return;
      const el = b.closest('.kary'), k = el && data[el.dataset.i], aksi = b.dataset.aksi;
      const nilai = s => [...el.querySelectorAll(s + ':checked')].map(x => x.value);
      if (aksi === 'tambahBonus') return el.querySelector('.bonus-daftar').insertAdjacentHTML('beforeend', barisBonus());
      if (aksi === 'hapusBonus') return b.parentElement.remove();
      if (['absenEdit', 'absenHapus', 'absenTambah', 'hapusKaryawan', 'cairkan', 'batalCair'].includes(aksi)) return aksiData(aksi, b, k, ulang);
      b.disabled = true;
      try {
        if (aksi === 'slip') await slip([k]);
        else if (aksi === 'slipPilih') {
          const pilih = [...box.querySelectorAll('.pilih:checked')].map(x => data[x.value]);
          if (pilih.length) await slip(pilih); else window.poki.toast('Centang karyawan dulu.');
        } else {
          if (aksi === 'jadwal') {
            window.pokiCatat?.('edit', 'Jam kerja toko', `Jam kerja diubah ${$('jdMasuk').value}–${$('jdPulang').value}`);
            await db().doc('config/jadwal').set({ masuk: $('jdMasuk').value, pulang: $('jdPulang').value, hari: [...box.querySelectorAll('.jdHari:checked')].map(x => +x.value),
              khusus: Object.fromEntries([...box.querySelectorAll('.jdM')].map(x => [x.dataset.d, { masuk: x.value, pulang: box.querySelector(`.jdP[data-d="${x.dataset.d}"]`).value }]).filter(([, v]) => v.masuk && v.pulang)) });
          } else if (aksi === 'akses') {
            if (!await window.poki.popTanya(`${k.aktif === false ? 'Pulihkan' : 'Cabut'} akses ${k.nama}?`)) { b.disabled = false; return; }
            await db().doc(`users/${k.id}`).update({ aktif: k.aktif === false });
            window.pokiCatat?.('edit', 'Karyawan', `${k.aktif === false ? 'Memulihkan' : 'Mencabut'} akses ${k.nama}`);
          } else {
            const batch = db().batch(), role = el.querySelector('.kRole').value;
            const nama = el.querySelector('.kNama').value.trim().toUpperCase() || k.nama;
            batch.update(db().doc(`users/${k.id}`), { nama, role, roleLain: nilai('.kLain').filter(r => r !== role), menu: nilai('.kMenu') });
            batch.set(db().doc(`stats/${k.id}`), { total: angka(el.querySelector('.kScanT').value), ['b' + bulan]: angka(el.querySelector('.kScanB').value) }, { merge: true });
            window.pokiCatat?.('edit', 'Karyawan', `Data ${k.nama}${nama !== k.nama ? ` (nama → ${nama})` : ''} diubah: role, akses menu, gaji, bonus, jadwal, jumlah scan`);
            const pin = el.querySelector('.kPin').value.replace(/\D/g, ''), lama = pinData.find(p => p.uid === k.id)?.pin || '';
            if (pin !== lama) {
              if (pin && pinData.some(p => p.pin === pin && p.uid !== k.id)) { b.disabled = false; return window.poki.toast('PIN itu sudah dipakai karyawan lain.'); }
              if (lama) batch.delete(db().doc(`fingerPin/${lama}`));
              if (pin) batch.set(db().doc(`fingerPin/${pin}`), { uid: k.id, nama });
            }
            batch.set(db().doc(`gaji/${k.id}`), { nominal: angka(el.querySelector('.kGaji').value), maxKasbon: angka(el.querySelector('.kMaxKasbon').value) });
            const item = [...el.querySelectorAll('.bonus-baris')].map(x => ({ ket: x.querySelector('.kKet').value.trim() || 'Bonus', nominal: angka(x.querySelector('.kBonus').value) })).filter(x => x.nominal);
            batch.set(db().doc(`bonus/${k.id}`), { ['b' + bulan]: { item } }, { merge: true });
            const tipe = el.querySelector('.kTipe').value, own = el._sendiri; // saat Ikut jadwal toko, simpan jadwal sendiri yang lama (bukan nilai terkunci)
            batch.set(db().doc(`jadwal/${k.id}`), tipe === 'ikut' && own ? { tipe, hari: own.hari, masuk: own.masuk, pulang: own.pulang } : { tipe, hari: nilai('.kHari').map(Number), masuk: el.querySelector('.kMasuk').value, pulang: el.querySelector('.kPulang').value });
            await batch.commit();
          }
          window.poki.toast('Tersimpan 🎉');
          return ulang();
        }
      } catch (err) { window.poki.toast('Gagal. Cek internet dan Rules.'); }
      b.disabled = false;
    });
  };

  /* Edit / hapus absensi dan hapus karyawan (Owner & Developer) */
  const jamInput = d => d ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '';
  function dialogAbsen(k, r) {
    return new Promise(selesai => {
      const d = document.createElement('dialog');
      d.className = 'pop lebar';
      d.innerHTML = `<form method="dialog"><div class="pop-ikon" aria-hidden="true">🕘</div><p></p>
        <label>Tanggal <input type="date" name="tgl" value="${esc(r?.tgl || hariIni())}" ${r ? 'readonly' : ''} required></label>
        <label>Jam masuk <input type="time" name="masuk" value="${jamInput(r?.a)}" required></label>
        <label>Jam pulang (boleh kosong) <input type="time" name="pulang" value="${jamInput(r?.b)}"></label>
        <div class="pop-aksi"><button value="" class="btn btn-ghost" formnovalidate>Batal</button><button value="ya" class="btn btn-primary">Simpan</button></div></form>`;
      d.querySelector('p').textContent = `${r ? 'Edit' : 'Tambah'} absensi ${k.nama}`;
      d.addEventListener('close', () => {
        const f = d.querySelector('form').elements;
        selesai(d.returnValue === 'ya' ? { tgl: f.tgl.value, masuk: f.masuk.value, pulang: f.pulang.value } : null);
        d.remove();
      });
      document.body.append(d); d.showModal();
    });
  }
  async function aksiData(aksi, b, k, ulang) {
    b.disabled = true;
    const ts = (tgl, j) => firebase.firestore.Timestamp.fromDate(new Date(`${tgl}T${j}`));
    try {
      if (aksi === 'absenEdit' || aksi === 'absenTambah') {
        const r = aksi === 'absenEdit' ? k.baris.find(x => x.tgl === b.dataset.absen) : null;
        const v = await dialogAbsen(k, r);
        if (!v) { b.disabled = false; return; }
        if (!v.tgl || !v.masuk) { b.disabled = false; return window.poki.toast('Isi tanggal dan jam masuk.'); }
        if (v.pulang && v.pulang <= v.masuk) { b.disabled = false; return window.poki.toast('Jam pulang harus setelah jam masuk.'); }
        await db().doc(`absensi/${k.id}/hari/${v.tgl}`).set({ tgl: v.tgl, masuk: ts(v.tgl, v.masuk), ...(v.pulang ? { pulang: ts(v.tgl, v.pulang) } : {}) });
        window.pokiCatat?.(r ? 'edit' : 'tambah', 'Absensi', `${k.nama} ${v.tgl}: ${v.masuk}–${v.pulang || '…'}${r ? ` (sebelumnya ${jamInput(r.a)}–${jamInput(r.b) || "…"})` : ''}`);
      } else if (aksi === 'absenHapus') {
        if (!await window.poki.popTanya(`Hapus absensi ${k.nama} tanggal ${b.dataset.absen}?`)) { b.disabled = false; return; }
        await db().doc(`absensi/${k.id}/hari/${b.dataset.absen}`).delete();
        window.pokiCatat?.('hapus', 'Absensi', `${k.nama} ${b.dataset.absen}`);
      } else if (aksi === 'cairkan') {
        const el = b.closest('.kary'), nominal = angka(el.querySelector('.cNominal').value), dari = el.querySelector('.cDari').value, sampai = el.querySelector('.cSampai').value;
        if (!(nominal > 0)) { b.disabled = false; return window.poki.toast('Isi nominal gaji yang dicairkan.'); }
        if (!dari || !sampai || sampai < dari) { b.disabled = false; return window.poki.toast('Periksa tanggal gaji (dari sampai tanggal).'); }
        if (!await window.poki.popTanya(`Cairkan gaji ${k.nama} sebesar ${rp(nominal)} (${tglPendek(dari)} s.d. ${tglPendek(sampai)})?`)) { b.disabled = false; return; }
        await db().collection('pencairan').add({ uid: k.id, nama: k.nama, nominal, dari, sampai, dibuat: new Date().toISOString(), bulan: hariIni().slice(0, 7) });
        window.pokiCatat?.('tambah', 'Pencairan gaji', `${k.nama} ${rp(nominal)} (gaji ${dari} s.d. ${sampai})`);
      } else if (aksi === 'batalCair') {
        const c = k.cair.find(x => x.id === b.dataset.cair);
        if (!c || !await window.poki.popTanya(`Batalkan pencairan gaji ${k.nama} sebesar ${rp(c.nominal)}? Gaji karyawan kembali bertambah.`)) { b.disabled = false; return; }
        await db().doc(`pencairan/${c.id}`).delete();
        window.pokiCatat?.('hapus', 'Pencairan gaji', `${k.nama} ${rp(c.nominal)} (gaji ${c.dari} s.d. ${c.sampai})`);
      } else {
        if (!await window.poki.popTanya(`Hapus karyawan ${k.nama} beserta absensi, gaji, bonus, dan suratnya? Tidak bisa dibatalkan.`)) { b.disabled = false; return; }
        const ref = [], ambilSemua = async q => (await q.get()).forEach(d => ref.push(d.ref));
        await Promise.all([ambilSemua(db().collection(`absensi/${k.id}/hari`)), ambilSemua(db().collection(`harian/${k.id}/hari`)), ambilSemua(db().collection(`pakai/${k.id}/hari`)), ambilSemua(db().collection('surat').where('uid', '==', k.id)), ambilSemua(db().collection('pencairan').where('uid', '==', k.id))]);
        const pin = pinData.find(p => p.uid === k.id)?.pin;
        ref.push(...['gaji', 'bonus', 'jadwal', 'stats', 'presence'].map(c => db().doc(`${c}/${k.id}`)), ...(pin ? [db().doc(`fingerPin/${pin}`)] : []));
        for (let i = 0; i < ref.length; i += 400) { const x = db().batch(); ref.slice(i, i + 400).forEach(r => x.delete(r)); await x.commit(); }
        await db().doc(`users/${k.id}`).delete(); // terakhir, supaya bila gagal di tengah jalan akun masih bisa dihapus ulang
        window.pokiCatat?.('hapus', 'Karyawan', `${k.nama} (${k.role}) dihapus`);
      }
      window.poki.toast('Tersimpan 🎉');
      return ulang();
    } catch (err) { window.poki.toast('Gagal. Cek internet dan publish Rules terbaru.'); }
    b.disabled = false;
  }

  const pustaka = () => window.jspdf ? Promise.resolve() : new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'),
    { src: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', onload: ok, onerror: no })));

  async function slip(daftar) {
    await pustaka();
    const [y, m] = bulan.split('-');
    const periode = new Date(y, m - 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    for (const k of daftar) {
      const p = new window.jspdf.jsPDF({ format: 'a5' });
      p.setFillColor(249, 115, 22); p.rect(0, 0, 148, 28, 'F');
      p.setTextColor(255); p.setFontSize(17); p.text('Poki Collections', 12, 13); p.setFontSize(11); p.text(`Slip Gaji ${periode}`, 12, 21);
      p.setTextColor(40); let t = 40;
      const baris = (a, b) => { p.text(a, 12, t); p.text(String(b), 136, t, { align: 'right' }); t += 8; };
      baris('Nama', k.nama); baris('Role', [k.role, ...(k.roleLain || [])].join(', '));
      baris('Hari masuk', k.baris.length); baris('Jam kerja / target', `${jm(k.kerja)} / ${jm(k.target)}`);
      p.line(12, t - 4, 136, t - 4); t += 3;
      baris(k.pr.tipe === 'freelance' ? 'Upah per jam' : 'Gaji pokok', rp(k.gaji)); baris('Gaji pokok didapat', rp(gajiDidapat(k))); k.bonus.forEach(x => baris(`Bonus ${x.ket}`.slice(0, 40), rp(x.nominal)));
      k.kasbon.forEach(x => baris(`Kasbon ${new Date(x.dibuat).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}`, '-' + rp(x.nominal)));
      k.cair.forEach(x => baris(`Gaji dicairkan ${new Date(x.dibuat).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}`, '-' + rp(x.nominal)));
      p.setFontSize(13); p.setFont(undefined, 'bold'); t += 3; baris('Diterima', rp(k.terima));
      window.pokiCatat?.('unduh', 'Slip gaji', `${k.nama} ${periode}`);
      p.save(`Slip Gaji-${k.nama}-${k.role}-${m}-${y}.pdf`.replace(/[\\/:*?"<>|]/g, ''));
      await new Promise(ok => setTimeout(ok, 500));
    }
  }

  /* Batasi menu sesuai izin Owner */
  let izin = null;
  function jaga() {
    const v = location.hash.slice(1) || 'hitung';
    if (izin && v !== 'profil' && !izin.includes(v)) location.hash = izin[0] || 'profil';
  }
  document.addEventListener('poki-masuk', e => {
    stopFg?.(); stopFg = null; stopAkt?.(); clearInterval(stopTik); stopLive?.();
    const p = e.detail;
    sayaRole = p?.role || '';
    if (p?.role === 'Owner') db().collection('users').where('disetujui', '==', false).get().then(q => { if (q.size) window.poki.toast(`${q.size} pendaftar karyawan menunggu ACC kamu (menu Profil)`); }).catch(() => {});
    izin = p && STAF.includes(p.role) && Array.isArray(p.menu) ? p.menu : null;
    document.querySelectorAll('.sidebar a[data-view]').forEach(a => { a.style.display = !izin || izin.includes(a.dataset.view) ? '' : 'none'; });
    document.querySelectorAll('.sidebar .sb-sub').forEach(s => {
      const induk = document.querySelector(`[aria-controls="${s.id}"]`);
      induk.style.display = [...s.querySelectorAll('a')].some(a => a.style.display !== 'none') ? '' : 'none';
    });
    jaga();
  });
  window.addEventListener('hashchange', jaga);
})();