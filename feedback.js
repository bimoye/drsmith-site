/* A short feedback form. It goes straight to the person who makes the site, and nowhere else. */
(() => {
  for (const spot of document.querySelectorAll('[data-feedback]')) {
    const site = spot.dataset.feedback, el = (t, p = {}, ...k) => { const n = Object.assign(document.createElement(t), p); n.append(...k); return n; };
    const id = `fb-${Math.random().toString(36).slice(2, 7)}`, kinds = [['love', 'I like it'], ['confusing', 'It confused me'], ['broken', 'Something broke'], ['idea', 'I have an idea']];
    const pick = el('div', { className: 'fb__kinds' }, ...kinds.map(([v, t], i) => el('label', {}, el('input', { type: 'radio', name: 'kind', value: v, checked: i === 3 }), el('span', { textContent: t }))));
    pick.setAttribute('role', 'radiogroup'); pick.setAttribute('aria-label', 'What kind of feedback?');
    const text = el('textarea', { id, name: 'text', required: true, maxLength: 1500, rows: 4, placeholder: 'What happened, or what would make it better?' }), reply = el('input', { id: `${id}-r`, name: 'reply', type: 'text', maxLength: 120, autocomplete: 'email' });
    const trap = el('input', { name: 'website', type: 'text', tabIndex: -1, autocomplete: 'off', className: 'fb__trap' }); trap.setAttribute('aria-hidden', 'true');
    const send = el('button', { className: 'btn btn--primary', textContent: 'Send' }), note = el('p', { className: 'fb__note' }); note.setAttribute('role', 'status');
    const form = el('form', { className: 'fb' }, pick, el('label', { htmlFor: id, textContent: 'Your feedback' }), text, el('label', { htmlFor: `${id}-r`, textContent: 'Email or phone, only if you want a reply' }), reply, trap, el('div', { className: 'fb__end' }, send), note);
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); send.disabled = true; note.textContent = 'Sending.'; const d = new FormData(form);
      try {
        const r = await fetch('https://drsmith.vercel.app/api/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ site, kind: d.get('kind'), text: d.get('text'), reply: d.get('reply'), website: d.get('website'), page: location.pathname }) });
        const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'It did not send. Please try again.');
        form.reset(); note.textContent = 'Got it, thank you. I read every one.';
      } catch (x) { note.textContent = x instanceof TypeError ? 'You seem to be offline. Try again in a bit.' : x.message; }
      send.disabled = false;
    });
    spot.append(form);
  }
})();
