// pair.cjs — Hubungkan WhatsApp lewat kode pairing (tanpa scan QR)
//
// Jalankan:  node pair.cjs [nomor]   atau   npm run pair [nomor]
//   Contoh:  node pair.cjs 6281234567890
//
// Nomor WA bot didapat dengan urutan prioritas:
//   1. argumen CLI,  2. config.whatsapp.pairingNumber,  3. tanya interaktif.
// Nomor ini adalah nomor HP yang dipakai bot sebagai perangkat tertaut.
// Sesi disimpan di config.whatsapp.sessionDir supaya langsung dipakai
// bot saat `npm start` — jangan ubah folder sesi di sini.
//
// Setelah kode muncul, masukkan di HP:
//   WhatsApp > Setelan > Perangkat tertaut > Tautkan perangkat
//   > Tautkan dengan nomor telepon > masukkan kode (berlaku singkat).
//
// CommonJS (.cjs) karena package.json memakai "type": "module".
// config.js adalah ESM, jadi dibaca lewat dynamic import().

const makeWASocketModule = require('@whiskeysockets/baileys');
const makeWASocket = makeWASocketModule.default || makeWASocketModule;
const { useMultiFileAuthState, DisconnectReason } = makeWASocketModule;
const pino = require('pino');
const { createInterface } = require('readline/promises');
const { readFileSync } = require('fs');

const MAX_ATTEMPTS = 2; // maks percobaan minta kode pairing
const MAX_ASK = 3; // maks percobaan ketik nomor interaktif

