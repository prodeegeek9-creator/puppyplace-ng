/* ── THE SHOP'S CHECKOUT ────────────────────────────────────────────────────
 * One copy for the three pages that sell: index.html, shop.html and the product
 * page (renderProductPage in worker.js). It loads after /config.js and before
 * the page's own script. The page keeps its basket (cartItems, saveCart,
 * updateBadges, renderCartDrawer, closeCart), ppEvent, showToast and the
 * checkout window #coBg. Steps 3 and 4 of that window are written here.
 *
 * The server saves the orders and looks up the prices (worker.js → SHOP
 * ORDERS). While PAYSTACK_PUBLIC_KEY is not set, or Paystack does not load, the
 * last step sends the order on WhatsApp and it is saved as "not paid yet".
 * More in docs/shop-orders.md.
 */
(function () {
  const CONF = window.PPCONFIG || {};
  const CARD_KEY = CONF.PAYSTACK_PUBLIC_KEY || '';
  const STORE_WHATSAPP = '2348156740438';
  const UNSENT = 'pp_unsent_orders';

  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const naira = n => '₦' + Number(n || 0).toLocaleString('en-NG');
  const pause = ms => new Promise(r => setTimeout(r, ms));
  const total = () => cartItems.reduce((t, i) => t + i.p * i.qty, 0);

  // Baskets filled before 2027 can hold the price inside the pack's name: "6 cans₦20,198"
  try {
    const old = localStorage.getItem('pp_cart');
    if (/₦[\d,]+"/.test(old)) localStorage.setItem('pp_cart', old.replace(/₦[\d,]+(?=")/g, ''));
  } catch { /* private window */ }

  /* ── SIZES, FLAVOURS AND COLOURS ── */

  const packWords = groups => groups.map(g => `${g.label}: ${g.selected}`).join(', ');
  // What the chosen pack costs, or the product's own price when its packs have none
  const packPrice = (groups, base) => groups.reduce((p, g) => (g.prices && g.prices[g.values.indexOf(g.selected)]) || p, base);

  // What was picked on a product's buttons (each .pv-group in `box`), ready for
  // the basket, or null while something still has to be picked. A button names
  // itself in data-v: its text can hold the price too, and a colour has no text.
  function pickedPacks(box, id, base) {
    let missing = false;
    const varGroups = [...box.querySelectorAll('.pv-group')].map(g => {
      const all = [...g.querySelectorAll('.pv-opt')], on = all.find(b => b.classList.contains('selected'));
      if (!on) {
        missing = true;
        g.classList.add('pv-group-err');
        setTimeout(() => g.classList.remove('pv-group-err'), 800);
      }
      return {
        label: g.querySelector('.pv-label')?.textContent.trim() || 'Option',
        values: all.map(b => b.dataset.v),
        prices: all.some(b => Number(b.dataset.vprice)) ? all.map(b => Number(b.dataset.vprice) || base) : null,
        selected: on && on.dataset.v,
      };
    });
    if (missing) return null;
    const variant = packWords(varGroups);
    return { varGroups, variant, cid: variant ? `${id}||${variant}` : id, price: packPrice(varGroups, base) };
  }

  // Another size, flavour or colour chosen inside the basket: its price comes along
  function changeCartVariant(cid, label, value) {
    const item = cartItems.find(i => (i.cid || i.id) === cid);
    const group = item && (item.varGroups || []).find(g => g.label === label);
    if (!group) return;
    group.selected = value;
    const variant = packWords(item.varGroups), to = `${item.id}||${variant}`;
    const same = cartItems.find(i => i !== item && (i.cid || i.id) === to);
    if (same) {
      same.qty += item.qty;
      cartItems = cartItems.filter(i => i !== item);
    } else {
      Object.assign(item, { cid: to, variant, p: packPrice(item.varGroups, item.p) });
    }
    showBasket();
  }

  function showBasket() { saveCart(); updateBadges(); renderCartDrawer(); }

  /* ── THE STEPS ── */

  let step = 1, priceNote = '';
  let cardFailed = false;
  const byCard = () => !!(CARD_KEY && window.PaystackPop && !cardFailed);

  function openCheckout() {
    if (!cartItems.length) { alert('Your cart is empty!'); return; }
    ppEvent('checkout_start', null, null, total());
    closeCart();
    showStep(1);
    $('coBg').classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeCheckout() {
    $('coBg').classList.remove('open');
    document.body.style.overflow = '';
  }

  function showStep(n) {
    step = n;
    busy('');
    document.querySelectorAll('.co-section').forEach(s => s.classList.toggle('active', s.id === 'coStep' + n));
    [1, 2, 3].forEach(k => {
      const el = $('step' + k + 'ind');
      el.classList.toggle('done', k < n);
      el.classList.toggle('active', k === n);
    });
    $('line1').classList.toggle('done', n > 1);
    $('line2').classList.toggle('done', n > 2);
    $('coFooter').style.display = n === 4 ? 'none' : '';
    $('coBtnBack').style.display = n > 1 ? '' : 'none';
    const label = { 1: 'Continue to Review →', 2: 'Proceed to Payment →', 3: byCard() ? `🔒 Pay Now — ${naira(total())}` : '💬 Send order on WhatsApp' }[n];
    if (label) $('coBtnLabel').textContent = label;
    if (n === 2) drawReview();
    if (n === 3) drawPayment();
    $('coStep' + n).parentElement.scrollTop = 0; // the form can be left scrolled down
  }

  // The button while something is on its way. An empty label gives it back.
  function busy(label) {
    $('coBtnNext').disabled = !!label;
    $('coSpinner').classList.toggle('show', !!label);
    if (label) $('coBtnLabel').textContent = label;
  }

  async function coNext() {
    if (step === 1) {
      if (!formOk()) return;
      busy('Checking prices…');
      priceNote = await freshPrices();
      if (!cartItems.length) { closeCheckout(); showToast(priceNote); return; }
      if (step === 1) showStep(2);
    } else if (step === 2) showStep(3);
    else if (byCard()) payByCard();
    else sendOnWhatsApp();
  }
  function coBack() { if (step > 1) showStep(step - 1); }

  const FORM = {
    coName: v => v.length >= 2,
    coPhone: v => /^0[7-9][01]\d{8}$/.test(v.replace(/\s/g, '')),
    coEmail: v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
    coAddress: v => v.length >= 5,
    coState: v => v !== '',
  };
  function mark(id, ok) {
    $(id).classList.toggle('error', !ok);
    $(id + 'Err').classList.toggle('show', !ok);
  }
  function formOk() {
    const wrong = Object.keys(FORM).filter(id => {
      const ok = FORM[id]($(id).value.trim());
      mark(id, ok);
      return !ok;
    });
    return !wrong.length;
  }
  document.addEventListener('input', e => { if (e.target && FORM[e.target.id]) mark(e.target.id, true); });

  // A basket can be days old, so the server says what everything costs now, and
  // what is no longer sold. Gives a sentence about what changed. When there is
  // no answer the basket stays as it is: the server looks again when it saves.
  async function freshPrices() {
    let now = null;
    try {
      const asked = fetch('/api/orders/prices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: cartItems.map(orderLine) }),
      }).then(r => (r.ok ? r.json() : null));
      now = (await Promise.race([asked, pause(8000)]))?.items;
    } catch { /* no connection */ }
    if (!Array.isArray(now) || now.length !== cartItems.length) return '';
    const gone = [], choose = [], changed = [];
    cartItems = cartItems.filter((item, n) => {
      if (now[n].gone) gone.push(item.n);
      else if (now[n].choose) choose.push(item.n);
      else if (now[n].price !== item.p) { changed.push(item.n); item.p = now[n].price; }
      return now[n].price > 0;
    });
    if (gone.length || choose.length || changed.length) showBasket();
    const names = list => [...new Set(list)].join(', ');
    return [
      gone.length ? `No longer sold, so we took it out of your basket: ${names(gone)}.` : '',
      choose.length ? `Please add this again and choose the size, flavour or colour: ${names(choose)}.` : '',
      changed.length ? `The price has changed since you added it: ${names(changed)}. Please check your total.` : '',
    ].filter(Boolean).join(' ');
  }

  function drawReview() {
    const rows = cartItems.map(i => `<div class="co-sum-item"><div class="co-sum-item-left"><span class="co-sum-emoji">${esc(i.e)}</span><span class="co-sum-name">${esc(i.n)}${i.variant ? `<small style="display:block;font-weight:600;color:#6f6f6f">${esc(i.variant)}</small>` : ''}</span><span class="co-sum-qty">×${i.qty}</span></div><span class="co-sum-price">${naira(i.p * i.qty)}</span></div>`).join('');
    $('coSummaryBlock').innerHTML = `${priceNote ? `<div class="co-price-note" style="background:#fff4e5;border-radius:8px;padding:10px 12px;margin-bottom:12px;font-size:13px;font-weight:700;color:#7a4a00">${esc(priceNote)}</div>` : ''}
      <div class="co-sum-title">Order Summary</div><div class="co-sum-items">${rows}</div><div class="co-sum-divider"></div>
      <div class="co-sum-total"><span>Total</span><span>${naira(total())}</span></div>`;
    $('coReviewDetails').innerHTML = [['👤 Name', 'coName'], ['📞 Phone', 'coPhone'], ['✉️ Email', 'coEmail'], ['📍 Address', 'coAddress'], ['🗺️ State', 'coState'], ['📝 Notes', 'coNotes']]
      .filter(([, id]) => $(id).value.trim())
      .map(([k, id]) => `<div style="display:flex;gap:8px;font-size:13px"><span style="color:#6f6f6f;width:90px;flex-shrink:0">${k}</span><strong style="min-width:0;overflow-wrap:anywhere">${esc($(id).value)}</strong></div>`).join('');
  }

  function drawPayment() {
    const card = byCard();
    $('coStep3').innerHTML = `${card && CARD_KEY.startsWith('pk_test') ? '<div class="co-test-banner">🧪 Test mode: use card <strong>4084 0840 8408 4081</strong> · Exp: any future date · CVV: any 3 digits</div>' : ''}
      <div class="co-pay-info"><div class="co-pay-ico">${card ? '🔒' : '💬'}</div><div class="co-pay-text">${card
        ? '<h4>Secure payment via Paystack</h4><p>Your payment is encrypted and processed securely. PuppyPlace.ng never stores your card details.</p>'
        : '<h4>Finish your order on WhatsApp</h4><p>Your order is written for you. Send it, and we reply there to confirm delivery and payment.</p>'}</div></div>
      <div class="co-summary"><div class="co-sum-title">Order Total</div><div class="co-sum-divider"></div>
        <div class="co-sum-total" style="font-size:20px"><span>${card ? 'Amount to pay' : 'Total'}</span><span style="color:#ed6436">${naira(total())}</span></div></div>
      ${card ? '<div style="text-align:center;font-size:11px;color:#6f6f6f;font-weight:700">🔐 SSL Encrypted &nbsp;·&nbsp; ✅ Paystack Secured &nbsp;·&nbsp; 🇳🇬 Nigerian Payment Gateway</div>' : ''}`;
  }

  /* ── THE ORDER ── */

  const orderLine = i => ({
    id: i.id, name: i.n, category: i.cat, variant: i.variant || '', qty: i.qty, price: i.p,
    packs: (i.varGroups || []).map(g => ({ label: g.label, value: g.selected })),
  });

  function newOrder(paid) {
    const v = id => $(id).value.trim();
    return {
      reference: `PP-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
      paid, total: total(),
      customer: { name: v('coName'), phone: v('coPhone'), email: v('coEmail'), address: v('coAddress'), state: v('coState'), notes: v('coNotes') },
      items: cartItems.map(orderLine),
    };
  }
  const itemWords = o => o.items.map(i => `${i.qty} × ${i.name}${i.variant ? ` (${i.variant})` : ''}`);

  function whatsappLink(o) {
    const c = o.customer;
    return `https://wa.me/${STORE_WHATSAPP}?text=${encodeURIComponent([
      o.paid ? 'Hello PuppyPlace, I have paid for this order:' : 'Hello PuppyPlace, I would like to order:', '',
      ...itemWords(o).map((w, n) => `${w}: ${naira(o.items[n].price * o.items[n].qty)}`), '',
      `Total: ${naira(o.total)}`, `Order: ${o.reference}`, '',
      `Name: ${c.name}`, `Phone: ${c.phone}`, `Address: ${c.address}, ${c.state}`, ...(c.notes ? [`Notes: ${c.notes}`] : []),
    ].join('\n'))}`;
  }

  function payByCard() {
    const o = newOrder(true), c = o.customer;
    const field = (display_name, variable_name, value) => ({ display_name, variable_name, value });
    busy('Opening payment…');
    try {
      window.PaystackPop.setup({
        key: CARD_KEY, email: c.email, amount: o.total * 100, currency: 'NGN', ref: o.reference, // amount in kobo
        // Seen beside the payment in Paystack, so an order can be read there as well
        metadata: { custom_fields: [
          field('Customer Name', 'name', c.name), field('Phone', 'phone', c.phone), field('Address', 'address', c.address), field('State', 'state', c.state),
          field('Items', 'items', itemWords(o).join('; ').slice(0, 1500)), ...(c.notes ? [field('Notes', 'notes', c.notes)] : []),
        ] },
        callback: function (answer) { // Paystack refuses an async function here
          try { window.ppPixel && ppPixel('purchase', null, null, o.total); } catch { /* no pixel */ }
          tellN8n(o, answer);
          finish(o);
        },
        onClose: function () { if (step === 3) showStep(3); },
      }).openIframe();
    } catch (err) {
      console.warn('Paystack did not open:', err && err.message);
      cardFailed = true;
      showStep(3);
      showToast('The payment page did not open. You can send your order on WhatsApp.');
    }
  }

  // WhatsApp opens in the same tap, or a phone's browser blocks it
  function sendOnWhatsApp() {
    const o = newOrder(false);
    window.open(whatsappLink(o), '_blank', 'noopener');
    finish(o);
  }

  function finish(o) {
    drawDone(o, o.paid ? 'paid' : 'whatsapp');
    showStep(4);
    cartItems = [];
    showBasket();
    saveOrder(o).then(saved => { if (!saved && o.paid && $('coOrderRef')?.textContent === o.reference) drawDone(o, 'late'); });
  }

  // icon, title, words, WhatsApp button, what happens next
  const DONE = {
    paid: ['🎉', 'Order Confirmed!', o => `Thank you for shopping with PuppyPlace.ng. We will contact you on ${esc(o.customer.phone)} about delivery.`, '', [
      '<strong>Order received.</strong> Keep the reference above in case you need to ask about it.',
      "<strong>Order processing</strong> begins immediately. We'll pack and dispatch your items.",
      "<strong>Delivery update:</strong> you'll get a follow-up message with the expected delivery date."]],
    // Paid, but the order could not be saved
    late: ['⏳', 'Payment received', () => 'Your payment went through, but your order has not reached us yet because of the connection. Please send it to us on WhatsApp so we can start.', 'Send my order on WhatsApp', [
      '<strong>Press send</strong> in WhatsApp. Your order is written there for you.',
      '<strong>We reply</strong> to confirm your items and delivery. You do not need to pay again.']],
    whatsapp: ['💬', 'Now press send in WhatsApp', () => 'Your order is written in WhatsApp for you. We reply there to confirm delivery and payment.', 'Open WhatsApp again', [
      '<strong>Press send</strong> in WhatsApp.',
      '<strong>We reply</strong> to confirm your items, delivery and how to pay.',
      "<strong>We pack and send</strong> your order once it's paid."]],
  };
  function drawDone(o, how) {
    const [icon, title, words, button, next] = DONE[how];
    $('coStep4').innerHTML = `<div class="co-success">
      <div class="co-success-ico">${icon}</div>
      <h3>${title}</h3>
      <p>${words(o)}</p>
      ${button ? `<a href="${esc(whatsappLink(o))}" target="_blank" rel="noopener" style="display:block;background:#1f9d50;color:#fff;border-radius:50px;padding:14px;font-size:15px;font-weight:800;text-align:center;text-decoration:none;margin:0 0 14px">${button}</a>` : ''}
      <div class="co-success-ref" style="flex-wrap:wrap;gap:2px 12px"><span>Reference</span><strong id="coOrderRef" style="white-space:nowrap">${esc(o.reference)}</strong></div>
      <div class="co-success-steps"><h4>What happens next</h4>${next.map((s, n) => `<div class="co-ss-item"><div class="co-ss-dot">${n + 1}</div><div>${s}</div></div>`).join('')}</div>
      <button type="button" onclick="closeCheckout()" style="width:100%;border:none;border-radius:50px;background:#ed6436;color:#fff;font-family:inherit;font-size:15px;font-weight:800;padding:14px;cursor:pointer">Continue Shopping 🐾</button>
    </div>`;
  }

  /* ── SAVING IT ──
     A paid order must never be lost. It is kept in the browser before it is sent,
     sent a few times, and sent again on the next visit if none of them got
     through. The server saves the same reference only once. */

  const unsent = () => { try { const l = JSON.parse(localStorage.getItem(UNSENT)); return Array.isArray(l) ? l : []; } catch { return []; } };
  const setUnsent = list => { try { localStorage.setItem(UNSENT, JSON.stringify(list.slice(-10))); } catch { /* private window */ } };
  const forget = o => setUnsent(unsent().filter(x => x.reference !== o.reference));

  // Signed in on account.html: the order then shows in their account too
  function shopSignIn() {
    try { return JSON.parse(localStorage.getItem(`sb-${new URL(CONF.SUPABASE_URL).hostname.split('.')[0]}-auth-token`)).access_token || null; } catch { return null; }
  }

  // true: saved. false: refused for good. null: no answer, worth another try.
  async function sendOrder(o) {
    try {
      const r = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...o, token: shopSignIn() }), keepalive: true });
      if (r.ok) return true;
      return r.status === 429 || r.status >= 500 ? null : false;
    } catch { return null; }
  }

  async function saveOrder(o) {
    setUnsent([...unsent(), o]);
    for (const ms of [0, 2000, 5000]) {
      await pause(ms);
      const saved = await sendOrder(o);
      if (saved !== null) { forget(o); return saved; }
    }
    return false;
  }

  // What still waits: on the next visit, and when the connection comes back
  const sendWaiting = () => unsent().forEach(async o => {
    const age = Date.now() - Number(String(o.reference).split('-')[1]);
    if (!(age < 14 * 864e5) || (await sendOrder(o)) !== null) forget(o);
  });
  setTimeout(sendWaiting, 3000);
  window.addEventListener('online', sendWaiting);

  // The store's own automation, if it has one listening for paid orders
  function tellN8n(o, answer) {
    if (!CONF.N8N_WEBHOOK_URL) return;
    fetch(CONF.N8N_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        reference: o.reference, transaction_id: (answer && answer.transaction) || 'N/A', timestamp: new Date().toISOString(), customer: o.customer,
        items: o.items.map(i => ({ id: i.id, name: i.name, category: i.category, variant: i.variant, price: i.price, quantity: i.qty, subtotal: i.price * i.qty })),
        total: o.total, currency: 'NGN', source: 'puppyplace.ng',
      }),
    }).catch(err => console.warn('n8n webhook failed:', err.message));
  }

  Object.assign(window, { pickedPacks, changeCartVariant, openCheckout, closeCheckout, coNext, coBack });
})();
