import config from './config.js';
import { getDb } from './database.js';
import { getTemplates } from './templates.js';

// Simple responses when Tokenobral AI is not available
const SIMPLE_RESPONSES = {
  'halo': 'Halo! Selamat datang di Toko Roti kami.\n\nKetik *menu* untuk lihat daftar roti.',
  'hi': 'Halo! Selamat datang di Toko Roti kami.\n\nKetik *menu* untuk lihat daftar roti.',
  'menu': null, // Will be generated dynamically
  'bantuan': '📖 *BANTUAN*\n\nKetik *menu* - Lihat daftar roti\nKetik *[nama roti]* - Lihat detail\nKetik *bantuan* - Bantuan\nKetik *halo* - Sambutan',
  'help': '📖 *BANTUAN*\n\nKetik *menu* - Lihat daftar roti\nKetik *[nama roti]* - Lihat detail\nKetik *bantuan* - Bantuan\nKetik *halo* - Sambutan',
  'harga': 'Untuk melihat harga, ketik *menu* lalu pilih roti yang diinginkan.',
  'stok': 'Untuk cek stok, ketik nama roti yang dicari.',
  'pesanan': 'Untuk melakukan pesanan, silakan hubungi admin langsung.',
  'order': 'Untuk melakukan pesanan, silakan hubungi admin langsung.',
  'terima kasih': 'Sama-sama! Ada yang bisa dibantu lagi?',
  'makasih': 'Sama-sama! Ada yang bisa dibantu lagi?',
};

// Get product list from database
function getProductList() {
  try {
    const db = getDb();
    const results = db.exec('SELECT name, price, category FROM products WHERE is_available = 1 ORDER BY category, name');
    if (results.length === 0) return null;

    let menu = '📋 *DAFTAR PRODUK*\n\n';
    let currentCategory = '';

    for (const row of results[0].values) {
      const [name, price, category] = row;
      if (category !== currentCategory) {
        menu += `\n*${category}:*\n`;
        currentCategory = category;
      }
      menu += `• ${name} - Rp ${price.toLocaleString('id-ID')}\n`;
    }

    menu += '\nKetik *nama roti* untuk lihat detail & foto.';
    return menu;
  } catch (error) {
    return null;
  }
}

// Get product detail from database
function getProductDetail(query) {
  try {
    const db = getDb();
    const results = db.exec(`SELECT name, description, price, stock, category, image_url FROM products WHERE LOWER(name) LIKE LOWER('%${query}%') AND is_available = 1`);

    if (results.length === 0 || results[0].values.length === 0) return null;

    const [name, description, price, stock, category, imageUrl] = results[0].values[0];

    let detail = `🍞 *${name}*\n\n`;
    if (description) detail += `${description}\n\n`;
    detail += `💰 Harga: Rp ${price.toLocaleString('id-ID')}\n`;
    detail += `📦 Stok: ${stock > 0 ? 'Tersedia (' + stock + ')' : 'Habis'}\n`;
    detail += `📁 Kategori: ${category}\n`;

    return { detail, imageUrl };
  } catch (error) {
    return null;
  }
}

// Generate simple response without AI
function generateSimpleResponse(message) {
  const lower = message.toLowerCase().trim();

  // Check exact matches first
  if (SIMPLE_RESPONSES[lower]) {
    return SIMPLE_RESPONSES[lower];
  }

  // Check if it's a product query
  const productDetail = getProductDetail(lower);
  if (productDetail) {
    return productDetail.detail;
  }

  // Check if message contains keywords
  for (const [key, response] of Object.entries(SIMPLE_RESPONSES)) {
    if (lower.includes(key) && response) {
      return response;
    }
  }

  // Default response
  return 'Maaf, saya tidak mengerti.\n\nKetik *menu* untuk lihat daftar roti\nKetik *bantuan* untuk bantuan';
}

// System prompt default — dipakai hanya kalau data/templates.json
// tidak punya systemPrompt. Sumber utama: templates.json (bisa diubah
// lewat `npm run config` atau Admin Panel, tanpa edit kode).
const DEFAULT_SYSTEM_PROMPT = `Kamu adalah asisten customer service untuk toko roti.
Tugasmu adalah membantu pelanggan dengan:
1. Menampilkan menu dan harga roti
2. Membantu proses pemesanan
3. Cek status pesanan
4. Menangani komplain dengan ramah
5. Memberikan rekomendasi roti

Gunakan Bahasa Indonesia yang sopan dan ramah.
Jawab dengan singkat dan jelas.
Jika tidak tahu, arahkan ke admin.`;

function getSystemPrompt() {
  try {
    const templates = getTemplates();
    if (templates.systemPrompt && templates.systemPrompt.trim()) {
      return templates.systemPrompt;
    }
  } catch (e) {
    console.warn('[AI] Gagal baca systemPrompt dari templates.json:', e.message);
  }
  return DEFAULT_SYSTEM_PROMPT;
}

