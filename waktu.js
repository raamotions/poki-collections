// Fungsi murni (mudah diuji) untuk membaca waktu scan Fingerspot
const POLA = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/;

// "2026-12-13 08:01" (jam lokal mesin, dianggap WIB) -> { tgl, ms }
function bacaScan(teks) {
  const m = POLA.exec(String(teks || '').trim());
  if (!m) return null;
  const ms = Date.parse(`${m[1]}T${m[2]}:00+07:00`);
  return Number.isFinite(ms) ? { tgl: m[1], ms } : null;
}

// Gabungkan scan baru dengan absensi yang sudah ada.
// masuk = waktu paling awal, pulang = waktu paling akhir (jika selisih minimal 2 menit,
// supaya scan ganda beruntun tidak dianggap pulang).
function gabung(masukMs, pulangMs, ms) {
  const semua = [masukMs, pulangMs, ms].filter(Number.isFinite);
  const awal = Math.min(...semua), akhir = Math.max(...semua);
  return { masuk: awal, pulang: akhir - awal >= 120000 ? akhir : null };
}

module.exports = { bacaScan, gabung };
