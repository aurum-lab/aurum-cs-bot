const fs = require('fs');
const phoneNumber = process.argv[2];

if (!phoneNumber) {
    console.log("❌ Cara pakai: node inject.js 6281234567890");
    process.exit(1);
}

let content = fs.readFileSync('whatsapp.js', 'utf8');

if (content.includes('requestPairingCode')) {
    console.log('⚠️ Kode pairing sudah ada di whatsapp.js, tidak perlu disuntik lagi.');
    process.exit(0);
}

const pairingCode = `
  // === TAMBAHAN KODE PAIRING OTOMATIS ===
  if (!sock.authState.creds.registered) {
      const phoneNumber = '${phoneNumber}';
      setTimeout(async () => {
          try {
              const code = await sock.requestPairingCode(phoneNumber);
              console.log('\\n=========================================');
              console.log('🔑 KODE PAIRING ANDA: ' + code);
              console.log('=========================================\\n');
          } catch (error) {
              console.log('Gagal mendapatkan kode pairing:', error);
          }
      }, 3000);
  }
  // ========================================
`;

const startIdx = content.indexOf('sock = makeWASocket({');
if (startIdx === -1) {
    console.log("❌ Gagal menemukan 'sock = makeWASocket({' di whatsapp.js");
    process.exit(1);
}

const endIdx = content.indexOf('});', startIdx);
if (endIdx === -1) {
    console.log("❌ Gagal menemukan penutup '});' untuk makeWASocket.");
    process.exit(1);
}

const insertPos = endIdx + 3;
const newContent = content.slice(0, insertPos) + '\n' + pairingCode + content.slice(insertPos);

fs.writeFileSync('whatsapp.js', newContent);
console.log('✅ Berhasil menyuntikkan kode pairing ke whatsapp.js!');
