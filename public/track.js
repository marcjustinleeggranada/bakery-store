const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// "2 boxes + 1 pc" for an item's split into full boxes and leftover pieces.
const packLabel = (k) => (k && k.boxes ? `${k.boxes} box${k.boxes === 1 ? '' : 'es'}${k.extra ? ` + ${k.extra} pc${k.extra === 1 ? '' : 's'}` : ''}` : '');
const when = (iso) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

// The usual path of an order. Step 4 shows "Out for delivery" when the seller used it.
function steps(o) {
  const used = new Set(o.history.map((h) => h.status));
  const handoff = used.has('delivering') || o.status === 'delivering' ? 'delivering' : 'ready';
  return ['unapproved', 'approved', 'preparing', handoff, 'completed'];
}
const label = (o, id) => o.statuses.find((s) => s.id === id)?.label || id;

function render(o) {
  const money = (n) => { const v = Number(n); return o.currency + v.toLocaleString(undefined, Number.isInteger(v) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  const path = steps(o);
  const at = path.indexOf(o.status);
  const cancelled = o.status === 'rejected';
  const stepper = cancelled ? '' : `<ol class="track-steps">${path.map((id, i) => {
    const cls = i < at ? 'past' : i === at ? 'now' : '';
    const t = [...o.history].reverse().find((h) => h.status === id);
    return `<li class="${cls}"><span class="pip" aria-hidden="true"></span><span><b>${esc(label(o, id))}</b>${t && i <= at ? `<small>${esc(when(t.at))}</small>` : ''}</span></li>`;
  }).join('')}</ol>`;
  $('#result').innerHTML = `
    <div class="track-head">
      <div><span class="muted">Reference</span><h2>${esc(o.ref)}</h2></div>
      <span class="track-badge ${cancelled ? 'off' : o.status === 'completed' ? 'ok' : ''}">${esc(o.statusLabel)}</span>
    </div>
    ${cancelled ? '<p class="note" style="margin-top:1rem">This order was cancelled. Message us on Messenger if you have questions about it.</p>' : stepper}
    <dl class="facts" style="margin-top:1.25rem">
      <div><dt>Order number</dt><dd>${esc(o.code)}</dd></div>
      <div><dt>Placed</dt><dd>${esc(when(o.createdAt))}</dd></div>
      <div><dt>Total</dt><dd>${esc(money(o.total))}</dd></div>
      ${o.voucher ? `<div><dt>Voucher</dt><dd>${esc(o.voucher.code)}, ${esc(money(o.voucher.discount))} off</dd></div>` : ''}
    </dl>
    <ul class="order-items" style="margin-top:1rem">${o.items.map((i) => `<li><b>${i.qty}</b> ${esc(i.name)}${i.pack ? ` <small class="muted">(${packLabel(i.pack)})</small>` : ''}</li>`).join('')}</ul>`;
  $('#result').classList.remove('hidden');
}

async function lookup(ref) {
  $('#err').textContent = '';
  $('#result').classList.add('hidden');
  try {
    const r = await fetch('/api/track?ref=' + encodeURIComponent(ref));
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'Something went wrong. Try again.');
    render(d);
    history.replaceState(null, '', '/track?ref=' + encodeURIComponent(d.ref));
  } catch (ex) { $('#err').textContent = ex.message; }
}

$('#trackForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const ref = $('#ref').value.trim();
  if (ref) lookup(ref);
});

const start = new URLSearchParams(location.search).get('ref');
if (start) { $('#ref').value = start; lookup(start); }
