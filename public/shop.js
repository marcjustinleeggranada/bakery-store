const $ = (s) => document.querySelector(s);
let shop = null;
const cart = {}; // productId -> qty in pieces
const unit = {}; // productId -> 'box' or 'pc': what the + and − buttons add or take away
let voucher = null; // { code, percent } once a code is accepted

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Same math as the server: every full box at the pack price, leftover pieces at the price per piece.
const split = (p, q) => { const boxes = Math.floor(q / p.basePieces); return { boxes, extra: q - boxes * p.basePieces }; };
const linePrice = (p, q) => { if (q <= 0) return 0; const { boxes, extra } = split(p, q); return round2(boxes * p.basePrice + extra * p.extraPrice); };
// A product with no price per piece is sold in whole boxes only.
const byPiece = (p) => p.extraPrice > 0;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// "2 boxes + 1 pc"
const splitLabel = (p, q) => { const { boxes, extra } = split(p, q); return plural(boxes, 'box', 'boxes') + (extra ? ` + ${plural(extra, 'pc', 'pcs')}` : ''); };
const MAX = 200;
// Whole pesos show no decimals; anything with centavos shows two places (₱116.20).
const money = (n) => { const v = Number(n); return shop.settings.currency + v.toLocaleString(undefined, Number.isInteger(v) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };

async function init() {
  shop = await fetch('/api/shop').then((r) => r.json());
  const s = shop.settings;
  document.title = s.shopName;
  document.querySelectorAll('#logo img, #shopName img').forEach((img) => { img.alt = s.shopName; });
  $('#tagline').textContent = s.tagline;
  $('#footName').textContent = s.shopName;
  document.querySelectorAll('.msgr-link').forEach((a) => { a.href = s.messengerUrl || '#'; });
  $('#heroArt').innerHTML = bakeryArt('choco_donut', 340);
  for (const k of ['bank', 'ewallet']) document.querySelector(`[data-label="${k}"]`).textContent = s.payment[k].label;
  renderMenu();
  renderBag();
}

function renderMenu() {
  const el = $('#menu');
  if (!shop.products.length) { el.innerHTML = '<li class="muted" style="padding:1rem 0">The menu is empty right now. Check back soon.</li>'; return; }
  el.innerHTML = shop.products.map((p) => `<li class="item" data-id="${esc(p.id)}">
      <div class="art">${p.image ? `<img src="${esc(p.image)}" alt="">` : bakeryArt(p.id, 76)}</div>
      <div>
        <h3>${esc(p.name)}</h3>
        <p class="desc">${esc(p.description)}</p>
        <div class="packs" role="group" aria-label="Add by"></div>
        <p class="per">${byPiece(p)
          ? `Every ${p.basePieces} pieces make a box at ${money(p.basePrice)}. Leftover pieces are ${money(p.extraPrice)} each.`
          : `Sold in boxes of ${p.basePieces}.`}</p>
      </div>
      <div class="buy">
        <span class="price" data-price>${money(p.basePrice)}</span>
        <span class="ctl"></span>
        <span class="split" data-split aria-live="polite"></span>
      </div>
    </li>`).join('');
  shop.products.forEach(renderControl);
}

// Pack chips (Box, Per pc) pick what + and − add; the stepper counts pieces.
function renderControl(p) {
  const li = document.querySelector(`.item[data-id="${CSS.escape(p.id)}"]`);
  const q = cart[p.id] || 0;
  const u = byPiece(p) ? unit[p.id] || 'box' : 'box';
  li.classList.toggle('in-bag', q > 0);
  const chip = (id, label, pcs, price) => `<button type="button" class="pack-chip" data-unit="${id}" aria-pressed="${u === id}"><b>${label}</b><span>${plural(pcs, 'pc', 'pcs')} · ${money(price)}</span></button>`;
  li.querySelector('.packs').innerHTML = chip('box', 'Box', p.basePieces, p.basePrice) + (byPiece(p) ? chip('pc', 'Per pc', 1, p.extraPrice) : '');
  li.querySelector('[data-price]').textContent = money(q ? linePrice(p, q) : p.basePrice);
  li.querySelector('[data-split]').textContent = q ? splitLabel(p, q) : '';
  const step = u === 'box' ? p.basePieces : 1;
  li.querySelector('.ctl').innerHTML = q
    ? `<span class="stepper"><button type="button" data-d="-1" aria-label="${q - step < p.basePieces ? 'Remove ' + esc(p.name) : (u === 'box' ? 'One box less ' : 'One less ') + esc(p.name)}">−</button><output aria-live="polite">${q} pcs</output><button type="button" data-d="1" aria-label="${u === 'box' ? 'One more box of ' : 'One more '}${esc(p.name)}" ${q + step > MAX ? 'disabled' : ''}>+</button></span>`
    : `<button type="button" class="btn sm add-btn" data-d="1">Add a box of ${p.basePieces}</button>`;
}

$('#menu').addEventListener('click', (e) => {
  const li = e.target.closest('.item');
  if (!li) return;
  const id = li.dataset.id;
  const p = shop.products.find((x) => x.id === id);
  const c = e.target.closest('button[data-unit]');
  if (c) { unit[id] = c.dataset.unit; renderControl(p); return; }
  const b = e.target.closest('button[data-d]');
  if (!b) return;
  const wasAdd = b.classList.contains('add-btn');
  const step = byPiece(p) && unit[id] === 'pc' ? 1 : p.basePieces;
  let q = cart[id] || 0;
  // Adding starts at one box; going below one box removes it.
  q = q === 0 ? (Number(b.dataset.d) > 0 ? p.basePieces : 0) : q + Number(b.dataset.d) * step;
  if (q < p.basePieces) q = 0;
  if (q > MAX) q = cart[id] || 0;
  if (q) cart[id] = q; else delete cart[id];
  renderControl(p);
  if (wasAdd) li.querySelector('.stepper button[data-d="1"]')?.focus({ preventScroll: true });
  renderBag();
});

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
function bagSubtotal() {
  return Object.entries(cart).reduce((s, [id, q]) => s + linePrice(shop.products.find((p) => p.id === id), q), 0);
}
// Same math as the server: the discount is rounded to the centavo and taken off the whole order.
const bagDiscount = (sub) => (voucher ? round2(sub * voucher.percent / 100) : 0);

function renderBag() {
  const lines = Object.entries(cart).map(([id, q]) => {
    const p = shop.products.find((x) => x.id === id);
    return `<div class="bag-line"><span><b>${q}</b>${esc(p.name)} <small class="muted">${splitLabel(p, q)}</small></span><span>${money(linePrice(p, q))}</span></div>`;
  });
  const sub = bagSubtotal(), off = bagDiscount(sub);
  if (lines.length && off) {
    lines.push(`<div class="bag-line"><span>Subtotal</span><span>${money(sub)}</span></div>`);
    lines.push(`<div class="bag-line off"><span>${esc(voucher.code)} (${voucher.percent}% off)</span><span>−${money(off)}</span></div>`);
  }
  $('#bagLines').innerHTML = lines.join('') || '<div class="bag-empty">Your order is empty. Add something from the menu.</div>';
  $('#bagOff').textContent = voucher ? `${voucher.percent}% off with ${voucher.code}` : '';
  const total = round2(sub - off);
  $('#bagTotal').textContent = money(total);
  $('#payAmount').textContent = money(total);
  $('#bagCount').textContent = Object.values(cart).reduce((a, b) => a + b, 0);
}

// ---------- voucher ----------
function voucherMsg(text, kind) {
  const el = $('#voucherMsg');
  el.textContent = text;
  el.className = 'voucher-msg ' + (kind || '');
}

// Checks the typed code with the server. Returns true when the code is fine or the box is empty.
async function applyVoucher() {
  const code = $('#voucher').value.trim();
  if (!code) { voucher = null; voucherMsg(''); renderBag(); return true; }
  if (voucher && voucher.code.toLowerCase() === code.toLowerCase()) return true;
  try {
    const r = await fetch('/api/voucher?code=' + encodeURIComponent(code));
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || "That voucher code isn't valid.");
    voucher = d;
    $('#voucher').value = d.code;
    voucherMsg(`${d.code} applied: ${d.percent}% off your order.`, 'ok');
    $('#voucherBtn').textContent = 'Remove';
    renderBag();
    return true;
  } catch (ex) {
    voucher = null;
    voucherMsg(ex.message, 'bad');
    renderBag();
    return false;
  }
}

