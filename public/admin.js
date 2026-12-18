const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// "2 boxes + 1 pc" for an item's split into full boxes and leftover pieces.
const packLabel = (k) => (k && k.boxes ? `${k.boxes} box${k.boxes === 1 ? '' : 'es'}${k.extra ? ` + ${k.extra} pc${k.extra === 1 ? '' : 's'}` : ''}` : '');
const fmtNum = (n) => Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 });
let currency = '₱';
const money = (n) => { const v = Number(n); return currency + (Number.isInteger(v) ? fmtNum(v) : v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })); };

let state = { status: 'unapproved', orders: [], statuses: [], remaining: {}, ingredients: [], products: [], settings: null, search: '' };

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

async function api(url, opts = {}) {
  let r;
  try { r = await fetch(url, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } }); }
  catch { throw new Error("Couldn't reach the shop. Check your internet connection and try again. Nothing was lost on this page."); }
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && !url.endsWith('/login')) { keepMenuDraft(); showLogin(); throw new Error('Please log in again. Your menu changes are kept and come back after you log in.'); }
  if (!r.ok) throw new Error(data.error || 'Request failed');
  return data;
}
const readFile = (f) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f); });
// Product photos from a phone camera are several MB. Shrink them to at most 1200 px on the
// longest side as a JPEG before upload, so the menu loads quickly. Falls back to the file as is.
async function readPhoto(f) {
  const raw = await readFile(f);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = raw; });
    const scale = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    const out = c.toDataURL('image/jpeg', 0.85);
    return out.length < raw.length ? out : raw;
  } catch { return raw; }
}

// ---------- auth ----------
function showLogin() { $('#app').classList.add('hidden'); $('#login').classList.remove('hidden'); $('#pw').focus(); }
async function showApp() {
  $('#login').classList.add('hidden'); $('#app').classList.remove('hidden');
  await Promise.all([loadOrders(), loadCatalog()]);
}
$('#login').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ password: $('#pw').value }) });
    $('#pw').value = ''; $('#loginErr').textContent = '';
    showApp();
  } catch (ex) { $('#loginErr').textContent = ex.message; }
});
$('#logout').addEventListener('click', async () => { await api('/api/admin/logout', { method: 'POST' }).catch(() => {}); showLogin(); });

// ---------- nav ----------
$$('.admin-nav button[data-view]').forEach((b) => b.addEventListener('click', () => {
  $$('.admin-nav button[data-view]').forEach((x) => x.classList.toggle('active', x === b));
  $$('[data-panel]').forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== b.dataset.view));
  if (b.dataset.view === 'orders') loadOrders();
  if (b.dataset.view === 'inventory') loadOrders().then(renderIngredients);
  if (b.dataset.view === 'sales') loadSales();
  if (b.dataset.view === 'walkin') loadOrders().then(renderWalkin);
}));

// ---------- orders ----------
// Paid orders that are not finished yet. They hold ingredients in the ingredient check.
const ACTIVE = ['approved', 'preparing', 'ready', 'delivering'];
const statusLabel = (id) => state.statuses.find((s) => s.id === id)?.label || id;

$('#orderTabs').addEventListener('click', (e) => {
  const t = e.target.closest('button[data-status]');
  if (!t) return;
  state.status = t.dataset.status;
  renderTabs(); renderOrders();
});
$('#orderSearch').addEventListener('input', (e) => { state.search = e.target.value.trim().toLowerCase(); renderOrders(); });
$('#refresh').addEventListener('click', () => loadOrders().then(() => toast('Updated')));

async function loadOrders() {
  const d = await api('/api/admin/orders');
  Object.assign(state, { orders: d.orders, remaining: d.remaining, ingredients: d.ingredients, statuses: d.statuses });
  currency = d.currency;
  renderTabs();
  renderOrders();
}

function renderTabs() {
  const tabs = [{ id: 'all', label: 'All' }, ...state.statuses];
  $('#orderTabs').innerHTML = tabs.map((t) => {
    const n = t.id === 'all' ? state.orders.length : state.orders.filter((o) => o.status === t.id).length;
    return `<button data-status="${t.id}" class="${state.status === t.id ? 'active' : ''}">${esc(t.label)} <span class="n">${n}</span></button>`;
  }).join('');
}

const ICON = {
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 5v9"/><circle cx="12" cy="19" r=".6" fill="currentColor"/></svg>',
  wait: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  no: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M7 7l10 10M17 7L7 17"/></svg>',
};
const dot = (k) => `<span class="status ${k}" style="width:26px;height:26px">${ICON[k].replace('<svg', '<svg width="14" height="14"')}</span>`;
const STOCK_KEY = `<span>${dot('ok')} Enough ingredients</span><span>${dot('warn')} Not enough after the orders above it</span>`;

const LEGENDS = {
  all: 'Every order, newest first. Change an order\'s status with the list on its right.',
  unapproved: 'Match each order number with the payment screenshot the customer sent on Messenger, then mark it fully paid or cancel it. Oldest orders are at the top.',
  approved: `${STOCK_KEY}<span>Oldest orders are at the top.</span>`,
  preparing: `${STOCK_KEY}<span>Orders you're baking now.</span>`,
  ready: 'Orders waiting for the customer to pick up.',
  delivering: 'Orders on the way to the customer.',
  completed: 'Finished orders. Their ingredients have been taken out of stock.',
  rejected: 'Cancelled orders, for example when the payment didn\'t arrive. You can still change their status.',
};
const EMPTY = {
  all: 'No orders yet.',
  unapproved: 'No orders are waiting for a payment check.',
  approved: 'No fully paid orders waiting to be prepared.',
  preparing: 'Nothing is being prepared.',
  ready: 'No orders are waiting for pickup.',
  delivering: 'No orders are out for delivery.',
  completed: 'Completed orders will show up here.',
  rejected: 'No cancelled orders.',
};
// The usual next step for each status, shown as the main button.
const NEXT = {
  unapproved: ['approved', 'Mark fully paid', 'ok'],
  approved: ['preparing', 'Start preparing', ''],
  preparing: ['ready', 'Ready for pickup', ''],
  ready: ['completed', 'Mark completed', ''],
  delivering: ['completed', 'Mark completed', ''],
};

