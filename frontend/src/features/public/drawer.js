export function setupDrawer() {
  const app = document.getElementById('app-container'); const sidebar = document.getElementById('app-sidebar'); const toggle = document.getElementById('sidebar-toggle'); const backdrop = document.getElementById('sidebar-backdrop');
  if (!app || !sidebar || !toggle) return { close: () => {} };
  const mobileQuery = window.matchMedia('(max-width: 768px)');
  let initialized = false;
  const focusable = () => [...sidebar.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])')].filter((node) => !node.hidden);
  const setOpen = (open, { restoreFocus = initialized } = {}) => {
    app.classList.toggle('sidebar-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Скрыть меню' : 'Открыть меню');
    sidebar.toggleAttribute('inert', !open);
    sidebar.setAttribute('aria-hidden', String(!open));
    backdrop?.setAttribute('aria-hidden', String(!open));
    if (open && mobileQuery.matches) focusable()[0]?.focus();
    if (!open && restoreFocus) toggle.focus();
    initialized = true;
  };
  const close = () => setOpen(false); const open = () => setOpen(true);
  toggle.addEventListener('click', () => setOpen(!app.classList.contains('sidebar-open'))); backdrop?.addEventListener('click', close);
  document.addEventListener('keydown', (event) => {
    if (!app.classList.contains('sidebar-open')) return;
    if (event.key === 'Escape') { close(); return; }
    if (event.key !== 'Tab' || !mobileQuery.matches) return;
    const items = focusable(); if (!items.length) return;
    const first = items[0]; const last = items.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  mobileQuery.addEventListener('change', (event) => setOpen(!event.matches, { restoreFocus: false }));
  setOpen(!mobileQuery.matches, { restoreFocus: false });
  return { close, open };
}