// Normalisasi + validasi nomor WA bot.
// Hanya digit, diawali 62, panjang 10-15 digit. 08... otomatis jadi 62...
// Mengembalikan digit yang valid, atau null kalau tidak valid.
function validPhoneNumber(input) {
  let digits = String(input || '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = '62' + digits.slice(1);
  if (!/^\d+$/.test(digits)) return null;
  if (!digits.startsWith('62')) return null;
  if (digits.length < 10 || digits.length > 15) return null;
  return digits;
}

// Baca semua baris stdin terpipa (untuk tes / input non-terminal).
function readPipedLines() {
  try {
    const data = readFileSync(0, 'utf8');
    const lines = data.split(/\r?\n/);
    if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
    return lines;
  } catch {
    return [];
  }
}

async function askNumberInteractively() {
  // Di terminal (Termux): tanya biasa. Di stdin terpipa: ambil dari antrean.
  if (!process.stdin.isTTY) {
    const lines = readPipedLines();
    for (const line of lines) {
      const valid = validPhoneNumber(line);
      if (valid) return valid;
      console.log(`❌ Nomor tidak valid: "${line.trim()}". Harus hanya digit, diawali 62, panjang 10-15 digit.`);
    }
    return null;
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    for (let i = 0; i < MAX_ASK; i++) {
      const answer = (await rl.question('Masukkan nomor WA bot (contoh 6281234567890): ')).trim();
      const valid = validPhoneNumber(answer);
      if (valid) return valid;
      console.log('❌ Nomor tidak valid. Harus hanya digit, diawali 62, panjang 10-15 digit.');
      console.log('   Contoh: 6281234567890 (boleh juga ketik 081234567890, otomatis jadi 62...).');
    }
    return null;
  } finally {
    rl.close();
  }
}

async function resolvePhoneNumber(config) {
  // 1. Argumen CLI
  const arg = process.argv[2];
  if (arg) {
    const valid = validPhoneNumber(arg);
    if (!valid) {
      console.log(`❌ Nomor dari argumen tidak valid: "${arg}".`);
      console.log('   Harus hanya digit, diawali 62, panjang 10-15 digit. Contoh: node pair.cjs 6281234567890');
      return null;
    }
    return valid;
  }
  // 2. config.whatsapp.pairingNumber
  const fromConfig = validPhoneNumber(config.whatsapp?.pairingNumber || '');
  if (fromConfig) {
    console.log(`📱 Nomor WA bot dari config: ${fromConfig}`);
    return fromConfig;
  }
  if (config.whatsapp?.pairingNumber) {
    console.log(`⚠️  pairingNumber di config.js tidak valid, diabaikan: "${config.whatsapp.pairingNumber}"`);
  }
  // 3. Tanya interaktif
  return askNumberInteractively();
}

async function startPairing() {
  const { default: config } = await import('./config.js');
  const sessionDir = config.whatsapp?.sessionDir || './data/whatsapp-session';

  const phoneNumber = await resolvePhoneNumber(config);
  if (!phoneNumber) {
    console.log('❌ Nomor WA bot tidak didapat. Pairing dibatalkan.');
    console.log('   Isi nomor dengan salah satu cara:');
    console.log('     node pair.cjs 6281234567890');
    console.log('     npm run config  →  menu 8 (Atur nomor WA bot untuk pairing)');
    process.exit(1);
  }

  const { state, saveCreds } = await useMultiFileAuthState(sessionDir);

  let attempts = 0;
  let finished = false;

  function finish(code) {
    if (finished) return;
    finished = true;
    process.exit(code);
  }

  async function connectOnce() {
    attempts += 1;
    const sock = makeWASocket({
      auth: state,
      printQRInTerminal: false,
      logger: pino({ level: 'silent' }),
      browser: ['Aurum CS Bot', 'Chrome', '1.0.0'],
    });

    sock.ev.on('creds.update', saveCreds);

    if (sock.authState.creds.registered) {
      console.log('\n✅ WhatsApp sudah terhubung. Tidak perlu pairing lagi.');
      console.log(`   Sesi tersimpan di ${sessionDir}. Jalankan bot dengan: npm start`);
      finish(0);
      return;
    }

    let codeRequested = false;
    const requestCode = async () => {
      if (codeRequested || finished) return;
      codeRequested = true;
      try {
        const code = await sock.requestPairingCode(phoneNumber);
        console.log('\n=========================================');
        console.log(`🔑 KODE PAIRING ANDA: ${code}`);
        console.log('=========================================\n');
        console.log('Segera masukkan kode ini di WhatsApp HP Anda:');
        console.log('  WhatsApp > Setelan > Perangkat tertaut > Tautkan perangkat');
        console.log('  > Tautkan dengan nomor telepon > masukkan kode di atas.');
        console.log('Kode berlaku singkat — jangan ditunda.');
      } catch (error) {
        console.log(`❌ Gagal mendapatkan kode pairing: ${error.message || error}`);
      }
    };

    // Minta kode setelah socket siap (beri jeda singkat seperti pola Baileys).
    setTimeout(requestCode, 3000);

    sock.ev.on('connection.update', (update) => {
      const { connection, lastDisconnect } = update;
      if (connection === 'open') {
        console.log('\n✅ WhatsApp BERHASIL terhubung!');
        console.log(`   Sesi tersimpan di ${sessionDir}.`);
        console.log('   Tekan Ctrl+C, lalu jalankan bot dengan: npm start');
        finish(0);
      } else if (connection === 'close') {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        if (statusCode === DisconnectReason.loggedOut) {
          console.log('\n❌ Sesi sudah logout. Hapus folder sesi lalu pairing ulang:');
          console.log(`   rm -rf ${sessionDir}`);
          console.log('   node pair.cjs');
          finish(1);
          return;
        }
        // Belum terhubung: coba sekali lagi, maks MAX_ATTEMPTS.
        if (!finished && attempts < MAX_ATTEMPTS) {
          console.log('\nKoneksi terputus sebelum terhubung. Mencoba sekali lagi…');
          setTimeout(() => { if (!finished) connectOnce(); }, 3000);
        } else if (!finished) {
          console.log(`\n❌ Gagal terhubung setelah ${MAX_ATTEMPTS} percobaan.`);
          console.log('   Cek koneksi internet dan nomor WA, lalu coba lagi: node pair.cjs');
          finish(1);
        }
      }
    });
  }

  await connectOnce();
}

startPairing().catch((error) => {
  console.error(`❌ Fatal: ${error.message || error}`);
  process.exit(1);
});