$('#voucherBtn').addEventListener('click', () => {
  if (voucher) {
    voucher = null;
    $('#voucher').value = '';
    $('#voucherBtn').textContent = 'Apply';
    voucherMsg('');
    renderBag();
    return;
  }
  applyVoucher();
});
$('#voucher').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); if (!voucher) applyVoucher(); }
});
$('#voucher').addEventListener('input', () => {
  // Editing an accepted code takes it off until it is applied again.
  if (voucher && $('#voucher').value.trim().toLowerCase() !== voucher.code.toLowerCase()) {
    voucher = null;
    $('#voucherBtn').textContent = 'Apply';
    voucherMsg('');
    renderBag();
  }
});

document.querySelectorAll('input[name=paymentMethod]').forEach((r) => r.addEventListener('change', () => {
  const p = shop.settings.payment[r.value];
  $('#payBox').classList.remove('hidden');
  $('#qr').innerHTML = p.qr ? `<img src="${esc(p.qr)}" alt="${esc(p.label)} QR code">` : 'The QR code isn\'t set up yet. Message the seller for payment details.';
  const save = $('#saveQr');
  save.classList.toggle('hidden', !p.qr);
  if (p.qr) { save.href = p.qr; save.download = `${r.value}-qr` + (p.qr.match(/\.\w+$/)?.[0] || ''); }
  $('#payAccount').innerHTML = [p.accountName && `Account name <strong>${esc(p.accountName)}</strong>`, p.accountNumber && `Account number <strong>${esc(p.accountNumber)}</strong>`].filter(Boolean).join('<br>');
}));

