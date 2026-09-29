/**
 * @param {unknown} value
 * @returns {string}
 */
export function toText(value) {
  return value == null ? '' : String(value);
}

/** @param {HTMLElement} element */
export function show(element) {
  if (element) element.hidden = false;
}

/** @param {HTMLElement} element */
export function hide(element) {
  if (element) element.hidden = true;
}

/** @param {HTMLElement} element */
export function clear(element) {
  if (element) element.replaceChildren();
}

/** @param {string} tag @param {string} [className] @returns {HTMLElement} */
export function element(tag, className = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

/** @param {string} text @returns {Text} */
export function textNode(text) {
  return document.createTextNode(toText(text));
}

/** @param {HTMLElement} element @param {string} text */
export function setText(element, text) {
  if (element) element.textContent = toText(text);
}
