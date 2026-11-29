const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtNum = (n) => Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 });
let currency = '₱';
const money = (n) => currency + fmtNum(n);

let state = { status: 'unapproved', orders: [], remaining: {}, ingredients: [], products: [], settings: null };

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

async function api(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && !url.endsWith('/login')) { showLogin(); throw new Error('Please log in again.'); }
  if (!r.ok) throw new Error(data.error || 'Request failed');
  return data;
}
const readFile = (f) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f); });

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
}));

// ---------- orders ----------
$$('#orderTabs button').forEach((t) => t.addEventListener('click', () => {
  state.status = t.dataset.status;
  $$('#orderTabs button').forEach((x) => x.classList.toggle('active', x === t));
  renderOrders();
}));
$('#refresh').addEventListener('click', () => loadOrders().then(() => toast('Updated')));

async function loadOrders() {
  const d = await api('/api/admin/orders');
  Object.assign(state, { orders: d.orders, remaining: d.remaining, ingredients: d.ingredients });
  currency = d.currency;
  for (const s of ['unapproved', 'approved', 'completed', 'rejected']) $('#c-' + s).textContent = d.orders.filter((o) => o.status === s).length;
  renderOrders();
}

const ICON = {
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 5v9"/><circle cx="12" cy="19" r=".6" fill="currentColor"/></svg>',
  wait: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  no: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M7 7l10 10M17 7L7 17"/></svg>',
};
const dot = (k) => `<span class="status ${k}" style="width:26px;height:26px">${ICON[k].replace('<svg', '<svg width="14" height="14"')}</span>`;

const LEGENDS = {
  unapproved: 'Match each order number with the payment screenshot the customer sent on Messenger, then approve or reject. Oldest orders are at the top.',
  approved: `<span>${dot('ok')} Enough ingredients</span><span>${dot('warn')} Not enough after the orders above it</span><span>Oldest orders are at the top.</span>`,
  completed: 'Finished orders. Their ingredients have been taken out of stock.',
  rejected: 'Orders you turned down, for example when the payment didn\'t arrive. You can move them back to unapproved.',
};
const EMPTY = {
  unapproved: 'No orders are waiting for a payment check.',
  approved: 'No approved orders. Approve one from the Unapproved tab.',
  completed: 'Completed orders will show up here.',
  rejected: 'No rejected orders.',
};

function renderOrders() {
  $('#legend').innerHTML = LEGENDS[state.status];
  let list = state.orders.filter((o) => o.status === state.status);
  if (state.status === 'completed' || state.status === 'rejected') list = list.reverse();
  if (!list.length) { $('#orders').innerHTML = `<div class="queue-empty">${EMPTY[state.status]}</div>`; return; }
  $('#orders').innerHTML = list.map(orderCard).join('');
}

