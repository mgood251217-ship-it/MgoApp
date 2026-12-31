<div align="center">
  <h1>🚀 MGO Desktop</h1>
  <p><b>Aplikasi Kasir Desktop Modern, Ultra-Ringan & Realtime</b></p>
  
  ![Windows](https://img.shields.io/badge/Windows_10+-0078D6?style=for-the-badge&logo=microsoft&logoColor=white)
  ![macOS](https://img.shields.io/badge/macOS-000000?style=for-the-badge&logo=apple&logoColor=white)
  ![Tauri](https://img.shields.io/badge/Tauri-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)
  ![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
  ![Vite](https://img.shields.io/badge/Vite-B73BFE?style=for-the-badge&logo=vite&logoColor=FFD62E)
</div>

----

## 📖 Tentang Aplikasi
**MGO Desktop** adalah sistem kasir (Point of Sale) profesional berbasis desktop yang dirancang khusus untuk memenuhi kebutuhan operasional kantor dan bisnis dengan mobilitas tinggi. Dibangun menggunakan ekosistem modern berperforma tinggi (**Tauri**, **React**, dan **Vite**), aplikasi ini menawarkan efisiensi luar biasa dengan ukuran file **kurang dari 10 MB**, konsumsi RAM yang sangat rendah, serta kestabilan dan keamanan server yang terjamin.

## Konfigurasi Server

Salin blok development/production pada `.env.example` ke `.env.development` dan `.env.production`. `VITE_EXPRESS_API_URL` menunjuk Express; `VITE_UPLOAD_URL` menunjuk folder gambar publik. Kedua file tersebut tidak ikut Git; hanya `.env.example` yang disertakan.

- `npm run dev` / `npm run dev:vite`: memakai `.env.development` (localhost).
- `npm run build` / `npm run dist`: memakai `.env.production` (server produksi).

Tidak perlu mengganti `src/services/config.js` setiap berpindah mode. Untuk URL development khusus komputer Anda, buat `.env.development.local` berisi `VITE_EXPRESS_API_URL=http://alamat-server:5000/api/`. File `*.local` sudah diabaikan Git. Restart proses dev setelah mengubah env.

Seluruh API aplikasi memakai Express: development `http://localhost:5000/api/` (jalankan `npm start` di MgoApi), production `https://api.mgood.my.id/api/`. Tidak ada fallback ke API PHP. Untuk Auth Express, jalankan `MgoApi/migrations/auth.sql`, pasang `JWT_SECRET` dan `ENCRYPTION_KEY`, serta upload `MgoAll/admin/functions/DesktopLoginTicket.php` agar Kelola dari Center dapat memakai tiket database sekali pakai. API PHP tetap tersedia bagi aplikasi lama. Gambar publik tetap boleh diambil dari hosting upload yang sama.

Notifikasi realtime memakai Ably jika server telah dikonfigurasi. Buat aplikasi Ably dan key dengan izin Publish/Subscribe untuk resource `mgo:notifications:*`, kemudian tambahkan konfigurasi berikut pada environment Express serta konfigurasi PHP/Center (jangan menimpa konfigurasi lain):

```dotenv
ABLY_API_KEY=
ABLY_CHANNEL_PREFIX=mgo:notifications
```

Isi key hanya pada server, bukan variabel `VITE_` atau GitHub. Samakan key dan prefix PHP/Express. Untuk lokal, prefix dapat memakai `mgo:notifications:dev` agar terpisah dari production. Pada PHP XAMPP yang belum memiliki konfigurasi CA, tambahkan `ABLY_CA_BUNDLE=C:/xampp/apache/bin/curl-ca-bundle.crt`; hosting umumnya tidak memerlukannya. Upload perubahan PHP termasuk `admin/functions/AblyNotifications.php`, jalankan `npm ci` di Express, restart server, lalu build ulang MgoApp. Tidak ada SQL tambahan.

MgoApp memakai SDK @ably/pubsub-device v3 yang mendukung akun MAU, dengan satu koneksi Ably dan token subscribe untuk cabang sesi; key server tidak dikirim ke aplikasi. Notifikasi tetap disimpan di database. Event hanya membawa cabang/versi cache setelah transaksi dan cache selesai, lalu aplikasi mengambil daftar terbaru. Jika Ably terputus atau key belum diisi, pengecekan lewat aktivitas/tab tetap berjalan. Setelah koneksi pulih, aplikasi mengambil pembaruan yang terlewat.

Daftar Orders juga memakai koneksi Ably yang sama. Perubahan order/item, pembayaran, dan proses dari Express maupun Center mengirim `orders_changed` tanpa membuat pesan notifikasi baru. Daftar aktif disegarkan dengan debounce 250 ms; tab tersembunyi menunggu dibuka kembali. Fokus, online, dan reconnect memeriksa perubahan yang terlewat tanpa polling berkala. Filter tanggal/pencarian serta cache offline tetap dipertahankan. Upload helper `MgoAll/admin/functions/cacheHelpers.php` dan `AblyNotifications.php`, deploy/restart Express, lalu build ulang MgoApp. Key/channel Ably tidak perlu diganti. Uji frontend terarah: `node tests/orders-realtime.mjs`.

Notifikasi desktop muncul melalui sistem operasi ketika MGO tidak aktif atau diminimalkan, selama aplikasi masih berjalan. Saat MGO aktif, pesan baru memakai popup dalam aplikasi. Fitur ini membutuhkan build Rust/installer baru; restart penuh `npm run dev` untuk pengujian development. Pada Windows, uji installer baru untuk nama/ikon MGO yang benar karena mode development dapat tampil sebagai PowerShell. Notifikasi mengikuti izin dan pengaturan Jangan Ganggu Windows. Pengaturan ? Notifikasi menyimpan pilihan popup aktif/nonaktif dan penutupan manual pada konfigurasi lokal. Default keduanya aktif: popup MGO menunggu Tutup, sedangkan Windows memakai Reminder dengan tombol Tutup.

Sebelum mencoba installer desktop, upload perubahan CORS `MgoApi/src/config/env.js` dan restart proses Express di server. Origin Tauri (`http://tauri.localhost`, `https://tauri.localhost`, `tauri://localhost`) sudah ditambahkan pada konfigurasi Express.

Updater membaca metadata dari Express tanpa login. Sumber default ada di `MgoApi/src/config/version.json`; `APP_VERSION_FILE` boleh menunjuk file metadata lain yang dapat dibaca Express. Selama aplikasi lama masih memakai PHP, samakan isinya dengan `MgoAll/admin/controllers/version.json`. Metadata memakai `download_url` untuk EXE, `download_url_mobile` untuk APK, `download_url_linux` untuk DEB, dan `download_url_macos` untuk DMG. Platform tanpa installer yang sesuai tidak ditawari update. Versi/minimum/catatan khusus Android dapat memakai akhiran `_mobile`, Linux memakai `_linux`, dan macOS memakai `_macos`; `force_update` atau versi minimum menentukan update wajib.

Build GitHub Windows, Android, Linux, dan macOS selalu memakai Express. URL dapat diganti melalui repository variable `VITE_EXPRESS_API_URL` (default `https://api.mgood.my.id/api/`), serta `VITE_UPLOAD_URL` untuk gambar (default `https://mgood.my.id/uploads`).


Pengaturan aplikasi juga terpisah di folder data aplikasi: `npm run dev` (debug) memakai `settings.development.json`, sedangkan installer `npm run dist` (release) tetap memakai `settings.json`. Pengaturan produksi lama tetap tersedia; development mulai dengan pengaturan default. Build dengan opsi `--debug` juga memakai pengaturan development.

## Build Windows di GitHub

Setelah perubahan masuk ke branch utama GitHub:

1. Isi repository variable `VITE_EXPRESS_API_URL` melalui **Settings > Secrets and variables > Actions > Variables** dengan URL produksi. Jika sudah diisi untuk Linux, tidak perlu dibuat lagi.
2. Buka **Actions > Build Windows EXE > Run workflow**.
3. Setelah selesai, unduh artifact **MgoDesktop-windows-x64** dan ekstrak installer `*-setup.exe`.

Workflow memakai runner Windows dan konfigurasi NSIS MGO yang sama dengan build lokal. Hasilnya berupa artifact; untuk distribusi/update, unggah installer ke release lalu sesuaikan `download_url` dan versi pada `MgoApi/src/config/version.json`.

## Build Android di GitHub

1. Gunakan repository variable `VITE_EXPRESS_API_URL` yang sama dengan build Windows/Linux, berisi URL API produksi HTTPS.
2. Di **Settings > Secrets and variables > Actions > Secrets**, isi:
   - `ANDROID_KEY_BASE64`: isi file keystore rilis dalam Base64.
   - `ANDROID_KEY_ALIAS`: alias kunci di keystore.
   - `ANDROID_STORE_PASSWORD`: sandi keystore.
   - `ANDROID_KEY_PASSWORD`: sandi kunci (bisa sama dengan sandi keystore).
3. Buka **Actions > Build Android APK > Run workflow**.
4. Unduh artifact **MgoDesktop-android**, lalu ekstrak `MgoDesktop_<versi>_android.apk`. Satu APK mendukung ARM 64-bit dan 32-bit, minimal Android 7.

Gunakan keystore yang sama dengan APK Android sebelumnya agar bisa memperbarui aplikasi tanpa menghapusnya. Untuk mengambil Base64 di PowerShell:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes('C:\lokasi\release.jks')) | Set-Clipboard
```

Simpan keystore dan sandinya dengan aman; jangan masukkan ke Git. Jika belum memiliki keystore, buat mengikuti [panduan penandatanganan Android Tauri](https://v2.tauri.app/distribute/sign/android/). Workflow menyiapkan proyek Android otomatis, menandatangani serta memeriksa APK, lalu menyimpan hasil sebagai artifact selama 14 hari. Untuk distribusi, unggah APK ke release seperti biasa.

## Linux (.deb)

Build dilakukan di Linux (Ubuntu 22.04+ atau Debian 12+), dengan Node.js 24 dan Rust stable:

```bash
sudo apt update
sudo apt install -y build-essential libwebkit2gtk-4.1-dev libxdo-dev libssl-dev librsvg2-dev libayatana-appindicator3-dev patchelf
npm ci
npm run dist:deb
```

Siapkan `.env.production` seperti petunjuk konfigurasi server di atas. Paket tersedia di `src-tauri/target/release/bundle/deb/`; pasang dengan `sudo apt install ./MgoDesktop_2.1.5_amd64.deb` (sesuaikan nama file hasil build). Persyaratan lengkap mengikuti [panduan Tauri Linux](https://v2.tauri.app/start/prerequisites/).

Dari Windows, gunakan GitHub **Actions > Build Linux DEB > Run workflow**. Isi repository variable `VITE_EXPRESS_API_URL` sekali dengan URL produksi. Unduh paket dari artifact `MgoDesktop-linux-amd64`; workflow ini tidak memublikasikan release.

Untuk update, unggah `.deb` hasil build ke release, lalu isi `version_linux`, `min_required_version_linux`, dan `download_url_linux` di `MgoApi/src/config/version.json`. Contoh nama aset: `MgoDesktop_2.1.5_amd64.deb`. Biarkan kolom Linux `null` sebelum paket tersedia. Tautan Windows dan Android tetap memakai kolom yang sudah ada.

Saat update, MGO mengunduh `.deb`, meminta sandi administrator melalui polkit, lalu menunggu pemasangan selesai. Jika dibatalkan atau gagal, aplikasi tetap terbuka untuk mencoba lagi. Setelah berhasil, buka kembali MGO.

Backup Linux berada di `~/.local/share/id.mgo.desktop/DataBackup/` (mengikuti `XDG_DATA_HOME` jika diatur). Untuk folder produksi LAN, mount share terlebih dahulu lalu pilih path Linux seperti `/mnt/produksi`; ikon status folder Explorer hanya berlaku pada Windows.

## macOS (.dmg)

Build macOS dilakukan oleh GitHub Actions pada runner `macos-latest` dan menghasilkan DMG universal untuk Intel x64 serta Apple Silicon arm64:

```bash
npm ci
rustup target add x86_64-apple-darwin aarch64-apple-darwin
npm run dist:mac
```

Siapkan `.env.production` seperti petunjuk konfigurasi server di atas. DMG tersedia di `src-tauri/target/universal-apple-darwin/release/bundle/dmg/`.

Dari GitHub, buka **Actions > Build macOS DMG > Run workflow**. Isi repository variable `VITE_EXPRESS_API_URL` sekali dengan URL produksi. Unduh DMG dari artifact `MgoDesktop-macos-universal`; workflow ini tidak memublikasikan release.

Untuk update, unggah `.dmg` hasil build ke release, lalu isi `version_macos`, `min_required_version_macos`, dan `download_url_macos` di `MgoApi/src/config/version.json`. Contoh nama aset: `MgoDesktop_2.2.0_universal.dmg`. Biarkan `download_url_macos` `null` sebelum DMG tersedia.

DMG hasil workflow belum ditandatangani/notarisasi Apple. Pada macOS, pengguna mungkin perlu membuka melalui **Control-click > Open** lalu mengizinkan aplikasi dari developer yang tidak dikenali. Untuk distribusi umum tanpa peringatan Gatekeeper, perlu Apple Developer ID certificate, notarization, dan stapling.

## ✨ Fitur Unggulan
- 🛒 **Transaksi Full Fitur:** Sistem manajemen kasir super lengkap untuk menangani berbagai skenario transaksi.
- ⚡ **Smart Caching System:** Menggunakan implementasi *cache* tingkat lanjut agar aplikasi tidak selalu *hit* ke database. Server dijamin aman, ringan, dan terhindar dari *overload*.
- 🪶 **Ultra-Ringan & Hemat RAM:** Berbasis Tauri dengan *native webview*, aplikasi berjalan sangat gesit dan ramah terhadap sumber daya sistem.
- 📦 **Ukuran < 10 MB:** Ukuran instalasi yang sangat ringkas dan efisien tanpa membebani penyimpanan perangkat.
- 🔄 **Realtime Synchronization:** Seluruh aliran data di dalam aplikasi tersinkronisasi secara langsung (*realtime*).
- 🎨 **Dark Mode & Kustomisasi Warna:** Dukungan penuh untuk mode gelap (Dark Mode) serta fleksibilitas untuk mengubah tema warna antarmuka sesuai selera.
- 📊 **Laporan & Export Excel:** Rekapitulasi penjualan komprehensif yang dilengkapi dengan fitur *Export to Excel* untuk kebutuhan audit.
- 📈 **Meteran Harian:** Pemantauan dan pencatatan metrik harian secara akurat.
- 👥 **Manajemen User Lengkap:** Sistem pengaturan hak akses (*Role-Based Access*) dan manajemen data pengguna yang sangat mendetail.
- 📁 **Manajemen & Cek File:** Integrasi sistem untuk pengecekan dan manajemen file operasional secara langsung.

## 💻 Persyaratan Sistem
Untuk menjamin kelancaran performa *realtime* dan efisiensi tingkat tinggi, perangkat keras yang dibutuhkan sangat minimal:
- **Sistem Operasi:** **Windows 10** atau yang lebih baru; **Ubuntu 22.04+ / Debian 12+ (amd64)** untuk paket `.deb`; **macOS Intel/Apple Silicon** untuk DMG universal.
- **RAM:** Minimal **4 GB** (sangat hemat memori).

## 🛠️ Teknologi Inti
- **Tauri** - *Ultra-fast & Lightweight Cross-platform Framework (Rust-powered)*
- **React** - *Frontend UI Library*
- **Vite** - *Next Generation Frontend Tooling*

## 👨‍💻 Author & Dukungan
**Viki Alvian**

Aplikasi ini dikembangkan untuk penggunaan lisensi komersial/internal kantor. Untuk pertanyaan terkait dukungan teknis atau bisnis, silakan hubungi:
- ✉️ [mgood251217@gmail.com](mailto:mgood251217@gmail.com)
- ✉️ [vikialvianriyadi@gmail.com](mailto:vikialvianriyadi@gmail.com)

---
<div align="center">
  &copy; 2026 Viki Alvian. All Rights Reserved.
</div>
