/**
 * ============================================================================
 * FRONTEND APP - SIM-KINERJA PPTQ AL HUDA (Responsif Mobile, Tablet & Desktop)
 * ============================================================================
 */

// 1. URL WEB APP APPS SCRIPT (TERHUBUNG):
const API_URL = 'https://script.google.com/macros/s/AKfycbzAY5lFhpNn9c2LIfPKsZZHZPJ8HWHOygbLi8g3ap105mBAwcWOS436DPOw2u33xRLbTg/exec';

// Daftar 6 modul izin dinamis yang bisa dicentang/dicabut oleh Admin (Level 1) untuk akun Level 2
const LEVEL2_PERMISSIONS = [
  { key: 'log_harian',      label: 'Isi Log Harian Blok Waktu', desc: 'Mengisi tugas harian & angka output miliknya' },
  { key: 'tugas_berkala',   label: 'Isi Tugas Berkala',         desc: 'Lapor ceklis pekanan, bulanan, semesteran' },
  { key: 'spot_check',      label: 'Catat Spot Check Lapangan', desc: 'Inspeksi disiplin SOP #1–4 terhadap SDM' },
  { key: 'verifikasi_tim',  label: 'Verifikasi Pekanan Bidang', desc: 'Memberi skor kualitas mingguan SDM' },
  { key: 'lihat_rapor_tim', label: 'Lihat Rapor Tim Bidang',    desc: 'Melihat skor KPI SDM di bidang yang sama' },
  { key: 'kelola_master',   label: 'Bantu Kelola Data',         desc: 'Penanda asisten operasional bidang' }
];

// State aplikasi global
const state = {
  token: localStorage.getItem('sim_alhuda_token') || '',
  user: null,
  server: { date: '', time: '', month: '' },
  settings: {},
  tasks: [],
  todayLogs: [],
  myBerkala: [],
  sdmList: [],
  recentSpotChecks: [],
  kpiReport: null,
  auditLogs: [],
  activeTab: 'dashboard',
  activeBlok: 'PAGI',
  selectedMonth: ''
};

/* ============================================================================
 * KOMUNIKASI API (ANTI-CORS TEXT/PLAIN)
 * ============================================================================ */

async function apiCall(action, extraBody = {}, silent = false) {
  if (!API_URL) {
    showToast('URL API Apps Script belum diisi!', 'error');
    return null;
  }

  if (!silent) toggleLoader(true);
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token: state.token, ...extraBody })
    });
    const data = await res.json();
    if (data.code === 'UNAUTHORIZED') {
      logout(false);
      showToast(data.message, 'error');
      return null;
    }
    return data;
  } catch (err) {
    showToast('Gagal terhubung ke server. Periksa koneksi internet Anda.', 'error');
    return null;
  } finally {
    if (!silent) toggleLoader(false);
  }
}

/* ============================================================================
 * INISIALISASI & AUTENTIKASI
 * ============================================================================ */

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('loginForm').addEventListener('submit', handleLoginSubmit);
  if (state.token) {
    bootstrapApp();
  } else {
    showLoginView();
  }
});

async function handleLoginSubmit(e) {
  e.preventDefault();
  const username = document.getElementById('loginUsername').value.trim();
  const password = document.getElementById('loginPassword').value;
  const res = await apiCall('login', { username, password });
  if (!res) return;
  if (!res.ok) return showToast(res.message, 'error');

  state.token = res.token;
  localStorage.setItem('sim_alhuda_token', res.token);
  showToast('Selamat datang, ' + res.user.nama, 'success');
  await bootstrapApp();
}

async function bootstrapApp() {
  const init = await apiCall('getInitData');
  if (!init || !init.ok) {
    showLoginView();
    return;
  }
  state.user = init.user;
  state.server = init.server;
  state.settings = init.settings;
  state.tasks = init.tasks || [];
  state.todayLogs = init.todayLogs || [];
  state.myBerkala = init.myBerkala || [];
  state.sdmList = init.sdmList || [];
  state.recentSpotChecks = init.recentSpotChecks || [];
  state.selectedMonth = state.selectedMonth || init.server.month;
  state.activeBlok = detectCurrentBlok(init.server.time);

  const kpi = await apiCall('getKpiReport', { bulanTahun: state.selectedMonth }, true);
  if (kpi && kpi.ok) state.kpiReport = kpi;

  document.getElementById('loginView').classList.add('hidden');
  document.getElementById('appShell').classList.remove('hidden');

  renderChrome();
  switchTab(state.user.level_akses === '3' ? 'rapor' : 'dashboard');
}

function showLoginView() {
  document.getElementById('loginView').classList.remove('hidden');
  document.getElementById('appShell').classList.add('hidden');
}

function logout(notify = true) {
  state.token = '';
  state.user = null;
  localStorage.removeItem('sim_alhuda_token');
  showLoginView();
  if (notify) showToast('Anda telah keluar dari sistem.', 'info');
}

function togglePass() {
  const inp = document.getElementById('loginPassword');
  inp.type = inp.type === 'password' ? 'text' : 'password';
}

/* ============================================================================
 * PENGECEKAN HAK AKSES UI & NAVIGASI ADAPTIF (HP, TABLET, DESKTOP)
 * ============================================================================ */

function can(perm) {
  if (!state.user) return false;
  const lvl = String(state.user.level_akses);
  if (lvl === '1') return true;
  if (lvl === '3') return false;
  return String(state.user.izin_level2 || '').split(',').map(s => s.trim()).includes(perm);
}

function levelLabel(lvl) {
  if (String(lvl) === '1') return 'Level 1 · Full Akses';
  if (String(lvl) === '2') return 'Level 2 · Akses Terbatas';
  return 'Level 3 · Lihat Laporan';
}

function getAllowedNav() {
  const items = [];
  items.push({ id: 'dashboard', label: 'Beranda', shortLabel: 'Beranda', icon: '🏠' });
  if (can('log_harian')) items.push({ id: 'log_harian', label: 'Log Harian', shortLabel: 'Harian', icon: '✅' });
  if (can('tugas_berkala')) items.push({ id: 'berkala', label: 'Berkala', shortLabel: 'Berkala', icon: '🗓️' });
  if (can('spot_check') || can('verifikasi_tim')) items.push({ id: 'kontrol', label: 'Kontrol', shortLabel: 'Kontrol', icon: '🛡️' });
  items.push({ id: 'rapor', label: 'Rapor KPI', shortLabel: 'Rapor', icon: '📊' });
  if (state.user.level_akses === '1') items.push({ id: 'admin', label: 'Akses & KPI', shortLabel: 'Admin', icon: '⚙️' });
  return items;
}

function renderChrome() {
  const u = state.user;
  document.getElementById('mobileUserName').textContent = u.nama;
  document.getElementById('mobileLevelPill').textContent = 'Lvl ' + u.level_akses;
  document.getElementById('sideUserBadge').innerHTML = `
    <div class="font-bold text-white truncate">${esc(u.nama)}</div>
    <div class="text-emerald-200 mt-0.5">${esc(levelLabel(u.level_akses))}</div>
    <div class="text-[11px] text-amber-300 mt-1 truncate">${esc(u.bidang_utama || '-')}</div>
  `;
  renderNav();
}

