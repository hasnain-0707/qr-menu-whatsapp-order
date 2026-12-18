// QR Menu + WhatsApp Order — Node.js + Express backend
// Data aik JSON file mein save hota hai: server/data/db.json
// Koi database, koi .env setup nahi chahiye. Sirf `npm run dev` chalao.

import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
// Vercel par project folder read-only hota hai, sirf /tmp mein likh sakte hain.
// Note: Vercel ka /tmp temporary hai — menu/orders wahan permanent save nahi
// hote, function restart/redeploy par data reset ho sakta hai.
const IS_VERCEL = process.env.VERCEL === '1';
const DATA_DIR = IS_VERCEL ? '/tmp/qr-menu-data' : path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PORT = process.env.PORT || 5000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';

// Official WhatsApp Business API (Meta Cloud API) — order khud restaurant ke
// WhatsApp par chala jata hai, customer ko WhatsApp kholna nahi padta.
// Ye values environment variables mein set hoti hain (Vercel/hosting settings),
// code mein kabhi nahi likhte. Setup guide README mein hai.
const WA_TOKEN = process.env.WHATSAPP_TOKEN || '';
const WA_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
const WA_NOTIFY_NUMBER = (process.env.WHATSAPP_NOTIFY_NUMBER || '').replace(/[^\d]/g, '');
const WA_TEMPLATE_NAME = process.env.WHATSAPP_TEMPLATE_NAME || 'new_order';
const WA_TEMPLATE_LANG = process.env.WHATSAPP_TEMPLATE_LANG || 'en';
const WA_API_VERSION = process.env.WHATSAPP_API_VERSION || 'v23.0';
const whatsappApiConfigured = () => !!(WA_TOKEN && WA_PHONE_NUMBER_ID);

const emptyDb = () => ({
  settings: { name: '', tagline: '', address: '', whatsapp: '', deliveryFee: 0 },
  items: [],
  orders: [],
  seededDemo: false,
});

// Demo menu ke sath pehli dafa website khulti hai, taake menu khaali na lage.
// Admin se naam, tagline, WhatsApp number aur items badal/delete kar sakte hain.
// seededDemo flag ki wajah se demo menu sirf aik dafa load hota hai —
// Admin se saara menu delete karne ke baad ye dobara nahi aata.
function demoDb() {
  return {
    settings: {
      name: 'Example Restaurant',
      tagline: 'Fresh, Garam aur Mazedaar — Har Bite Mein Zaiqa!',
      address: '',
      whatsapp: '',
      deliveryFee: 150,
    },
    items: EXAMPLE_ITEMS.map((i) => ({ id: uid(), photo: '', available: true, ...i })),
    orders: [],
    seededDemo: true,
  };
}

// ---------- JSON file database ----------
function loadDb() {
  try {
    if (!fs.existsSync(DB_FILE)) {
      const db = demoDb();
      try { saveDb(db); } catch { /* Vercel /tmp na likha jaye to memory se chalega */ }
      return db;
    }
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    const base = emptyDb();
    const db = {
      settings: { ...base.settings, ...(parsed.settings || {}) },
      items: Array.isArray(parsed.items) ? parsed.items : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      seededDemo: parsed.seededDemo === true,
    };
    const bilkulKhaali =
      !db.seededDemo &&
      db.items.length === 0 &&
      db.orders.length === 0 &&
      !String(db.settings.name || '').trim() &&
      !db.settings.whatsapp;
    if (bilkulKhaali) {
      const demo = demoDb();
      try { saveDb(demo); } catch { /* memory se chalega */ }
      return demo;
    }
    if (!db.seededDemo) {
      db.seededDemo = true;
      try { saveDb(db); } catch { /* memory se chalega */ }
    }
    return db;
  } catch (err) {
    console.error('db.json parhne mein masla, demo menu se shuru kar raha hoon:', err.message);
    return demoDb();
  }
}

function saveDb(db) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE); // atomic write — file aadhi nahi likhi jati
}

