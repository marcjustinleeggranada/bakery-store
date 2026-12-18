// Bakery ordering store: small Node.js server.
// Run:  node server.js            (starts on http://localhost:3000)
//       node server.js --reset-password   (prints a new admin password)

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'store.json');
const UPLOAD_DIR = path.join(ROOT, 'uploads');
const PUBLIC_DIR = path.join(ROOT, 'public');
const MAX_BODY = 12 * 1024 * 1024; // 12 MB (photos and QR codes are sent as base64)
const DEFAULT_MESSENGER = 'https://www.facebook.com/share/1E3UQ9FCzC/';
const OLD_MESSENGER = ['https://www.facebook.com/ngmagbujos', 'https://www.facebook.com/ngmagbujos#'];
const storage = require('./storage')({ dataFile: DATA_FILE, uploadDir: UPLOAD_DIR });

// ---------- password helpers ----------
function hashPassword(pw, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return { salt, hash };
}
function checkPassword(pw, admin) {
  const { hash } = hashPassword(pw, admin.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(admin.hash, 'hex'));
}
function randomPassword() {
  return crypto.randomBytes(6).toString('base64url');
}

// ---------- default data ----------
// Pricing: a product is sold in boxes (a pack, e.g. 4 pcs for 140). Every full box costs the pack
// price; pieces that don't fill a box cost the price per piece. With no price per piece (0), the
// product is sold in whole boxes only.
// Recipes are for ONE BATCH; batchYield = how many pieces one batch makes.
// The ingredient check uses (amount ÷ batchYield) × pieces ordered.
// Everything is in grams except eggs and boxes (pieces).
// 1 egg yolk is counted as 1 egg (about 21 g of yolk).
// Graham crackers and marshmallows are counted at about 7 g per piece.
const DATA_VERSION = 6;
const PIECE_G = 7;

// Starting stock is the seller's count from 2026-11-30.
function defaultIngredients() {
  const ing = (id, name, stock, unit = 'g') => ({ id, name, unit, stock });
  return [
    ing('apf', 'All-purpose flour', 400),
    ing('bread_flour', 'Bread flour', 500),
    ing('cake_flour', 'Cake flour', 500),
    ing('butter', 'Butter', 4.5 * 225), // 4.5 blocks of 225 g
    ing('white_sugar', 'White sugar', 1000),
    ing('brown_sugar', 'Light brown sugar', 1000),
    ing('icing_sugar', 'Icing sugar', 0),
    ing('egg', 'Eggs', 24, 'pcs'),
    ing('milk', 'Fresh milk', 1000),
    ing('skim_milk', 'Skimmed milk', 400),
    ing('vanilla', 'Vanilla extract', 100),
    ing('salt', 'Salt', 290),
    ing('cornstarch', 'Cornstarch', 8.5),
    ing('baking_powder', 'Baking powder', 8.9),
    ing('baking_soda', 'Baking soda', 77.5),
    ing('cream_of_tartar', 'Cream of tartar', 80),
    ing('yeast', 'Yeast', 200),
    ing('cinnamon', 'Cinnamon', 157),
    ing('oats', 'Oats', 1500),
    ing('dates', 'Dates', 400),
    ing('chocolate', 'Dark chocolate', 1000),
    ing('cocoa', 'Cocoa powder', 185),
    ing('canola_oil', 'Oil', 500),
    ing('potato', 'Potato', 300),
    ing('eden_cheese', 'Cheese', 115),
    ing('graham', 'Graham crackers', 225),
    ing('marshmallow', 'Marshmallows', 240),
    ing('almonds', 'Almonds', 30),
    ing('cashew', 'Cashew', 165),
    ing('box', 'Boxes', 23, 'pcs'),
  ];
}