function renderNav() {
  const items = getAllowedNav();

  // Navigasi Sidebar Desktop
  document.getElementById('desktopNav').innerHTML = items.map(it => `
    <button onclick="switchTab('${it.id}')" class="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition ${
      state.activeTab === it.id ? 'bg-white text-emeraldDeep shadow-sm' : 'text-emerald-100 hover:bg-white/10'
    }">
      <span>${it.icon}</span><span>${it.label}</span>
    </button>
  `).join('');

  // Navigasi Bawah Mobile & Tablet: menampilkan seluruh item (2–6 menu) secara proporsional tanpa terpotong
  const gridColsMap = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4', 5: 'grid-cols-5', 6: 'grid-cols-6' };
  const gridClass = gridColsMap[items.length] || 'grid-cols-5';
  const mobileNavEl = document.getElementById('mobileNav');
  mobileNavEl.className = `no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-1.5 pt-1.5 safe-bottom shadow-[0_-4px_16px_rgba(15,23,42,0.06)] grid ${gridClass} gap-1`;

  mobileNavEl.innerHTML = items.map(it => {
    const active = state.activeTab === it.id;
    return `
      <button onclick="switchTab('${it.id}')" class="relative flex flex-col items-center justify-center min-h-[52px] py-1 px-0.5 rounded-xl transition ${
        active ? 'text-emeraldDeep bg-emerald-50 font-bold' : 'text-slate-500 hover:text-slate-700 font-medium'
      }">
        ${active ? '<span class="absolute top-0 w-6 h-0.5 rounded-full bg-emeraldDeep"></span>' : ''}
        <span class="text-base sm:text-lg leading-none">${it.icon}</span>
        <span class="text-[10px] sm:text-xs mt-1 leading-tight truncate max-w-full">
          <span class="sm:hidden">${it.shortLabel}</span>
          <span class="hidden sm:inline">${it.label}</span>
        </span>
      </button>
    `;
  }).join('');
}

async function switchTab(tabId) {
  state.activeTab = tabId;
  renderNav();
  if (tabId === 'admin' && state.user.level_akses === '1') {
    const aud = await apiCall('getAuditLog', {}, true);
    if (aud && aud.ok) state.auditLogs = aud.rows || [];
  }
  renderView();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderView() {
  const el = document.getElementById('viewContainer');
  switch (state.activeTab) {
    case 'dashboard':  el.innerHTML = viewDashboard(); break;
    case 'log_harian': el.innerHTML = viewLogHarian(); break;
    case 'berkala':    el.innerHTML = viewBerkala(); break;
    case 'kontrol':    el.innerHTML = viewKontrol(); break;
    case 'rapor':      el.innerHTML = viewRapor(); break;
    case 'admin':      el.innerHTML = viewAdmin(); break;
  }
}

/* ============================================================================
 * VIEW 1: BERANDA (DASHBOARD)
 * ============================================================================ */

function viewDashboard() {
  const u = state.user;
  const kpi = state.kpiReport || { ringkasan: {}, redFlags: [], rows: [] };
  const r = kpi.ringkasan || {};
  const doneCount = state.todayLogs.length;
  const totalTasks = state.tasks.length;
  const pctToday = totalTasks ? Math.round((doneCount / totalTasks) * 100) : 100;
  const statusHari = state.settings.status_hari_ini || 'NORMAL';

  return `
    <div class="space-y-6">
      <!-- Banner Selamat Datang -->
      <div class="bg-gradient-to-r from-emeraldDeep to-emeraldMid text-white rounded-3xl p-5 sm:p-6 shadow-md relative overflow-hidden">
        <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div class="inline-flex flex-wrap items-center gap-1.5 text-[11px] sm:text-xs font-bold px-3 py-1 rounded-full bg-white/15 text-amber-300 mb-2">
              <span>Status: ${esc(statusHari)}</span>
              <span>•</span>
              <span>${esc(state.server.date)} (${esc(state.server.time)} WIB)</span>
            </div>
            <h2 class="text-xl sm:text-2xl font-extrabold leading-snug">Assalamu'alaikum, ${esc(u.nama)}</h2>
            <p class="text-emerald-100/85 text-xs sm:text-sm mt-1">
              ${u.level_akses === '3'
                ? 'Anda masuk dalam Mode Lihat Laporan (Read-Only). Seluruh data KPI ditampilkan secara real-time.'
                : 'Peran aktif: ' + esc(u.peran_ganda || 'Manajemen')}
            </p>
          </div>
          ${can('log_harian') && totalTasks > 0 ? `
            <button onclick="switchTab('log_harian')" class="w-full md:w-auto shrink-0 bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-slate-950 font-bold text-sm px-5 py-3.5 rounded-xl shadow transition text-center">
              Isi Log Blok ${esc(state.activeBlok)} →
            </button>` : ''}
        </div>
      </div>

      <!-- Kartu Ringkasan KPI (2 Kolom di HP, 4 Kolom di Tablet & Desktop) -->
      <div class="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        ${statCard('Rata-rata KPI Bulan Ini', (r.rata_rata ?? 0) + ' / 100', 'Bulan ' + esc(state.selectedMonth), 'text-emeraldDeep')}
        ${statCard('Progres Tugas Hari Ini', totalTasks ? `${doneCount} / ${totalTasks}` : 'Struktural', totalTasks ? pctToday + '% terlapor hari ini' : 'Mode pimpinan/viewer', 'text-amber-600')}
        ${statCard('Predikat Mumtaz', (r.mumtaz ?? 0) + ' SDM', 'Skor 90–100', 'text-emerald-600')}
        ${statCard('Tanda Bahaya (Red Flags)', (kpi.redFlags || []).length + ' Temuan', 'Butuh perhatian segera', (kpi.redFlags || []).length > 0 ? 'text-rose-600' : 'text-slate-600')}
      </div>

      <!-- Daftar Red Flags -->
      <div class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3 class="font-bold text-slate-800">Peringatan Dini (Red Flags) Bulan ${esc(state.selectedMonth)}</h3>
            <p class="text-xs text-slate-500">Sorotan otomatis untuk Spot Check negatif, keterlambatan berulang, atau log kosong.</p>
          </div>
          <button onclick="switchTab('rapor')" class="self-start sm:self-center text-xs font-bold text-emeraldDeep hover:underline">Buka Rapor Lengkap →</button>
        </div>
        ${(kpi.redFlags && kpi.redFlags.length) ? `
          <div class="divide-y divide-slate-100">
            ${kpi.redFlags.slice(0, 8).map(f => `
              <div class="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span class="font-bold text-sm text-slate-800">${esc(f.nama)}</span>
                  <span class="text-xs text-slate-400 ml-1">(${esc(f.bidang)})</span>
                  <div class="text-xs text-slate-600 mt-0.5">${esc(f.detail)}</div>
                </div>
                <span class="self-start sm:self-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">${esc(f.jenis)}</span>
              </div>
            `).join('')}
          </div>
        ` : `<div class="text-sm text-emerald-700 bg-emerald-50 rounded-xl p-4 font-medium">Alhamdulillah, belum ada tanda bahaya (Red Flags) yang terdeteksi bulan ini.</div>`}
      </div>
    </div>
  `;
}

/* ============================================================================
 * VIEW 2: LOG HARIAN BERBASIS 4 BLOK WAKTU
 * ============================================================================ */

function viewLogHarian() {
  const bloks = [
    { id: 'PAGI',  label: 'Fajar & Pagi', jam: '03.00–09.30' },
    { id: 'SIANG', label: 'Siang',        jam: '12.00–14.30' },
    { id: 'SORE',  label: 'Sore',         jam: '15.30–18.30' },
    { id: 'MALAM', label: 'Malam',        jam: '18.45–22.15' }
  ];

  const filtered = state.tasks.filter(t => t.blok_waktu === state.activeBlok);
  const doneMap = {};
  state.todayLogs.forEach(l => { doneMap[l.id_tugas] = l; });

  return `
    <div class="space-y-5">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 class="text-xl font-extrabold text-slate-800">Log Harian Blok Waktu</h2>
          <p class="text-xs text-slate-500">Hanya menampilkan tugas sesuai peran ganda Anda. Waktu kirim dicatat otomatis dari server.</p>
        </div>
        <span class="text-xs font-bold px-3 py-1.5 rounded-full bg-emerald-50 text-emeraldDeep border border-emerald-200 self-start">
          Hari ini: ${esc(state.server.date)} • ${esc(state.server.time)} WIB
        </span>
      </div>

      <!-- Tab 4 Blok Waktu -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        ${bloks.map(b => {
          const count = state.tasks.filter(t => t.blok_waktu === b.id).length;
          const active = state.activeBlok === b.id;
          return `
            <button onclick="state.activeBlok='${b.id}'; renderView();" class="p-3.5 rounded-2xl border text-left transition min-h-[68px] ${
              active ? 'bg-emeraldDeep text-white border-emeraldDeep shadow-md' : 'bg-white text-slate-700 border-slate-200 hover:border-emeraldDeep/40'
            }">
              <div class="flex items-center justify-between gap-1">
                <span class="font-bold text-sm">${b.label}</span>
                <span class="text-[11px] font-bold px-2 py-0.5 rounded-full ${active ? 'bg-white/20 text-amber-300' : 'bg-slate-100 text-slate-500'}">${count}</span>
              </div>
              <div class="text-[11px] mt-1 ${active ? 'text-emerald-100' : 'text-slate-400'}">${b.jam}</div>
            </button>
          `;
        }).join('')}
      </div>

      <!-- Daftar Kartu Tugas pada Blok Terpilih -->
      <div class="space-y-4">
        ${filtered.length === 0 ? `
          <div class="bg-white rounded-2xl border border-slate-200 p-8 text-center">
            <div class="text-3xl mb-2">🌿</div>
            <div class="font-bold text-slate-700">Tidak ada tugas terjadwal di Blok ${esc(state.activeBlok)}</div>
            <p class="text-xs text-slate-500 mt-1">Pilih blok waktu lain di atas untuk melihat jadwal tugas Anda.</p>
          </div>
        ` : filtered.map(t => {
          const logged = doneMap[t.id_tugas];
          if (logged) {
            return `
              <div class="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 sm:p-5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emeraldDeep text-white">SOP ${esc(t.kode_sop)} • ${esc(t.peran_terkait)}</span>
                  <span class="text-xs font-bold px-2.5 py-1 rounded-full ${
                    logged.ketepatan_waktu === 'TEPAT_WAKTU' ? 'bg-emerald-100 text-emerald-800' :
                    logged.ketepatan_waktu === 'IZIN' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'
                  }">✓ ${esc(logged.ketepatan_waktu.replace('_', ' '))}</span>
                </div>
                <h3 class="font-bold text-slate-800 mt-2">${esc(t.nama_tugas)}</h3>
                <div class="text-xs text-slate-600 mt-2 flex flex-wrap gap-x-4 gap-y-1">
                  <span>Status: <b>${esc(logged.status)}</b></span>
                  ${logged.angka_output !== '' ? `<span>Output: <b>${esc(logged.angka_output)}</b></span>` : ''}
                  <span>Tercatat: ${esc(logged.timestamp_server)}</span>
                </div>
              </div>
            `;
          }
          return `
            <form onsubmit="submitDailyTask(event, '${esc(t.id_tugas)}')" class="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">SOP ${esc(t.kode_sop)} • ${esc(t.peran_terkait)}</span>
                <span class="text-xs font-semibold text-amber-700">⏱ ${esc(t.jam_mulai)} – ${esc(t.jam_tutup)} WIB</span>
              </div>
              <h3 class="font-bold text-slate-800 text-base">${esc(t.nama_tugas)}</h3>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-[11px] font-bold text-slate-500 uppercase mb-1">Status Pelaksanaan</label>
                  <select name="status" onchange="togglePengganti(this)" class="w-full px-3 py-3 rounded-xl border border-slate-200 text-base sm:text-sm font-medium bg-white">
                    <option value="SELESAI">Selesai Dilaksanakan</option>
                    <option value="TERKENDALA">Selesai dengan Kendala</option>
                    <option value="IZIN">Izin / Digantikan Rekan</option>
                  </select>
                </div>
                ${t.butuh_output ? `
                  <div>
                    <label class="block text-[11px] font-bold text-slate-500 uppercase mb-1">${esc(t.label_output || 'Angka Output')}</label>
                    <input name="angka_output" type="number" step="any" required placeholder="Masukkan angka"
                      class="w-full px-3 py-3 rounded-xl border border-slate-200 text-base sm:text-sm font-medium" />
                  </div>
                ` : ''}
              </div>

              <div class="pengganti-wrap hidden">
                <label class="block text-[11px] font-bold text-slate-500 uppercase mb-1">Pilih Rekan Pengganti</label>
                <select name="pengganti_sdm" class="w-full px-3 py-3 rounded-xl border border-slate-200 text-base sm:text-sm bg-white">
                  <option value="">-- Pilih Pengganti --</option>
                  ${state.sdmList.map(s => `<option value="${esc(s.nama)}">${esc(s.nama)}</option>`).join('')}
                </select>
              </div>

              <div>
                <input name="catatan" type="text" placeholder="Catatan singkat lapangan (opsional)"
                  class="w-full px-3 py-3 rounded-xl border border-slate-200 text-base sm:text-sm" />
              </div>

              <button type="submit" class="w-full sm:w-auto px-6 py-3 rounded-xl bg-emeraldDeep hover:bg-emerald-800 active:scale-[0.99] text-white font-bold text-sm transition">
                Kirim Laporan Tugas
              </button>
            </form>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function togglePengganti(sel) {
  const wrap = sel.closest('form').querySelector('.pengganti-wrap');
  if (sel.value === 'IZIN') wrap.classList.remove('hidden');
  else wrap.classList.add('hidden');
}