let db; // EXAMPLE_ITEMS ke baad load hota hai
const persist = () => {
  try {
    saveDb(db);
  } catch (err) {
    // Data file na likhi jaye to request fail na ho — data memory mein rehta hai.
    console.error('Data save nahi ho saka:', err.message);
  }
};
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

// Demo menu — pehli dafa khud load hota hai, Admin ke button se dobara bhi load kar sakte hain.
const EXAMPLE_ITEMS = [
  { name: 'Chicken Biryani', price: 350, category: 'Biryani', description: 'Masaledar chicken biryani, raita aur salad ke sath.', popular: true },
  { name: 'Beef Biryani', price: 450, category: 'Biryani', description: 'Naram beef pieces, khushboodar basmati chawal.', popular: false },
  { name: 'Chicken Karahi (Half)', price: 950, category: 'Karahi', description: 'Desi ghee mein bani fresh chicken karahi, adrak aur hari mirch.', popular: true },
  { name: 'Mutton Karahi (Half)', price: 1650, category: 'Karahi', description: 'Slow-cooked mutton, tamatar aur kali mirch ka zaiqa.', popular: false },
  { name: 'Chicken Tikka', price: 320, category: 'BBQ', description: 'Angaaron par bhuna hua tikka, chatni aur pyaaz ke sath.', popular: true },
  { name: 'Seekh Kebab (4 pcs)', price: 480, category: 'BBQ', description: 'Beef seekh kebab, naan ke sath best.', popular: false },
  { name: 'Zinger Burger', price: 420, category: 'Fast Food', description: 'Crispy chicken fillet, cheese aur special sauce.', popular: true },
  { name: 'Loaded Fries', price: 380, category: 'Fast Food', description: 'Cheese sauce, chicken chunks aur jalapenos.', popular: false },
  { name: 'Mint Margarita', price: 180, category: 'Drinks', description: 'Thandi mint aur lemon wali refreshing drink.', popular: false },
  { name: 'Cold Drink (345ml)', price: 90, category: 'Drinks', description: 'Thandi cold drink, khane ke sath.', popular: false },
  { name: 'Gulab Jamun (4 pcs)', price: 220, category: 'Desserts', description: 'Garam garam gulab jamun.', popular: false },
  { name: 'Kulfa Falooda', price: 300, category: 'Desserts', description: 'Kulfa, falooda seviyan aur rooh afza.', popular: true },
];

db = loadDb();

// ---------- App ----------
const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

// Admin protection: agar ADMIN_PASSWORD set hai to admin/mutating
// endpoints par x-admin-password header lazmi hai. Local use mein
// password set na ho to admin khula hai (deploy se pehle set karna).
function requireAdmin(req, res, next) {
  if (!ADMIN_PASSWORD) return next();
  if (req.get('x-admin-password') === ADMIN_PASSWORD) return next();
  return res.status(401).json({ error: 'Admin password ghalat hai ya diya nahi gaya.' });
}

function cleanItem(body, existing = {}) {
  const name = String(body.name ?? existing.name ?? '').trim();
  const price = Number(body.price ?? existing.price);
  if (!name) return { error: 'Item ka naam zaroor likhein.' };
  if (body.price === '' || Number.isNaN(price) || price < 0) {
    return { error: 'Sahi price likhein (masalan 350).' };
  }
  const photo = typeof body.photo === 'string' ? body.photo : existing.photo || '';
  if (photo.length > 2_500_000) {
    return { error: 'Photo bohat bari hai. Chhoti photo lagayein.' };
  }
  return {
    item: {
      id: existing.id || uid(),
      name,
      price,
      category: String(body.category ?? existing.category ?? '').trim() || 'General',
      description: String(body.description ?? existing.description ?? '').trim(),
      photo,
      available: body.available !== undefined ? !!body.available : existing.available !== false,
      popular: body.popular !== undefined ? !!body.popular : !!existing.popular,
    },
  };
}

// ---------- Public API ----------
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'qr-menu-whatsapp-order',
    adminProtected: !!ADMIN_PASSWORD,
    whatsappApiConfigured: whatsappApiConfigured(),
  });
});

