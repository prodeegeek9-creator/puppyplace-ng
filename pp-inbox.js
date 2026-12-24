/* What is new: the count on the Messages icon (conversations with something new,
 * [data-pp-inbox]) and on the Community tab (comments and replies to somebody,
 * [data-pp-community]). pp-account.js loads this once both are on the page.
 * Asks the server only in a browser that has signed in (pp-auth.js and the
 * signed-in pages set "pp_in"), so other visitors cost nothing.
 *
 * window.ppCounts.load()       → asks again (and shows none to a visitor)
 * window.ppCounts.set(name, n) → shows n on 'inbox' or 'community'
 */
(function () {
  var turn = {}; // by name: an answer from before a count was set doesn't bring the old one back

  function set(name, n) { turn[name] = (turn[name] || 0) + 1; show(name, n); }

  function show(name, n) {
    document.querySelectorAll('[data-pp-' + name + ']').forEach(function (el) {
      var label = (el.getAttribute('aria-label') || '').replace(/, \d+ new$/, '');
      el.setAttribute('aria-label', n ? label + ', ' + n + ' new' : label);
      var b = el.querySelector('[data-pp-' + name + '-count]');
      if (!b) return;
      b.textContent = n > 9 ? '9+' : String(n);
      b.style.display = n ? 'flex' : 'none';
    });
  }

  function ask(name, path) {
    if (!document.querySelector('[data-pp-' + name + ']')) return;
    var asked = turn[name];
    fetch(path, { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d.signedIn === false) { try { localStorage.removeItem('pp_in'); } catch (e) { /* ignore */ } }
        if (asked === turn[name]) show(name, Number(d.count) || 0);
      })
      .catch(function () { /* no count */ });
  }

  function load() {
    var signedIn = false;
    try { signedIn = localStorage.getItem('pp_in') === '1'; } catch (e) { /* private mode: no counts */ }
    if (!signedIn) { set('inbox', 0); set('community', 0); return; }
    ask('inbox', '/api/dm/unread');
    ask('community', '/api/community/unread');
  }

  window.ppCounts = { load: load, set: set };
  load();
})();