function defaultProducts() {
  const r = (obj) => Object.entries(obj).map(([ingredientId, qty]) => ({ ingredientId, qty }));
  return [
    {
      id: 'oatmeal', name: 'Oatmeal Cookies', available: true, image: '',
      basePieces: 4, basePrice: 140, extraPrice: 35, batchYield: 8,
      description: 'Chewy oatmeal cookies with chocolate, dates and a hint of cinnamon.',
      // 1/2 c butter, 1/2 c brown + 1/4 c white sugar, 1 c flour, 1.5 c oats, 1/3 c chocolate and dates
      recipe: r({ butter: 113, brown_sugar: 110, white_sugar: 50, egg: 1, vanilla: 4, apf: 120, cornstarch: 5, baking_powder: 2, salt: 0.5, cinnamon: 1.5, oats: 135, chocolate: 28, dates: 25 }),
    },
    {
      id: 'smores', name: "S'mores Cookies", available: true, image: '',
      basePieces: 4, basePrice: 140, extraPrice: 35, batchYield: 12,
      description: 'Chocolate-loaded cookies with graham cracker and a toasted marshmallow.',
      recipe: r({ apf: 190, baking_soda: 2.5, salt: 3, butter: 113.5, white_sugar: 50, brown_sugar: 123.5, vanilla: 4, egg: 1, chocolate: 170, graham: 12 * PIECE_G, marshmallow: 12 * PIECE_G }),
    },
    {
      id: 'brownies', name: 'Brownies', available: true, image: '',
      basePieces: 4, basePrice: 140, extraPrice: 35, batchYield: 24,
      description: 'Fudgy, extra-chocolatey brownies with melted chocolate and chocolate chunks.',
      // 3 tbsp oil ≈ 42 g, 1.5 pinch salt ≈ 0.6 g. Chocolate: 170 g melted + 150 g chunks.
      recipe: r({ butter: 250, chocolate: 320, cocoa: 50, canola_oil: 42, egg: 4, brown_sugar: 200, icing_sugar: 150, vanilla: 4, apf: 120, salt: 0.6 }),
    },
    {
      id: 'cheese_rolls', name: 'Cheese Rolls', available: true, image: '',
      basePieces: 5, basePrice: 130, extraPrice: 30, batchYield: 12,
      description: 'Soft potato-bread rolls filled with Eden cheese.',
      // 30 g egg ≈ 0.6 egg
      recipe: r({ bread_flour: 100, apf: 81, potato: 75, milk: 85, yeast: 3, white_sugar: 15, butter: 25, salt: 2.5, egg: 0.6, eden_cheese: 30 }),
    },
    {
      id: 'choco_donut', name: 'Chocolate Donuts', available: true, image: '',
      basePieces: 4, basePrice: 150, extraPrice: 30, batchYield: 24,
      description: 'Fluffy donuts filled with rich chocolate cream.',
      // filling + dough combined. 42 g + 63 g egg yolk = 5 yolks. Water not tracked.
      recipe: r({ chocolate: 100, white_sugar: 150, cocoa: 45, cornstarch: 31.5, milk: 520, egg: 5, yeast: 10, bread_flour: 500, salt: 6, butter: 100 }),
    },
  ];
}

// Brownie cookies, from the seller's recipe costing app (base + crumb, 24 pieces a batch).
// Added hidden with no price: the seller sets the pack and price in Menu and recipes,
// then ticks "Show on the shop". 2 g of egg is about 0.04 of a 50 g egg; 1.5 ml oil is about 1.4 g.
function brownieCookies() {
  const r = (obj) => Object.entries(obj).map(([ingredientId, qty]) => ({ ingredientId, qty }));
  return {
    id: 'brownie_cookies', name: 'Brownie Cookies', available: false, image: '',
    basePieces: 6, basePrice: 0, extraPrice: 0, batchYield: 24,
    description: 'Dark chocolate brownie cookies with a buttery brown sugar crumb.',
    // base: flour 60, butter 62.5, chocolate 42.5, egg 2 g, light brown sugar 50, oil 1.5 ml, salt 1, white sugar 12.5, vanilla 1 ml
    // crumb: flour 120, baking soda 3, butter 57.5, light brown sugar 75, salt 1.5, white sugar 25
    recipe: r({ apf: 180, butter: 120, chocolate: 42.5, egg: 0.04, brown_sugar: 125, canola_oil: 1.4, salt: 2.5, white_sugar: 37.5, vanilla: 1, baking_soda: 3 }),
  };
}

const DEFAULT_PAYMENT = {
  bank: { label: 'Bank transfer (GoTyme)', accountName: 'Nonette Grace Magbujos', qr: '/img/qr-gotyme.png' },
  ewallet: { label: 'E-wallet (GCash)', accountName: 'Nonette Grace Magbujos', qr: '/img/qr-gcash.png' },
};

function defaultData() {
  return {
    version: DATA_VERSION,
    settings: {
      shopName: 'Love, Nam',
      tagline: 'Cookies, brownies and soft breads, baked fresh for every order.',
      currency: '₱',
      messengerUrl: DEFAULT_MESSENGER,
      payment: {
        bank: { ...DEFAULT_PAYMENT.bank, accountNumber: '' },
        ewallet: { ...DEFAULT_PAYMENT.ewallet, accountNumber: '' },
      },
    },
    admin: null,
    ingredients: defaultIngredients(),
    products: [...defaultProducts(), brownieCookies()],
    orders: [],
    nextOrderNo: 1001,
    pastSales: [],
  };
}

// Splits a number of pieces into full boxes and leftover pieces, e.g. 9 with boxes of 4 is 2 + 1.
function packSplit(p, pieces) {
  const size = Math.max(1, p.basePieces || 1);
  const boxes = Math.floor(pieces / size);
  return { size, boxes, extra: pieces - boxes * size };
}
// Price for a number of pieces: the pack price for every full box, plus the price per piece
// for the leftovers. 9 pieces with boxes of 4 for 140 and 35 a piece: 2 × 140 + 1 × 35 = 315.
function linePrice(p, pieces) {
  if (pieces <= 0) return 0;
  const { boxes, extra } = packSplit(p, pieces);
  return round2(boxes * p.basePrice + extra * p.extraPrice);
}