app.get('/api/menu', (req, res) => {
  res.json({
    settings: db.settings,
    items: db.items,
    adminProtected: !!ADMIN_PASSWORD,
    whatsappApiConfigured: whatsappApiConfigured(),
  });
});

// ---------- Official WhatsApp API se order bhejna ----------
// Template parameters mein newline/tab nahi ja sakta, is liye saaf karte hain.
const waParam = (v, max = 900) =>
  String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max) || '-';

async function sendWhatsAppTemplate(to, parameters) {
  const url = `https://graph.facebook.com/${WA_API_VERSION}/${WA_PHONE_NUMBER_ID}/messages`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const resp = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${WA_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'template',
        template: {
          name: WA_TEMPLATE_NAME,
          language: { code: WA_TEMPLATE_LANG },
          components: [
            {
              type: 'body',
              parameters: parameters.map((text) => ({ type: 'text', text: waParam(text) })),
            },
          ],
        },
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const msg = data?.error?.message || `WhatsApp API error (${resp.status})`;
      return { status: 'failed', error: msg };
    }
    return { status: 'sent', messageId: data?.messages?.[0]?.id || '' };
  } catch (err) {
    return { status: 'failed', error: err.name === 'AbortError' ? 'WhatsApp API timeout' : err.message };
  } finally {
    clearTimeout(timer);
  }
}

function orderTemplateParameters(order) {
  const typeLabel =
    order.orderType === 'dinein'
      ? `Dine-in${order.tableNo ? `, Table ${order.tableNo}` : ''}`
      : order.orderType === 'delivery'
        ? `Delivery, ${order.address}`
        : 'Takeaway';
  const itemsText = order.lines.map((l) => `${l.qty} x ${l.name} (Rs ${l.price * l.qty})`).join(' | ');
  const customerText = [order.customer.name, order.customer.phone].filter(Boolean).join(', ');
  return [
    db.settings.name.trim() || 'Restaurant',
    itemsText,
    String(order.total),
    customerText,
    order.note ? `${typeLabel} | Note: ${order.note}` : typeLabel,
  ];
}

async function notifyWhatsApp(order) {
  if (!whatsappApiConfigured()) return { status: 'not_configured' };
  const to = WA_NOTIFY_NUMBER || String(db.settings.whatsapp || '').replace(/[^\d]/g, '');
  if (!to) return { status: 'failed', error: 'WHATSAPP_NOTIFY_NUMBER set nahi hai.' };
  return sendWhatsAppTemplate(to, orderTemplateParameters(order));
}

// ---------- Settings ----------
app.put('/api/settings', requireAdmin, (req, res) => {
  const b = req.body || {};
  db.settings = {
    name: String(b.name ?? '').trim(),
    tagline: String(b.tagline ?? '').trim(),
    address: String(b.address ?? '').trim(),
    whatsapp: String(b.whatsapp ?? '').replace(/[^\d]/g, ''),
    deliveryFee: Math.max(0, Number(b.deliveryFee) || 0),
  };
  persist();
  res.json({ settings: db.settings });
});

// ---------- Items ----------
app.post('/api/items', requireAdmin, (req, res) => {
  const { item, error } = cleanItem(req.body || {});
  if (error) return res.status(400).json({ error });
  db.items.push(item);
  persist();
  res.status(201).json({ item, items: db.items });
});

