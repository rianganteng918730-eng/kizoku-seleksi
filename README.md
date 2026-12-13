# KIZOKU SELEKSI

Website pengenalan marga dan seleksi TikTok dua halaman. Backend menggunakan Vercel Node.js Functions dan scraper TikTok tanpa API key/dependency npm (Node.js >= 18).

## Struktur
- `public/index.html` — halaman pengenalan marga dan admin.
- `public/seleksi.html` — alur seleksi.
- `public/config.json` — edit logo, pengenalan, admin, CN, bio, hashtag, dan aturan.
- `lib/tiktok-scraper.js` — scraper TikTok (embed, profil, oEmbed).
- `api/profile.js` — endpoint pengambilan profil TikTok.
- `api/config.js` — endpoint konfigurasi publik.

## Konfigurasi
Edit `public/config.json`:
- `logo`: path gambar logo, contoh `/assets/kizoku-logo.png`.
- `admins`: nama, role, deskripsi, dan gambar admin.
- `requirements.cn`: daftar CN yang diterima.
- `requirements.bio`: daftar teks bio yang diterima.
- `requirements.hashtags`: daftar hashtag yang diterima.
- `selection.videosToCheck`: jumlah video non-pin yang diperiksa (maksimal 8).
- `selection.minimumFollowers`: minimal follower TikTok (default 30).
- `selection.minimumAge`: minimal usia (default 14).
- Bio bersifat opsional dan tidak memengaruhi kelulusan.
- `groupDescription`: deskripsi yang tampil di atas daftar link grup.
- `links.generation1`, `generation2`, `generation3`: link grup WhatsApp yang ditampilkan pada halaman akhir.

Untuk gambar, unggah file ke folder `public/assets/` dan isi path-nya di konfigurasi. Foto admin diletakkan di `public/assets/admin/`.

## Aturan pemeriksaan
- Nickname: minimal satu item pada daftar CN harus ditemukan di nickname.
- Hashtag: minimal satu hashtag dari daftar harus ditemukan pada caption video non-pin terbaru.
- Followers: minimal sesuai `selection.minimumFollowers` (default 30).
- Bio opsional; tidak menggagalkan seleksi jika kosong/tidak cocok.
- Usia: setelah syarat TikTok wajib lolos, pengguna memasukkan usia; usia di bawah `selection.minimumAge` (default 14) ditolak.
- Setelah lolos, pengguna diarahkan ke `/grup`, dengan deskripsi terpisah di atas tombol grup.
- Pemeriksaan akhir mengambil ulang data TikTok.
- Jika scraper gagal, sistem menampilkan error dan tidak menyatakan pengguna lolos.
- Hasil lolos merupakan pemeriksaan otomatis awal; keputusan akhir tetap dapat dilakukan admin.

## Menjalankan lokal
Butuh Node.js 18+ dan Vercel CLI:
```bash
npm install -g vercel
vercel dev
```
Buka alamat lokal yang ditampilkan Vercel.

## Deploy Vercel
1. Upload/push folder project ke GitHub.
2. Import repository di Vercel.
3. Framework preset: Other.
4. Deploy. Tidak memerlukan API key atau environment variable.

## Catatan scraper
TikTok dapat mengubah struktur HTML, menerapkan captcha, atau membatasi permintaan server. Karena itu scraper tidak menjamin selalu berhasil. Endpoint sebaiknya diberi rate limit sebelum dipakai publik dalam skala besar.


Catatan umur: formulir hanya meminta angka usia, bukan tanggal lahir. Ini merupakan deklarasi mandiri pengguna, bukan verifikasi identitas/usia resmi.