// ---------- order statuses ----------
// The ids "unapproved", "approved", "rejected" and "completed" come from the first version
// of the site and are kept so older data still reads the same. The labels are what people see.
const STATUSES = [
  { id: 'unapproved', label: 'Waiting for payment' },
  { id: 'approved', label: 'Fully paid' },
  { id: 'preparing', label: 'Preparing' },
  { id: 'ready', label: 'Ready for pickup' },
  { id: 'delivering', label: 'Out for delivery' },
  { id: 'completed', label: 'Completed' },
  { id: 'rejected', label: 'Cancelled' },
];
const STATUS_IDS = STATUSES.map((s) => s.id);
const statusLabel = (id) => STATUSES.find((s) => s.id === id)?.label || id;
// Paid and not yet completed: these orders hold ingredients in the ingredient check.
const ACTIVE = ['approved', 'preparing', 'ready', 'delivering'];
// Orders that count as sales: fully paid or further along.
const SOLD = [...ACTIVE, 'completed'];

// Reference numbers customers use to track an order, e.g. LN-7K3QXP.
// No 0, O, 1 or I, so they are easy to read out and type.
const REF_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newRef() {
  for (;;) {
    const bytes = crypto.randomBytes(6);
    const ref = 'LN-' + [...bytes].map((b) => REF_CHARS[b % REF_CHARS.length]).join('');
    if (!db.orders.some((o) => o.ref === ref)) return ref;
  }
}
function normRef(v) {
  const s = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return s.length === 8 && s.startsWith('LN') ? s.slice(2) : s;
}

// ---------- vouchers ----------
// Codes are checked without regard to capital letters, so "fornamonly" works too.
// The discount comes off the whole order and is stored on the order, so every sales figure
// uses what the customer actually paid.
const VOUCHERS = [{ code: 'ForNamOnly', percent: 17 }];
const findVoucher = (v) => {
  const want = String(v || '').trim().toLowerCase();
  return want ? VOUCHERS.find((x) => x.code.toLowerCase() === want) || null : null;
};
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// Applies a voucher to an order's items. Each item gets a netPrice (its share after the
// discount) so per-item sales add up to the order total; the last item takes any rounding.
function applyVoucher(items, voucher) {
  const subtotal = items.reduce((s, i) => s + i.price, 0);
  if (!voucher) return { subtotal, total: subtotal, voucher: null };
  const discount = round2(subtotal * voucher.percent / 100);
  const total = round2(subtotal - discount);
  let left = total;
  items.forEach((i, n) => {
    i.netPrice = n === items.length - 1 ? round2(left) : round2(i.price * (1 - voucher.percent / 100));
    left -= i.netPrice;
  });
  return { subtotal, total, voucher: { code: voucher.code, percent: voucher.percent, discount } };
}

// Calendar day in the Philippines (YYYY-MM-DD) for an ISO time.
const manilaDay = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });

