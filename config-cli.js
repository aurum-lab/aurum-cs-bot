// config-cli.js — Setting Config Bot lewat Termux (tanpa localhost, tanpa browser)
// Jalankan: npm run config
// Bahasa Indonesia. ESM, Node >= 18, tanpa dependency baru.
// Hanya memakai readline/promises + fs + fetch bawaan Node.
//
// CARA KERJA (perbaikan bug split-brain):
// Setting bot tersebar di 3 file yang dulu tidak sinkron:
//   - config.js           -> dibaca index.js, ai.js, whatsapp.js, database.js
//   - data/templates.json -> dibaca index.js untuk welcome/offline/tag
//   - data/settings.json  -> ditulis Admin Panel, TAPI tidak pernah dibaca bot
// CLI ini menulis ke file yang BENAR-BENAR dibaca bot (config.js +
// templates.json), lalu menyinkronkan settings.json supaya Admin Panel
// dan CLI sepakat. Ubah setting di sini = langsung berlaku saat bot
// di-restart. Admin Panel localhost:2020 sekarang opsional.
//
// AI memakai Tokenobral (https://api.tokenobral.my.id/v1).
// API key hanya disimpan di config.js — tidak pernah di settings.json
// dan tidak pernah dicetak penuh ke layar/log (hanya **** + 4 digit akhir).

import { createInterface } from 'readline/promises';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import config from './config.js';
import { getTemplates } from './templates.js';
import { initDatabase, getDb, saveDatabase, closeDatabase } from './database.js';
import { getAllProducts } from './products.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const CONFIG_FILE = join(__dirname, 'config.js');
const TEMPLATES_FILE = join(__dirname, 'data/templates.json');
const SETTINGS_FILE = join(__dirname, 'data/settings.json');
const DEFAULT_BASE_URL = 'https://api.tokenobral.my.id/v1';

// Mode input terpipa (mis. printf ... | node config-cli.js, dipakai untuk tes):
// readline menutup interface begitu stdin mencapai EOF, sehingga pertanyaan
// ke-2 dst. bisa hilang. Karena itu, kalau stdin bukan terminal, seluruh
// stdin dibaca dulu ke antrean baris, lalu ask() mengambil dari antrean.
// Di Termux (terminal asli) perilaku normal readline dipakai.
class EOFError extends Error {}
const PIPED = !process.stdin.isTTY;
let pipedLines = [];
if (PIPED) {
  try {
    const data = readFileSync(0, 'utf8');
    pipedLines = data.split(/\r?\n/);
    if (pipedLines.length > 0 && pipedLines[pipedLines.length - 1] === '') pipedLines.pop();
  } catch {
    pipedLines = [];
  }
}
let rl = PIPED ? null : createInterface({ input: process.stdin, output: process.stdout });
let dbReady = false;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const state = {
  botName: config.bot?.name || 'RotiBot',
  // adminNumber disimpan sebagai digit saja di state (tanpa suffix);
  // di config.js ditulis lengkap 628...@s.whatsapp.net
  adminNumber: (config.bot?.adminNumber || '').replace('@s.whatsapp.net', '').replace(/\D/g, ''),
  sessionDir: config.whatsapp?.sessionDir || './data/whatsapp-session',
  // Nomor WA bot untuk kode pairing (menu 8); kosong = ditanya saat pairing.
  pairingNumber: (config.whatsapp?.pairingNumber || '').replace(/\D/g, ''),
  dbPath: config.database?.path || './data/toko_roti.db',
  welcome: '',
  offline: '',
  templates: null,
  ai: {
    enabled: Boolean(config.tokenobral),
    apiKey: config.tokenobral?.apiKey || '',
    baseUrl: config.tokenobral?.baseUrl || DEFAULT_BASE_URL,
    model: config.tokenobral?.model || '',
    temperature: typeof config.tokenobral?.temperature === 'number' ? config.tokenobral.temperature : 0.7,
    maxTokens: typeof config.tokenobral?.maxTokens === 'number' ? config.tokenobral.maxTokens : 2048
  }
};

