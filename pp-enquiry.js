/* What people write to PuppyPlace: "Find a product" on the home page and the form on the Contact
 * page. Saved by POST /api/enquiries (worker.js) for Admin → Messages → To PuppyPlace.
 *
 * ppEnquiry(button, enquiry) answers true once it is saved, and only then may a page say thank
 * you. Otherwise a note under the button offers WhatsApp, with everything already written.
 * enquiry: { kind: 'product' | 'contact', name, email, phone, message, subject, order_ref } */
(function () {
  let last = '', id; // the same message keeps its id when it is sent again, so it is never saved twice
  const note = document.createElement('div');
  note.setAttribute('role', 'alert');
  note.style.cssText = 'grid-column:1/-1;scroll-margin:90px;margin-top:12px;padding:14px 16px;border-radius:12px;background:#fff4ec;border:1px solid #f6c9b0;color:#1a1a18;font-size:14px;font-weight:700;line-height:1.6;text-align:center';

  function whatsappLink(q) {
    const text = [
      q.kind === 'product' ? 'Hello PuppyPlace, I am looking for this product:' : `Hello PuppyPlace, this is about: ${q.subject}`,
      q.message, q.order_ref && `Order: ${q.order_ref}`, [q.name, q.phone, q.email].filter(Boolean).join(', '),
    ].filter(Boolean).join('\n\n');
    return 'https://wa.me/2348156740438?text=' + encodeURIComponent(text);
  }

  window.ppEnquiry = async function (button, q) {
    const text = JSON.stringify(q), label = button.textContent;
    if (text !== last) { last = text; id = window.crypto && crypto.randomUUID ? crypto.randomUUID() : undefined; }
    note.remove();
    button.disabled = true;
    button.textContent = 'Sending…';
    let ok = false;
    try {
      const r = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...q, id }),
        signal: window.AbortSignal && AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined,
      });
      ok = r.ok && (await r.json()).ok === true;
    } catch (_) {}
    button.disabled = false;
    button.textContent = label;
    if (ok) return true;
    note.innerHTML = 'Sorry, this did not reach us. Please try again, or <a target="_blank" rel="noopener" style="color:#c2410c;font-weight:900">send it on WhatsApp</a>. Your message is already written there.';
    note.querySelector('a').href = whatsappLink(q);
    button.after(note);
    note.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // clear of the phone's bottom bar
    return false;
  };
})();