$('#checkout').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const err = (m) => { $('#error').textContent = m; };
  if (!Object.keys(cart).length) return err('Add at least one item from the menu.');
  if (!f.get('name')?.trim() || !f.get('phone')?.trim()) return err('Enter your name and contact number.');
  if (!f.get('paymentMethod')) return err('Choose how you paid: bank transfer or e-wallet.');
  const typed = $('#voucher').value.trim();
  if (typed && !voucher) {
    // The code was typed but not applied, so the amount shown didn't include it yet.
    if (!(await applyVoucher())) return err('Check the voucher code, or clear the box to order without one.');
    return err(`Voucher applied. Your total is now ${money(round2(bagSubtotal() - bagDiscount(bagSubtotal())))}. Check that it matches what you paid, then place the order.`);
  }

  $('#submitBtn').disabled = true;
  $('#submitBtn').textContent = 'Placing order…';
  try {
    const r = await fetch('/api/orders', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: f.get('name'), phone: f.get('phone'), notes: f.get('notes'), paymentMethod: f.get('paymentMethod'),
        voucher: voucher ? voucher.code : '',
        items: Object.entries(cart).map(([productId, qty]) => ({ productId, qty })),
      }),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'The order didn\'t go through. Try again.');
    $('#shop').classList.add('hidden');
    $('#doneCode').textContent = data.code;
    $('#doneRef').textContent = data.ref;
    $('#doneTrack').href = '/track?ref=' + encodeURIComponent(data.ref);
    $('#done').classList.remove('hidden');
    window.scrollTo(0, 0);
  } catch (ex) {
    err(ex.message);
  } finally {
    $('#submitBtn').disabled = false;
    $('#submitBtn').textContent = 'Place order';
  }
});

init();