// API key tidak pernah dicetak penuh ke log — hanya 4 karakter terakhir.
export function maskApiKey(apiKey) {
  if (!apiKey) return '(kosong)';
  const tail = apiKey.slice(-4);
  return `****${tail}`;
}

function getTokenobralConfig() {
  const t = config.tokenobral || {};
  return {
    apiKey: (t.apiKey || '').trim(),
    baseUrl: (t.baseUrl || 'https://api.tokenobral.my.id/v1').replace(/\/$/, ''),
    model: (t.model || '').trim(),
    temperature: typeof t.temperature === 'number' ? t.temperature : 0.7,
    maxTokens: typeof t.maxTokens === 'number' ? t.maxTokens : 2048
  };
}

export async function chatWithAI(message, conversationHistory = []) {
  const { apiKey, baseUrl, model, temperature, maxTokens } = getTokenobralConfig();

  // If Tokenobral not configured, use simple response
  if (!apiKey || !model) {
    console.log('[AI] Using simple response (Tokenobral not configured)');
    return generateSimpleResponse(message);
  }

  console.log(`[AI] Mengirim ke Tokenobral: ${baseUrl}/chat/completions`);
  console.log(`[AI] Model: ${model} (key ${maskApiKey(apiKey)})`);

  try {
    const messages = [
      { role: 'system', content: getSystemPrompt() },
      ...conversationHistory,
      { role: 'user', content: message }
    ];

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages,
        temperature,
        max_tokens: maxTokens
      }),
      signal: AbortSignal.timeout(60000)
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[AI] Tokenobral API error ${response.status}:`, errorText);
      throw new Error(`Tokenobral API error: ${response.status} - ${errorText}`);
    }

    // Tokenobral menempelkan data: [DONE] tepat di belakang JSON, jadi response.json() selalu gagal. Ambil objek JSON pertamanya saja.
    const rawText = await response.text();
    const DQ = String.fromCharCode(34); const BS = String.fromCharCode(92);
    const start = rawText.indexOf("{"); let depth = 0; let inStr = false; let esc = false; let end = -1;
    for (let i = start; i < rawText.length; i++) { const ch = rawText[i]; if (inStr) { if (esc) esc = false; else if (ch === BS) esc = true; else if (ch === DQ) inStr = false; continue; } if (ch === DQ) inStr = true; else if (ch === "{") depth++; else if (ch === "}") { depth--; if (depth === 0) { end = i; break; } } }
    const data = JSON.parse(end >= 0 ? rawText.slice(start, end + 1) : rawText);
    const reply = data.choices?.[0]?.message?.content;

    if (!reply) {
      console.error('[AI] Tokenobral response kosong:', JSON.stringify(data).slice(0, 500));
      return 'Maaf, tidak ada respons dari AI.';
    }

    console.log(`[AI] Response: ${reply.substring(0, 100)}...`);
    return reply;

  } catch (error) {
    console.error('[AI] Error:', error.message);

    // Fallback to simple response on error
    console.log('[AI] Falling back to simple response');
    return generateSimpleResponse(message);
  }
}

export async function checkTokenobralConnection() {
  const { apiKey, baseUrl, model } = getTokenobralConfig();

  // If not configured
  if (!apiKey) {
    return {
      connected: false,
      configured: false,
      error: 'Tokenobral not configured. Using simple response mode.'
    };
  }

  console.log(`[AI] Mengecek koneksi Tokenobral: ${baseUrl} (key ${maskApiKey(apiKey)})`);

  try {
    const response = await fetch(`${baseUrl}/models`, {
      headers: { 'Authorization': `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(10000)
    });
    if (response.ok) {
      const data = await response.json();
      const models = (data.data || []).map(m => m.id).filter(Boolean);

      if (!model) {
        console.warn('[AI] API key valid, tapi model belum diisi di config.');
        return {
          connected: true,
          configured: true,
          models,
          modelReady: false,
          message: 'API key valid, tapi model belum diisi. Isi model lewat `npm run config`.'
        };
      }

      const modelExists = models.some(m => m === model);
      if (!modelExists && models.length > 0) {
        console.warn(`[AI] Model "${model}" tidak ada di daftar model Tokenobral!`);
        return {
          connected: true,
          configured: true,
          models,
          modelReady: false,
          message: `Model "${model}" tidak ada di daftar model untuk API key ini.`
        };
      }

      console.log(`[AI] Tokenobral connected. Models: ${models.join(', ')}`);
      return {
        connected: true,
        configured: true,
        models,
        modelReady: true
      };
    }
    const errorText = await response.text().catch(() => '');
    return { connected: false, configured: true, error: `Server responded ${response.status}: ${errorText.slice(0, 200)}` };
  } catch (error) {
    console.error('[AI] Gagal koneksi Tokenobral:', error.message);
    return { connected: false, configured: true, error: error.message };
  }
}

// Export for admin panel
export { generateSimpleResponse, getProductList, getProductDetail };
