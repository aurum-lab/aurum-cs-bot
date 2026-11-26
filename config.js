// Configuration
// Bot membaca file ini saat start. Restart bot setelah mengubah config.
// File ini ditulis oleh config-cli.js (npm run config) — semua string
// di-escape otomatis supaya \n, kutip, dan emoji aman.
// Jangan commit API key asli ke GitHub.

export default {
  // Tokenobral AI Settings (OPTIONAL - bot tetap jalan tanpa AI)
  // Aktifkan lewat `npm run config` > menu "Atur AI Tokenobral".
  // Beli API key di https://tokenobral.my.id, lalu isi apiKey + model
  // sesuai paket yang dibeli. Model dikosongkan = AI tidak aktif.
  // tokenobral: {
  //   apiKey: "",
  //   baseUrl: "https://api.tokenobral.my.id/v1",
  //   model: "",
  //   temperature: 0.7,
  //   maxTokens: 2048
  // },

  // WhatsApp Settings
  whatsapp: {
    sessionDir: "./data/whatsapp-session",
    pairingNumber: "" // Nomor WA bot untuk pairing (menu 8)
  },

  // Database
  database: {
    path: "./data/toko_roti.db"
  },

  // Bot Settings
  bot: {
    name: "RotiBot",
    welcomeMessage: "Halo! 👋 Selamat datang di Toko Roti kami!\n\nKetik *menu* untuk lihat daftar roti",
    offlineMessage: "Maaf, admin sedang offline.",
    adminNumber: "6281234567890@s.whatsapp.net" // Nomor WA admin
  }
}