function renderOrders() {
  $('#legend').innerHTML = LEGENDS[state.status] || '';
  let list = state.status === 'all' ? [...state.orders] : state.orders.filter((o) => o.status === state.status);
  if (['all', 'completed', 'rejected'].includes(state.status)) list = list.reverse();
  const q = state.search;
  if (q) list = list.filter((o) => [o.customer.name, o.customer.phone, o.code, o.ref].some((v) => String(v || '').toLowerCase().includes(q)));
  if (!list.length) { $('#orders').innerHTML = `<div class="queue-empty">${q ? 'No orders match your search.' : EMPTY[state.status]}</div>`; return; }
  $('#orders').innerHTML = list.map(orderCard).join('');
}

function orderCard(o) {
  const c = o.customer;
  const when = new Date(o.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  let kind = 'wait';
  let shortHtml = '';
  if (ACTIVE.includes(o.status) && o.check) {
    if (o.check.enough) kind = 'ok';
    else {
      kind = 'warn';
      shortHtml = `<p class="short">Not enough ${o.check.short.map((s) => `${esc(s.name.toLowerCase())}: needs ${fmtNum(s.need)} ${esc(s.unit)}, ${fmtNum(s.have)} ${esc(s.unit)} left`).join('; ')}</p>`;
    }
  } else if (o.status === 'completed') kind = 'ok';
  else if (o.status === 'rejected') kind = 'no';
  const title = { ok: ACTIVE.includes(o.status) ? 'Enough ingredients' : 'Completed', warn: 'Not enough ingredients', wait: 'Waiting for payment check', no: 'Cancelled' }[kind];

  const next = NEXT[o.status];
  const payLabel = o.paymentMethod === 'cash' ? 'cash' : state.settings?.payment?.[o.paymentMethod]?.label || o.paymentMethod;
  const fact = (k, v) => (v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : '');

  return `<article class="order ${kind === 'warn' ? 'is-warn' : ''}">
    <div class="status ${kind}" title="${title}" aria-label="${title}">${ICON[kind]}</div>
    <div>
      <div class="order-title"><h3>${esc(c.name)}</h3><span class="pill st-${esc(o.status)}">${esc(statusLabel(o.status))}</span><span class="when">Received ${esc(when)}</span></div>
      <ul class="order-items">${o.items.map((i) => `<li><b>${i.qty}</b> ${esc(i.name)}${i.pack ? ` <small class="muted">(${packLabel(i.pack)})</small>` : ''}</li>`).join('')}</ul>
      <dl class="facts">
        ${fact('Total', `${money(o.total)} by ${esc(payLabel)}`)}
        ${o.voucher ? fact('Voucher', `${esc(o.voucher.code)}, ${o.voucher.percent}% off: ${money(o.voucher.discount)} off ${money(o.subtotal)}`) : ''}
        ${o.source === 'walkin' ? fact('Sold', 'Walk-in, in person') : ''}
        ${fact('Contact number', esc(c.phone))}
        ${fact('Order number', esc(o.code))}
        ${fact('Reference', esc(o.ref))}
      </dl>
      ${o.notes ? `<div class="note"><b>Allergies or anything extra</b>${esc(o.notes)}</div>` : ''}
      ${shortHtml}
    </div>
    <div class="order-side">
      ${next ? `<button class="btn sm ${next[2]}" data-act="${next[0]}" data-id="${o.id}">${next[1]}</button>` : ''}
      <label class="field status-pick"><span>Status</span>
        <select data-id="${o.id}" data-from="${esc(o.status)}" aria-label="Change status of ${esc(o.code)}">
          ${state.statuses.map((s) => `<option value="${s.id}" ${s.id === o.status ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
        </select>
      </label>
    </div>
  </article>`;
}

async function setStatus(id, to, from) {
  if (to === 'rejected' && !confirm('Cancel this order?')) return false;
  if (to === 'completed' && !confirm('Mark as completed? This takes its ingredients out of your stock.')) return false;
  if (from === 'completed' && !confirm('Move this order out of Completed? Its ingredients go back into your stock.')) return false;
  try {
    await api(`/api/admin/orders/${id}/status`, { method: 'POST', body: JSON.stringify({ status: to }) });
    await loadOrders();
    if (to === 'completed' || from === 'completed') await loadCatalog();
    toast(to === 'completed' ? 'Marked completed. Stock updated.' : `Status: ${statusLabel(to)}`);
    return true;
  } catch (ex) { alert(ex.message); return false; }
}

$('#orders').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const o = state.orders.find((x) => x.id === b.dataset.id);
  await setStatus(b.dataset.id, b.dataset.act, o?.status);
});
$('#orders').addEventListener('change', async (e) => {
  const sel = e.target.closest('select[data-id]');
  if (!sel) return;
  if (!(await setStatus(sel.dataset.id, sel.value, sel.dataset.from))) sel.value = sel.dataset.from;
});

// ---------- catalog (ingredients, products, settings) ----------
async function loadCatalog() {
  const d = await api('/api/admin/catalog');
  state.ingredients = d.ingredients; state.settings = d.settings;
  if (!menuDirty) state.products = d.products;
  // Walk-in sales use the saved menu, not unsaved changes in the menu editor.
  state.saleProducts = d.products.filter((p) => p.name);
  currency = d.settings.currency;
  renderIngredients(); renderSettings(); renderWalkin();
  if (!menuDirty) { renderProducts(); restoreMenuDraft(); }
}

function renderIngredients() {
  $('#ingTable').innerHTML = `<thead><tr><th>Ingredient</th><th style="width:100px">Unit</th><th style="width:140px">In stock</th><th style="width:190px">Left after paid orders</th><th style="width:90px"></th></tr></thead><tbody>` +
    state.ingredients.map((i, idx) => {
      const left = state.remaining[i.id];
      const leftTxt = left === undefined ? '' : fmtNum(left) + ' ' + esc(i.unit);
      return `<tr data-idx="${idx}">
        <td><input data-f="name" value="${esc(i.name)}" aria-label="Ingredient name"></td>
        <td><input data-f="unit" value="${esc(i.unit)}" aria-label="Unit"></td>
        <td><input data-f="stock" type="number" min="0" step="any" value="${i.stock}" aria-label="In stock"></td>
        <td class="${left !== undefined && left <= 0 ? 'low' : ''}">${leftTxt}</td>
        <td><button class="btn sm danger" data-del="${idx}">Remove</button></td>
      </tr>`;
    }).join('') + '</tbody>';
}
function collectIngredients() {
  $$('#ingTable tbody tr').forEach((tr) => {
    const i = state.ingredients[tr.dataset.idx];
    for (const inp of $$('input', tr)) i[inp.dataset.f] = inp.dataset.f === 'stock' ? Number(inp.value) : inp.value;
  });
}
$('#ingTable').addEventListener('click', (e) => {
  const d = e.target.closest('[data-del]');
  if (!d) return;
  collectIngredients();
  const ing = state.ingredients[d.dataset.del];
  if (!confirm(`Remove "${ing.name}"? It will also be removed from all recipes when you save.`)) return;
  state.ingredients.splice(d.dataset.del, 1);
  renderIngredients();
});
$('#addIng').addEventListener('click', () => {
  collectIngredients();
  state.ingredients.push({ id: '', name: '', unit: 'g', stock: 0 });
  renderIngredients();
  $$('#ingTable tbody tr input[data-f=name]').at(-1).focus();
});
$('#saveIng').addEventListener('click', async () => {
  collectIngredients();
  try {
    await api('/api/admin/ingredients', { method: 'PUT', body: JSON.stringify({ ingredients: state.ingredients }) });
    await loadCatalog(); await loadOrders(); renderIngredients();
    toast('Ingredients saved');
  } catch (ex) { alert(ex.message); }
});

// Unsaved menu changes. A copy is kept in this browser so a failed save, a lost login or a
// closed tab doesn't lose a product she was adding. It is offered back the next time the menu loads.
const DRAFT_KEY = 'menuDraft';
let menuDirty = false;
function setDirty(on) {
  menuDirty = on;
  $('#prodDirty').classList.toggle('hidden', !on);
  if (on) keepMenuDraft(); else localStorage.removeItem(DRAFT_KEY);
}
function keepMenuDraft() {
  if (!menuDirty || !$('#prodList').children.length) return;
  collectProducts();
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ at: Date.now(), products: state.products })); }
  catch { /* photos can be too big for browser storage; the page itself still has them */ }
}
function restoreMenuDraft() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch {}
  if (!d || !Array.isArray(d.products)) return;
  if (Date.now() - d.at > 3 * 24 * 3600 * 1000) { localStorage.removeItem(DRAFT_KEY); return; }
  const when = new Date(d.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  if (confirm(`You have menu changes from ${when} that were not saved. Put them back so you can save them?`)) {
    state.products = d.products;
    renderProducts();
    setDirty(true);
    $$('.admin-nav button[data-view=menu]')[0]?.click();
    toast('Changes put back. Press Save menu to keep them.');
  } else localStorage.removeItem(DRAFT_KEY);
}
addEventListener('beforeunload', (e) => { if (menuDirty) { keepMenuDraft(); e.preventDefault(); e.returnValue = ''; } });

function renderProducts() {
  const opts = (sel) => state.ingredients.map((i) => `<option value="${esc(i.id)}" ${i.id === sel ? 'selected' : ''}>${esc(i.name)} (${esc(i.unit)})</option>`).join('');
  $('#prodList').innerHTML = state.products.map((p, idx) => `
    <article class="panel prod" data-idx="${idx}">
      <div class="col">
        <h3>${esc(p.name || 'New product')}${p.available ? '' : ' <small class="muted" style="font-size:var(--t-sm)">(hidden from the shop)</small>'}</h3>
        <label class="field"><span>Name</span><input data-f="name" value="${esc(p.name)}"></label>
        <div class="three">
          <label class="field"><span>Pieces in a pack</span><input data-f="basePieces" type="number" min="1" step="1" value="${p.basePieces}"></label>
          <label class="field"><span>Pack price (${esc(currency)})</span><input data-f="basePrice" type="number" min="0" step="any" value="${p.basePrice}"></label>
          <label class="field"><span>Per piece, for leftovers (${esc(currency)})</span><input data-f="extraPrice" type="number" min="0" step="any" value="${p.extraPrice}"></label>
        </div>
        <label class="field"><span>Description</span><textarea data-f="description" rows="2">${esc(p.description)}</textarea></label>
        <label class="check"><input type="checkbox" data-f="available" ${p.available ? 'checked' : ''}> Show on the shop</label>
        <div class="field"><span>Photo <small>(optional)</small></span>
          <div class="qr-edit">
            ${p.image ? `<img src="${esc(p.image)}" alt="" style="object-fit:cover">` : '<span class="none">No photo</span>'}
            <input type="file" accept="image/*" data-img aria-label="Upload photo">
          </div>
        </div>
        <div><button class="btn sm danger" data-delprod>Remove product</button></div>
      </div>
      <div class="recipe-box">
        <h4>Recipe for one batch</h4>
        ${p.recipe.length ? '' : '<p class="muted" style="margin:0 0 .5rem;font-size:var(--t-xs)">No recipe yet. The ingredient check skips this product until you add one.</p>'}
        <label class="field yield"><span>One batch makes</span><span class="inline"><input data-f="batchYield" type="number" min="1" step="1" value="${p.batchYield}"> pieces</span></label>
        <table class="recipe">
          ${p.recipe.map((r, ri) => `<tr data-ri="${ri}">
            <td><select data-r="ingredientId" aria-label="Ingredient">${opts(r.ingredientId)}</select></td>
            <td style="width:130px"><span class="inline"><input data-r="qty" type="number" min="0" step="any" value="${r.qty}" aria-label="Amount"> ${esc(state.ingredients.find((i) => i.id === r.ingredientId)?.unit || '')}</span></td>
            <td style="width:44px"><button class="btn sm danger" data-delr="${ri}" aria-label="Remove ingredient" style="padding:.45rem .7rem">×</button></td>
          </tr>`).join('')}
        </table>
        <button class="btn sm quiet" data-addr style="margin-top:.6rem;background:var(--white)">Add ingredient</button>
      </div>
    </article>`).join('');
}
function collectProducts() {
  $$('#prodList > article').forEach((el) => {
    const p = state.products[el.dataset.idx];
    for (const inp of $$('[data-f]', el)) {
      const f = inp.dataset.f;
      p[f] = f === 'available' ? inp.checked : ['basePieces', 'basePrice', 'extraPrice', 'batchYield'].includes(f) ? Number(inp.value) : inp.value;
    }
    p.recipe = $$('table.recipe tr', el).map((tr) => ({ ingredientId: $('[data-r=ingredientId]', tr).value, qty: Number($('[data-r=qty]', tr).value) }));
  });
}
$('#prodList').addEventListener('click', (e) => {
  const card = e.target.closest('article');
  if (!card) return;
  const p = () => state.products[card.dataset.idx];
  if (e.target.closest('[data-addr]')) { collectProducts(); p().recipe.push({ ingredientId: state.ingredients[0]?.id, qty: 0 }); renderProducts(); setDirty(true); }
  else if (e.target.closest('[data-delr]')) { collectProducts(); p().recipe.splice(e.target.closest('[data-delr]').dataset.delr, 1); renderProducts(); setDirty(true); }
  else if (e.target.closest('[data-delprod]')) {
    collectProducts();
    if (confirm(`Remove "${p().name}" from the menu? (Tip: untick "Show on the shop" to just hide it.)`)) { state.products.splice(card.dataset.idx, 1); renderProducts(); setDirty(true); }
  }
});
$('#prodList').addEventListener('input', () => setDirty(true));
$('#prodList').addEventListener('change', async (e) => {
  setDirty(true);
  if (!e.target.matches('[data-img]')) return;
  const f = e.target.files[0];
  if (f) { collectProducts(); state.products[e.target.closest('article').dataset.idx].image = await readPhoto(f); renderProducts(); setDirty(true); }
});
$('#addProd').addEventListener('click', () => {
  collectProducts();
  state.products.push({ id: '', name: '', available: false, image: '', basePieces: 4, basePrice: 0, extraPrice: 0, batchYield: 12, description: '', recipe: [] });
  renderProducts();
  setDirty(true);
  const card = $$('#prodList > article').at(-1);
  card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  $('[data-f=name]', card).focus({ preventScroll: true });
});
async function saveMenu() {
  collectProducts();
  keepMenuDraft();
  const btns = [$('#saveProd'), $('#saveProd2')];
  btns.forEach((b) => { b.disabled = true; b.textContent = 'Saving…'; });
  try {
    await api('/api/admin/products', { method: 'PUT', body: JSON.stringify({ products: state.products }) });
    setDirty(false);
    await loadCatalog(); await loadOrders();
    toast('Menu saved');
  } catch (ex) { alert('The menu was not saved. ' + ex.message); }
  finally { btns.forEach((b) => { b.disabled = false; b.textContent = 'Save menu'; }); }
}
$('#saveProd').addEventListener('click', saveMenu);
$('#saveProd2').addEventListener('click', saveMenu);

// ---------- settings ----------
const pendingQr = {};
function renderSettings() {
  const s = state.settings, f = $('#settingsForm');
  f.shopName.value = s.shopName; f.tagline.value = s.tagline; f.currency.value = s.currency; f.messengerUrl.value = s.messengerUrl || '';
  $('#adminLogo').textContent = s.shopName;
  $('#payEdit').innerHTML = ['bank', 'ewallet'].map((k) => {
    const p = s.payment[k];
    return `<h3>${k === 'bank' ? 'Bank transfer' : 'E-wallet'}</h3>
      <label class="field"><span>Name customers see</span><input data-p="${k}" data-k="label" value="${esc(p.label)}"></label>
      <div class="two">
        <label class="field"><span>Account name</span><input data-p="${k}" data-k="accountName" value="${esc(p.accountName)}"></label>
        <label class="field"><span>Account or mobile number <small>(optional)</small></span><input data-p="${k}" data-k="accountNumber" value="${esc(p.accountNumber)}"></label>
      </div>
      <div class="field"><span>QR code</span>
        <div class="qr-edit">
          ${p.qr ? `<img src="${esc(p.qr)}" alt="">` : '<span class="none">No QR yet</span>'}
          <input type="file" accept="image/*" data-qr="${k}" aria-label="Upload ${k} QR code">
        </div>
      </div>`;
  }).join('');
}
$('#payEdit').addEventListener('change', async (e) => {
  if (e.target.dataset.qr && e.target.files[0]) pendingQr[e.target.dataset.qr] = await readFile(e.target.files[0]);
});
$('#settingsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const payment = { bank: {}, ewallet: {} };
  $$('[data-p]', f).forEach((i) => { payment[i.dataset.p][i.dataset.k] = i.value; });
  for (const k of ['bank', 'ewallet']) if (pendingQr[k]) payment[k].qr = pendingQr[k];
  try {
    await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify({ shopName: f.shopName.value, tagline: f.tagline.value, currency: f.currency.value, messengerUrl: f.messengerUrl.value, payment }) });
    for (const k in pendingQr) delete pendingQr[k];
    await loadCatalog(); $('#setErr').textContent = '';
    toast('Settings saved');
  } catch (ex) { $('#setErr').textContent = ex.message; }
});
$('#pwForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    await api('/api/admin/password', { method: 'POST', body: JSON.stringify({ current: f.current.value, next: f.next.value }) });
    f.reset(); $('#pwErr').textContent = '';
    toast('Password changed');
  } catch (ex) { $('#pwErr').textContent = ex.message; }
});

// ---------- sales ----------
// Dates are plain YYYY-MM-DD strings (Philippine calendar days from the server).
const DAY_MS = 86400000;
const toD = (s) => new Date(s + 'T00:00:00Z');
const fromD = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => fromD(new Date(toD(s).getTime() + n * DAY_MS));
const daysBetween = (a, b) => Math.round((toD(b) - toD(a)) / DAY_MS);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayLabel = (s, long) => toD(s).toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric', ...(long ? { weekday: 'long' } : {}) });
const daysInMonth = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); // m is 0-based
const money0 = (n) => currency + Math.round(n).toLocaleString();

let sales = null;
let salesRange = 14;

async function loadSales() {
  sales = await api('/api/admin/sales');
  currency = sales.currency;
  $$('#pastForm .cur').forEach((e) => { e.textContent = currency; });
  // Daily totals: site orders plus past sales spread evenly over their dates.
  const daily = {};
  const add = (day, amount, count) => { const d = (daily[day] ||= { amount: 0, count: 0 }); d.amount += amount; d.count += count; };
  for (const o of sales.orders) add(o.day, o.total, 1);
  // Voucher discounts by day, already taken out of the totals above.
  const offs = {};
  for (const o of sales.orders) if (o.discount) { const d = (offs[o.day] ||= { amount: 0, count: 0 }); d.amount += o.discount; d.count += 1; }
  sales.discounts = offs;
  for (const p of sales.pastSales) {
    const n = daysBetween(p.from, p.to) + 1;
    for (let i = 0; i < n; i++) add(addDays(p.from, i), p.amount / n, p.count / n);
  }
  sales.daily = daily;
  sales.firstDay = Object.keys(daily).filter((d) => daily[d].amount > 0).sort()[0] || null;
  renderSales(); renderProjection(); renderPast();
}

$('#rangeTabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-range]');
  if (!b) return;
  salesRange = Number(b.dataset.range);
  $$('#rangeTabs button').forEach((x) => x.classList.toggle('active', x === b));
  renderSales();
});

function sumRange(from, to) {
  let amount = 0, count = 0;
  for (const [d, v] of Object.entries(sales.daily)) if (d >= from && d <= to) { amount += v.amount; count += v.count; }
  return { amount, count };
}

function renderSales() {
  const to = sales.today, from = addDays(to, -(salesRange - 1));
  const prevTo = addDays(from, -1), prevFrom = addDays(prevTo, -(salesRange - 1));
  const cur = sumRange(from, to), prev = sumRange(prevFrom, prevTo);
  const days = Array.from({ length: salesRange }, (_, i) => addDays(from, i));
  const best = days.reduce((b, d) => ((sales.daily[d]?.amount || 0) > (sales.daily[b]?.amount || 0) ? d : b), days[0]);
  const bestAmt = sales.daily[best]?.amount || 0;
  const change = prev.amount > 0 ? ((cur.amount - prev.amount) / prev.amount) * 100 : null;
  const count = Math.round(cur.count);
  let off = 0, offCount = 0;
  for (const [d, v] of Object.entries(sales.discounts)) if (d >= from && d <= to) { off += v.amount; offCount += v.count; }
  $('#salesStats').innerHTML = `
    <div class="stat big"><span>Total sales</span><b>${money(cur.amount.toFixed(2))}</b>
      <small>${esc(dayLabel(from))}${salesRange === 365 ? ', ' + from.slice(0, 4) : ''} to ${esc(dayLabel(to))}${salesRange === 365 ? ', ' + to.slice(0, 4) : ''}${change === null ? '' : ` · ${change >= 0 ? 'up' : 'down'} ${Math.abs(change).toFixed(0)}% from the ${salesRange} days before`}</small></div>
    <div class="stat"><span>Sales</span><b>${count}</b></div>
    <div class="stat"><span>Average sale</span><b>${count ? money0(cur.amount / cur.count) : '-'}</b></div>
    ${offCount ? `<div class="stat"><span>Voucher discounts</span><b>${money(off.toFixed(2))}</b><small>${offCount} order${offCount === 1 ? '' : 's'}, already taken out of total sales</small></div>` : ''}
    <div class="stat"><span>Best day</span><b>${bestAmt ? money0(bestAmt) : '-'}</b><small>${bestAmt ? esc(dayLabel(best)) : 'No sales yet'}</small></div>`;

  if (salesRange === 365) {
    // 12 months: one column per month, ending with this month.
    const [ty, tm] = sales.today.split('-').map(Number);
    const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(Date.UTC(ty, tm - 1 - 11 + i, 1)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() }; });
    const rows = months.map(({ y, m }) => {
      const key = `${y}-${String(m + 1).padStart(2, '0')}`;
      return { label: `${MONTHS[m]} ${String(y).slice(2)}`, tip: `${MONTHS[m]} ${y}`, parts: [sumRange(key + '-01', key + '-31').amount] };
    });
    $('#salesChartTitle').textContent = 'Sales by month';
    $('#salesChart').innerHTML = '';
    columnChart($('#salesChart'), rows, ['actual']);
  } else {
    $('#salesChartTitle').textContent = 'Sales by day';
    lineChart($('#salesChart'), days.map((d) => ({ x: d, y: sales.daily[d]?.amount || 0, n: Math.round(sales.daily[d]?.count || 0) })));
  }

  // What sold, from site orders in the range.
  const items = {};
  for (const o of sales.orders) if (o.day >= from && o.day <= to) for (const i of o.items) {
    const t = (items[i.name] ||= { qty: 0, amount: 0 }); t.qty += i.qty; t.amount += i.amount ?? i.price;
  }
  const list = Object.entries(items).sort((a, b) => b[1].amount - a[1].amount);
  $('#topItems').innerHTML = list.length
    ? `<thead><tr><th>Item</th><th class="num">Pieces</th><th class="num">Sales</th></tr></thead><tbody>${list.map(([n, t]) => `<tr><td>${esc(n)}</td><td class="num">${t.qty}</td><td class="num">${money(t.amount)}</td></tr>`).join('')}</tbody>`
    : '<tbody><tr><td class="muted">No orders on the site in these dates.</td></tr></tbody>';
}

// ---------- projection ----------
// Run rate: average sales per day over the last 28 days (or since the first sale, if that is sooner).
// Each future month = run rate × days in the month, grown by the monthly growth rate you set.
const GROWTH_KEY = 'projGrowth';
$('#projGrowth').value = localStorage.getItem(GROWTH_KEY) ?? 0;
$('#projGrowth').addEventListener('input', () => { localStorage.setItem(GROWTH_KEY, $('#projGrowth').value); renderProjection(); });
$('#projYear').addEventListener('change', renderProjection);

function renderProjection() {
  const today = sales.today;
  const [ty, tm] = today.split('-').map(Number); // tm is 1-based
  if (!$('#projYear').options.length) {
    $('#projYear').innerHTML = [ty, ty + 1].map((y) => `<option value="${y}">${y}</option>`).join('');
    $('#projYear').value = tm === 12 ? ty + 1 : ty;
  }
  const year = Number($('#projYear').value);
  const g = Math.max(-50, Math.min(100, Number($('#projGrowth').value) || 0)) / 100;

  if (!sales.firstDay) {
    $('#projBasis').textContent = 'There are no sales yet. Add past sales below, or wait for paid orders, to see a projection.';
    $('#projStats').innerHTML = ''; $('#projChart').innerHTML = ''; $('#projTable').innerHTML = '';
    return;
  }
  const winFrom = [addDays(today, -27), sales.firstDay].sort()[1];
  const winDays = daysBetween(winFrom, today) + 1;
  const rate = sumRange(winFrom, today).amount / winDays;
  $('#projBasis').textContent = `Based on ${money0(rate)} a day, the average from ${dayLabel(winFrom)} to ${dayLabel(today)} (${winDays} days)` +
    `${g ? `, growing ${(g * 100).toFixed(0)}% each month` : ''}. Months already over show actual sales only.` +
    (winDays < 28 ? ' With less than 4 weeks of sales, treat this as a rough guide.' : '');

  const rows = [];
  for (let m = 0; m < 12; m++) {
    const key = `${year}-${String(m + 1).padStart(2, '0')}`;
    const actual = sumRange(key + '-01', key + '-31').amount;
    const k = (year - ty) * 12 + (m + 1 - tm); // months from now
    let projected = 0;
    if (k === 0) projected = rate * (daysInMonth(year, m) - Number(today.slice(8)));
    else if (k > 0) projected = rate * daysInMonth(year, m) * Math.pow(1 + g, k);
    rows.push({ label: MONTHS[m], tip: `${MONTHS[m]} ${year}`, parts: [actual, projected] });
  }
  const totA = rows.reduce((s, r) => s + r.parts[0], 0), totP = rows.reduce((s, r) => s + r.parts[1], 0);
  $('#projStats').innerHTML = `
    <div class="stat big"><span>${year} total, actual and projected</span><b>${money0(totA + totP)}</b></div>
    <div class="stat"><span>Actual so far</span><b>${money0(totA)}</b></div>
    <div class="stat"><span>Projected for the rest of ${year}</span><b>${money0(totP)}</b></div>
    <div class="stat"><span>Average month</span><b>${money0((totA + totP) / 12)}</b></div>`;
  $('#projChartTitle').textContent = `Sales by month, ${year}`;
  $('#projChart').innerHTML = '';
  columnChart($('#projChart'), rows, ['actual', 'projected']);
  $('#projTable').innerHTML = `<thead><tr><th>Month</th><th class="num">Actual</th><th class="num">Projected</th><th class="num">Total</th></tr></thead><tbody>` +
    rows.map((r) => `<tr><td>${r.tip}</td><td class="num">${r.parts[0] ? money0(r.parts[0]) : '-'}</td><td class="num">${r.parts[1] ? money0(r.parts[1]) : '-'}</td><td class="num">${money0(r.parts[0] + r.parts[1])}</td></tr>`).join('') +
    `</tbody><tfoot><tr><th>Year</th><th class="num">${money0(totA)}</th><th class="num">${money0(totP)}</th><th class="num">${money0(totA + totP)}</th></tr></tfoot>`;
}

// ---------- past sales ----------
function renderPast() {
  const list = sales.pastSales;
  $('#pastList').innerHTML = list.length
    ? `<thead><tr><th>Dates</th><th class="num">Total</th><th class="num">Sales</th><th>Note</th><th></th></tr></thead><tbody>` +
      list.map((p) => `<tr><td>${esc(dayLabel(p.from))}${p.to !== p.from ? ' to ' + esc(dayLabel(p.to)) : ''}, ${p.from.slice(0, 4)}</td><td class="num">${money(p.amount)}</td><td class="num">${p.count || '-'}</td><td>${esc(p.note)}</td><td style="width:90px"><button class="btn sm danger" data-delpast="${esc(p.id)}">Remove</button></td></tr>`).join('') + '</tbody>'
    : '<tbody><tr><td class="muted">No past sales added.</td></tr></tbody>';
}
$('#pastForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    await api('/api/admin/past-sales', { method: 'POST', body: JSON.stringify({ from: f.from.value, to: f.to.value || f.from.value, amount: f.amount.value, count: f.count.value, note: f.note.value }) });
    f.reset(); $('#pastErr').textContent = '';
    await loadSales();
    toast('Past sales added');
  } catch (ex) { $('#pastErr').textContent = ex.message; }
});
$('#pastList').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-delpast]');
  if (!b || !confirm('Remove these past sales?')) return;
  try { await api('/api/admin/past-sales/' + b.dataset.delpast, { method: 'DELETE' }); await loadSales(); toast('Removed'); }
  catch (ex) { alert(ex.message); }
});

// ---------- charts (plain SVG) ----------
const SVGNS = 'http://www.w3.org/2000/svg';
function niceMax(v) {
  if (v <= 0) return 1000;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const k of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (k * p >= v) return k * p;
  return 10 * p;
}
const tick = (v) => (v >= 10000 ? currency + (v / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 }) + 'K' : currency + Math.round(v).toLocaleString());

function frame(el, n) {
  const W = Math.max(320, el.clientWidth || 640), H = 260;
  const pad = { l: 58, r: 16, t: 14, b: 30 };
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img"></svg><div class="tip hidden"></div>`;
  return { svg: el.querySelector('svg'), tipEl: el.querySelector('.tip'), W, H, pad, iw: W - pad.l - pad.r, ih: H - pad.t - pad.b };
}
function axes(f, max) {
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const v = (max / 4) * i, y = f.pad.t + f.ih - (v / max) * f.ih;
    g += `<line class="grid" x1="${f.pad.l}" x2="${f.W - f.pad.r}" y1="${y}" y2="${y}"/><text class="ax" x="${f.pad.l - 8}" y="${y + 4}" text-anchor="end">${tick(v)}</text>`;
  }
  return g;
}
function showTip(f, x, y, html) {
  f.tipEl.innerHTML = html; f.tipEl.classList.remove('hidden');
  const r = f.svg.getBoundingClientRect(), sx = r.width / f.W;
  const left = Math.min(Math.max(x * sx - f.tipEl.offsetWidth / 2, 0), r.width - f.tipEl.offsetWidth);
  f.tipEl.style.left = left + 'px'; f.tipEl.style.top = Math.max(0, y * sx - f.tipEl.offsetHeight - 12) + 'px';
}

function lineChart(el, pts) {
  const f = frame(el, pts.length);
  const max = niceMax(Math.max(...pts.map((p) => p.y)));
  const X = (i) => f.pad.l + (pts.length === 1 ? f.iw / 2 : (i / (pts.length - 1)) * f.iw);
  const Y = (v) => f.pad.t + f.ih - (v / max) * f.ih;
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
  const area = `${path}L${X(pts.length - 1)},${Y(0)}L${X(0)},${Y(0)}Z`;
  const every = Math.ceil(pts.length / 6);
  const xl = pts.map((p, i) => (i % every === 0 || i === pts.length - 1) && !(i !== pts.length - 1 && pts.length - 1 - i < every / 2)
    ? `<text class="ax" x="${X(i)}" y="${f.H - 8}" text-anchor="middle">${esc(dayLabel(p.x))}</text>` : '').join('');
  const last = pts[pts.length - 1];
  f.svg.innerHTML = axes(f, max) + `<path class="area" d="${area}"/><path class="line" d="${path}"/>${xl}` +
    `<circle class="end" cx="${X(pts.length - 1)}" cy="${Y(last.y)}" r="4.5"/>` +
    `<line class="cross hidden" y1="${f.pad.t}" y2="${f.pad.t + f.ih}"/><circle class="hov hidden" r="5"/>`;
  f.svg.setAttribute('aria-label', `Sales by day, ${pts.length} days. The table and totals above give the figures.`);
  const cross = f.svg.querySelector('.cross'), hov = f.svg.querySelector('.hov');
  const move = (ev) => {
    const r = f.svg.getBoundingClientRect();
    const x = ((ev.clientX - r.left) / r.width) * f.W;
    const i = Math.max(0, Math.min(pts.length - 1, Math.round(((x - f.pad.l) / f.iw) * (pts.length - 1))));
    const p = pts[i];
    cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.classList.remove('hidden');
    hov.setAttribute('cx', X(i)); hov.setAttribute('cy', Y(p.y)); hov.classList.remove('hidden');
    showTip(f, X(i), Y(p.y), `<span>${esc(dayLabel(p.x, true))}</span><b>${p.y ? money(p.y.toFixed(2)) : 'Nothing sold'}</b>${p.n ? `<span>${p.n} sale${p.n === 1 ? '' : 's'}</span>` : ''}`);
  };
  f.svg.addEventListener('pointermove', move);
  f.svg.addEventListener('pointerdown', move);
  f.svg.addEventListener('pointerleave', () => { cross.classList.add('hidden'); hov.classList.add('hidden'); f.tipEl.classList.add('hidden'); });
}

// rows: [{label, tip, parts: [actual, projected?]}]; parts stack from the baseline up.
function columnChart(el, rows, kinds) {
  const f = frame(el, rows.length);
  const max = niceMax(Math.max(...rows.map((r) => r.parts.reduce((a, b) => a + b, 0))));
  const band = f.iw / rows.length, bw = Math.min(24, band * 0.6);
  const Y = (v) => f.pad.t + f.ih - (v / max) * f.ih;
  let marks = '';
  rows.forEach((r, i) => {
    const cx = f.pad.l + band * i + band / 2;
    let base = 0;
    const segs = r.parts.map((v, k) => ({ v, k })).filter((s) => s.v > 0);
    segs.forEach((s, j) => {
      const y0 = Y(base), y1 = Y(base + s.v);
      const top = j === segs.length - 1;
      const gap = j > 0 ? 2 : 0; // surface gap between stacked parts
      const h = Math.max(0, y0 - y1 - gap);
      const x = cx - bw / 2, y = y1;
      const rr = top ? Math.min(4, h) : 0;
      // Rounded top on the last part only; square at the baseline.
      marks += `<path class="col ${kinds[s.k]}" d="M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + bw - rr}Q${x + bw},${y} ${x + bw},${y + rr}V${y + h}Z"/>`;
      base += s.v;
    });
    marks += `<text class="ax" x="${cx}" y="${f.H - 8}" text-anchor="middle">${esc(r.label)}</text>`;
    marks += `<rect class="hit" data-i="${i}" x="${cx - band / 2}" y="${f.pad.t}" width="${band}" height="${f.ih}"/>`;
  });
  f.svg.innerHTML = `<defs><pattern id="hatch-${el.id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" class="hatch-bg"/><line x1="0" y1="0" x2="0" y2="6" class="hatch-line"/></pattern></defs>` +
    axes(f, max) + marks;
  f.svg.querySelectorAll('.col.projected').forEach((p) => p.setAttribute('fill', `url(#hatch-${el.id})`));
  f.svg.setAttribute('aria-label', 'Sales by month. The table gives the figures.');
  f.svg.addEventListener('pointermove', (ev) => {
    const hit = ev.target.closest('.hit');
    if (!hit) return;
    const r = rows[hit.dataset.i], tot = r.parts.reduce((a, b) => a + b, 0);
    const cx = f.pad.l + band * hit.dataset.i + band / 2;
    showTip(f, cx, Y(tot), `<span>${esc(r.tip)}</span><b>${money0(tot)}</b>` +
      (kinds.length > 1 ? `<span>Actual ${money0(r.parts[0])} · Projected ${money0(r.parts[1])}</span>` : ''));
  });
  f.svg.addEventListener('pointerleave', () => f.tipEl.classList.add('hidden'));
}
addEventListener('resize', () => { if (sales && !$('[data-panel=sales]').classList.contains('hidden')) { renderSales(); renderProjection(); } });

// ---------- walk-in ----------
// A sale to someone who buys in person. Lines are priced by boxes like the shop: every full box
// at the pack price, leftover pieces at the price per piece. The price box starts at that amount
// and can be changed for a discount; changing the pieces puts it back to the box price.
const wi = { items: [], pay: 'cash', status: 'completed' };
const wiProd = (id) => (state.saleProducts || []).find((p) => p.id === id);
const wiSplit = (p, q) => { const boxes = Math.floor(q / p.basePieces); return { boxes, extra: q - boxes * p.basePieces }; };
const wiList = (p, q) => { if (q <= 0) return 0; const k = wiSplit(p, q); return Math.round((k.boxes * p.basePrice + k.extra * p.extraPrice) * 100) / 100; };
const wiLinePrice = (it) => (it.price === null ? wiList(wiProd(it.productId), it.qty) : Number(it.price) || 0);

function renderWalkin() {
  if (!state.settings) return;
  const prods = state.saleProducts || [];
  wi.items = wi.items.filter((it) => wiProd(it.productId));
  const pays = [['cash', 'Cash'], ['bank', state.settings.payment.bank.label], ['ewallet', state.settings.payment.ewallet.label]];
  $('#wiPay').innerHTML = pays.map(([id, label]) => `<button type="button" data-pay="${id}" class="${wi.pay === id ? 'active' : ''}" aria-pressed="${wi.pay === id}">${esc(label)}</button>`).join('');
  const added = new Set(wi.items.map((it) => it.productId));
  const left = prods.filter((p) => !added.has(p.id));
  $('#wiAdd').innerHTML = `<option value="">Choose a product</option>` + left.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  $('#wiAdd').closest('.wi-add').classList.toggle('hidden', !left.length);

  // Ingredients left after paid orders, minus what the lines above this one use.
  const avail = { ...state.remaining };
  $('#wiItems').innerHTML = wi.items.length ? wi.items.map((it, idx) => {
    const p = wiProd(it.productId);
    const byPc = p.extraPrice > 0;
    const unit = byPc ? it.unit : 'box';
    const k = wiSplit(p, it.qty);
    const list = wiList(p, it.qty);
    const short = [];
    for (const r of p.recipe || []) {
      const need = (r.qty / (p.batchYield || 1)) * it.qty;
      const have = avail[r.ingredientId] ?? 0;
      if (have + 1e-9 < need) {
        const ing = state.ingredients.find((i) => i.id === r.ingredientId);
        short.push(`${esc((ing?.name || r.ingredientId).toLowerCase())}: needs ${fmtNum(need)} ${esc(ing?.unit || '')}, ${fmtNum(Math.max(0, have))} ${esc(ing?.unit || '')} left`);
      }
      avail[r.ingredientId] = have - need;
    }
    const chip = (id, label, pcs, price) => `<button type="button" class="pack-chip" data-unit="${id}" aria-pressed="${unit === id}"><b>${label}</b><span>${pcs} pc${pcs === 1 ? '' : 's'} · ${money(price)}</span></button>`;
    const step = unit === 'box' ? p.basePieces : 1;
    const splitTxt = k.boxes ? `${k.boxes} box${k.boxes === 1 ? '' : 'es'}${k.extra ? ` + ${k.extra} pc${k.extra === 1 ? '' : 's'}` : ''}` : `${k.extra} pc${k.extra === 1 ? '' : 's'}`;
    const edited = it.price !== null && Number(it.price) !== list;
    return `<div class="wi-card" data-idx="${idx}">
      <div class="wi-head"><h4>${esc(p.name)}</h4><button type="button" class="wi-x" data-remove aria-label="Remove ${esc(p.name)}">×</button></div>
      <div class="packs">${chip('box', 'Box', p.basePieces, p.basePrice)}${byPc ? chip('pc', 'Per pc', 1, p.extraPrice) : ''}</div>
      <div class="wi-row">
        <span class="stepper"><button type="button" data-d="-1" aria-label="Fewer ${esc(p.name)}" ${it.qty - step < 1 ? 'disabled' : ''}>−</button><output aria-live="polite">${it.qty} pcs</output><button type="button" data-d="1" aria-label="More ${esc(p.name)}">+</button></span>
        <label class="wi-price"><span class="cur">${esc(currency)}</span><input type="number" min="0" step="any" inputmode="decimal" data-price value="${it.price === null ? list : esc(it.price)}" aria-label="Price for ${esc(p.name)}"></label>
      </div>
      <p class="wi-meta"><b>${splitTxt}</b> · ${it.qty} pcs from stock${edited ? ` · box price ${money(list)} <button type="button" class="linkish" data-reset>Use box price</button>` : ''}</p>
      ${!byPc && k.extra ? `<p class="short">${esc(p.name)} has no price per piece, so the ${k.extra} leftover piece${k.extra === 1 ? ' is' : 's are'} free unless you change the price.</p>` : ''}
      ${short.length ? `<p class="short">Not enough ${short.join('; ')}</p>` : ''}
    </div>`;
  }).join('') : '<p class="muted wi-empty">No products yet. Add one below.</p>';
  renderWalkinTotal();
}
function renderWalkinTotal() {
  const total = wi.items.reduce((sum, it) => sum + wiLinePrice(it), 0);
  $('#wiTotal').textContent = money(Math.round(total * 100) / 100);
}

$('#wiAdd').addEventListener('change', (e) => {
  const p = wiProd(e.target.value);
  if (!p) return;
  wi.items.push({ productId: p.id, qty: p.basePieces, unit: 'box', price: null });
  renderWalkin();
});
$('#wiItems').addEventListener('click', (e) => {
  const card = e.target.closest('.wi-card');
  if (!card) return;
  const idx = Number(card.dataset.idx);
  const it = wi.items[idx];
  const p = wiProd(it.productId);
  if (e.target.closest('[data-remove]')) { wi.items = wi.items.filter((x, n) => n !== idx); renderWalkin(); return; }
  if (e.target.closest('[data-reset]')) { it.price = null; renderWalkin(); return; }
  const c = e.target.closest('button[data-unit]');
  if (c) { it.unit = c.dataset.unit; renderWalkin(); return; }
  const b = e.target.closest('button[data-d]');
  if (!b) return;
  const step = p.extraPrice > 0 && it.unit === 'pc' ? 1 : p.basePieces;
  const q = it.qty + Number(b.dataset.d) * step;
  if (q < 1 || q > 500) return;
  it.qty = q; it.price = null;
  renderWalkin();
  $(`#wiItems .wi-card[data-idx="${idx}"] button[data-d="${b.dataset.d}"]`)?.focus();
});
$('#wiItems').addEventListener('input', (e) => {
  const inp = e.target.closest('input[data-price]');
  if (!inp) return;
  wi.items[Number(inp.closest('.wi-card').dataset.idx)].price = inp.value;
  renderWalkinTotal();
});
// Shows the "box price" note once she leaves the price box.
$('#wiItems').addEventListener('change', (e) => { if (e.target.closest('input[data-price]')) renderWalkin(); });
$('#wiPay').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-pay]');
  if (b) { wi.pay = b.dataset.pay; renderWalkin(); }
});
$('#wiStatus').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-status]');
  if (!b) return;
  wi.status = b.dataset.status;
  $$('#wiStatus button').forEach((x) => { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', x === b); });
  $('#wiStatusHelp').textContent = wi.status === 'completed'
    ? 'Saved as Completed. Its ingredients come out of stock now.'
    : 'Saved as Fully paid, so it waits in Orders and holds its ingredients until you mark it completed.';
});
$('#walkin').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = (m) => { $('#wiErr').textContent = m; };
  if (!wi.items.length) return err('Add at least one product.');
  const bad = wi.items.find((it) => it.price !== null && (it.price === '' || !(Number(it.price) >= 0)));
  if (bad) return err(`Enter a price for ${wiProd(bad.productId).name}, or press Use box price.`);
  err('');
  const btn = $('#wiSave');
  btn.disabled = true; btn.textContent = 'Saving…';
  try {
    const d = await api('/api/admin/walkin', {
      method: 'POST',
      body: JSON.stringify({
        name: $('#wiName').value, notes: $('#wiNotes').value, paymentMethod: wi.pay, status: wi.status,
        items: wi.items.map((it) => ({ productId: it.productId, qty: it.qty, price: it.price === null ? null : Number(it.price) })),
      }),
    });
    wi.items = [];
    $('#wiName').value = ''; $('#wiNotes').value = '';
    toast(`Saved ${d.code}, ${money(d.total)}`);
    await Promise.all([loadOrders(), loadCatalog()]);
  } catch (ex) { err(ex.message); }
  finally { btn.disabled = false; btn.textContent = 'Save walk-in sale'; }
});

// ---------- boot ----------
fetch('/api/admin/me').then((r) => (r.ok ? showApp() : showLogin()));