// ---------- persistence ----------
let db;
async function load() {
  await storage.init();
  db = await storage.loadDoc();
  if (db) {
    if (db.version === 2) {
      // Real batch sizes confirmed by the seller.
      const yields = Object.fromEntries(defaultProducts().map((p) => [p.id, p.batchYield]));
      for (const p of db.products) if (yields[p.id]) p.batchYield = yields[p.id];
      db.version = 3;
    }
    if (db.version === 3) {
      // Seller's real stock count, merged chocolate, graham and marshmallow in grams,
      // shop name and QR codes. Prices and availability she set are kept.
      db.ingredients = defaultIngredients();
      const recipes = Object.fromEntries(defaultProducts().map((p) => [p.id, p.recipe]));
      for (const p of db.products) if (recipes[p.id]) p.recipe = recipes[p.id];
      const s = db.settings;
      if (s.shopName === 'The Little Oven') s.shopName = 'Love, Nam';
      for (const k of ['bank', 'ewallet']) {
        const pay = s.payment[k], def = DEFAULT_PAYMENT[k];
        if (!pay.qr) pay.qr = def.qr;
        if (!pay.accountName) pay.accountName = def.accountName;
        if (['Bank transfer', 'E-wallet (GCash / Maya)'].includes(pay.label)) pay.label = def.label;
      }
      db.version = 4;
      console.log('Loaded stock count, shop name and QR codes.');
    }
    if (db.version === 4) {
      // Order tracking: reference numbers, a status history, and a list for sales from before the site.
      for (const o of db.orders) {
        if (!o.history) {
          o.history = [{ status: 'unapproved', at: o.createdAt }];
          if (o.approvedAt) o.history.push({ status: 'approved', at: o.approvedAt });
          if (o.completedAt) o.history.push({ status: 'completed', at: o.completedAt });
          else if (o.status !== 'unapproved' && o.status !== 'approved') o.history.push({ status: o.status, at: o.createdAt });
        }
        if (o.status === 'completed') o.stockDeducted = true;
      }
      for (const o of db.orders) if (!o.ref) o.ref = newRef();
      db.pastSales = db.pastSales || [];
      db.version = 5;
      console.log('Added reference numbers to existing orders.');
    }
    if (db.version === 5) {
      // Brownie cookies, added hidden until the seller sets a price. Her other products,
      // prices and orders stay as they are.
      if (!db.products.some((p) => p.id === 'brownie_cookies' || /brownie cookie/i.test(p.name))) {
        const ids = new Set(db.ingredients.map((i) => i.id));
        const p = brownieCookies();
        p.recipe = p.recipe.filter((r) => ids.has(r.ingredientId));
        db.products.push(p);
        console.log('Added Brownie Cookies (hidden until a price is set).');
      }
      db.version = DATA_VERSION;
    }
    if ((db.version || 1) < DATA_VERSION) {
      // Older placeholder menu: swap in the real menu and ingredient list, keep orders and settings.
      db.ingredients = defaultIngredients();
      db.products = defaultProducts();
      db.version = DATA_VERSION;
      console.log('Updated menu, prices and recipes to the latest version.');
    }
    db.pastSales = db.pastSales || [];
    // Replace the old page link with the new one unless the seller set her own.
    if (db.settings.messengerUrl === undefined || OLD_MESSENGER.includes(db.settings.messengerUrl)) db.settings.messengerUrl = DEFAULT_MESSENGER;
  } else {
    db = defaultData();
  }
  if (!db.sessionSecret) db.sessionSecret = crypto.randomBytes(32).toString('hex');
  if (!db.admin || process.argv.includes('--reset-password')) {
    const pw = process.env.ADMIN_PASSWORD || randomPassword();
    db.admin = hashPassword(pw);
    if (!process.env.ADMIN_PASSWORD) {
      console.log('\n==============================================');
      console.log(' Admin password: ' + pw);
      console.log(' (log in at /admin and change it under Settings)');
      console.log('==============================================\n');
    }
  }
  await save();
}

function save() {
  return storage.saveDoc(db);
}

// ---------- sessions ----------
// Login cookies are signed, not kept in memory, so they survive the free host putting the
// server to sleep and starting it again. A cookie is "expiry.signature"; the signature covers
// the expiry and the current password hash, so changing the password logs out every device.
const SESSION_MS = 7 * 24 * 3600 * 1000;
function sessionSig(exp) {
  return crypto.createHmac('sha256', db.sessionSecret).update(`${exp}.${db.admin.hash}`).digest('hex');
}
function newSessionCookie() {
  const exp = Date.now() + SESSION_MS;
  return `admin_session=${exp}.${sessionSig(exp)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}`;
}
const loginAttempts = new Map(); // ip -> {count, until}
const trackHits = new Map(); // ip -> {count, since}
const voucherHits = new Map(); // ip -> {count, since}

// Allows `max` requests per IP every 10 minutes.
function tooMany(map, ip, max) {
  const t = map.get(ip) || { count: 0, since: Date.now() };
  if (Date.now() - t.since > 10 * 60 * 1000) { t.count = 0; t.since = Date.now(); }
  map.set(ip, t);
  return ++t.count > max;
}

function getCookie(req, name) {
  const c = req.headers.cookie || '';
  const m = c.split(';').map((s) => s.trim()).find((s) => s.startsWith(name + '='));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : null;
}
function isAdmin(req) {
  const [exp, sig] = String(getCookie(req, 'admin_session') || '').split('.');
  if (!/^\d+$/.test(exp || '') || !/^[a-f0-9]{64}$/.test(sig || '') || Number(exp) < Date.now()) return false;
  return crypto.timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(sessionSig(exp), 'hex'));
}

