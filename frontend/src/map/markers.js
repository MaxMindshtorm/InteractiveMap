import { element } from '../utils/dom.js';
import { getNodeColor, COLORS } from './colors.js';

const NODE_TYPE_LABELS = { cabinet: 'Кабинет', reception: 'Регистратура', exit: 'Выход', turn: 'Точка маршрута', stairs: 'Лестница', elevator: 'Лифт' };

export function getMarkerAriaLabel(node, label = node.name) {
  const type = NODE_TYPE_LABELS[node.type] || 'Точка';
  return label.toLocaleLowerCase().startsWith(type.toLocaleLowerCase()) ? label : `${type} ${label}`;
}

function pinSvg(color, size = 28) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 36');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(Math.round(size * 1.5)));
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M12 0C5.37 0 0 5.37 0 12c0 9 12 24 12 24s12-15 12-24c0-6.63-5.37-12-12-12z');
  path.setAttribute('fill', color);
  const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  circle.setAttribute('cx', '12'); circle.setAttribute('cy', '12'); circle.setAttribute('r', '5'); circle.setAttribute('fill', '#fff');
  svg.append(path, circle);
  return svg;
}

/** @param {object} node @param {{interactive?: boolean, selected?: boolean, kind?: string, label?: string}} [options] */
export function createMarker(node, options = {}) {
  const { interactive = false, selected = false, kind = 'default', label = node.name } = options;
  const isTurn = node.type === 'turn' && (kind === 'default' || kind === 'dot');
  const className = isTurn || kind === 'dot' ? 'marker-dot' : 'marker-pin';
  const marker = element(interactive ? 'button' : 'div', `${className}${interactive ? ' interactive-marker' : ''}`);
  marker.style.left = `${node.x}%`;
  marker.style.top = `${node.y}%`;
  marker.dataset.nodeId = node.id;
  if (interactive) {
    marker.type = 'button';
    marker.setAttribute('aria-label', getMarkerAriaLabel(node, label));
  }
  const text = element('span', 'marker-text');
  text.textContent = label;
  marker.append(text);
  if (isTurn) {
    marker.classList.add('marker-turn');
    if (selected) marker.classList.add('marker-selected');
    const symbol = element('span', 'marker-turn-symbol');
    symbol.setAttribute('aria-hidden', 'true');
    marker.append(symbol);
  } else if (kind === 'start') {
    marker.classList.add('marker-start');
    marker.append(pinSvg(COLORS.accent));
    const pulse = element('span', 'marker-pulse');
    pulse.setAttribute('aria-hidden', 'true'); marker.append(pulse);
  } else {
    marker.append(pinSvg(kind === 'finish' ? COLORS.finish : getNodeColor(node, selected)));
  }
  return marker;
}

/** @param {object} node @param {string} text */
export function createTransitionMarker(node, text) {
  const marker = createMarker(node, { kind: 'finish', label: text });
  marker.classList.add('marker-transition');
  marker.setAttribute('aria-label', text);
  return marker;
}
