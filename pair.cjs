const makeWASocketModule = require('@whiskeysockets/baileys');
const makeWASocket = makeWASocketModule.default || makeWASocketModule;
const { useMultiFileAuthState, DisconnectReason } = makeWASocketModule;
const pino = require('pino');

async function startPairing() {
    const { state, saveCreds } = await useMultiFileAuthState('session');
    
    const sock = makeWASocket({
        auth: state,
        printQRInTerminal: false,
        logger: pino({ level: 'silent' }),
        browser: ['Ubuntu', 'Chrome', '22.04.4']
    });

    sock.ev.on('creds.update', saveCreds);

    if (!sock.authState.creds.registered) {
        const phoneNumber = '6283834379488'; // Nomor Anda
        setTimeout(async () => {
            try {
                const code = await sock.requestPairingCode(phoneNumber);
                console.log(`\n=========================================`);
                console.log(`🔑 KODE PAIRING ANDA: ${code}`);
                console.log(`=========================================\n`);
                console.log(`Segera masukkan kode ini di WhatsApp HP Anda!`);
            } catch (error) {
                console.log("Gagal mendapatkan kode pairing:", error);
            }
        }, 3000);
    }

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'close') {
            const shouldReconnect = (lastDisconnect?.error)?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('Koneksi terputus. Mencoba reconnect...');
            if (shouldReconnect) startPairing();
        } else if (connection === 'open') {
            console.log('\n✅ WhatsApp BERHASIL terhubung!');
            console.log('Sesi telah disimpan. Anda bisa menekan Ctrl+C sekarang.');
        }
    });
}

startPairing();