// ---------- helpers ----------
function send(res, status, body, headers = {}) {
  const isObj = typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(status, { 'Content-Type': isObj ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', ...headers });
  res.end(isObj ? JSON.stringify(body) : body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        if (!req.tooLarge) { req.tooLarge = true; reject(Object.assign(new Error('The photos are too large to save at once. Save after adding one or two photos, or use smaller photos.'), { status: 413 })); }
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (req.tooLarge) return;
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch { reject(Object.assign(new Error('Invalid JSON'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}
const IMG_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
async function saveDataUrl(dataUrl, folder) {
  const m = /^data:(image\/[a-z]+);base64,(.+)$/s.exec(dataUrl || '');
  if (!m || !IMG_TYPES[m[1]]) throw Object.assign(new Error('Please upload a PNG, JPG, WEBP or GIF image.'), { status: 400 });
  const name = crypto.randomBytes(12).toString('hex') + '.' + IMG_TYPES[m[1]];
  await storage.putImage(`${folder}/${name}`, Buffer.from(m[2], 'base64'));
  return `/uploads/${folder}/${name}`;
}
const str = (v, max = 500) => String(v ?? '').trim().slice(0, max);
const num = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : 0; };

function orderNeeds(order) {
  const need = {};
  for (const item of order.items) {
    const p = db.products.find((x) => x.id === item.productId);
    const recipe = p ? p.recipe : item.recipeSnapshot || [];
    const yieldN = (p ? p.batchYield : item.batchYield) || 1;
    for (const r of recipe) need[r.ingredientId] = (need[r.ingredientId] || 0) + (r.qty / yieldN) * item.qty;
  }
  return need;
}

// Takes an order's ingredients out of stock, once, when it is completed.
function takeStock(o, now) {
  const need = orderNeeds(o);
  for (const ing of db.ingredients) if (need[ing.id]) ing.stock = Math.max(0, +(ing.stock - need[ing.id]).toFixed(3));
  o.stockDeducted = true;
  o.completedAt = now;
}

// Walk approved orders oldest-first, reserving ingredients from current stock.
// An order that can't be fully covered gets a warning and does NOT reserve stock,
// so a later, smaller order may still be possible.
function computeSufficiency() {
  const left = Object.fromEntries(db.ingredients.map((i) => [i.id, i.stock]));
  const result = {};
  const approved = db.orders.filter((o) => ACTIVE.includes(o.status)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const o of approved) {
    const need = orderNeeds(o);
    const short = [];
    for (const [id, q] of Object.entries(need)) {
      const have = left[id] ?? 0;
      if (have + 1e-9 < q) {
        const ing = db.ingredients.find((i) => i.id === id);
        short.push({ name: ing ? ing.name : id, unit: ing ? ing.unit : '', need: q, have: Math.max(0, have) });
      }
    }
    if (!short.length) for (const [id, q] of Object.entries(need)) left[id] = (left[id] ?? 0) - q;
    result[o.id] = { enough: short.length === 0, short };
  }
  return { result, left };
}

function publicSettings() {
  const s = db.settings;
  return {
    shopName: s.shopName, tagline: s.tagline, currency: s.currency, messengerUrl: s.messengerUrl || '',
    payment: Object.fromEntries(Object.entries(s.payment).map(([k, v]) => [k, { ...v }])),
  };
}

// ---------- API ----------
async function api(req, res, url) {
  const p = url.pathname;
  const m = req.method;

  // ---- public ----
  if (p === '/api/shop' && m === 'GET') {
    return send(res, 200, {
      settings: publicSettings(),
      products: db.products.filter((x) => x.available).map(({ recipe, ...rest }) => rest),
    });
  }

  // Checks a voucher code at checkout. The order itself is checked again when it is placed.
  if (p === '/api/voucher' && m === 'GET') {
    if (tooMany(voucherHits, req.socket.remoteAddress, 30)) return send(res, 429, { error: 'Too many tries. Try again in a few minutes.' });
    const v = findVoucher(url.searchParams.get('code'));
    if (!v) return send(res, 404, { error: "That voucher code isn't valid." });
    return send(res, 200, { code: v.code, percent: v.percent });
  }

  if (p === '/api/orders' && m === 'POST') {
    const b = await readBody(req);
    const name = str(b.name, 100), phone = str(b.phone, 40);
    if (!name || !phone) return send(res, 400, { error: 'Please enter your name and contact number.' });
    if (!['bank', 'ewallet'].includes(b.paymentMethod)) return send(res, 400, { error: 'Please choose a payment method.' });
    const items = [];
    for (const it of Array.isArray(b.items) ? b.items : []) {
      const prod = db.products.find((x) => x.id === it.productId && x.available);
      const qty = Math.floor(Number(it.qty));
      if (!prod || !(qty > 0)) continue;
      if (qty < prod.basePieces) return send(res, 400, { error: `${prod.name} starts at ${prod.basePieces} pieces.` });
      if (qty > 200) return send(res, 400, { error: `For more than 200 ${prod.name}, message the seller.` });
      const pack = packSplit(prod, qty);
      if (pack.extra && !(prod.extraPrice > 0)) return send(res, 400, { error: `${prod.name} comes in boxes of ${pack.size}. Order ${pack.boxes * pack.size} or ${(pack.boxes + 1) * pack.size} pieces.` });
      items.push({ productId: prod.id, name: prod.name, qty, pack, price: linePrice(prod, qty), recipeSnapshot: prod.recipe, batchYield: prod.batchYield });
    }
    if (!items.length) return send(res, 400, { error: 'Your order is empty.' });
    const code = str(b.voucher, 40);
    const voucher = findVoucher(code);
    if (code && !voucher) return send(res, 400, { error: "That voucher code isn't valid. Remove it or check the spelling." });
    const priced = applyVoucher(items, voucher);
    const now = new Date().toISOString();
    const order = {
      id: crypto.randomUUID(),
      code: 'ORD-' + db.nextOrderNo++,
      ref: newRef(),
      createdAt: now,
      status: 'unapproved',
      history: [{ status: 'unapproved', at: now }],
      customer: { name, phone },
      items,
      subtotal: priced.subtotal,
      ...(priced.voucher ? { voucher: priced.voucher } : {}),
      total: priced.total,
      notes: str(b.notes, 1000),
      paymentMethod: b.paymentMethod,
    };
    db.orders.push(order);
    await save();
    return send(res, 201, { code: order.code, ref: order.ref, total: order.total, subtotal: order.subtotal, voucher: order.voucher || null });
  }

  // Customers look up an order with its reference number. Only the order's progress, items and
  // total are shown: never the name, contact number or notes.
  if (p === '/api/track' && m === 'GET') {
    if (tooMany(trackHits, req.socket.remoteAddress, 30)) return send(res, 429, { error: 'Too many lookups. Try again in a few minutes.' });
    const want = normRef(url.searchParams.get('ref'));
    const o = want.length === 6 && db.orders.find((x) => normRef(x.ref) === want);
    if (!o) return send(res, 404, { error: "We couldn't find that reference number. Check it and try again." });
    return send(res, 200, {
      ref: o.ref, code: o.code, createdAt: o.createdAt, status: o.status, statusLabel: statusLabel(o.status),
      items: o.items.map((i) => ({ name: i.name, qty: i.qty, ...(i.pack ? { pack: i.pack } : {}) })), total: o.total, currency: db.settings.currency,
      subtotal: o.subtotal ?? o.total, voucher: o.voucher ? { code: o.voucher.code, percent: o.voucher.percent, discount: o.voucher.discount } : null,
      history: (o.history || []).map((h) => ({ status: h.status, label: statusLabel(h.status), at: h.at })),
      statuses: STATUSES,
    });
  }

  if (p === '/api/admin/login' && m === 'POST') {
    const ip = req.socket.remoteAddress;
    const a = loginAttempts.get(ip) || { count: 0, until: 0 };
    if (a.until > Date.now()) return send(res, 429, { error: 'Too many attempts. Try again in a few minutes.' });
    const b = await readBody(req);
    if (!checkPassword(String(b.password || ''), db.admin)) {
      a.count++;
      if (a.count >= 5) { a.until = Date.now() + 5 * 60 * 1000; a.count = 0; }
      loginAttempts.set(ip, a);
      return send(res, 401, { error: 'Wrong password.' });
    }
    loginAttempts.delete(ip);
    return send(res, 200, { ok: true }, { 'Set-Cookie': newSessionCookie() });
  }

  // ---- admin only below ----
  if (!p.startsWith('/api/admin/')) return send(res, 404, { error: 'Not found' });
  if (!isAdmin(req)) return send(res, 401, { error: 'Not logged in' });

  if (p === '/api/admin/logout' && m === 'POST') {
    return send(res, 200, { ok: true }, { 'Set-Cookie': 'admin_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
  }
  if (p === '/api/admin/me') return send(res, 200, { ok: true });

  if (p === '/api/admin/orders' && m === 'GET') {
    const { result, left } = computeSufficiency();
    const orders = [...db.orders].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map(({ items, ...o }) => ({ ...o, items: items.map(({ recipeSnapshot, ...i }) => i), check: result[o.id] || null }));
    return send(res, 200, { orders, remaining: left, ingredients: db.ingredients, currency: db.settings.currency, statuses: STATUSES });
  }

  const sm = /^\/api\/admin\/orders\/([\w-]+)\/status$/.exec(p);
  if (sm && m === 'POST') {
    const o = db.orders.find((x) => x.id === sm[1]);
    if (!o) return send(res, 404, { error: 'Order not found' });
    const b = await readBody(req);
    const to = b.status;
    if (!STATUS_IDS.includes(to)) return send(res, 400, { error: 'Unknown status.' });
    if (to === o.status) return send(res, 200, { ok: true });
    const now = new Date().toISOString();
    const need = orderNeeds(o);
    if (to === 'completed' && !o.stockDeducted) {
      takeStock(o, now);
    } else if (o.status === 'completed' && o.stockDeducted) {
      // Moved back from completed: put the ingredients back.
      for (const ing of db.ingredients) if (need[ing.id]) ing.stock = +(ing.stock + need[ing.id]).toFixed(3);
      o.stockDeducted = false;
      delete o.completedAt;
    }
    if (to === 'approved' && !o.approvedAt) o.approvedAt = now;
    o.status = to;
    (o.history = o.history || []).push({ status: to, at: now });
    await save();
    return send(res, 200, { ok: true });
  }

  // Walk-in sale: a customer who buys in person. The seller picks the products and pieces;
  // each line is priced by boxes like the shop, and she can change a line's price (a discount,
  // a regular customer). Saved as an order, so it counts in sales and the ingredient check.
  if (p === '/api/admin/walkin' && m === 'POST') {
    const b = await readBody(req);
    if (!['cash', 'bank', 'ewallet'].includes(b.paymentMethod)) return send(res, 400, { error: 'Choose how the customer paid.' });
    const status = b.status === 'approved' ? 'approved' : 'completed';
    const items = [];
    for (const it of Array.isArray(b.items) ? b.items : []) {
      const prod = db.products.find((x) => x.id === it.productId);
      const qty = Math.floor(Number(it.qty));
      if (!prod || !(qty > 0)) continue;
      if (qty > 500) return send(res, 400, { error: `${prod.name}: enter 500 pieces or fewer.` });
      const listPrice = linePrice(prod, qty);
      const given = it.price === '' || it.price == null ? NaN : Number(it.price);
      if (!isNaN(given) && (given < 0 || given > 1e6)) return send(res, 400, { error: `Check the price for ${prod.name}.` });
      const price = isNaN(given) ? listPrice : round2(given);
      items.push({
        productId: prod.id, name: prod.name, qty, pack: packSplit(prod, qty), price,
        ...(price !== listPrice ? { listPrice } : {}),
        recipeSnapshot: prod.recipe, batchYield: prod.batchYield,
      });
    }
    if (!items.length) return send(res, 400, { error: 'Add at least one product.' });
    const total = round2(items.reduce((sum, i) => sum + i.price, 0));
    const now = new Date().toISOString();
    const history = [{ status: 'approved', at: now }];
    if (status === 'completed') history.push({ status: 'completed', at: now });
    const order = {
      id: crypto.randomUUID(),
      code: 'ORD-' + db.nextOrderNo++,
      ref: newRef(),
      createdAt: now,
      source: 'walkin',
      status,
      history,
      approvedAt: now,
      customer: { name: str(b.name, 100) || 'Walk-in', phone: '' },
      items,
      subtotal: total,
      total,
      notes: str(b.notes, 1000),
      paymentMethod: b.paymentMethod,
    };
    if (status === 'completed') takeStock(order, now);
    db.orders.push(order);
    await save();
    return send(res, 201, { code: order.code, ref: order.ref, total, status });
  }

  // Sales: every sold order as a day and an amount, plus sales the seller added from before the site.
  if (p === '/api/admin/sales' && m === 'GET') {
    const orders = db.orders.filter((o) => SOLD.includes(o.status)).map((o) => ({
      day: manilaDay(o.createdAt), total: o.total, discount: o.voucher?.discount || 0,
      items: o.items.map((i) => ({ name: i.name, qty: i.qty, price: i.price, amount: i.netPrice ?? i.price })),
    }));
    return send(res, 200, { orders, pastSales: db.pastSales, currency: db.settings.currency, today: manilaDay(new Date().toISOString()) });
  }

  if (p === '/api/admin/past-sales' && m === 'POST') {
    const b = await readBody(req);
    const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) && !isNaN(Date.parse(v)) ? String(v) : null);
    const from = day(b.from), to = day(b.to) || from;
    if (!from || !to) return send(res, 400, { error: 'Enter the start date.' });
    if (to < from) return send(res, 400, { error: 'The end date is before the start date.' });
    if (!(Number(b.amount) > 0)) return send(res, 400, { error: 'Enter the total sales amount.' });
    db.pastSales.push({
      id: crypto.randomBytes(6).toString('hex'), from, to, amount: num(b.amount),
      count: Math.floor(num(b.count)), note: str(b.note, 120),
    });
    db.pastSales.sort((a, b2) => a.from.localeCompare(b2.from));
    await save();
    return send(res, 201, { ok: true });
  }

  const pd = /^\/api\/admin\/past-sales\/(\w+)$/.exec(p);
  if (pd && m === 'DELETE') {
    db.pastSales = db.pastSales.filter((x) => x.id !== pd[1]);
    await save();
    return send(res, 200, { ok: true });
  }

  if (p === '/api/admin/catalog' && m === 'GET') {
    return send(res, 200, { ingredients: db.ingredients, products: db.products, settings: publicSettings() });
  }

  if (p === '/api/admin/ingredients' && m === 'PUT') {
    const b = await readBody(req);
    const list = (Array.isArray(b.ingredients) ? b.ingredients : []).map((i) => ({
      id: str(i.id, 60) || 'ing_' + crypto.randomBytes(4).toString('hex'),
      name: str(i.name, 80), unit: str(i.unit, 20) || 'g', stock: num(i.stock),
    })).filter((i) => i.name);
    db.ingredients = list;
    const ids = new Set(list.map((i) => i.id));
    for (const prod of db.products) prod.recipe = prod.recipe.filter((r) => ids.has(r.ingredientId));
    await save();
    return send(res, 200, { ok: true });
  }

  if (p === '/api/admin/products' && m === 'PUT') {
    const b = await readBody(req);
    const ids = new Set(db.ingredients.map((i) => i.id));
    const next = [];
    for (const x of Array.isArray(b.products) ? b.products : []) {
      let image = str(x.image, 200);
      if (String(x.image || '').startsWith('data:')) image = await saveDataUrl(x.image, 'public');
      next.push({
        id: str(x.id, 60) || 'prod_' + crypto.randomBytes(4).toString('hex'),
        name: str(x.name, 80),
        basePieces: Math.max(1, Math.floor(num(x.basePieces)) || 1), basePrice: num(x.basePrice), extraPrice: num(x.extraPrice),
        batchYield: num(x.batchYield) > 0 ? num(x.batchYield) : 1,
        available: !!x.available, description: str(x.description, 400), image,
        recipe: (Array.isArray(x.recipe) ? x.recipe : []).filter((r) => ids.has(r.ingredientId) && num(r.qty) > 0)
          .map((r) => ({ ingredientId: r.ingredientId, qty: num(r.qty) })),
      });
    }
    const unnamed = next.findIndex((x) => !x.name);
    if (unnamed >= 0) return send(res, 400, { error: `Product ${unnamed + 1} on the list has no name. Give it a name, or remove it, then save again.` });
    const named = next;
    const free = named.find((x) => x.available && !(x.basePrice > 0));
    if (free) return send(res, 400, { error: `Set a pack price for ${free.name} before showing it on the shop.` });
    db.products = named;
    await save();
    return send(res, 200, { ok: true });
  }

  if (p === '/api/admin/settings' && m === 'PUT') {
    const b = await readBody(req);
    const mu = str(b.messengerUrl, 300);
    if (mu && !/^https:\/\//i.test(mu)) return send(res, 400, { error: 'The Messenger link must start with https://' });
    const s = db.settings;
    s.shopName = str(b.shopName, 80) || s.shopName;
    s.tagline = str(b.tagline, 200);
    s.currency = str(b.currency, 5) || '₱';
    s.messengerUrl = mu;
    for (const k of ['bank', 'ewallet']) {
      const src = (b.payment || {})[k] || {};
      const dst = s.payment[k];
      dst.label = str(src.label, 60) || dst.label;
      dst.accountName = str(src.accountName, 100);
      dst.accountNumber = str(src.accountNumber, 60);
      if (String(src.qr || '').startsWith('data:')) dst.qr = await saveDataUrl(src.qr, 'public');
      else if (src.qr === '') dst.qr = '';
    }
    await save();
    return send(res, 200, { ok: true });
  }

  if (p === '/api/admin/password' && m === 'POST') {
    const b = await readBody(req);
    if (!checkPassword(String(b.current || ''), db.admin)) return send(res, 400, { error: 'Current password is wrong.' });
    if (String(b.next || '').length < 8) return send(res, 400, { error: 'New password must be at least 8 characters.' });
    db.admin = hashPassword(String(b.next));
    await save();
    // Other devices are logged out; this one gets a fresh cookie.
    return send(res, 200, { ok: true }, { 'Set-Cookie': newSessionCookie() });
  }

  return send(res, 404, { error: 'Not found' });
}

// ---------- static files ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

function serveFile(res, file) {
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'Not found');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    res.end(buf);
  });
}

function safeJoin(base, rel) {
  const full = path.normalize(path.join(base, rel));
  return full.startsWith(base + path.sep) || full === base ? full : null;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);

    if (url.pathname.startsWith('/uploads/')) {
      const rel = decodeURIComponent(url.pathname.slice('/uploads/'.length));
      if (!/^public\/[a-f0-9]+\.(png|jpg|webp|gif)$/.test(rel)) return send(res, 404, 'Not found');
      const img = await storage.getImage(rel);
      if (!img) return send(res, 404, 'Not found');
      res.writeHead(200, { 'Content-Type': img.mime, 'Cache-Control': 'public, max-age=86400' });
      return res.end(img.buf);
    }

    let rel = decodeURIComponent(url.pathname);
    if (rel === '/') rel = '/index.html';
    if (rel === '/admin' || rel === '/admin/') rel = '/admin.html';
    if (rel === '/track' || rel === '/track/') rel = '/track.html';
    const f = safeJoin(PUBLIC_DIR, rel);
    return f ? serveFile(res, f) : send(res, 404, 'Not found');
  } catch (e) {
    console.error(e);
    send(res, e.status || 500, { error: e.status ? e.message : 'Something went wrong.' });
  }
});

load().then(() => server.listen(PORT, () => {
  console.log(`Saving data to: ${storage.kind === 'postgres' ? 'Postgres database' : 'data/store.json'}`);
  console.log(`Shop:  http://localhost:${PORT}`);
  console.log(`Admin: http://localhost:${PORT}/admin`);
})).catch((e) => { console.error('Could not start:', e); process.exit(1); });
