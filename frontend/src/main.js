// @ts-check
import { api } from './core/api.js';
import { createMapData } from './core/map-data.js';
import { getErrorMessage, showError, showToast } from './core/errors.js';
import { clearDestinationCookie, getDestinationCookie, setDestinationCookie } from './utils/cookies.js';
import { setText, show, hide } from './utils/dom.js';
import { startLoading, stopLoading } from './ui/loading.js';
import { createPanzoom } from './map/panzoom.js';
import { drawPath, renderPublicMarkers } from './map/render.js';
import { getDestinationPresentation } from './map/colors.js';
import { updateFloorImage } from './map/floor-transition.js';
import { createSearchIndex, setupSearch } from './features/public/search.js';
import { createRouteController, renderTimeline } from './features/public/route.js';
import { setupDrawer } from './features/public/drawer.js';
import { resolveOrigin } from './features/public/origin.js';

const data = createMapData();
const state = { floor: null, startId: null, endId: null, path: [], search: null };
const nodesById = () => new Map(data.nodes.map((node) => [node.id, node]));
const elements = {
  image: document.getElementById('floor-image'),
  wrapper: document.getElementById('map-wrapper'),
  lines: document.getElementById('lines-layer'),
  markers: document.getElementById('markers-layer'),
  route: document.getElementById('route-info'),
  routeList: document.getElementById('route-steps'),
  destination: document.getElementById('destination-info'),
  input: document.getElementById('destination-input'),
};
let panzoom;
const drawer = setupDrawer();

function draw() {
  drawPath(elements.lines, state.path, state.floor, panzoom?.getScale() || 1);
  const nodes = nodesById();
  renderPublicMarkers(elements.markers, data.nodes, state.floor, nodes.get(state.startId), state.path, (node) => { state.endId = node.id; elements.input.value = node.name; calculateRoute(); });
}

function switchFloor(floor) {
  state.floor = Number(floor);
  document.querySelectorAll('.floor-btn').forEach((button) => { const active = Number(button.dataset.floor) === state.floor; button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active)); });
  const floorData = data.floors.find((floorDataItem) => floorDataItem.number === state.floor);
  if (floorData) updateFloorImage({ wrapper: elements.wrapper, image: elements.image, src: floorData.imagePath, alt: `План ${floorData.name}` });
  draw();
}

function showDestination() {
  const end = nodesById().get(state.endId); if (!end || end.type !== 'cabinet') { hide(elements.destination); return; }
  const specialists = data.specialists.filter((item) => item.nodeId === end.id);
  const presentation = getDestinationPresentation(end);
  elements.destination.style.setProperty('--destination-color', presentation.color);
  setText(document.getElementById('dest-category-label'), presentation.label);
  setText(document.getElementById('dest-cabinet-name'), `Кабинет ${end.name}`);
  setText(document.getElementById('dest-doctor-name'), specialists.length ? specialists.map((item) => `${item.lastName} ${item.firstName} ${item.middleName}`).join(', ') : 'Нет данных о специалисте');
  setText(document.getElementById('dest-doctor-spec'), specialists.map((item) => item.specialty).join(', '));
  show(elements.destination);
}

async function calculateRoute() {
  hide(elements.destination);
  if (!state.startId) { showToast('Укажите, где вы находитесь, прежде чем строить маршрут.'); document.getElementById('origin-select').focus(); return; }
  await routeController.calculate();
}

const routeController = createRouteController({
  api,
  get startId() { return state.startId; },
  get endId() { return state.endId; },
  accessible: () => document.getElementById('accessible-toggle').checked,
  region: elements.route,
  onSuccess: (path) => {
    state.path = path;
    setDestinationCookie(state.endId);
    show(elements.route);
    renderTimeline(elements.routeList, path, (step) => switchFloor(step.node.floorId));
    showDestination();
    const start = nodesById().get(state.startId);
    if (start) switchFloor(start.floorId); else draw();
  },
  onError: (error) => {
    state.path = [];
    clearDestinationCookie();
    renderTimeline(elements.routeList, []);
    hide(elements.route);
    hide(elements.destination);
    showToast(getErrorMessage(error, 'Невозможно построить маршрут.'));
    draw();
  },
});

async function init() {
  startLoading();
  try {
    const [floors, nodes, edges, specialists] = await Promise.all([api.getFloors(), api.getNodes(), api.getEdges(), api.getSpecialists()]);
    Object.assign(data, { floors, nodes, edges, specialists });
    if (!floors.length) throw new Error('Нет доступных этажей.');
    state.floor = floors[0].number;
    const floorControls = document.querySelector('.floor-controls');
    floorControls.replaceChildren();
    floors.forEach((floor) => { const button = document.createElement('button'); button.type = 'button'; button.className = 'floor-btn'; button.dataset.floor = String(floor.number); button.textContent = String(floor.number); button.setAttribute('aria-label', floor.name); button.addEventListener('click', () => switchFloor(floor.number)); floorControls.append(button); });
    const params = new URLSearchParams(window.location.search); const paramStart = params.get('start');
    const kioskId = import.meta.env.VITE_KIOSK_NODE_ID;
    const { node: startNode, message: originMessage } = resolveOrigin(data.nodes, paramStart, kioskId);
    const originStatus = document.getElementById('origin-status');
    originStatus.textContent = originMessage;
    const originSelect = document.getElementById('origin-select');
    data.nodes.forEach((node) => { const option = document.createElement('option'); option.value = node.id; option.textContent = `${node.name} · ${node.floorId} этаж`; originSelect.append(option); });
    state.startId = startNode?.id || null; originSelect.value = state.startId || '';
    if (startNode) state.floor = startNode.floorId;
    originSelect.addEventListener('change', () => { state.startId = originSelect.value || null; const start = nodesById().get(state.startId); originStatus.textContent = start ? `Начало: ${start.name}` : 'Выберите начальную точку для маршрута.'; state.path = []; if (start) switchFloor(start.floorId); if (state.endId && start) calculateRoute(); else draw(); });
    state.search = createSearchIndex(data.nodes, data.specialists);
    setupSearch({ input: elements.input, list: document.getElementById('autocomplete-list'), index: state.search, onSelect: (node) => { state.endId = node.id; calculateRoute(); if (window.matchMedia('(max-width: 768px)').matches) drawer.close(); } });
    const saved = getDestinationCookie(); if (saved && nodesById().has(saved) && saved !== state.startId) { state.endId = saved; elements.input.value = nodesById().get(saved).name; if (state.startId) calculateRoute(); } else if (saved === state.startId) clearDestinationCookie();
    document.getElementById('accessible-toggle').addEventListener('change', (event) => { event.target.setAttribute('aria-checked', String(event.target.checked)); if (state.endId) calculateRoute(); });
    panzoom = createPanzoom({ container: document.getElementById('map-container'), wrapper: elements.wrapper, markers: elements.markers, lines: elements.lines, mobile: window.matchMedia('(max-width: 768px)').matches });
    switchFloor(state.floor); panzoom.render();
  } catch (error) { showError('Карта временно недоступна', getErrorMessage(error)); } finally { stopLoading(); }
}

init();