async function submitDailyTask(e, idTugas) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const payload = {
    id_tugas: idTugas,
    status: fd.get('status'),
    angka_output: fd.get('angka_output') ?? '',
    pengganti_sdm: fd.get('pengganti_sdm') || '',
    catatan: fd.get('catatan') || ''
  };
  const res = await apiCall('submitLogHarian', { payload });
  if (!res) return;
  if (!res.ok) return showToast(res.message, 'error');

  showToast(res.message, 'success');
  await refreshAllData();
}

/* ============================================================================
 * VIEW 3: TUGAS BERKALA (PEKANAN / BULANAN / SEMESTERAN / TAHUNAN)
 * ============================================================================ */

function viewBerkala() {
  return `
    <div class="space-y-6">
      <div>
        <h2 class="text-xl font-extrabold text-slate-800">Pelacak Tugas Berkala (Bobot 15%)</h2>
        <p class="text-xs text-slate-500">Laporkan cek inventaris pekanan, laporan divisi, rekap bulanan, juknis semester, atau LPJ tahunan.</p>
      </div>

      <form onsubmit="submitBerkalaForm(event)" class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Siklus Tugas</label>
            <select name="siklus" required class="w-full px-3 py-3 rounded-xl border border-slate-200 text-base sm:text-sm bg-white">
              <option value="PEKANAN">Pekanan (Inventaris / Laporan Pekan / Muhadzoroh)</option>
              <option value="BULANAN">Bulanan (Evaluasi / Rekap Absen / Wisma / Wafa)</option>
              <option value="SEMESTERAN">Semesteran (Juknis Kegiatan / Rapor Walas)</option>
              <option value="TAHUNAN">Tahunan (Program Kerja / LPJ Akhir Tahun)</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Periode Bulan</label>
            <input name="periode" type="month" value="${esc(state.server.month)}" required
              class="w-full px-3 py-3 rounded-xl border border-slate-200 text-base sm:text-sm" />
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Nama Tugas / Kegiatan</label>
          <input name="nama_tugas" type="text" required placeholder="Contoh: Cek Inventaris Divisi Kebersihan Pekan 2"
            class="w-full px-3 py-3 rounded-xl border border-slate-200 text-base sm:text-sm" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Tautan Bukti / Dokumen Drive (Opsional)</label>
          <input name="link_bukti" type="url" placeholder="https://drive.google.com/..."
            class="w-full px-3 py-3 rounded-xl border border-slate-200 text-base sm:text-sm" />
        </div>
        <button type="submit" class="w-full sm:w-auto px-6 py-3 rounded-xl bg-emeraldDeep hover:bg-emerald-800 text-white font-bold text-sm">
          Simpan Laporan Berkala
        </button>
      </form>

      <div class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm">
        <h3 class="font-bold text-slate-800 mb-3">Riwayat Tugas Berkala Anda Bulan Ini (${state.myBerkala.length})</h3>
        ${state.myBerkala.length === 0 ? `<p class="text-sm text-slate-500">Belum ada tugas berkala yang dilaporkan bulan ini.</p>` : `
          <div class="divide-y divide-slate-100">
            ${state.myBerkala.map(b => `
              <div class="py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span class="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-700">${esc(b.siklus)}</span>
                  <div class="font-semibold text-sm text-slate-800 mt-1">${esc(b.nama_tugas)}</div>
                  <div class="text-xs text-slate-400">${esc(b.timestamp_server)}</div>
                </div>
                ${b.link_bukti ? `<a href="${esc(b.link_bukti)}" target="_blank" class="text-xs font-bold text-emeraldDeep underline">Lihat Bukti</a>` : ''}
              </div>
            `).join('')}
          </div>
        `}
      </div>
    </div>
  `;
}