function loadTemplates() {
  mkdirSync(join(__dirname, 'data'), { recursive: true });
  const existed = existsSync(TEMPLATES_FILE);
  const templates = getTemplates(); // membuat file default kalau belum ada
  state.templates = templates;
  if (!existed) {
    // File baru dibuat dari default templates.js — pertahankan nilai
    // welcome/offline yang sudah ada di config.js (bukan default template).
    templates.welcome = config.bot?.welcomeMessage || templates.welcome;
    templates.offline = config.bot?.offlineMessage || templates.offline;
    writeFileSync(TEMPLATES_FILE, JSON.stringify(templates, null, 2));
  }
  // Sumber kebenaran untuk pesan: templates.json (itu yang dibaca bot).
  state.welcome = templates.welcome || '';
  state.offline = templates.offline || '';
}

// ---------------------------------------------------------------------------
// Penulisan file (selalu bertiga, supaya tidak split-brain lagi)
// ---------------------------------------------------------------------------
function renderConfigJs() {
  const s = (v) => JSON.stringify(v);
  const ai = state.ai;
  const tokenobralBlock = ai.enabled
    ? `  // Tokenobral AI Settings (OPTIONAL - bot tetap jalan tanpa AI)\n` +
      `  // Beli API key di https://tokenobral.my.id\n` +
      `  tokenobral: {\n` +
      `    apiKey: ${s(ai.apiKey)},\n` +
      `    baseUrl: ${s(ai.baseUrl)},\n` +
      `    model: ${s(ai.model)},\n` +
      `    temperature: ${ai.temperature},\n` +
      `    maxTokens: ${ai.maxTokens}\n` +
      `  },\n`
    : `  // Tokenobral AI Settings (OPTIONAL - bot tetap jalan tanpa AI)\n` +
      `  // Aktifkan lewat \`npm run config\` > menu "Atur AI Tokenobral".\n` +
      `  // Beli API key di https://tokenobral.my.id, lalu isi apiKey + model\n` +
      `  // sesuai paket yang dibeli. Model dikosongkan = AI tidak aktif.\n` +
      `  // tokenobral: {\n` +
      `  //   apiKey: ${s(ai.apiKey)},\n` +
      `  //   baseUrl: ${s(ai.baseUrl)},\n` +
      `  //   model: ${s(ai.model)},\n` +
      `  //   temperature: ${ai.temperature},\n` +
      `  //   maxTokens: ${ai.maxTokens}\n` +
      `  // },\n`;

  return `// Configuration
// Bot membaca file ini saat start. Restart bot setelah mengubah config.
// File ini ditulis oleh config-cli.js (npm run config) — semua string
// di-escape otomatis supaya \\n, kutip, dan emoji aman.
// Jangan commit API key asli ke GitHub.

export default {
${tokenobralBlock}
  // WhatsApp Settings
  whatsapp: {
    sessionDir: ${s(state.sessionDir)},
    pairingNumber: ${s(state.pairingNumber)} // Nomor WA bot untuk pairing (menu 8)
  },

  // Database
  database: {
    path: ${s(state.dbPath)}
  },

  // Bot Settings
  bot: {
    name: ${s(state.botName)},
    welcomeMessage: ${s(state.welcome)},
    offlineMessage: ${s(state.offline)},
    adminNumber: ${s(state.adminNumber + '@s.whatsapp.net')} // Nomor WA admin
  }
}
`;
}

function saveConfig() {
  writeFileSync(CONFIG_FILE, renderConfigJs());
}

function saveTemplates() {
  state.templates.welcome = state.welcome;
  state.templates.offline = state.offline;
  writeFileSync(TEMPLATES_FILE, JSON.stringify(state.templates, null, 2));
}

function syncSettings() {
  // Mirror untuk Admin Panel. TIDAK menyimpan apiKey di sini.
  const settings = {
    adminNumber: state.adminNumber,
    botName: state.botName,
    pairingNumber: state.pairingNumber,
    tokenobralBaseUrl: state.ai.baseUrl,
    tokenobralModel: state.ai.model,
    temperature: state.ai.temperature
  };
  writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
}

