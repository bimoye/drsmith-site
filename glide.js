/* Links to a section of this page slide there instead of jumping. Scrolling, touching or pressing a key takes over at once. */
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
let run = 0;
const stop = () => { run++; };
for (const e of ['wheel', 'touchstart', 'keydown']) addEventListener(e, stop, { passive: true });

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const id = a.hash.slice(1), el = id === 'top' ? document.documentElement : document.getElementById(id);
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  e.preventDefault();
  const nav = 24, from = scrollY, mine = ++run;
  // worked out fresh each frame, so pictures loading on the way do not throw it off
  const goal = () => Math.min(document.documentElement.scrollHeight - innerHeight, id === 'top' ? 0 : Math.max(0, el.getBoundingClientRect().top + scrollY - nav));
  const ms = Math.min(1500, 650 + Math.abs(goal() - from) * 0.16);
  let t0;
  const frame = (t) => {
    if (mine !== run) return;
    t0 ??= t;
    const p = Math.min(1, (t - t0) / ms);
    scrollTo({ top: from + (goal() - from) * ease(p), behavior: 'instant' });
    if (p < 1) { requestAnimationFrame(frame); return; }
    history.pushState(null, '', id === 'top' ? location.pathname : `#${id}`);
    if (id !== 'top') { el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); }   // keyboard and screen readers land there too
  };
  requestAnimationFrame(frame);
});
