# Laporan KPJ

## Pengembangan

Gunakan Node.js 22. Jalankan `npm ci`, lalu `npm run dev`. Gunakan `npm test` dan `npm --prefix functions test` untuk pengujian, serta `npm run build` untuk membuat `dist/`. `index.html` pada source tidak lagi dapat digunakan dengan membuka file langsung: deploy isi `dist/` melalui web server. Jika memakai GitHub Pages, konfigurasikan Actions untuk membangun dan menerbitkan `dist/`; menerbitkan source saja tidak cukup.

## Migrasi dan penyimpanan

- Login online menggunakan username dan kata sandi memerlukan Firebase Authentication dan Cloud Functions. Akun lama yang tersimpan di browser **tidak dimigrasikan** karena kata sandinya tersimpan terbuka; admin harus membuat akun baru dengan kata sandi unik.
- Draft lokal lama dibaca saat aplikasi pertama kali dibuka dan tidak dihapus. Draft baru menggunakan format berversi di browser. Sebelum menarik draft cloud atau memulihkan arsip, aplikasi membuat satu cadangan lokal yang dapat dibuka melalui **Pulihkan Cadangan**.
- Data browser terikat pada asal situs (domain dan protokol). Jika pindah dari GitHub Pages ke Firebase Hosting, data lokal di alamat lama tidak otomatis tersedia di alamat baru. Cadangkan dan migrasikan data terlebih dahulu; jangan hapus data browser lama.
- Draft dan cadangan lokal tidak dienkripsi oleh aplikasi. Gunakan perangkat yang terlindungi dan ikuti kebijakan privasi rumah sakit. Pembersihan data browser juga akan menghapusnya.
- Saat dua pengguna memperbarui draft cloud, pengguna yang bekerja pada versi lama harus menarik versi terbaru sebelum dapat menyimpan. Penolakan konflik tidak mengubah draft lokal pengguna. Arsip lama tanpa versi masih dapat dibaca; versi yang lebih baru dari aplikasi ditolak, bukan ditimpa.

## Menyiapkan Firebase

Lakukan terlebih dahulu di **project uji**, bukan di database produksi. Firestore rules dalam repo ini menggantikan seluruh rules pada project yang dituju dan secara default menolak koleksi lain. Review dan gabungkan dengan rules project yang ada sebelum deploy. Cloud Functions memerlukan Firebase Blaze dan dapat menimbulkan biaya.

1. Buat project Firebase, aktifkan Authentication dan Firestore, dan catat API key serta project ID dari konfigurasi aplikasi web. Anonymous Authentication tidak diperlukan.
2. Pasang Firebase CLI dan Google Cloud CLI, lalu autentikasi: `firebase login` dan `gcloud auth application-default login`. Pastikan akun memiliki izin deploy, menulis Firestore, dan membuat custom token Firebase.
3. Jalankan `npm ci`, `npm --prefix functions ci`, dan `npm run build`.
4. Buat admin pertama secara interaktif: `GCLOUD_PROJECT=<project-id> npm --prefix functions run create-admin`. Kata sandi dimasukkan tanpa ditampilkan dan minimal 12 karakter. Akun lain dibuat dari menu **Akun** oleh admin.
5. Setelah meninjau rules, jalankan `firebase deploy --project <project-id> --only functions,firestore:rules,hosting`. Jika deployment tidak menggunakan Firebase Hosting, deploy functions dan rules saja, lalu publikasikan `dist/` ke hosting yang dipilih.
6. Masuk ke aplikasi dengan API key dan project ID yang sama. Uji login, penolakan akses tanpa akun, manajemen akun, simpan/tarik draft, konflik dua sesi, arsip lama, serta pemulihan cadangan sebelum digunakan dengan data sebenarnya.

Jika fungsi tidak dapat membuat custom token, periksa izin IAM service account Cloud Functions untuk penandatanganan (`iam.serviceAccounts.signBlob`). Jangan menaruh kunci service account atau kata sandi di repo.
