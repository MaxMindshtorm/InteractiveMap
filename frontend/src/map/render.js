// @ts-check
import { clear, element } from '../utils/dom.js';
import { getEdgeColors, COLORS } from './colors.js';
import { createMarker, createTransitionMarker } from './markers.js';

function svgLine(a, b, color, width, dash = '') {
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  line.setAttribute('x1', `${a.x}%`); line.setAttribute('y1', `${a.y}%`); line.setAttribute('x2', `${b.x}%`); line.setAttribute('y2', `${b.y}%`);
  line.setAttribute('stroke', color); line.setAttribute('stroke-width', String(width)); line.setAttribute('stroke-linecap', 'round');
  if (dash) line.setAttribute('stroke-dasharray', dash);
  return line;
}

export function drawPath(linesLayer, path, floor, scale) {
  clear(linesLayer);
  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
  const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
  arrow.setAttribute('id', 'route-arrow'); arrow.setAttribute('viewBox', '0 0 10 10'); arrow.setAttribute('refX', '8'); arrow.setAttribute('refY', '5'); arrow.setAttribute('markerWidth', '6'); arrow.setAttribute('markerHeight', '6'); arrow.setAttribute('orient', 'auto-start-reverse');
  const arrowPath = document.createElementNS('http://www.w3.org/2000/svg', 'path'); arrowPath.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z'); arrowPath.setAttribute('fill', COLORS.accent); arrow.append(arrowPath); defs.append(arrow); linesLayer.append(defs);
  const width = 4 * Math.min(1, 1.5 / Math.max(scale, 1));
  for (let i = 0; i < path.length - 1; i += 1) {
    const a = path[i]; const b = path[i + 1];
    if (a.floorId !== floor || b.floorId !== floor) continue;
    const [first, second] = getEdgeColors(a, b);
    const segment = svgLine(a, b, first, width); segment.setAttribute('marker-end', 'url(#route-arrow)'); linesLayer.append(segment);
    if (second) linesLayer.append(svgLine(a, b, second, width, '10 10'));
  }
}

export function drawGraph(linesLayer, nodes, edges, floor, scale, connection, onEdgeSelect) {
  clear(linesLayer);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const width = 2 * Math.min(1, 1.5 / Math.max(scale, 1));
  for (const edge of edges) {
    const a = byId.get(edge.nodeAId);
    const b = byId.get(edge.nodeBId);
    if (!a || !b || (a.floorId !== floor && b.floorId !== floor)) continue;
    if (a.floorId !== b.floorId) {
      const portal = a.floorId === floor ? a : b;
      const badge = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); badge.setAttribute('cx', `${portal.x}%`); badge.setAttribute('cy', `${portal.y}%`); badge.setAttribute('r', '12'); badge.setAttribute('fill', 'none'); badge.setAttribute('stroke', edge.kind === 'elevator' ? COLORS.accent : COLORS.danger); badge.setAttribute('stroke-width', '3'); badge.setAttribute('stroke-dasharray', edge.kind === 'stairs' ? '4 3' : ''); badge.setAttribute('tabindex', '0'); badge.setAttribute('role', 'button'); badge.setAttribute('aria-label', `${edge.kind === 'elevator' ? 'Лифт' : 'Лестница'}: связь с ${a.floorId === floor ? b.floorId : a.floorId} этажом`); badge.addEventListener('click', () => onEdgeSelect?.(edge)); badge.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onEdgeSelect?.(edge); } }); linesLayer.append(badge);
      continue;
    }
    const [first, second] = getEdgeColors(a, b);
    const line = svgLine(a, b, first === COLORS.edge ? COLORS.edge : first, width); line.setAttribute('class', 'admin-edge-line'); line.setAttribute('stroke-dasharray', edge.isActive ? '' : '5 5'); line.addEventListener('click', () => onEdgeSelect?.(edge)); linesLayer.append(line);
    if (second) {
      const overlay = svgLine(a, b, second, width, '10 10');
      overlay.setAttribute('pointer-events', 'none');
      linesLayer.append(overlay);
    }
  }
  const { source, destination, picking, selected } = connection || {};
  if (source?.floorId !== floor || (!picking && destination?.floorId !== floor)) return null;
  const preview = svgLine(source, destination || source, COLORS.accent, width, selected?.isActive ? '' : '7 5');
  preview.classList.add('edge-preview');
  preview.setAttribute('pointer-events', 'none');
  linesLayer.append(preview);
  return picking ? preview : null;
}

export function renderPublicMarkers(layer, nodes, floor, startNode, path, onCabinetClick) {
  clear(layer);
  const endNode = path.at(-1) || null;
  const pathIds = new Set(path.map((node) => node.id));
  for (let i = 0; i < path.length - 1; i += 1) {
    const current = path[i]; const next = path[i + 1];
    if (Number(current.floorId) === Number(floor) && Number(next.floorId) !== Number(floor)) {
      const direction = Number(next.floorId) > Number(current.floorId) ? '↑' : '↓';
      const method = next.type === 'elevator' || current.type === 'elevator' ? 'лифт' : 'лестница';
      const marker = createTransitionMarker(current, `${direction} ${next.floorId} этаж · ${method}`);
      layer.append(marker);
    }
  }
  for (const node of nodes) {
    if (node.floorId !== floor || !['cabinet', 'reception', 'exit'].includes(node.type) || node.id === startNode?.id || pathIds.has(node.id)) continue;
    const marker = createMarker(node, { interactive: true });
    marker.addEventListener('click', () => onCabinetClick(node));
    layer.append(marker);
  }
  if (startNode?.floorId === floor) layer.append(createMarker(startNode, { kind: 'start', label: startNode.name }));
  if (endNode?.floorId === floor && endNode.id !== startNode?.id) layer.append(createMarker(endNode, { kind: 'finish', label: endNode.name }));
}

export function renderAdminMarkers(layer, nodes, floor, selectedNode, onSelect, connection) {
  clear(layer);
  for (const node of nodes.filter((item) => item.floorId === floor)) {
    const marker = createMarker(node, { interactive: true, kind: node.type === 'cabinet' ? 'default' : 'dot', selected: node.id === selectedNode?.id, label: node.name });
    marker.classList.add('admin-marker');
    if (node.id === connection?.source?.id) marker.querySelector('.marker-text').dataset.endpoint = 'А';
    if (node.id === connection?.destination?.id) marker.querySelector('.marker-text').dataset.endpoint = 'Б';
    marker.addEventListener('click', (event) => { event.stopPropagation(); onSelect(node); });
    layer.append(marker);
  }
}

export function updateStrokeScale(linesLayer, scale, baseWidth) {
  const width = baseWidth * Math.min(1, 1.5 / Math.max(scale, 1));
  linesLayer.querySelectorAll('line').forEach((line) => line.setAttribute('stroke-width', String(width)));
}

export function createEmptyState(text) {
  const node = element('p', 'empty-state'); node.textContent = text; return node;
}
