// @ts-check
import { getMarkerScale } from './geometry.js';
import { updateStrokeScale } from './render.js';

/** @param {{container: HTMLElement, wrapper: HTMLElement, markers: HTMLElement, lines: SVGElement, mobile?: boolean, onChange?: Function, admin?: boolean}} options */
export function createPanzoom(options) {
  const { container, wrapper, markers, lines, mobile = false, onChange = () => {}, admin = false } = options;
  let scale = 1; let panX = 0; let panY = 0; let pointerId = null; let lastX = 0; let lastY = 0; const pointers = new Map(); let pinchDistance = null; let pinchScale = 1;
  const clamp = (value) => Math.max(1, Math.min(5, value));
  const render = () => {
    wrapper.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
    const markerScale = getMarkerScale(scale, mobile);
    markers.querySelectorAll('.marker-pin, .marker-dot').forEach((marker) => { marker.style.setProperty('--marker-scale', markerScale); });
    updateStrokeScale(lines, scale, admin ? 2 : 4);
    onChange({ scale, panX, panY });
  };
  const zoom = (factor) => { scale = clamp(scale * factor); render(); };
  const reset = () => { scale = 1; panX = 0; panY = 0; render(); };
  const onPointerDown = (event) => {
    if (event.target.closest('.interactive-marker')) return;
    if (event.pointerType !== 'touch' && (admin ? event.button !== 2 : event.button !== 0 && event.button !== 2)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) { const points = [...pointers.values()]; pinchDistance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y); pinchScale = scale; pointerId = null; }
    else { pointerId = event.pointerId; lastX = event.clientX; lastY = event.clientY; }
    if (pointerId !== null) container.setPointerCapture?.(pointerId); container.classList.add('is-panning'); event.preventDefault();
  };
  const onPointerMove = (event) => {
    if (pointers.has(event.pointerId)) pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2 && pinchDistance) { const points = [...pointers.values()]; scale = clamp(pinchScale * (Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) / pinchDistance)); render(); return; }
    if (pointerId !== event.pointerId) return;
    panX += event.clientX - lastX; panY += event.clientY - lastY; lastX = event.clientX; lastY = event.clientY; render();
  };
  const onPointerUp = (event) => { pointers.delete(event.pointerId); if (pointers.size < 2) pinchDistance = null; if (pointerId !== event.pointerId) return; pointerId = null; container.classList.remove('is-panning'); };
  const onWheel = (event) => { event.preventDefault(); zoom(event.deltaY > 0 ? 0.9 : 1.1); };
  const onContextMenu = (event) => event.preventDefault();
  container.addEventListener('pointerdown', onPointerDown); container.addEventListener('pointermove', onPointerMove); container.addEventListener('pointerup', onPointerUp); container.addEventListener('pointercancel', onPointerUp);
  container.addEventListener('wheel', onWheel, { passive: false }); container.addEventListener('contextmenu', onContextMenu);
  document.querySelectorAll('[data-zoom="in"]').forEach((button) => button.addEventListener('click', () => zoom(1.2)));
  document.querySelectorAll('[data-zoom="out"]').forEach((button) => button.addEventListener('click', () => zoom(0.8)));
  document.querySelectorAll('[data-zoom="reset"]').forEach((button) => button.addEventListener('click', reset));
  return { getScale: () => scale, reset, zoomIn: () => zoom(1.2), zoomOut: () => zoom(0.8), render, destroy: () => { container.removeEventListener('pointerdown', onPointerDown); container.removeEventListener('pointermove', onPointerMove); container.removeEventListener('pointerup', onPointerUp); container.removeEventListener('pointercancel', onPointerUp); container.removeEventListener('wheel', onWheel); container.removeEventListener('contextmenu', onContextMenu); } };
}
