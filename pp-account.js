/* The account button in every page's header ([data-pp-account]).
 *
 * A visitor sees "Sign in", and signs in with a code sent to their WhatsApp
 * (pp-auth.js, loaded on the first tap). Once signed in the button shows their
 * first name and opens a menu: My listings, Messages, My community posts, List a
 * pet, Shop orders, Log out. On a pet's page, its seller also sees a bar to edit
 * the listing or mark it sold ([data-pp-owner-bar data-slug]).
 *
 * Only a browser that has signed in asks the server anything ("pp_in", set by
 * pp-auth.js and the signed-in pages), so other visitors cost nothing.
 *
 * window.ppAccount.ready     → { account, listings }, or null for a visitor
 * window.ppAccount.refresh() → asks again
 * The "pp-account" event on the document tells the page when somebody has signed
 * in or out: event.detail is their account, or null.
 */
// On phones: the PuppyPlace Pets app's tab bar at the bottom (Home, Pets, Sell,
// Community, Account), so the top header only needs the logo and the page's own
// tools, with Messages at its right end. The Account tab is a [data-pp-account]
// mount like the header buttons (made here, before the account code below looks
// for them), so it signs people in or opens their menu. pp-inbox.js shows what is
// new on Messages and Community.
(function () {
  if (document.querySelector('.pp-tabbar')) return;
  var path = location.pathname;
  var on = function (re) { return re.test(path) ? ' on' : ''; };
  var I = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    paw: '<circle cx="7" cy="9" r="2"/><circle cx="12" cy="6" r="2"/><circle cx="17" cy="9" r="2"/><path d="M12 12c-3 0-6 3.5-6 6 0 1.6 1.3 2.5 3 2.5 1.2 0 2-.6 3-.6s1.8.6 3 .6c1.7 0 3-.9 3-2.5 0-2.5-3-6-6-6z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.4 2.9-5.8 6.5-5.8s6.5 2.4 6.5 5.8M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14.7c2.1.8 3.5 2.8 3.5 5.3"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
  };
  var svg = function (d) { return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var css =
    ':root{--pp-tab-h:64px}' +
    '.pp-tabbar,.pp-msg{display:none}' +
    '@media (max-width:768px){' +
      '.pp-tabbar{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:9990;background:#fff;border-top:1px solid #ececec;box-shadow:0 -4px 18px rgba(0,0,0,.06);padding:6px 4px calc(6px + env(safe-area-inset-bottom));font-family:Plus Jakarta Sans,system-ui,sans-serif}' +
      // The basket, the menu and the checkout reach the bottom of the screen: their buttons were under the bar
      'body:has(.drawer.open,.mob-nav.open,.co-bg.open) .pp-tabbar{display:none}' +
      '.pp-tab{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:3px;min-height:50px;font:700 11px Plus Jakarta Sans,system-ui,sans-serif;color:#6b6b6b;text-decoration:none;background:none;border:0;padding:2px 0;position:relative;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
      '.pp-tab.on{color:#ed6436}' +
      '.pp-tab.sell .pp-ti{width:48px;height:48px;border-radius:50%;background:#ed6436;color:#fff;display:flex;align-items:center;justify-content:center;margin-top:-22px;box-shadow:0 6px 16px rgba(237,100,54,.4);border:3px solid #fff}' +
      '.pp-tab.sell .pp-ti svg{width:24px;height:24px}' +
      '.pp-tab .cnt,.pp-msg .cnt{position:absolute;top:0;left:50%;margin-left:6px;min-width:17px;height:17px;border-radius:9px;background:#ed6436;color:#fff;font:800 10px Plus Jakarta Sans,system-ui,sans-serif;display:none;align-items:center;justify-content:center;padding:0 4px;border:2px solid #fff}' +
      '.pp-tab.pp-in .pp-ti{position:relative}.pp-tab.pp-in .pp-ti::after{content:"";position:absolute;right:-3px;bottom:0;width:8px;height:8px;border-radius:50%;background:#22c35e;box-shadow:0 0 0 2px #fff}' +
      '.pp-tab [data-pp-account-label]{max-width:72px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      'body{padding-bottom:calc(var(--pp-tab-h) + env(safe-area-inset-bottom))!important}' +
      // The header's own sign-in and contact buttons: in the tab bar now.
      '[data-pp-account]:not(.pp-tab),.nav-cta,.top>.top-r{display:none!important}' +
      // Messages, in a header that doesn't have it: at the right end, next to what is there.
      '.pp-msg{display:flex;position:relative;padding:4px;margin:0 -4px 0 14px;color:#1a1a18}.nav>.pp-msg,.top>.pp-msg{color:#fff}' +
      '.pp-msg .cnt{top:-4px;left:auto;right:-5px;margin:0;border:0}' +
      '.mob-bar>.mob-logo,.nav>.nav-logo,.top>.logo{margin-right:auto}' +
      // Bars already pinned to the bottom sit above the tab bar.
      '.mob-atc-bar,.mob-cta,.compose{bottom:calc(var(--pp-tab-h) + env(safe-area-inset-bottom))!important}' +
      '.toast{bottom:calc(var(--pp-tab-h) + 16px + env(safe-area-inset-bottom))!important}' +
    '}' +
    // The smallest phones: a smaller logo leaves room for the icons.
    '@media (max-width:350px){.nav>.nav-logo img{height:23px!important}.mob-bar>.mob-logo img{height:20px!important}}';
  var style = document.createElement('style');
  style.id = 'pp-tabbar-css';
  style.textContent = css;
  document.head.appendChild(style);
  var bar = document.createElement('nav');
  bar.className = 'pp-tabbar';
  bar.setAttribute('aria-label', 'Main');
  bar.innerHTML =
    '<a class="pp-tab' + on(/^\/(index\.html)?$/) + '" href="/"><span class="pp-ti">' + svg(I.home) + '</span>Home</a>' +
    '<a class="pp-tab' + on(/^\/(pets|breeds)|-for-(sale|adoption)/) + '" href="/pets.html"><span class="pp-ti">' + svg(I.paw) + '</span>Pets</a>' +
    '<a class="pp-tab sell' + on(/^\/sell/) + '" href="/sell-my-dog.html"><span class="pp-ti">' + svg(I.plus) + '</span>Sell</a>' +
    '<a class="pp-tab' + on(/^\/community/) + '" href="/community.html" data-pp-community aria-label="Community"><span class="pp-ti">' + svg(I.people) + '</span><span class="cnt" data-pp-community-count>0</span>Community</a>' +
    '<button type="button" class="pp-tab' + on(/^\/(my-listings|account)/) + '" data-pp-account aria-label="Sign in"><span class="pp-ti">' + svg(I.user) + '</span><span data-pp-account-label>Sign in</span></button>';
  document.body.appendChild(bar);
  var head = document.querySelector('.mob-bar,.nav,.top');
  if (head && !head.querySelector('[data-pp-inbox]')) {
    var msg = document.createElement('a');
    msg.className = 'pp-msg';
    msg.href = '/messages.html';
    msg.setAttribute('data-pp-inbox', '');
    msg.setAttribute('aria-label', 'Messages');
    msg.innerHTML = svg(I.chat) + '<span class="cnt" data-pp-inbox-count>0</span>';
    head.appendChild(msg);
  }
  // The counts, once the icon and the tab they go on are there.
  if (!document.querySelector('script[src^="/pp-inbox.js"]')) {
    var s = document.createElement('script');
    s.src = '/pp-inbox.js';
    s.defer = true;
    document.head.appendChild(s);
  }
})();

