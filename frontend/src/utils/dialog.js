const SELECTOR = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/** @param {{overlay: HTMLElement, dialog: HTMLElement, onClose?: Function}} options */
export function createDialog(options) {
  const { overlay, dialog, onClose = () => {} } = options;
  let restoreTarget = null;
  const focusable = () => [...dialog.querySelectorAll(SELECTOR)].filter((node) => !node.hidden);
  const close = () => {
    if (overlay.hidden) return;
    overlay.hidden = true;
    onClose();
    restoreTarget?.focus?.();
    restoreTarget = null;
  };
  const open = (focusTarget) => {
    restoreTarget = document.activeElement;
    overlay.hidden = false;
    (focusTarget || focusable()[0] || dialog).focus();
  };
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { event.preventDefault(); close(); return; }
    if (event.key !== 'Tab') return;
    const items = focusable(); if (!items.length) { event.preventDefault(); dialog.focus(); return; }
    const first = items[0]; const last = items.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  overlay.addEventListener('pointerdown', (event) => { if (event.target === overlay) close(); });
  return { open, close, isOpen: () => !overlay.hidden };
}