async function submitBerkalaForm(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const res = await apiCall('submitBerkala', {
    payload: {
      siklus: fd.get('siklus'),
      periode: fd.get('periode'),
      nama_tugas: fd.get('nama_tugas'),
      link_bukti: fd.get('link_bukti'),
      status: 'SELESAI'
    }
  });
  if (!res) return;
  if (!res.ok) return showToast(res.message, 'error');
  showToast(res.message, 'success');
  await refreshAllData();
}

/* ============================================================================
 * VIEW 4: KONTROL LAPANGAN (SPOT CHECK & VERIFIKASI PEKANAN — 2 KOLOM DI TABLET+)
 * ============================================================================ */

function viewKontrol() {
  const sdmOptions = state.sdmList
    .filter(s => s.id_sdm.startsWith('SDM-'))
    .map(s => `<option value="${esc(s.id_sdm)}">${esc(s.nama)} — ${esc(s.bidang_utama)}</option>`)
    .join('');

  return `
    <div class="space-y-6">
      <div>
        <h2 class="text-xl font-extrabold text-slate-800">Kontrol Lapangan &amp; Verifikasi Bidang</h2>
        <p class="text-xs text-slate-500">Digunakan Pimpinan &amp; Kepala Bidang untuk mencatat disiplin SOP #1–4 dan memberi skor kualitas mingguan.</p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
        ${can('spot_check') ? `
          <form onsubmit="submitSpotCheckForm(event)" class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
            <div class="flex items-center justify-between gap-2">
              <h3 class="font-bold text-slate-800">1. Catat Inspeksi Acak (Spot Check)</h3>
              <span class="shrink-0 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700">Bobot 20%</span>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Pilih SDM</label>
              <select name="id_sdm" required class="w-full px-3 py-3 rounded-xl border border-slate-200 text-base sm:text-sm bg-white">${sdmOptions}</select>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Kategori Temuan (SOP Catatan #1–4)</label>
              <select name="kategori_temuan" required class="w-full px-3 py-3 rounded-xl border border-slate-200 text-base sm:text-sm bg-white">
                <option value="[BERAT] Berada di kamar saat jam kegiatan">[BERAT -15] Berada di kamar saat jam kegiatan</option>
                <option value="[BERAT] Pos kegiatan / kantor kosong tanpa izin">[BERAT -15] Pos kegiatan / kantor kosong</option>
                <option value="[RINGAN] Tidak menggunakan seragam sesuai kegiatan">[RINGAN -5] Tidak berseragam sesuai kegiatan</option>
                <option value="[RINGAN] Kurang siap sebelum jam kegiatan dimulai">[RINGAN -5] Belum siap sebelum jam kegiatan</option>
                <option value="[APRESIASI] Keteladanan & kehadiran prima di lapangan">[APRESIASI +5] Keteladanan prima di lapangan</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Catatan Kejadian</label>
              <input name="catatan" type="text" placeholder="Lokasi, jam kejadian, atau keterangan singkat"
                class="w-full px-3 py-3 rounded-xl border border-slate-200 text-base sm:text-sm" />
            </div>
            <button type="submit" class="w-full py-3 rounded-xl bg-emeraldDeep hover:bg-emerald-800 text-white font-bold text-sm">
              Simpan Catatan Spot Check
            </button>
          </form>
        ` : ''}

        ${can('verifikasi_tim') ? `
          <form onsubmit="submitVerifikasiForm(event)" class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
            <div class="flex items-center justify-between gap-2">
              <h3 class="font-bold text-slate-800">2. Verifikasi &amp; Skor Kualitas Pekanan</h3>
              <span class="shrink-0 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700">Bobot 30%</span>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Pilih SDM</label>
              <select name="id_sdm" required class="w-full px-3 py-3 rounded-xl border border-slate-200 text-base sm:text-sm bg-white">${sdmOptions}</select>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Pekan Ke-</label>
                <select name="pekan_ke" class="w-full px-3 py-3 rounded-xl border border-slate-200 text-base sm:text-sm bg-white">
                  <option value="1">Pekan 1</option><option value="2">Pekan 2</option>
                  <option value="3">Pekan 3</option><option value="4">Pekan 4</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Skor Kualitas (0–100)</label>
                <input name="skor_kualitas" type="number" min="0" max="100" value="85" required
                  class="w-full px-3 py-3 rounded-xl border border-slate-200 text-base sm:text-sm font-bold" />
              </div>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Catatan Pembinaan</label>
              <input name="catatan" type="text" placeholder="Evaluasi singkat hasil kerja pekan ini"
                class="w-full px-3 py-3 rounded-xl border border-slate-200 text-base sm:text-sm" />
            </div>
            <button type="submit" class="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm">
              Simpan Verifikasi Pekanan
            </button>
          </form>
        ` : ''}
      </div>

      <!-- Riwayat Spot Check Terbaru -->
      <div class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm">
        <h3 class="font-bold text-slate-800 mb-3">Riwayat Spot Check Terbaru</h3>
        ${state.recentSpotChecks.length === 0 ? `<p class="text-sm text-slate-500">Belum ada catatan Spot Check.</p>` : `
          <div class="divide-y divide-slate-100">
            ${state.recentSpotChecks.map(s => `
              <div class="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span class="font-bold text-sm text-slate-800">${esc(s.nama_sdm)}</span>
                  <span class="text-xs text-slate-400 ml-2">${esc(s.tanggal)}</span>
                  <div class="text-xs text-slate-600 mt-0.5">${esc(s.kategori_temuan)} ${s.catatan ? '— ' + esc(s.catatan) : ''}</div>
                  <div class="text-[11px] text-slate-400">Dicatat oleh: ${esc(s.dicatat_oleh)}</div>
                </div>
                <span class="self-start px-2.5 py-1 rounded-full text-xs font-bold ${s.poin_dampak < 0 ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}">
                  ${s.poin_dampak > 0 ? '+' : ''}${s.poin_dampak} poin
                </span>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    </div>
  `;
}

async function submitSpotCheckForm(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const res = await apiCall('submitSpotCheck', {
    payload: { id_sdm: fd.get('id_sdm'), kategori_temuan: fd.get('kategori_temuan'), catatan: fd.get('catatan') }
  });
  if (!res) return;
  if (!res.ok) return showToast(res.message, 'error');
  showToast(res.message, 'success');
  e.target.reset();
  await refreshAllData();
}

async function submitVerifikasiForm(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const res = await apiCall('submitVerifikasi', {
    payload: {
      id_sdm: fd.get('id_sdm'),
      pekan_ke: fd.get('pekan_ke'),
      bulan_tahun: state.selectedMonth,
      skor_kualitas: fd.get('skor_kualitas'),
      status_verif: 'VALID',
      catatan: fd.get('catatan')
    }
  });
  if (!res) return;
  if (!res.ok) return showToast(res.message, 'error');
  showToast(res.message, 'success');
  e.target.reset();
  await refreshAllData();
}

/* ============================================================================
 * VIEW 5: RAPOR KPI BULANAN (KARTU MOBILE + TABEL TABLET/DESKTOP + CETAK PDF)
 * ============================================================================ */

function viewRapor() {
  const kpi = state.kpiReport || { rows: [], ringkasan: {}, bobot: { ketepatan: 35, output: 30, disiplin: 20, berkala: 15 } };
  const rows = kpi.rows || [];
  const b = kpi.bobot || {};

  return `
    <div class="space-y-6">
      <!-- Kop Cetak (Hanya Tampil di PDF / Print) -->
      <div class="hidden print:block border-b-2 border-emeraldDeep pb-3 mb-4">
        <div class="text-xs font-bold uppercase tracking-widest text-emeraldDeep">Pondok Pesantren Tahfidzul Qur'an (PPTQ) Al Huda</div>
        <h1 class="text-2xl font-extrabold text-slate-900">Laporan Evaluasi Kinerja SDM (KPI)</h1>
        <p class="text-xs text-slate-600">Periode: ${esc(state.selectedMonth)} • Hari Aktif Tercatat: ${kpi.hari_aktif || 1} hari</p>
      </div>

      <div class="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 class="text-xl font-extrabold text-slate-800">Rapor Kinerja KPI Bulanan</h2>
          <p class="text-xs text-slate-500">Bobot aktif: Ketepatan ${b.ketepatan}% • Kualitas ${b.output}% • Disiplin ${b.disiplin}% • Berkala ${b.berkala}%</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <input type="month" value="${esc(state.selectedMonth)}" onchange="changeReportMonth(this.value)"
            class="px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-white" />
          <button onclick="window.print()" class="px-4 py-2.5 rounded-xl bg-emeraldDeep hover:bg-emerald-800 text-white font-bold text-sm shadow-sm">
            🖨️ Cetak / PDF
          </button>
        </div>
      </div>

      <!-- Ringkasan Predikat -->
      <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
        ${statCard('Mumtaz (90–100)', kpi.ringkasan?.mumtaz ?? 0, 'Teladan', 'text-emerald-700')}
        ${statCard('Jayyid (75–89)', kpi.ringkasan?.jayyid ?? 0, 'Memenuhi standar', 'text-blue-700')}
        ${statCard('Pembinaan (60–74)', kpi.ringkasan?.pembinaan ?? 0, 'Butuh coaching', 'text-amber-600')}
        ${statCard('Peringatan (<60)', kpi.ringkasan?.peringatan ?? 0, 'Evaluasi khusus', 'text-rose-600')}
      </div>

      <!-- Pencarian Rapor -->
      <div class="print-card bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="no-print p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <input id="searchRapor" type="text" oninput="filterRaporList()" placeholder="Cari nama SDM, bidang, atau peran..."
            class="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-base sm:text-sm" />
          <span class="text-[11px] text-slate-400">Ketuk nama SDM untuk rincian skor &amp; peran</span>
        </div>

        <!-- Tampilan Kartu Rapor Khusus HP (< 768px) -->
        <div id="raporMobileList" class="md:hidden no-print divide-y divide-slate-100">
          ${rows.map((r, i) => `
            <div onclick="openRaporDetailModal('${esc(r.id_sdm)}')" data-search="${esc((r.nama + ' ' + r.bidang + ' ' + r.peran_ganda).toLowerCase())}"
              class="rapor-item p-4 active:bg-slate-50 cursor-pointer space-y-2.5">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="text-xs font-bold text-slate-400">#${i + 1} • ${esc(r.bidang)}</div>
                  <div class="font-bold text-sm text-slate-800 truncate">${esc(r.nama)}</div>
                </div>
                <div class="text-right shrink-0">
                  <div class="text-lg font-extrabold text-emeraldDeep leading-none">${r.skor_total}</div>
                  <div class="mt-1">${predikatBadge(r.predikat)}</div>
                </div>
              </div>
              <div class="grid grid-cols-4 gap-1.5 bg-slate-50 rounded-xl p-2 text-center text-[11px]">
                <div><span class="text-slate-400 block">Tepat</span><b>${r.skor_ketepatan}</b></div>
                <div><span class="text-slate-400 block">Mutu</span><b>${r.skor_output}</b></div>
                <div><span class="text-slate-400 block">Disiplin</span><b class="${r.skor_disiplin < 85 ? 'text-rose-600' : ''}">${r.skor_disiplin}</b></div>
                <div><span class="text-slate-400 block">Berkala</span><b>${r.skor_berkala}</b></div>
              </div>
            </div>
          `).join('')}
        </div>

        <!-- Tampilan Tabel Lengkap untuk Tablet, Desktop & Cetak PDF (>= 768px) -->
        <div class="hidden md:block print:block overflow-x-auto">
          <table class="w-full text-left border-collapse text-sm">
            <thead>
              <tr class="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <th class="p-3.5">#</th>
                <th class="p-3.5">Nama SDM &amp; Bidang</th>
                <th class="p-3.5 text-center">Ketepatan<br>(${b.ketepatan}%)</th>
                <th class="p-3.5 text-center">Kualitas<br>(${b.output}%)</th>
                <th class="p-3.5 text-center">Disiplin<br>(${b.disiplin}%)</th>
                <th class="p-3.5 text-center">Berkala<br>(${b.berkala}%)</th>
                <th class="p-3.5 text-center">Skor KPI</th>
                <th class="p-3.5">Predikat</th>
              </tr>
            </thead>
            <tbody id="raporTbody" class="divide-y divide-slate-100">
              ${rows.map((r, i) => `
                <tr onclick="openRaporDetailModal('${esc(r.id_sdm)}')" class="rapor-item hover:bg-slate-50/80 cursor-pointer" data-search="${esc((r.nama + ' ' + r.bidang + ' ' + r.peran_ganda).toLowerCase())}">
                  <td class="p-3.5 font-bold text-slate-400">${i + 1}</td>
                  <td class="p-3.5">
                    <div class="font-bold text-slate-800">${esc(r.nama)}</div>
                    <div class="text-[11px] text-slate-500">${esc(r.bidang)} • ${r.total_log} log (${r.terlambat} telat)</div>
                  </td>
                  <td class="p-3.5 text-center font-semibold">${r.skor_ketepatan}</td>
                  <td class="p-3.5 text-center font-semibold">${r.skor_output}</td>
                  <td class="p-3.5 text-center font-semibold ${r.skor_disiplin < 85 ? 'text-rose-600' : ''}">${r.skor_disiplin}</td>
                  <td class="p-3.5 text-center font-semibold">${r.skor_berkala}</td>
                  <td class="p-3.5 text-center">
                    <span class="text-base font-extrabold text-emeraldDeep">${r.skor_total}</span>
                  </td>
                  <td class="p-3.5">${predikatBadge(r.predikat)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function openRaporDetailModal(idSdm) {
  const kpi = state.kpiReport || { rows: [], bobot: {} };
  const r = (kpi.rows || []).find(x => x.id_sdm === idSdm);
  const b = kpi.bobot || { ketepatan: 35, output: 30, disiplin: 20, berkala: 15 };
  if (!r) return;

  openModal(`
    <div class="flex items-start justify-between gap-2 mb-4">
      <div>
        <div class="text-xs font-bold uppercase text-emeraldDeep">Rincian Rapor KPI • ${esc(state.selectedMonth)}</div>
        <h3 class="text-lg font-extrabold text-slate-800 mt-0.5">${esc(r.nama)}</h3>
        <p class="text-xs text-slate-500">${esc(r.bidang)}</p>
      </div>
      <button onclick="closeModal()" class="w-8 h-8 rounded-full bg-slate-100 text-slate-600 font-bold">✕</button>
    </div>

    <div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center justify-between mb-4">
      <div>
        <div class="text-xs font-bold text-emerald-800 uppercase">Skor Akhir KPI</div>
        <div class="text-3xl font-extrabold text-emeraldDeep mt-0.5">${r.skor_total} <span class="text-sm font-normal text-slate-500">/ 100</span></div>
      </div>
      <div>${predikatBadge(r.predikat)}</div>
    </div>

    <div class="space-y-2.5 text-sm mb-4">
      <div class="flex justify-between p-3 rounded-xl bg-slate-50">
        <span class="text-slate-600">1. Ketepatan Log (${b.ketepatan}%)</span>
        <span class="font-bold text-slate-800">${r.skor_ketepatan} <span class="text-xs font-normal text-slate-400">(${r.tepat_waktu} tepat, ${r.terlambat} telat, ${r.izin} izin)</span></span>
      </div>
      <div class="flex justify-between p-3 rounded-xl bg-slate-50">
        <span class="text-slate-600">2. Output &amp; Kualitas (${b.output}%)</span>
        <span class="font-bold text-slate-800">${r.skor_output}</span>
      </div>
      <div class="flex justify-between p-3 rounded-xl bg-slate-50">
        <span class="text-slate-600">3. Disiplin Lapangan (${b.disiplin}%)</span>
        <span class="font-bold ${r.skor_disiplin < 85 ? 'text-rose-600' : 'text-slate-800'}">${r.skor_disiplin} <span class="text-xs font-normal text-slate-400">(${r.jumlah_spot_negatif} temuan negatif)</span></span>
      </div>
      <div class="flex justify-between p-3 rounded-xl bg-slate-50">
        <span class="text-slate-600">4. Tugas Berkala (${b.berkala}%)</span>
        <span class="font-bold text-slate-800">${r.skor_berkala} <span class="text-xs font-normal text-slate-400">(${r.jumlah_berkala} laporan)</span></span>
      </div>
    </div>

    <div class="text-xs text-slate-500 bg-slate-50 rounded-xl p-3 mb-4">
      <b class="text-slate-700 block mb-1">Peran Melekat (Multi-Role):</b>
      <span class="font-mono text-[11px]">${esc(r.peran_ganda || '-')}</span>
    </div>

    <button onclick="closeModal()" class="w-full py-2.5 rounded-xl bg-emeraldDeep text-white font-bold text-sm">Tutup Rincian</button>
  `);
}

async function changeReportMonth(val) {
  state.selectedMonth = val;
  const kpi = await apiCall('getKpiReport', { bulanTahun: val });
  if (kpi && kpi.ok) {
    state.kpiReport = kpi;
    renderView();
  }
}

function filterRaporList() {
  const q = (document.getElementById('searchRapor').value || '').toLowerCase();
  document.querySelectorAll('.rapor-item').forEach(el => {
    el.style.display = el.dataset.search.includes(q) ? '' : 'none';
  });
}

/* ============================================================================
 * VIEW 6: PANEL ADMIN (KHUSUS LEVEL 1 — EDIT AKSES LEVEL 2 & BOBOT KPI)
 * ============================================================================ */

function viewAdmin() {
  const s = state.settings;
  return `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 class="text-xl font-extrabold text-slate-800">Manajemen Akses 3 Level &amp; Pengaturan KPI</h2>
          <p class="text-xs text-slate-500">Khusus Level 1 (Full Akses). Edit hak akses akun Level 2 kapan saja secara instan.</p>
        </div>
        <button onclick="openAddUserModal()" class="w-full sm:w-auto px-4 py-3 rounded-xl bg-emeraldDeep text-white font-bold text-sm hover:bg-emerald-800">
          + Tambah Akun Baru
        </button>
      </div>

      <!-- Pengaturan Bobot KPI & Status Hari -->
      <form onsubmit="submitSettingsForm(event)" class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
        <h3 class="font-bold text-slate-800">Pengaturan Status Hari &amp; Bobot KPI (Total Harus 100%)</h3>
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div>
            <label class="block text-[11px] font-bold text-slate-500 uppercase mb-1">Status Hari</label>
            <select name="status_hari_ini" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-bold bg-white">
              ${['NORMAL', 'PUASA', 'UJIAN', 'LIBUR'].map(st =>
                `<option value="${st}" ${s.status_hari_ini === st ? 'selected' : ''}>${st}</option>`
              ).join('')}
            </select>
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-500 uppercase mb-1">Ketepatan (%)</label>
            <input name="bobot_ketepatan_log" type="number" value="${s.bobot_ketepatan_log ?? 35}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-bold" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-500 uppercase mb-1">Kualitas (%)</label>
            <input name="bobot_output_kualitas" type="number" value="${s.bobot_output_kualitas ?? 30}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-bold" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-500 uppercase mb-1">Disiplin (%)</label>
            <input name="bobot_disiplin_spotcheck" type="number" value="${s.bobot_disiplin_spotcheck ?? 20}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-bold" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-500 uppercase mb-1">Berkala (%)</label>
            <input name="bobot_tugas_berkala" type="number" value="${s.bobot_tugas_berkala ?? 15}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-bold" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-500 uppercase mb-1">Toleransi (Mnt)</label>
            <input name="toleransi_terlambat_menit" type="number" value="${s.toleransi_terlambat_menit ?? 30}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-bold" />
          </div>
        </div>
        <button type="submit" class="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm">
          Simpan Pengaturan KPI
        </button>
      </form>

      <!-- Daftar Akun & Edit Hak Akses Level 2 (Kartu Mobile + Tabel Tablet/Desktop) -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 class="font-bold text-slate-800">Daftar Akun SDM &amp; Hak Akses (${state.sdmList.length} Akun)</h3>
          <input id="searchAdminSdm" type="text" oninput="filterAdminUsers()" placeholder="Cari nama atau username..."
            class="w-full sm:w-64 px-3 py-2 rounded-xl border border-slate-200 text-base sm:text-xs" />
        </div>

        <!-- Kartu Mobile (< 768px) -->
        <div class="md:hidden divide-y divide-slate-100">
          ${state.sdmList.map(u => `
            <div data-search="${esc((u.nama + ' ' + u.username + ' ' + u.bidang_utama).toLowerCase())}" class="admin-user-item p-4 space-y-2.5">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="font-bold text-sm text-slate-800 truncate">${esc(u.nama)}</div>
                  <div class="text-xs text-slate-400">@${esc(u.username)} • ${esc(u.bidang_utama)}</div>
                </div>
                <span class="shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                  u.level_akses === '1' ? 'bg-emerald-100 text-emerald-800' :
                  u.level_akses === '2' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'
                }">Level ${esc(u.level_akses)}</span>
              </div>
              <div class="text-[11px] text-slate-500 bg-slate-50 rounded-lg p-2 truncate">Izin: ${esc(u.izin_level2)}</div>
              <button onclick="openEditAccessModal('${esc(u.id_sdm)}')" class="w-full py-2.5 rounded-xl border border-emeraldDeep text-emeraldDeep active:bg-emeraldDeep active:text-white text-xs font-bold transition">
                Edit Hak Akses &amp; Peran
              </button>
            </div>
          `).join('')}
        </div>

        <!-- Tabel Tablet & Desktop (>= 768px) -->
        <div class="hidden md:block overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead>
              <tr class="bg-slate-50 text-[11px] uppercase text-slate-500 border-b border-slate-200">
                <th class="p-3.5">Nama &amp; Username</th>
                <th class="p-3.5">Level Akses</th>
                <th class="p-3.5">Izin Aktif (Level 2) / Peran</th>
                <th class="p-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${state.sdmList.map(u => `
                <tr data-search="${esc((u.nama + ' ' + u.username + ' ' + u.bidang_utama).toLowerCase())}" class="admin-user-item hover:bg-slate-50/70">
                  <td class="p-3.5">
                    <div class="font-bold text-slate-800">${esc(u.nama)}</div>
                    <div class="text-xs text-slate-400">@${esc(u.username)} • ${esc(u.bidang_utama)} • <span class="${u.status_aktif === 'AKTIF' ? 'text-emerald-600' : 'text-rose-600'} font-semibold">${esc(u.status_aktif)}</span></div>
                  </td>
                  <td class="p-3.5">
                    <span class="px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      u.level_akses === '1' ? 'bg-emerald-100 text-emerald-800' :
                      u.level_akses === '2' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'
                    }">${esc(levelLabel(u.level_akses))}</span>
                  </td>
                  <td class="p-3.5 max-w-xs">
                    <div class="text-xs text-slate-600 truncate">${esc(u.izin_level2)}</div>
                    <div class="text-[11px] text-slate-400 truncate">${esc(u.peran_ganda)}</div>
                  </td>
                  <td class="p-3.5 text-right">
                    <button onclick="openEditAccessModal('${esc(u.id_sdm)}')" class="px-3 py-1.5 rounded-lg border border-emeraldDeep text-emeraldDeep hover:bg-emeraldDeep hover:text-white text-xs font-bold transition">
                      Edit Akses
                    </button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Jejak Audit -->
      <div class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm">
        <h3 class="font-bold text-slate-800 mb-3">Jejak Audit Terbaru (Audit Log)</h3>
        <div class="space-y-2 max-h-64 overflow-y-auto text-xs">
          ${state.auditLogs.length === 0 ? `<p class="text-slate-400">Belum ada catatan audit.</p>` : state.auditLogs.map(a => `
            <div class="p-2.5 rounded-xl bg-slate-50 flex flex-wrap justify-between gap-2">
              <div><b class="text-slate-700">${esc(a.aksi)}</b> oleh @${esc(a.pelaku_username)} → <span class="text-emeraldDeep font-semibold">${esc(a.target)}</span> (${esc(a.detail)})</div>
              <div class="text-slate-400">${esc(a.timestamp_server)}</div>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;
}

function filterAdminUsers() {
  const q = (document.getElementById('searchAdminSdm').value || '').toLowerCase();
  document.querySelectorAll('.admin-user-item').forEach(el => {
    el.style.display = el.dataset.search.includes(q) ? '' : 'none';
  });
}

function openEditAccessModal(idSdm) {
  const u = state.sdmList.find(x => x.id_sdm === idSdm);
  if (!u) return;
  const currentPerms = String(u.izin_level2 || '').split(',').map(s => s.trim());

  openModal(`
    <div class="flex items-center justify-between mb-4">
      <div>
        <h3 class="text-lg font-extrabold text-slate-800">Edit Hak Akses SDM</h3>
        <p class="text-xs text-slate-500">${esc(u.nama)} (@${esc(u.username)})</p>
      </div>
      <button onclick="closeModal()" class="w-8 h-8 rounded-full bg-slate-100 text-slate-600 font-bold">✕</button>
    </div>
    <form onsubmit="saveUserAccess(event, '${esc(u.id_sdm)}')" class="space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Level Akses</label>
          <select name="level_akses" onchange="toggleLvl2Box(this.value)" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-white">
            <option value="1" ${u.level_akses === '1' ? 'selected' : ''}>1 · Full Akses</option>
            <option value="2" ${u.level_akses === '2' ? 'selected' : ''}>2 · Terbatas (Bisa Diedit)</option>
            <option value="3" ${u.level_akses === '3' ? 'selected' : ''}>3 · Lihat Laporan Saja</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Status Akun</label>
          <select name="status_aktif" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold bg-white">
            <option value="AKTIF" ${u.status_aktif === 'AKTIF' ? 'selected' : ''}>AKTIF</option>
            <option value="NONAKTIF" ${u.status_aktif !== 'AKTIF' ? 'selected' : ''}>NONAKTIF</option>
          </select>
        </div>
      </div>

      <!-- Kotak Centang Izin Dinamis Khusus Level 2 -->
      <div id="lvl2PermBox" class="${u.level_akses === '2' ? '' : 'hidden'} bg-amber-50/70 border border-amber-200 rounded-xl p-4 space-y-2.5">
        <div class="text-xs font-extrabold text-amber-900 uppercase">Centang Izin Menu untuk Level 2</div>
        ${LEVEL2_PERMISSIONS.map(pm => `
          <label class="flex items-start gap-2.5 cursor-pointer py-0.5">
            <input type="checkbox" name="perm" value="${pm.key}" ${currentPerms.includes(pm.key) ? 'checked' : ''} class="mt-0.5 w-4 h-4 accent-emeraldDeep rounded" />
            <div>
              <div class="text-xs font-bold text-slate-800">${pm.label}</div>
              <div class="text-[11px] text-slate-500">${pm.desc}</div>
            </div>
          </label>
        `).join('')}
      </div>

      <div>
        <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Bidang Utama</label>
        <input name="bidang_utama" type="text" value="${esc(u.bidang_utama)}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm" />
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Kode Peran Ganda (pisahkan koma)</label>
        <input name="peran_ganda" type="text" value="${esc(u.peran_ganda)}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-mono" />
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Reset Password (kosongkan jika tidak diubah)</label>
        <input name="reset_password" type="password" placeholder="Min. 6 karakter" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm" />
      </div>
      <div class="flex justify-end gap-2 pt-2">
        <button type="button" onclick="closeModal()" class="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold">Batal</button>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-emeraldDeep text-white text-sm font-bold">Simpan Perubahan</button>
      </div>
    </form>
  `);
}

function toggleLvl2Box(val) {
  const box = document.getElementById('lvl2PermBox');
  if (val === '2') box.classList.remove('hidden');
  else box.classList.add('hidden');
}

async function saveUserAccess(e, idSdm) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const perms = fd.getAll('perm').join(',');
  const res = await apiCall('updateUserAccess', {
    payload: {
      id_sdm: idSdm,
      level_akses: fd.get('level_akses'),
      status_aktif: fd.get('status_aktif'),
      bidang_utama: fd.get('bidang_utama'),
      peran_ganda: fd.get('peran_ganda'),
      izin_level2: perms,
      reset_password: fd.get('reset_password')
    }
  });
  if (!res) return;
  if (!res.ok) return showToast(res.message, 'error');
  closeModal();
  showToast(res.message, 'success');
  await refreshAllData();
}

function openAddUserModal() {
  openModal(`
    <div class="flex items-center justify-between mb-4">
      <h3 class="text-lg font-extrabold text-slate-800">Tambah Akun Baru</h3>
      <button onclick="closeModal()" class="w-8 h-8 rounded-full bg-slate-100 text-slate-600 font-bold">✕</button>
    </div>
    <form onsubmit="submitAddUser(event)" class="space-y-3">
      <input name="nama" required placeholder="Nama Lengkap" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm" />
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input name="username" required placeholder="Username login" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm" />
        <input name="password" placeholder="Password (default: alhuda2026)" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm" />
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <select name="level_akses" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white">
          <option value="2">Level 2 · Terbatas</option>
          <option value="1">Level 1 · Full Akses</option>
          <option value="3">Level 3 · Lihat Saja</option>
        </select>
        <input name="bidang_utama" placeholder="Bidang (misal: Kesantrian)" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm" />
      </div>
      <input name="peran_ganda" placeholder="Kode Peran (misal: GURU_MAPEL,MUSYRIF_TAHFIDZ)" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-mono" />
      <div class="flex justify-end gap-2 pt-2">
        <button type="button" onclick="closeModal()" class="px-4 py-2.5 rounded-xl border border-slate-200 text-sm">Batal</button>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-emeraldDeep text-white text-sm font-bold">Buat Akun</button>
      </div>
    </form>
  `);
}

async function submitAddUser(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const res = await apiCall('addUser', {
    payload: Object.fromEntries(fd.entries())
  });
  if (!res) return;
  if (!res.ok) return showToast(res.message, 'error');
  closeModal();
  showToast(res.message, 'success');
  await refreshAllData();
}

async function submitSettingsForm(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const res = await apiCall('updateSettings', {
    payload: {
      status_hari_ini: fd.get('status_hari_ini'),
      bobot_ketepatan_log: Number(fd.get('bobot_ketepatan_log')),
      bobot_output_kualitas: Number(fd.get('bobot_output_kualitas')),
      bobot_disiplin_spotcheck: Number(fd.get('bobot_disiplin_spotcheck')),
      bobot_tugas_berkala: Number(fd.get('bobot_tugas_berkala')),
      toleransi_terlambat_menit: Number(fd.get('toleransi_terlambat_menit'))
    }
  });
  if (!res) return;
  if (!res.ok) return showToast(res.message, 'error');
  showToast(res.message, 'success');
  await refreshAllData();
}

/* ============================================================================
 * MODAL GANTI PASSWORD & UTILITAS UI
 * ============================================================================ */

function openPasswordModal() {
  openModal(`
    <div class="flex items-center justify-between mb-4">
      <h3 class="text-lg font-extrabold text-slate-800">Ganti Password Pribadi</h3>
      <button onclick="closeModal()" class="w-8 h-8 rounded-full bg-slate-100 text-slate-600 font-bold">✕</button>
    </div>
    <form onsubmit="submitChangePassword(event)" class="space-y-3">
      <input name="oldPassword" type="password" required placeholder="Password Lama" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm" />
      <input name="newPassword" type="password" required minlength="6" placeholder="Password Baru (minimal 6 karakter)" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm" />
      <div class="flex justify-end gap-2 pt-2">
        <button type="button" onclick="closeModal()" class="px-4 py-2.5 rounded-xl border border-slate-200 text-sm">Batal</button>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-emeraldDeep text-white text-sm font-bold">Perbarui</button>
      </div>
    </form>
  `);
}

async function submitChangePassword(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const res = await apiCall('changePassword', {
    oldPassword: fd.get('oldPassword'),
    newPassword: fd.get('newPassword')
  });
  if (!res) return;
  if (!res.ok) return showToast(res.message, 'error');
  closeModal();
  showToast(res.message, 'success');
}

async function manualRefresh() {
  await refreshAllData(false);
  showToast('Data berhasil disinkronkan dengan server.', 'success');
}

async function refreshAllData(silent = true) {
  const init = await apiCall('getInitData', {}, silent);
  if (init && init.ok) {
    state.user = init.user;
    state.server = init.server;
    state.settings = init.settings;
    state.tasks = init.tasks || [];
    state.todayLogs = init.todayLogs || [];
    state.myBerkala = init.myBerkala || [];
    state.sdmList = init.sdmList || [];
    state.recentSpotChecks = init.recentSpotChecks || [];
  }
  const kpi = await apiCall('getKpiReport', { bulanTahun: state.selectedMonth }, true);
  if (kpi && kpi.ok) state.kpiReport = kpi;
  if (state.activeTab === 'admin' && state.user.level_akses === '1') {
    const aud = await apiCall('getAuditLog', {}, true);
    if (aud && aud.ok) state.auditLogs = aud.rows || [];
  }
  renderChrome();
  renderView();
}

function statCard(title, val, sub, colorClass) {
  return `
    <div class="print-card bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 shadow-sm">
      <div class="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 leading-tight">${title}</div>
      <div class="text-xl sm:text-2xl font-extrabold mt-1 ${colorClass}">${val}</div>
      <div class="text-[11px] sm:text-xs text-slate-500 mt-0.5 truncate">${sub}</div>
    </div>
  `;
}

function predikatBadge(p) {
  const map = {
    'Mumtaz': 'bg-emerald-100 text-emerald-800',
    'Jayyid': 'bg-blue-100 text-blue-800',
    'Perlu Pembinaan': 'bg-amber-100 text-amber-800',
    'Peringatan': 'bg-rose-100 text-rose-800'
  };
  return `<span class="inline-block px-2.5 py-0.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-bold ${map[p] || 'bg-slate-100 text-slate-700'}">${esc(p)}</span>`;
}

function detectCurrentBlok(hhmm) {
  const h = parseInt(String(hhmm || '08:00').split(':')[0], 10);
  if (h < 11) return 'PAGI';
  if (h < 15) return 'SIANG';
  if (h < 18) return 'SORE';
  return 'MALAM';
}

function openModal(html) {
  document.getElementById('modalCard').innerHTML = html;
  const bd = document.getElementById('modalBackdrop');
  bd.classList.remove('hidden');
  bd.classList.add('flex');
}

function closeModal() {
  const bd = document.getElementById('modalBackdrop');
  bd.classList.add('hidden');
  bd.classList.remove('flex');
}

function toggleLoader(show) {
  const el = document.getElementById('globalLoader');
  el.classList.toggle('hidden', !show);
  el.classList.toggle('flex', show);
}

function showToast(msg, type = 'info') {
  const wrap = document.getElementById('toast');
  const box = document.getElementById('toastBox');
  const styles = {
    success: 'bg-emerald-50 border-emerald-300 text-emerald-900',
    error: 'bg-rose-50 border-rose-300 text-rose-900',
    info: 'bg-slate-800 border-slate-700 text-white'
  };
  box.className = 'rounded-xl px-4 py-3 shadow-lg text-sm font-semibold flex items-center gap-2 border ' + (styles[type] || styles.info);
  box.textContent = msg;
  wrap.classList.remove('hidden');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => wrap.classList.add('hidden'), 3500);
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