function saveAll() {
  saveConfig();
  saveTemplates();
  syncSettings();
}

// ---------------------------------------------------------------------------
// Helper input
// ---------------------------------------------------------------------------
async function ask(question) {
  if (PIPED) {
    process.stdout.write(question);
    if (pipedLines.length === 0) throw new EOFError('stdin habis');
    const line = pipedLines.shift();
    process.stdout.write(line + '\n'); // echo seperti terminal
    return line.trim();
  }
  try {
    return (await rl.question(question)).trim();
  } catch (e) {
    if (e && e.code === 'ERR_USE_AFTER_CLOSE') throw new EOFError('stdin ditutup');
    throw e;
  }
}

function maskApiKey(apiKey) {
  if (!apiKey) return '(kosong)';
  return `****${apiKey.slice(-4)}`;
}

// Input API key tanpa menampilkan karakter yang diketik (mode terminal).
// Kalau stdin bukan terminal (mis. input terpipa saat tes), pakai tanya biasa.
async function askHidden(question) {
  if (PIPED || !process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
    return ask(question);
  }
  rl.close();
  process.stdout.write(question);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  const value = await new Promise((resolve) => {
    let buf = '';
    const onData = (chunk) => {
      for (const ch of chunk.toString('utf8')) {
        if (ch === '\r' || ch === '\n') {
          process.stdin.removeListener('data', onData);
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdout.write('\n');
          resolve(buf);
          return;
        }
        if (ch === '\u0003') { // Ctrl+C
          process.stdin.setRawMode(false);
          process.exit(130);
        }
        if (ch === '\u007f' || ch === '\b') {
          if (buf.length > 0) { buf = buf.slice(0, -1); process.stdout.write('\b \b'); }
          continue;
        }
        if (ch < ' ') continue;
        buf += ch;
        process.stdout.write('*');
      }
    };
    process.stdin.on('data', onData);
  });
  rl = createInterface({ input: process.stdin, output: process.stdout });
  return value.trim();
}

// Baca teks multi-baris. Akhiri dengan baris kosong atau ketik SELESAI.
// Mengembalikan null kalau pengguna langsung Enter (batal / pertahankan).
async function askMultiline(judul, current) {
  console.log(`\n${judul}`);
  console.log('--- isi sekarang ---');
  console.log(current || '(kosong)');
  console.log('--- ketik isi baru (baris kosong atau SELESAI untuk selesai, langsung Enter untuk batal) ---');
  console.log('    Tips: ketik \\n di dalam baris untuk baris baru / baris kosong.');
  const lines = [];
  for (;;) {
    const line = await ask('');
    if (line.trim() === '' || line.trim().toUpperCase() === 'SELESAI') break;
    lines.push(line);
  }
  if (lines.length === 0) return null;
  // Dukung urutan literal \\n supaya paragraf (baris kosong) bisa diketik
  // dalam satu baris — baris kosong tidak bisa diketik langsung karena
  // baris kosong berarti "selesai".
  return lines.join('\n').replace(/\\n/g, '\n');
}

