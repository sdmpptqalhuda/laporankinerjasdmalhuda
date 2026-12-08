# SIM-Kinerja PPTQ Al Huda

Aplikasi web *Mobile-First* untuk monitoring kinerja pembina asrama, guru, pembina halaqoh Al-Qur'an, dan unit penunjang dengan kalkulasi KPI otomatis (skala 0–100) serta 3 level akses login.

## Struktur Folder
- `index.html` — Antarmuka utama web (Frontend Vercel)
- `app.js` — Logika frontend & koneksi API (edit `API_URL` di baris ke-8)
- `vercel.json` — Konfigurasi deployment Vercel
- `manifest.json` — Dukungan *Add to Home Screen* di HP
- `backend-apps-script/SetupDatabase.gs` — Skrip pembuat 8 sheet database otomatis (30 SDM + SOP A–U)
- `backend-apps-script/Code.gs` — Backend API Google Apps Script

## Langkah Cepat Menjalankan

### 1. Setup Database & Backend (Google Sheets + Apps Script)
1. Buat Google Spreadsheet baru dengan nama `DB_SIM_Kinerja_PPTQ_Al_Huda`.
2. Buka menu **Ekstensi → Apps Script**.
3. Buat file `SetupDatabase.gs`, tempel isi dari `backend-apps-script/SetupDatabase.gs`, simpan, lalu jalankan fungsi **`setupDatabase`**.
4. Buat file `Code.gs`, tempel isi dari `backend-apps-script/Code.gs`, lalu simpan.
5. Klik **Terapkan (Deploy) → Deployment baru → Aplikasi web**:
   - **Jalankan sebagai:** Saya (*Me*)
   - **Yang memiliki akses:** Siapa saja (*Anyone*)
6. Salin **URL Aplikasi Web** (akhiran `/exec`).

### 2. Hubungkan Frontend & Upload ke GitHub
1. URL Web App Apps Script sudah tertanam otomatis di dalam `app.js`.
2. Buat repository baru di GitHub (misal `sim-kinerja-alhuda`).
3. Upload seluruh isi folder hasil ekstrak ZIP ini ke repository GitHub (`Add file → Upload files`).

### 3. Deploy ke Vercel
1. Buka [vercel.com](https://vercel.com) → **Add New Project** → pilih repository `sim-kinerja-alhuda`.
2. Biarkan pengaturan default (*Framework Preset: Other*) lalu klik **Deploy**.

## Akun Uji Coba Awal (Password Default: `alhuda2026`)
| Level Akses | Username Contoh | Hak Akses |
| :--- | :--- | :--- |
| **1. Full Akses** | `admin`, `asep`, `fida` | Semua menu, edit izin Level 2, atur bobot KPI & status hari |
| **2. Terbatas (Bisa Diedit)** | `nasir`, `faizt`, `fachri`, `murzidi` | Sesuai centang izin yang diatur Admin Level 1 |
| **3. Lihat Laporan Saja** | `yayasan` | Hanya melihat Beranda Red Flags & Rapor KPI (Read-Only) |