// Referral links (puppyplace.ng/?ref=CODE): the code is kept for 30 days, so a
// sign-up later counts for whoever shared the link (worker.js → REFERRALS), and
// it goes with the Sell pages' WhatsApp message, for a seller who lists there.
(function () {
  var code = null;
  try {
    var m = /[?&]ref=([A-Za-z0-9]{6})(?:&|$)/.exec(location.search);
    if (m) {
      code = m[1].toUpperCase();
      document.cookie = 'pp_ref=' + code + '; Max-Age=2592000; Path=/; SameSite=Lax; Secure';
    } else {
      var c = /(?:^|;\s*)pp_ref=([A-Za-z0-9]{6})/.exec(document.cookie);
      if (c) code = c[1].toUpperCase();
    }
  } catch (e) { /* cookies blocked */ }
  if (!code) return;
  var STORE_CHAT = /^https:\/\/wa\.me\/2348156740438\?text=/;
  var withRef = function (href) {
    if (!STORE_CHAT.test(href) || /\(ref%20/i.test(href)) return href;
    return href + encodeURIComponent(' (ref ' + code + ')');
  };
  window.ppWithRef = withRef;
  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest && ev.target.closest('a[href^="https://wa.me/2348156740438"]');
    if (a) a.href = withRef(a.href);
  }, true);
})();