app.put('/api/items/:id', requireAdmin, (req, res) => {
  const idx = db.items.findIndex((i) => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Item nahi mila.' });
  const { item, error } = cleanItem(req.body || {}, db.items[idx]);
  if (error) return res.status(400).json({ error });
  db.items[idx] = item;
  persist();
  res.json({ item, items: db.items });
});

app.delete('/api/items/:id', requireAdmin, (req, res) => {
  const before = db.items.length;
  db.items = db.items.filter((i) => i.id !== req.params.id);
  if (db.items.length === before) return res.status(404).json({ error: 'Item nahi mila.' });
  persist();
  res.json({ items: db.items });
});

app.post('/api/items/bulk', requireAdmin, (req, res) => {
  const lines = Array.isArray(req.body?.lines)
    ? req.body.lines
    : String(req.body?.text || '').split('\n');
  let added = 0;
  let skipped = 0;
  for (const raw of lines) {
    const line = String(raw).trim();
    if (!line) continue;
    const parts = line.split(',').map((p) => p.trim());
    const name = parts[0] || '';
    const price = Number((parts[1] || '').replace(/[^\d.]/g, ''));
    if (!name || !parts[1] || Number.isNaN(price)) { skipped++; continue; }
    db.items.push({
      id: uid(), name, price,
      category: parts[2] || 'General',
      description: '', photo: '', available: true, popular: false,
    });
    added++;
  }
  persist();
  res.json({ added, skipped, items: db.items });
});

// ---------- Orders ----------
app.post('/api/orders', async (req, res) => {
  const b = req.body || {};
  const lines = Array.isArray(b.lines) ? b.lines : [];
  const cleanLines = lines
    .map((l) => ({
      itemId: String(l.itemId || ''),
      name: String(l.name || '').trim(),
      price: Math.max(0, Number(l.price) || 0),
      qty: Math.max(0, Math.floor(Number(l.qty) || 0)),
    }))
    .filter((l) => l.name && l.qty > 0);
  if (cleanLines.length === 0) {
    return res.status(400).json({ error: 'Order khaali hai, pehle khana add karein.' });
  }
  const orderType = ['dinein', 'takeaway', 'delivery'].includes(b.orderType) ? b.orderType : 'takeaway';
  const subtotal = cleanLines.reduce((s, l) => s + l.price * l.qty, 0);
  const deliveryFee = orderType === 'delivery' ? Math.max(0, Number(db.settings.deliveryFee) || 0) : 0;
  const order = {
    id: uid(),
    createdAt: new Date().toISOString(),
    status: 'new',
    orderType,
    tableNo: String(b.tableNo || '').trim(),
    address: String(b.address || '').trim(),
    note: String(b.note || '').trim(),
    customer: {
      name: String(b.customer?.name || '').trim(),
      phone: String(b.customer?.phone || '').trim(),
    },
    lines: cleanLines,
    subtotal,
    deliveryFee,
    total: subtotal + deliveryFee,
  };
  db.orders.unshift(order);
  persist();
  // Official API set hai to order khud restaurant ke WhatsApp par chala jata hai.
  // API fail ho jaye to bhi order save rehta hai, customer ko fallback milta hai.
  order.whatsapp = await notifyWhatsApp(order);
  persist();
  res.status(201).json({ order });
});

// Admin se WhatsApp API test — template message notify number par bhejta hai.
app.post('/api/admin/whatsapp-test', requireAdmin, async (req, res) => {
  if (!whatsappApiConfigured()) {
    return res.status(400).json({
      error: 'WhatsApp API set nahi hai. WHATSAPP_TOKEN aur WHATSAPP_PHONE_NUMBER_ID environment variables set karein.',
    });
  }
  const to = WA_NOTIFY_NUMBER || String(db.settings.whatsapp || '').replace(/[^\d]/g, '');
  if (!to) {
    return res.status(400).json({ error: 'WHATSAPP_NOTIFY_NUMBER set karein ya Admin settings mein WhatsApp number likhein.' });
  }
  const result = await sendWhatsAppTemplate(to, [
    db.settings.name.trim() || 'Restaurant',
    'Test order: 1 x Chicken Biryani (Rs 350)',
    '350',
    'Test Customer, 03000000000',
    'Takeaway',
  ]);
  if (result.status !== 'sent') {
    return res.status(502).json({ error: result.error || 'WhatsApp message nahi gaya.' });
  }
  res.json({ ok: true, messageId: result.messageId });
});

app.get('/api/orders', requireAdmin, (req, res) => {
  res.json({ orders: db.orders });
});

app.patch('/api/orders/:id', requireAdmin, (req, res) => {
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: 'Order nahi mila.' });
  const status = String(req.body?.status || '');
  if (!['new', 'preparing', 'done'].includes(status)) {
    return res.status(400).json({ error: 'Status sirf new, preparing ya done ho sakta hai.' });
  }
  order.status = status;
  persist();
  res.json({ order, orders: db.orders });
});