function validAdminNumber(input) {
  let digits = (input || '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = '62' + digits.slice(1); // 0812... -> 62812...
  if (!/^\d+$/.test(digits)) return null;
  if (!digits.startsWith('62')) return null;
  if (digits.length < 10 || digits.length > 15) return null;
  return digits;
}

async function ensureDb() {
  if (!dbReady) {
    await initDatabase();
    dbReady = true;
  }
}

// ---------------------------------------------------------------------------
// Tokenobral
// ---------------------------------------------------------------------------
async function fetchModels(baseUrl, apiKey) {
  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/models`, {
      headers: { 'Authorization': `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { ok: false, error: `HTTP ${res.status}: ${text.slice(0, 200)}` };
    }
    const data = await res.json();
    const models = (data.data || []).map(m => m.id).filter(Boolean);
    return { ok: true, models };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function testTokenobral() {
  console.log('\n--- Tes Koneksi Tokenobral ---');
  if (!state.ai.apiKey) {
    console.log('❌ Tokenobral tidak dikonfigurasi: API key masih kosong.');
    console.log('   Isi API key dulu di menu "Atur AI Tokenobral".');
    return;
  }
  console.log(`Base URL : ${state.ai.baseUrl}`);
  console.log(`API key  : ${maskApiKey(state.ai.apiKey)}`);
  console.log(`Model    : ${state.ai.model || '(belum diisi)'}`);
  const result = await fetchModels(state.ai.baseUrl, state.ai.apiKey);
  if (!result.ok) {
    console.log(`❌ Tidak terhubung: ${result.error}`);
    console.log('   Cek API key dan koneksi internet, lalu coba lagi.');
    return;
  }
  console.log('✅ Terhubung ke Tokenobral!');
  if (result.models.length > 0) {
    console.log('Model tersedia untuk API key ini:');
    result.models.forEach(m => console.log(`  - ${m}`));
    if (state.ai.model && !result.models.includes(state.ai.model)) {
      console.log(`⚠️  Model yang kamu isi ("${state.ai.model}") tidak ada di daftar di atas.`);
    }
  } else {
    console.log('(Server tidak mengembalikan daftar model.)');
  }
}

// Pilih model: coba ambil daftar dari server, kalau gagal isi manual.
// Model TIDAK ditebak — diisi sesuai paket API key Tokenobral yang dibeli.
async function chooseModel() {
  if (state.ai.apiKey) {
    console.log('Mengambil daftar model dari Tokenobral...');
    const result = await fetchModels(state.ai.baseUrl, state.ai.apiKey);
    if (result.ok && result.models.length > 0) {
      console.log('Model tersedia untuk API key ini:');
      result.models.forEach((m, i) => console.log(`  ${i + 1}. ${m}`));
      console.log('  0. Isi manual');
      const choice = await ask('Pilih nomor model (0 = isi manual): ');
      const n = parseInt(choice, 10);
      if (!isNaN(n) && n >= 1 && n <= result.models.length) {
        return result.models[n - 1];
      }
      if (choice !== '0' && choice !== '') {
        console.log('Pilihan tidak valid, isi manual.');
      }
    } else {
      console.log(`Daftar model tidak bisa diambil (${result.error || 'kosong'}). Isi manual.`);
    }
  }
  console.log('Isi nama model sesuai paket API key Tokenobral yang dibeli');
  console.log('(lihat daftar model di https://tokenobral.my.id — jangan mengarang nama model).');
  const manual = await ask('Nama model (kosong = batal): ');
  return manual || null;
}

// ---------------------------------------------------------------------------
// Menu 1 — Lihat config
// ---------------------------------------------------------------------------
async function menuLihatConfig() {
  await ensureDb();
  const products = getAllProducts();
  console.log('\n========== CONFIG SAAT INI ==========');
  console.log(`Nama bot        : ${state.botName}`);
  console.log(`Nomor admin WA  : ${state.adminNumber} (${state.adminNumber}@s.whatsapp.net)`);
  console.log(`Nomor pairing WA: ${state.pairingNumber || '(belum diisi — akan ditanya saat pairing)'}`);
  console.log(`Pesan sambutan  :\n${state.welcome}`);
  console.log(`Pesan offline   :\n${state.offline}`);
  console.log(`AI Tokenobral   : ${state.ai.enabled ? 'AKTIF' : 'MATI'}`);
  console.log(`  Base URL      : ${state.ai.baseUrl}`);
  console.log(`  Model         : ${state.ai.model || '(belum diisi)'}`);
  console.log(`  API key       : ${maskApiKey(state.ai.apiKey)}`);
  console.log(`  Temperature   : ${state.ai.temperature}`);
  console.log(`  Max tokens    : ${state.ai.maxTokens}`);
  console.log(`Jumlah produk   : ${products.length}`);
  console.log('=====================================');
  console.log('Catatan: perubahan berlaku setelah bot di-restart (npm start).');
}

// ---------------------------------------------------------------------------
// Menu 2 — Nama bot + nomor admin
// ---------------------------------------------------------------------------
async function menuNamaAdmin() {
  console.log('\n--- Ubah Nama Bot + Nomor Admin WA ---');
  console.log(`Nama sekarang  : ${state.botName}`);
  const name = await ask('Nama bot baru (kosong = tidak berubah): ');
  console.log(`Nomor sekarang : ${state.adminNumber}`);
  const number = await ask('Nomor admin baru, diawali 62 (kosong = tidak berubah): ');
  let newNumber = state.adminNumber;
  if (number) {
    const valid = validAdminNumber(number);
    if (!valid) {
      console.log('❌ Nomor tidak valid. Harus hanya digit, diawali 62, panjang 10-15 digit.');
      console.log('   Contoh: 6281234567890 (boleh juga ketik 081234567890, otomatis jadi 62...).');
      return;
    }
    newNumber = valid;
  }
  if (!name && !number) {
    console.log('Tidak ada yang diubah.');
    return;
  }
  if (name) state.botName = name;
  state.adminNumber = newNumber;
  saveAll();
  console.log('✅ Tersimpan.');
  console.log(`   Nama bot: ${state.botName}`);
  console.log(`   Nomor admin: ${state.adminNumber}@s.whatsapp.net`);
  console.log('   (config.js + data/settings.json sudah sinkron. Restart bot agar berlaku.)');
}

// ---------------------------------------------------------------------------
// Menu 3 — Pesan sambutan & offline
// ---------------------------------------------------------------------------
async function menuPesan() {
  console.log('\n--- Ubah Pesan Sambutan & Pesan Offline ---');
  console.log('Pesan ini disimpan ke data/templates.json (yang dibaca bot),');
  console.log('dan disinkronkan ke config.js.');
  const welcome = await askMultiline('PESAN SAMBUTAN:', state.welcome);
  if (welcome !== null) {
    state.welcome = welcome;
    console.log('✅ Pesan sambutan diubah.');
  } else {
    console.log('Pesan sambutan tidak diubah.');
  }
  const offline = await askMultiline('PESAN OFFLINE:', state.offline);
  if (offline !== null) {
    state.offline = offline;
    console.log('✅ Pesan offline diubah.');
  } else {
    console.log('Pesan offline tidak diubah.');
  }
  if (welcome !== null || offline !== null) saveAll();
}

// ---------------------------------------------------------------------------
// Menu 4 — AI Tokenobral
// ---------------------------------------------------------------------------
async function menuAI() {
  for (;;) {
    console.log('\n--- Atur AI Tokenobral ---');
    console.log(`Status     : ${state.ai.enabled ? 'AKTIF ✅' : 'MATI ❌'}`);
    console.log(`API key    : ${maskApiKey(state.ai.apiKey)}`);
    console.log(`Base URL   : ${state.ai.baseUrl}`);
    console.log(`Model      : ${state.ai.model || '(belum diisi)'}`);
    console.log(`Temperature: ${state.ai.temperature}`);
    console.log('  1. Aktifkan AI');
    console.log('  2. Matikan AI (hapus blok tokenobral dari config.js)');
    console.log('  3. Isi/ubah API key');
    console.log('  4. Ubah Base URL');
    console.log('  5. Ubah model');
    console.log('  6. Ubah temperature');
    console.log('  7. Tes koneksi Tokenobral');
    console.log('  0. Kembali');
    const choice = await ask('Pilih: ');
    if (choice === '0') return;
    if (choice === '1') {
      if (!state.ai.apiKey) {
        console.log('API key masih kosong — isi dulu.');
        const key = await askHidden('API key Tokenobral (kosong = batal): ');
        if (!key) { console.log('Dibatalkan.'); continue; }
        state.ai.apiKey = key;
      }
      if (!state.ai.model) {
        console.log('Model masih kosong — pilih model dulu.');
        const model = await chooseModel();
        if (!model) { console.log('Dibatalkan, AI belum diaktifkan.'); continue; }
        state.ai.model = model;
      }
      state.ai.enabled = true;
      saveAll();
      console.log(`✅ AI diaktifkan (model: ${state.ai.model}, key ${maskApiKey(state.ai.apiKey)}).`);
      console.log('   Restart bot agar berlaku.');
    } else if (choice === '2') {
      state.ai.enabled = false;
      saveAll();
      console.log('✅ AI dimatikan. Blok tokenobral dihapus dari config.js (nilai tersimpan sebagai komentar).');
      console.log('   Bot jalan mode simple. API key & model tetap tersimpan untuk diaktifkan lagi nanti.');
    } else if (choice === '3') {
      console.log(`API key sekarang: ${maskApiKey(state.ai.apiKey)}`);
      const key = await askHidden('API key Tokenobral baru (kosong = batal): ');
      if (!key) { console.log('Dibatalkan.'); continue; }
      state.ai.apiKey = key;
      saveAll();
      console.log(`✅ API key tersimpan (${maskApiKey(key)}). Key lengkap tidak pernah ditampilkan.`);
    } else if (choice === '4') {
      const url = await ask(`Base URL baru [${state.ai.baseUrl}]: `);
      if (!url) continue;
      if (!/^https?:\/\//.test(url)) {
        console.log('❌ Base URL harus diawali http:// atau https://');
        continue;
      }
      state.ai.baseUrl = url.replace(/\/$/, '');
      saveAll();
      console.log(`✅ Base URL diubah: ${state.ai.baseUrl}`);
    } else if (choice === '5') {
      const model = await chooseModel();
      if (!model) { console.log('Dibatalkan.'); continue; }
      state.ai.model = model;
      saveAll();
      console.log(`✅ Model diubah: ${state.ai.model}`);
    } else if (choice === '6') {
      const raw = await ask(`Temperature 0-2 [${state.ai.temperature}]: `);
      if (!raw) continue;
      const temp = parseFloat(raw);
      if (isNaN(temp) || temp < 0 || temp > 2) {
        console.log('❌ Temperature harus angka 0 sampai 2.');
        continue;
      }
      state.ai.temperature = temp;
      saveAll();
      console.log(`✅ Temperature diubah: ${state.ai.temperature}`);
    } else if (choice === '7') {
      await testTokenobral();
    } else {
      console.log('Pilihan tidak dikenal.');
    }
  }
}

// ---------------------------------------------------------------------------
// Menu 5 — Template tag
// ---------------------------------------------------------------------------
const TAG_KEYS = ['#order', '#komplain', '#info', '#promo', '#stok'];

async function menuTemplateTag() {
  console.log('\n--- Edit Template Tag ---');
  const tags = state.templates.tags || {};
  TAG_KEYS.forEach((tag, i) => {
    const t = tags[tag];
    console.log(`  ${i + 1}. ${tag} — ${t ? t.name : '(belum ada)'}`);
  });
  console.log('  0. Kembali');
  const choice = await ask('Pilih tag: ');
  if (choice === '0') return;
  const n = parseInt(choice, 10);
  if (isNaN(n) || n < 1 || n > TAG_KEYS.length) {
    console.log('Pilihan tidak valid.');
    return;
  }
  const tag = TAG_KEYS[n - 1];
  const current = tags[tag];
  if (!current) {
    console.log(`Tag ${tag} belum ada di templates.json.`);
    return;
  }
  const baru = await askMultiline(`TEMPLATE ${tag} (${current.name}):`, current.template);
  if (baru === null) {
    console.log('Tidak diubah.');
    return;
  }
  // Hanya isi template yang diubah — tag lain, nama, dan autoReply dipertahankan.
  state.templates.tags[tag] = { ...current, template: baru };
  saveAll();
  console.log(`✅ Template ${tag} tersimpan ke data/templates.json (dan config.js ikut sinkron).`);
}

// ---------------------------------------------------------------------------
// Menu 6 — Produk
// ---------------------------------------------------------------------------
function tampilProduk(products) {
  if (products.length === 0) {
    console.log('(belum ada produk)');
    return;
  }
  console.log('\nID  | Nama | Harga | Stok | Kategori');
  console.log('----|------|-------|------|----------');
  for (const p of products) {
    console.log(`${p.id} | ${p.name} | Rp ${p.price.toLocaleString('id-ID')} | ${p.stock} | ${p.category || '-'}`);
  }
}

async function menuProduk() {
  await ensureDb();
  for (;;) {
    const products = getAllProducts();
    console.log('\n--- Kelola Produk ---');
    tampilProduk(products);
    console.log('\n  1. Tambah produk');
    console.log('  2. Ubah harga');
    console.log('  3. Ubah stok');
    console.log('  4. Hapus produk');
    console.log('  0. Kembali');
    const choice = await ask('Pilih: ');
    if (choice === '0') return;
    if (choice === '1') {
      const name = await ask('Nama produk: ');
      if (!name) { console.log('Nama wajib diisi.'); continue; }
      const description = await ask('Deskripsi (boleh kosong): ');
      const priceRaw = await ask('Harga (Rp, angka saja): ');
      const price = parseInt(priceRaw.replace(/\D/g, ''), 10);
      if (isNaN(price) || price < 0) { console.log('❌ Harga harus angka.'); continue; }
      const stockRaw = await ask('Stok (angka): ');
      const stock = parseInt(stockRaw.replace(/\D/g, ''), 10);
      if (isNaN(stock) || stock < 0) { console.log('❌ Stok harus angka.'); continue; }
      const category = (await ask('Kategori [ROTI]: ')) || 'ROTI';
      const imageUrl = await ask('URL foto (boleh kosong): ');
      const db = getDb();
      db.run(
        'INSERT INTO products (name, description, price, stock, category, image_url) VALUES (?, ?, ?, ?, ?, ?)',
        [name, description || null, price, stock, category, imageUrl || null]
      );
      saveDatabase();
      console.log(`✅ Produk "${name}" ditambahkan (Rp ${price.toLocaleString('id-ID')}, stok ${stock}).`);
    } else if (choice === '2' || choice === '3') {
      const idRaw = await ask('ID produk: ');
      const id = parseInt(idRaw, 10);
      const product = products.find(p => p.id === id);
      if (!product) { console.log('❌ Produk tidak ditemukan.'); continue; }
      if (choice === '2') {
        const priceRaw = await ask(`Harga baru untuk "${product.name}" (sekarang Rp ${product.price.toLocaleString('id-ID')}): `);
        const price = parseInt(priceRaw.replace(/\D/g, ''), 10);
        if (isNaN(price) || price < 0) { console.log('❌ Harga harus angka.'); continue; }
        getDb().run('UPDATE products SET price = ? WHERE id = ?', [price, id]);
        saveDatabase();
        console.log(`✅ Harga "${product.name}" diubah jadi Rp ${price.toLocaleString('id-ID')}.`);
      } else {
        const stockRaw = await ask(`Stok baru untuk "${product.name}" (sekarang ${product.stock}): `);
        const stock = parseInt(stockRaw.replace(/\D/g, ''), 10);
        if (isNaN(stock) || stock < 0) { console.log('❌ Stok harus angka.'); continue; }
        getDb().run('UPDATE products SET stock = ? WHERE id = ?', [stock, id]);
        saveDatabase();
        console.log(`✅ Stok "${product.name}" diubah jadi ${stock}.`);
      }
    } else if (choice === '4') {
      const idRaw = await ask('ID produk yang dihapus: ');
      const id = parseInt(idRaw, 10);
      const product = products.find(p => p.id === id);
      if (!product) { console.log('❌ Produk tidak ditemukan.'); continue; }
      const confirm = await ask(`Hapus "${product.name}" (Rp ${product.price.toLocaleString('id-ID')})? Ketik YA untuk hapus: `);
      if (confirm.toUpperCase() !== 'YA') { console.log('Dibatalkan.'); continue; }
      getDb().run('DELETE FROM products WHERE id = ?', [id]);
      saveDatabase();
      console.log(`✅ Produk "${product.name}" dihapus.`);
    } else {
      console.log('Pilihan tidak dikenal.');
    }
  }
}

// ---------------------------------------------------------------------------
// Menu 7 — Tes koneksi Tokenobral
// ---------------------------------------------------------------------------
async function menuTes() {
  await testTokenobral();
}

// ---------------------------------------------------------------------------
// Menu 8 — Nomor WA bot untuk pairing
// ---------------------------------------------------------------------------
async function menuPairing() {
  console.log('\n--- Atur Nomor WA Bot untuk Pairing ---');
  console.log('Nomor ini dipakai `node pair.cjs` / `npm run pair` saat');
  console.log('menghubungkan bot ke WhatsApp lewat kode pairing.');
  console.log(`Nomor sekarang : ${state.pairingNumber || '(belum diisi)'}`);
  const input = await ask('Nomor WA bot, diawali 62 ("-" = hapus, kosong = tidak berubah): ');
  if (!input) {
    console.log('Tidak diubah.');
    return;
  }
  if (input === '-') {
    state.pairingNumber = '';
    saveAll();
    console.log('✅ Nomor pairing dihapus. Pairing nanti akan menanyakannya lagi.');
    return;
  }
  const valid = validAdminNumber(input);
  if (!valid) {
    console.log('❌ Nomor tidak valid. Harus hanya digit, diawali 62, panjang 10-15 digit.');
    console.log('   Contoh: 6281234567890 (boleh juga ketik 081234567890, otomatis jadi 62...).');
    return;
  }
  state.pairingNumber = valid;
  saveAll();
  console.log('✅ Tersimpan.');
  console.log(`   Nomor pairing: ${state.pairingNumber}`);
  console.log('   (config.js + data/settings.json sudah sinkron. Pairing: npm run pair)');
}

// ---------------------------------------------------------------------------
// Menu utama
// ---------------------------------------------------------------------------
async function main() {
  loadTemplates();
  // Sinkronisasi awal: kalau settings.json belum ada, buat dari config.js
  // supaya ketiga file sepakat sejak awal.
  if (!existsSync(SETTINGS_FILE)) syncSettings();

  console.log('\n🍞 Aurum CS Bot — Setting Config (Termux, tanpa localhost)');
  console.log(`Bot: ${state.botName} | Admin: ${state.adminNumber} | AI: ${state.ai.enabled ? 'Tokenobral AKTIF' : 'MATI (mode simple)'}`);
  console.log('Perubahan berlaku setelah bot di-restart (npm start).');

  try {
    for (;;) {
      console.log('\n========== MENU ==========');
      console.log('  1. Lihat config saat ini');
      console.log('  2. Ubah nama bot + nomor admin WA');
      console.log('  3. Ubah pesan sambutan & pesan offline');
      console.log('  4. Atur AI Tokenobral');
      console.log('  5. Edit template tag (#order/#komplain/#info/#promo/#stok)');
      console.log('  6. Kelola produk');
      console.log('  7. Tes koneksi Tokenobral');
      console.log('  8. Atur nomor WA bot untuk pairing');
      console.log('  0. Keluar');
      const choice = await ask('Pilih menu (0-8): ');
      try {
        if (choice === '0') break;
        else if (choice === '1') await menuLihatConfig();
        else if (choice === '2') await menuNamaAdmin();
        else if (choice === '3') await menuPesan();
        else if (choice === '4') await menuAI();
        else if (choice === '5') await menuTemplateTag();
        else if (choice === '6') await menuProduk();
        else if (choice === '7') await menuTes();
        else if (choice === '8') await menuPairing();
        else console.log('Pilihan tidak dikenal, ketik angka 0-8.');
      } catch (e) {
        if (e instanceof EOFError) throw e;
        console.log(`❌ Terjadi kesalahan: ${e.message}`);
      }
    }
  } catch (e) {
    if (!(e instanceof EOFError)) throw e;
    console.log('\n(Input selesai, keluar.)');
  }

  if (dbReady) {
    try { closeDatabase(); } catch { /* abaikan */ }
  }
  console.log('\n👋 Selesai. Jangan lupa restart bot (npm start) agar perubahan berlaku.');
  if (rl) rl.close();
}

main().catch((e) => {
  console.error('❌ Fatal:', e);
  process.exit(1);
});