// Every public page loads this file, so it also brings in the social links
// (footer icons and the "follow us" popup).
(function () {
  if (window.ppSocialsLoaded || document.querySelector('script[src^="/pp-socials.js"]')) return;
  var s = document.createElement('script');
  s.src = '/pp-socials.js';
  s.defer = true;
  document.head.appendChild(s);
})();

(function () {
  if (window.ppAccount) return;
  var mounts = [].slice.call(document.querySelectorAll('[data-pp-account]'));
  var ownerBar = document.querySelector('[data-pp-owner-bar]');
  if (!mounts.length && !ownerBar) return;

  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var css =
    '.pp-acct-btn{display:inline-flex;align-items:center;gap:6px;background:none;border:1.5px solid #e9ecef;border-radius:50px;padding:7px 14px;font:800 13px Plus Jakarta Sans,system-ui,sans-serif;color:inherit;cursor:pointer;white-space:nowrap}' +
    '.pp-acct-btn:hover{border-color:#ed6436;color:#ed6436}' +
    // Only clears the browser's button look: the page's own .nav-ico and .mob-ico rules come first.
    ':where(button.nav-ico[data-pp-account],button.mob-ico[data-pp-account]){background:none;border:0;color:inherit;cursor:pointer;font:inherit;padding:0;position:relative}' +
    '[data-pp-account].pp-in.nav-ico::after,[data-pp-account].pp-in.mob-ico::after{content:"";position:absolute;right:2px;bottom:2px;width:8px;height:8px;border-radius:50%;background:#22c35e;box-shadow:0 0 0 2px #fff}' +
    '.ppm{position:absolute;z-index:9998;background:#fff;color:#1a1a18;border:1px solid #e9ecef;border-radius:14px;box-shadow:0 12px 36px rgba(0,0,0,.16);min-width:230px;padding:8px;font-family:Plus Jakarta Sans,system-ui,sans-serif}' +
    '.ppm-who{padding:10px 12px 12px;border-bottom:1px solid #f1f3f5;margin-bottom:6px}' +
    '.ppm-who b{display:block;font-size:15px;font-weight:900}.ppm-who span{font-size:12px;color:#6b6b6b}' +
    '.ppm a,.ppm button{display:flex;align-items:center;gap:10px;width:100%;box-sizing:border-box;padding:10px 12px;border:0;background:none;border-radius:10px;font:700 14px Plus Jakarta Sans,system-ui,sans-serif;color:#1a1a18;text-decoration:none;cursor:pointer;text-align:left}' +
    '.ppm a:hover,.ppm button:hover{background:#fdf1ec;color:#ed6436}' +
    '.ppm .ppm-n{margin-left:auto;font-size:11px;font-weight:800;color:#6b6b6b}' +
    '.pp-owner{display:flex;flex-wrap:wrap;align-items:center;gap:10px;background:#fdf1ec;border:1px solid #f8d3c4;border-radius:12px;padding:12px 16px;margin:0 0 16px;font:700 14px Plus Jakarta Sans,system-ui,sans-serif;color:#1a1a18}' +
    '.pp-owner b{margin-right:auto}' +
    '.pp-owner a{background:#ed6436;color:#fff;border-radius:50px;padding:8px 16px;font-weight:800;font-size:13px;text-decoration:none}' +
    '.pp-owner a.ghost{background:#fff;color:#ed6436;border:1.5px solid #ed6436}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var state = null; // { account: { name, phone }, listings: [{ id, slug, active, sold_at, listing_type }] }

  function flag(on) { try { on ? localStorage.setItem('pp_in', '1') : localStorage.removeItem('pp_in'); } catch (e) { /* private mode */ } }
  function wasIn() { try { return localStorage.getItem('pp_in') === '1'; } catch (e) { return false; } }
  function firstName(a) { return a && a.name ? String(a.name).split(' ')[0] : 'My account'; }

  function load() {
    return fetch('/api/me?brief=1', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { state = d && d.account ? d : null; flag(!!state); paint(); tell(); return state; })
      .catch(function () { paint(); return null; });
  }

  function tell() { document.dispatchEvent(new CustomEvent('pp-account', { detail: state && state.account })); }

  function paint() {
    mounts.forEach(function (el) {
      var label = el.querySelector('[data-pp-account-label]');
      if (label) label.textContent = !state ? 'Sign in' : el.classList.contains('pp-tab') ? 'Account' : firstName(state.account);
      el.setAttribute('aria-label', state ? 'Your account: ' + firstName(state.account) : 'Sign in');
      el.setAttribute('aria-haspopup', state ? 'menu' : 'dialog');
      el.title = state ? 'Your listings and messages' : 'Sign in with WhatsApp';
      el.classList.toggle('pp-in', !!state);
    });
    paintOwner();
  }

  // On a pet's page: the seller of this pet can change it from here.
  function paintOwner() {
    if (!ownerBar) return;
    var slug = ownerBar.getAttribute('data-slug');
    var mine = state && (state.listings || []).find(function (p) { return p.slug === slug; });
    if (!mine) { ownerBar.hidden = true; ownerBar.innerHTML = ''; return; }
    var id = encodeURIComponent(mine.id);
    var word = mine.listing_type === 'adoption' ? 'adopted' : 'sold';
    ownerBar.className = 'pp-owner';
    ownerBar.innerHTML = '<b>🐾 This is your listing.</b>' +
      (mine.sold_at
        ? '<a class="ghost" href="/my-listings.html#available-' + id + '">Mark as available again</a>'
        : '<a href="/my-listings.html#sold-' + id + '">Mark as ' + word + '</a><a class="ghost" href="/my-listings.html#edit-' + id + '">Edit listing</a>');
    ownerBar.hidden = false;
  }

  function auth() {
    if (window.ppAuth) return Promise.resolve(window.ppAuth);
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = '/pp-auth.js';
      s.onload = function () { resolve(window.ppAuth); };
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  function signIn(anchor) {
    auth()
      .then(function (a) { return a.login({ title: 'Sign in to PuppyPlace', why: 'Sign in with your WhatsApp number to see and change your listings and read your messages.' }); })
      .then(function (account) { if (account) return load().then(function () { if (window.ppCounts) window.ppCounts.load(); if (state && anchor) openMenu(anchor); }); })
      .catch(function () { location.href = '/my-listings.html'; });
  }

  var menu = null;
  function closeMenu() {
    if (!menu) return;
    menu.remove(); menu = null;
    document.removeEventListener('click', onOutside, true);
    document.removeEventListener('keydown', onKey);
  }
  function onOutside(e) { if (menu && !menu.contains(e.target) && !e.target.closest('[data-pp-account]')) closeMenu(); }
  function onKey(e) { if (e.key === 'Escape') closeMenu(); }

  function openMenu(anchor) {
    closeMenu();
    var a = state.account;
    var listings = (state.listings || []).filter(function (p) { return p.active !== false && !p.sold_at; }).length;
    menu = document.createElement('div');
    menu.className = 'ppm';
    menu.setAttribute('role', 'menu');
    menu.innerHTML =
      '<div class="ppm-who"><b>' + esc(a.name || 'Your account') + '</b><span>+' + esc(a.phone) + '</span></div>' +
      '<a role="menuitem" href="/my-listings.html">🐶 My listings' + ((state.listings || []).length ? '<span class="ppm-n">' + listings + ' live</span>' : '') + '</a>' +
      '<a role="menuitem" href="/messages.html">💬 Messages</a>' +
      '<a role="menuitem" href="/community.html?mine=1">🐾 My community posts</a>' +
      '<a role="menuitem" href="/sell-my-dog.html">➕ List a pet</a>' +
      '<a role="menuitem" href="/account.html">🛍️ Shop orders and account</a>' +
      '<button role="menuitem" type="button" data-out>↩️ Log out</button>';
    document.body.appendChild(menu);
    var r = anchor.getBoundingClientRect();
    var w = menu.offsetWidth;
    var left = Math.min(Math.max(8, r.right - w), document.documentElement.clientWidth - w - 8);
    menu.style.left = (left + window.scrollX) + 'px';
    // From the bottom tab bar it opens upwards.
    var up = anchor.closest && anchor.closest('.pp-tabbar');
    menu.style.top = (up ? r.top + window.scrollY - menu.offsetHeight - 8 : r.bottom + window.scrollY + 8) + 'px';
    if (up) menu.style.position = 'absolute';
    menu.querySelector('[data-out]').onclick = function () {
      fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(function () {}).then(function () {
        flag(false); state = null; closeMenu(); paint(); tell();
        if (window.ppCounts) window.ppCounts.load();
        if (/\/(my-listings|messages)\.html/.test(location.pathname)) location.reload();
      });
    };
    setTimeout(function () {
      document.addEventListener('click', onOutside, true);
      document.addEventListener('keydown', onKey);
    }, 0);
  }

  mounts.forEach(function (el) {
    el.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (state) { menu ? closeMenu() : openMenu(el); } else signIn(el);
    });
  });

  paint();
  window.ppAccount = { refresh: load, ready: wasIn() ? load() : Promise.resolve(null) };
})();
