/** @param {HTMLElement} layer @param {number} clientX @param {number} clientY */
export function pointPercent(layer, clientX, clientY) {
  const rect = layer.getBoundingClientRect();
  return { x: ((clientX - rect.left) / rect.width) * 100, y: ((clientY - rect.top) / rect.height) * 100 };
}

/** @param {object[]} nodes @param {number} floor @param {number} x @param {number} y @param {number} [thresholdPercent] */
export function findNodeAt(nodes, floor, x, y, thresholdPercent = 2.5) {
  const candidates = nodes.filter((node) => node.floorId === floor);
  return candidates.find((node) => Math.hypot(node.x - x, node.y - y) < thresholdPercent) || null;
}

/** @param {number} scale @param {boolean} mobile */
export function getMarkerScale(scale, mobile = false) {
  return Math.min(mobile ? 0.72 : 1, 1.5 / Math.max(scale, 1));
}