app.delete('/api/orders/:id', requireAdmin, (req, res) => {
  const before = db.orders.length;
  db.orders = db.orders.filter((o) => o.id !== req.params.id);
  if (db.orders.length === before) return res.status(404).json({ error: 'Order nahi mila.' });
  persist();
  res.json({ orders: db.orders });
});

// ---------- Admin utilities ----------
app.post('/api/admin/example-menu', requireAdmin, (req, res) => {
  db.items = EXAMPLE_ITEMS.map((i) => ({ id: uid(), photo: '', available: true, ...i }));
  db.seededDemo = true;
  if (!db.settings.name.trim()) {
    db.settings.name = 'Example Restaurant';
  }
  if (!db.settings.tagline.trim()) {
    db.settings.tagline = 'Fresh, Garam aur Mazedaar — Har Bite Mein Zaiqa!';
  }
  persist();
  res.json({ settings: db.settings, items: db.items });
});

app.delete('/api/admin/menu', requireAdmin, (req, res) => {
  db.items = [];
  db.seededDemo = true; // demo menu dobara khud load na ho
  persist();
  res.json({ items: db.items });
});

app.get('/api/admin/backup', requireAdmin, (req, res) => {
  res.json({ settings: db.settings, items: db.items, orders: db.orders });
});

app.post('/api/admin/restore', requireAdmin, (req, res) => {
  const b = req.body || {};
  if (!Array.isArray(b.items)) {
    return res.status(400).json({ error: 'Backup file sahi nahi hai (items nahi mile).' });
  }
  db.items = b.items
    .filter((i) => i && String(i.name || '').trim())
    .map((i) => ({
      id: String(i.id || uid()),
      name: String(i.name).trim(),
      price: Math.max(0, Number(i.price) || 0),
      category: String(i.category || 'General').trim() || 'General',
      description: String(i.description || ''),
      photo: typeof i.photo === 'string' ? i.photo : '',
      available: i.available !== false,
      popular: !!i.popular,
    }));
  if (b.settings && typeof b.settings === 'object') {
    db.settings = {
      name: String(b.settings.name || ''),
      tagline: String(b.settings.tagline || ''),
      address: String(b.settings.address || ''),
      whatsapp: String(b.settings.whatsapp || '').replace(/[^\d]/g, ''),
      deliveryFee: Math.max(0, Number(b.settings.deliveryFee) || 0),
    };
  }
  if (Array.isArray(b.orders)) db.orders = b.orders;
  db.seededDemo = true;
  persist();
  res.json({ settings: db.settings, items: db.items });
});

// ---------- Errors / production static ----------
app.use('/api', (req, res) => res.status(404).json({ error: 'Ye API route nahi hai.' }));

const distDir = path.join(ROOT, 'dist');
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir));
  app.get('*', (req, res) => res.sendFile(path.join(distDir, 'index.html')));
}

app.use((err, req, res, next) => {
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Photo ya data bohat bara hai. Chhoti photo lagayein.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Server par kuch masla ho gaya.' });
});

// Vercel serverless function (api/index.js) is app ko import karta hai,
// is liye wahan listen nahi karte. Local/Railway/Render par normal server chalta hai.
if (!IS_VERCEL) {
  app.listen(PORT, () => {
    console.log(`Backend (Node + Express) chal raha hai: http://localhost:${PORT}`);
    console.log(`Data file: server/data/db.json`);
    if (!ADMIN_PASSWORD) {
      console.log('Note: ADMIN_PASSWORD set nahi hai — Admin khula hai (sirf local use ke liye theek hai).');
    }
  });
}

export default app;