function orderCard(o) {
  const c = o.customer;
  const when = new Date(o.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  let kind = 'wait', title = 'Waiting for payment check';
  let shortHtml = '';
  if (o.status === 'approved' && o.check) {
    if (o.check.enough) { kind = 'ok'; title = 'Enough ingredients'; }
    else {
      kind = 'warn'; title = 'Not enough ingredients';
      shortHtml = `<p class="short">Not enough ${o.check.short.map((s) => `${esc(s.name.toLowerCase())}: needs ${fmtNum(s.need)} ${esc(s.unit)}, ${fmtNum(s.have)} ${esc(s.unit)} left`).join('; ')}</p>`;
    }
  } else if (o.status === 'completed') { kind = 'ok'; title = 'Completed'; }
  else if (o.status === 'rejected') { kind = 'no'; title = 'Rejected'; }

  const btn = (to, label, cls = 'quiet') => `<button class="btn sm ${cls}" data-act="${to}" data-id="${o.id}">${label}</button>`;
  const actions = {
    unapproved: btn('approved', 'Approve payment', 'ok') + btn('rejected', 'Reject', 'danger'),
    approved: btn('completed', 'Mark completed', '') + btn('unapproved', 'Move back') + btn('rejected', 'Reject', 'danger'),
    rejected: btn('unapproved', 'Move back to unapproved'),
    completed: '',
  }[o.status];
  const payLabel = state.settings?.payment?.[o.paymentMethod]?.label || o.paymentMethod;
  const fact = (k, v) => (v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : '');

  return `<article class="order ${kind === 'warn' ? 'is-warn' : ''}">
    <div class="status ${kind}" title="${title}" aria-label="${title}">${ICON[kind]}</div>
    <div>
      <div class="order-title"><h3>${esc(c.name)}</h3><span class="when">Received ${esc(when)}</span></div>
      <ul class="order-items">${o.items.map((i) => `<li><b>${i.qty}</b> ${esc(i.name)}</li>`).join('')}</ul>
      <dl class="facts">
        ${fact('Total', `${money(o.total)} by ${esc(payLabel)}`)}
        ${fact('Contact number', esc(c.phone))}
        ${fact('Order number', esc(o.code))}
      </dl>
      ${o.notes ? `<div class="note"><b>Allergies or anything extra</b>${esc(o.notes)}</div>` : ''}
      ${shortHtml}
    </div>
    <div class="order-side">
      ${actions}
    </div>
  </article>`;
}

$('#orders').addEventListener('click', async (e) => {
  const z = e.target.closest('[data-zoom]');
  if (z) {
    const lb = document.createElement('div');
    lb.className = 'lightbox';
    lb.innerHTML = `<img src="${esc(z.dataset.zoom)}" alt="Payment screenshot">`;
    lb.onclick = () => lb.remove();
    document.body.appendChild(lb);
    return;
  }
  const b = e.target.closest('[data-act]');
  if (!b) return;
  if (b.dataset.act === 'rejected' && !confirm('Reject this order?')) return;
  if (b.dataset.act === 'completed' && !confirm('Mark as completed? This deducts its ingredients from your stock.')) return;
  try {
    await api(`/api/admin/orders/${b.dataset.id}/status`, { method: 'POST', body: JSON.stringify({ status: b.dataset.act }) });
    await loadOrders();
    if (b.dataset.act === 'completed') await loadCatalog();
    toast({ approved: 'Payment approved', rejected: 'Order rejected', completed: 'Marked completed. Stock updated.', unapproved: 'Moved back to unapproved' }[b.dataset.act]);
  } catch (ex) { alert(ex.message); }
});

// ---------- catalog (ingredients, products, settings) ----------
async function loadCatalog() {
  const d = await api('/api/admin/catalog');
  state.ingredients = d.ingredients; state.products = d.products; state.settings = d.settings;
  currency = d.settings.currency;
  renderIngredients(); renderProducts(); renderSettings();
}

function renderIngredients() {
  $('#ingTable').innerHTML = `<thead><tr><th>Ingredient</th><th style="width:100px">Unit</th><th style="width:140px">In stock</th><th style="width:190px">Left after approved orders</th><th style="width:90px"></th></tr></thead><tbody>` +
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

function renderProducts() {
  const opts = (sel) => state.ingredients.map((i) => `<option value="${esc(i.id)}" ${i.id === sel ? 'selected' : ''}>${esc(i.name)} (${esc(i.unit)})</option>`).join('');
  $('#prodList').innerHTML = state.products.map((p, idx) => `
    <article class="panel prod" data-idx="${idx}">
      <div class="col">
        <h3>${esc(p.name || 'New product')}</h3>
        <label class="field"><span>Name</span><input data-f="name" value="${esc(p.name)}"></label>
        <div class="three">
          <label class="field"><span>Pieces in a pack</span><input data-f="basePieces" type="number" min="1" step="1" value="${p.basePieces}"></label>
          <label class="field"><span>Pack price (${esc(currency)})</span><input data-f="basePrice" type="number" min="0" step="any" value="${p.basePrice}"></label>
          <label class="field"><span>Each extra piece (${esc(currency)})</span><input data-f="extraPrice" type="number" min="0" step="any" value="${p.extraPrice}"></label>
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
  if (e.target.closest('[data-addr]')) { collectProducts(); p().recipe.push({ ingredientId: state.ingredients[0]?.id, qty: 0 }); renderProducts(); }
  else if (e.target.closest('[data-delr]')) { collectProducts(); p().recipe.splice(e.target.closest('[data-delr]').dataset.delr, 1); renderProducts(); }
  else if (e.target.closest('[data-delprod]')) {
    collectProducts();
    if (confirm(`Remove "${p().name}" from the menu? (Tip: untick "Show on the shop" to just hide it.)`)) { state.products.splice(card.dataset.idx, 1); renderProducts(); }
  }
});
$('#prodList').addEventListener('change', async (e) => {
  if (!e.target.matches('[data-img]')) return;
  const f = e.target.files[0];
  if (f) { collectProducts(); state.products[e.target.closest('article').dataset.idx].image = await readFile(f); renderProducts(); }
});
$('#saveProd').addEventListener('click', async () => {
  collectProducts();
  try {
    await api('/api/admin/products', { method: 'PUT', body: JSON.stringify({ products: state.products }) });
    await loadCatalog(); await loadOrders();
    toast('Menu saved');
  } catch (ex) { alert(ex.message); }
});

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

// ---------- boot ----------
fetch('/api/admin/me').then((r) => (r.ok ? showApp() : showLogin()));
