import { hide, show } from '../utils/dom.js';

const overlay = () => document.getElementById('loading-overlay');

export function startLoading(label = 'Загрузка…') {
  const node = overlay();
  if (!node) return;
  const text = node.querySelector('span');
  if (text) text.textContent = label;
  show(node);
}

export function stopLoading() {
  hide(overlay());
}

/** @param {HTMLElement} region @param {boolean} busy */
export function setBusy(region, busy) {
  if (region) region.setAttribute('aria-busy', String(busy));
}
