# Aurum CS Bot

WhatsApp Customer Service Bot untuk toko roti.

## Apa itu?

Bot WhatsApp yang otomatis membalas pesan pelanggan dengan:
- Menu produk lengkap dengan harga & foto
- Detail produk saat pelanggan ketik nama roti
- Template tag obrolan (auto-reply berdasarkan tag: #order, #komplain, dll)
- Admin panel untuk kelola semua dari browser

## Fitur

- ✅ Auto-reply pesan pelanggan
- ✅ Template tag obrolan yang bisa di-setting
- ✅ Menu produk dengan foto (upload JPG/PNG atau URL)
- ✅ Admin Panel (akses dari HP & PC)
- ✅ Backup & Restore data
- ✅ Support Termux/Android
- ✅ **AI Tokenobral bersifat OPTIONAL** - Bot tetap jalan tanpa AI

## Tech Stack

- WhatsApp: Baileys
- Database: SQLite
- Admin Panel: Express.js
- AI (opsional): Tokenobral (API OpenAI-compatible, tanpa install lokal)

---

## Tutorial Install (Termux)

### Langkah 1: Install Termux

Download Termux dari F-Droid: https://f-droid.org/en/packages/com.termux/

> ⚠️ Jangan download dari Play Store (versi disana sudah outdated)

### Langkah 2: Update Termux

Buka Termux, lalu jalankan:
```bash
pkg update && pkg upgrade -y
```

### Langkah 3: Install Git

```bash
pkg install git -y
```

Cek: `git --version`

### Langkah 4: Install Node.js

```bash
pkg install nodejs-lts -y
```

Cek: `node -v`

### Langkah 5: Install npm

```bash
pkg install npm -y
```

Cek: `npm -v`

### Langkah 6: Clone Repository

```bash
git clone https://github.com/aurum-lab/aurum-cs-bot.git
```

### Langkah 7: Masuk Folder Bot

```bash
cd aurum-cs-bot
```

### Langkah 8: Install Dependencies

```bash
npm install
```

### Langkah 9: Setup Database

```bash
npm run setup
```

### Langkah 10: Setting Config (pilih salah satu)

**Cara baru (disarankan, tanpa browser):**
```bash
npm run config
```
Menu interaktif di Termux: ubah nama bot, nomor admin, pesan sambutan,
template tag, produk, dan AI Tokenobral. Tanpa localhost, tanpa browser.

**Cara lama (opsional):** jalankan Admin Panel:
```bash
npm run admin
```
Buka di browser: `http://localhost:2020`

### Langkah 11: Hubungkan WhatsApp (pilih salah satu cara)

**Cara A — Kode Pairing (disarankan di Termux, tanpa scan QR):**

```bash
npm run pair 6281234567890
```

atau simpan nomor dulu lewat `npm run config` (menu 8), lalu:

```bash
npm run pair
```

Kode pairing 8 karakter akan muncul di terminal. Segera masukkan di HP:
WhatsApp > Setelan > Perangkat tertaut > Tautkan perangkat > Tautkan dengan nomor telepon > masukkan kode.

**Cara B — Scan QR Code (dari Admin Panel):**

1. Buka Dashboard di admin panel
2. Klik **Connect WhatsApp**
3. Scan QR Code dengan WhatsApp

**Selesai!** Bot sudah jalan. Setelah terhubung, jalankan bot dengan `npm start`.

## Hubungkan WhatsApp lewat Kode Pairing (tanpa scan QR)

Di Termux, scan QR susah karena HP yang sama dipakai untuk scan dan untuk bot. Pakai kode pairing saja:

```bash
# Langsung dengan nomor:
npm run pair 6281234567890

# Atau pakai nomor yang sudah disimpan (npm run config > menu 8):
npm run pair
```

- Nomor WA bot diambil dari: argumen perintah > `config.whatsapp.pairingNumber` > ditanya di terminal.
- Nomor harus digit, diawali 62, panjang 10-15 digit (`0812...` otomatis jadi `62812...`).
- Sesi disimpan di `./data/whatsapp-session`, folder yang sama dipakai bot (`npm start`).
- Kalau WhatsApp sudah terhubung, `npm run pair` tidak minta kode lagi.
- Kalau koneksi gagal, pairing mencoba sekali lagi (maks 2x) lalu berhenti dengan pesan jelas.

---

## Setting Config lewat Termux (tanpa localhost)

Tidak perlu buka browser atau Admin Panel. Jalankan:

```bash
npm run config
```

Menu yang tersedia:

| No | Menu | Keterangan |
|----|------|------------|
| 1 | Lihat config saat ini | Nama bot, nomor admin, pesan sambutan/offline, status AI Tokenobral, jumlah produk |
| 2 | Ubah nama bot + nomor admin WA | Nomor harus digit, diawali 62, panjang 10-15 digit |
| 3 | Ubah pesan sambutan & pesan offline | Disimpan ke `data/templates.json` (yang dibaca bot) |
| 4 | Atur AI Tokenobral | Isi API key, base URL, model, temperature, aktif/matikan AI, tes koneksi |
| 5 | Edit template tag | `#order` `#komplain` `#info` `#promo` `#stok` (multi-baris, akhiri baris kosong/SELESAI) |
| 6 | Kelola produk | Lihat, tambah, ubah harga/stok, hapus (konfirmasi YA) |
| 7 | Tes koneksi Tokenobral | Cek API key + daftar model yang tersedia |
| 8 | Atur nomor WA bot untuk pairing | Dipakai `npm run pair` (kode pairing) |
| 0 | Keluar | |

Yang diubah di sini langsung tersimpan ke `config.js` + `data/templates.json`
+ `data/settings.json` sekaligus, jadi ketiganya selalu sinkron.
**Restart bot (`npm start`) agar perubahan berlaku.**
Admin Panel di `http://localhost:2020` sekarang opsional.

---

### Jalankan Bot (Opsional)

Jika ingin jalankan bot tanpa admin panel:

```bash
npm start
```

> ⚠️ `npm start` dan `npm run admin` tidak bisa jalan bersamaan di port yang sama.

---

## Aktifkan AI (Tokenobral)

Bot tetap jalan tanpa AI (mode simple). AI memakai Tokenobral — API online,
tidak ada yang perlu diinstall di HP/Termux.

### 1. Beli API key

Buka https://tokenobral.my.id, beli paket API key (mulai Rp 4.000/hari),
dan salin API key-nya.

### 2. Isi API key + model lewat Termux

```bash
npm run config
```

Pilih menu **4. Atur AI Tokenobral**, lalu:
- **Isi/ubah API key** — ketikan disembunyikan (tampil `*`), key lengkap
  tidak pernah dicetak ke layar/log.
- **Ubah model** — isi nama model sesuai paket API key yang dibeli
  (lihat daftar model di tokenobral.my.id; kalau API key sudah diisi,
  CLI bisa menampilkan daftar model dari server). Model dikosongkan
  berarti AI tidak aktif — tidak ada nama model default yang ditebak.
- **Aktifkan AI**, lalu **Tes koneksi Tokenobral** untuk memastikan
  key dan model benar.

### 3. Restart Bot

```bash
npm start
```

> ⚠️ API key hanya disimpan di `config.js`. Jangan commit file itu
> berisi key asli ke GitHub.

---

## Commands WhatsApp

| Command | Fungsi |
|---------|--------|
| `halo` | Sambutan + Menu |
| `menu` | Lihat daftar produk |
| `[nama produk]` | Lihat detail produk |
| `bantuan` | Bantuan |

### Tag Obrolan (Auto-Reply)

| Tag | Fungsi |
|-----|--------|
| `#order` | Template pemesanan |
| `#komplain` | Template keluhan |
| `#info` | Informasi toko |
| `#promo` | Promo terbaru |
| `#stok` | Cek stok |

Contoh: Pelanggan ketik "mau #order" → Bot otomatis kirim template order

---

## Admin Panel

```bash
npm run admin
```

Buka: `http://localhost:2020`

### Fitur Admin Panel

| Menu | Fungsi |
|------|--------|
| Dashboard | Status bot, koneksi WhatsApp |
| Produk | Tambah/edit/hapus produk, upload foto |
| Template | Edit pesan sambutan + tag obrolan |
| Setting | Konfigurasi bot + Backup/Restore |
| Log | Riwayat percakapan |

---

## Backup & Restore

### Via Admin Panel
Buka **Setting** → **Backup & Restore**
- **Download Backup** - Download file backup
- **Restore Backup** - Upload file untuk restore

### Via Terminal

```bash
# Backup
npm run backup

# Restore
npm run restore backup-file.tar.gz
```

---

## Script Commands

| Command | Fungsi |
|---------|--------|
| `npm run admin` | Jalankan Admin Panel (opsional) |
| `npm run config` | Setting config lewat Termux (rekomendasi) |
| `npm start` | Jalankan bot tanpa admin panel |
| `npm run setup` | Setup database |
| `npm run backup` | Backup data |
| `npm run restore` | Restore data |
| `bash install.sh` | Install dari awal |

> 💡 **Disarankan pakai `npm run config`** karena bisa kelola bot langsung dari Termux tanpa browser/localhost.

---

## Troubleshooting

**Node.js/npm tidak terinstall:**
```bash
pkg install nodejs-lts npm -y
```

**Permission error:**
```bash
chmod +x *.sh
```

**Bot tidak jalan:**
```bash
rm -rf data/whatsapp-session
npm start
```

**Admin panel error:**
```bash
npm run admin
```
Jika error, coba:
```bash
rm -rf node_modules
npm install
npm run admin
```

**Error lain:**
```bash
rm -rf node_modules
npm install
npm start
```

**AI Tokenobral error / tidak terhubung?**
Tidak masalah! Bot tetap jalan tanpa AI (mode simple). Cek API key dan
model lewat `npm run config` > menu 7 (Tes koneksi Tokenobral).
Lihat bagian "Aktifkan AI (Tokenobral)" jika ingin menambahkan fitur AI.

---

## License

MIT
