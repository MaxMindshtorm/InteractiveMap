export function setupDrawer() {
  const app = document.getElementById('app-container'); const sidebar = document.getElementById('app-sidebar'); const toggle = document.getElementById('sidebar-toggle'); const backdrop = document.getElementById('sidebar-backdrop');
  const mobileQuery = window.matchMedia('(max-width: 768px), (max-width: 960px) and (max-height: 500px)');
  let initialized = false;
  const focusable = () => [...sidebar.querySelectorAll('a[href], button, input, select, [tabindex]')]
    .filter((node) => node.tabIndex >= 0 && !node.disabled && node.getClientRects().length);
  const setOpen = (open, { restoreFocus = initialized } = {}) => {
    app.classList.toggle('sidebar-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Скрыть меню' : `Открыть меню «${toggle.querySelector('.menu-label').textContent}»`);
    if (!open && restoreFocus) toggle.focus({ preventScroll: true });
    sidebar.toggleAttribute('inert', !open);
    sidebar.setAttribute('aria-hidden', String(!open));
    if (open && mobileQuery.matches) focusable()[0]?.focus({ preventScroll: true });
    initialized = true;
  };
  const close = () => setOpen(false); const open = () => setOpen(true);
  toggle.addEventListener('click', () => setOpen(!app.classList.contains('sidebar-open'))); backdrop?.addEventListener('click', close);
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || !app.classList.contains('sidebar-open') || !app.contains(event.target)) return;
    if (event.key === 'Escape') { close(); return; }
    if (event.key !== 'Tab' || !mobileQuery.matches) return;
    const items = [...focusable(), toggle];
    const first = items[0]; const last = items.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  mobileQuery.addEventListener('change', (event) => setOpen(!event.matches, { restoreFocus: false }));
  setOpen(!mobileQuery.matches, { restoreFocus: false });
  return { close, open, get mobile() { return mobileQuery.matches; } };
}
