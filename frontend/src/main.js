// @ts-check
import { api } from './core/api.js';
import { getErrorMessage, showError, showToast } from './core/errors.js';
import { clearDestinationCookie, getDestinationCookie, setDestinationCookie } from './utils/cookies.js';
import { element, setText, show, hide } from './utils/dom.js';
import { startLoading, stopLoading } from './ui/loading.js';
import { createPanzoom } from './map/panzoom.js';
import { drawPath, renderPublicMarkers } from './map/render.js';
import { getDestinationPresentation, getNodeColor } from './map/colors.js';
import { updateFloorImage } from './map/floor-transition.js';
import { createSearchIndex, setupSearch } from './features/public/search.js';
import { createRouteController, renderTimeline } from './features/public/route.js';
import { setupDrawer } from './features/public/drawer.js';
import { resolveOrigin } from './features/public/origin.js';

let data;
const state = { floor: null, startId: null, endId: null, path: [], search: null };
const nodesById = new Map();
const elements = {
  image: document.getElementById('floor-image'),
  wrapper: document.getElementById('map-wrapper'),
  lines: document.getElementById('lines-layer'),
  markers: document.getElementById('markers-layer'),
  route: document.getElementById('route-info'),
  routeList: document.getElementById('route-steps'),
  weight: document.getElementById('route-weight'),
  destination: document.getElementById('destination-info'),
  origin: document.getElementById('origin-select'),
  status: document.getElementById('origin-status'),
  clear: document.getElementById('clear-destination'),
  directory: document.getElementById('floor-directory'),
  input: document.getElementById('destination-input'),
};
let panzoom;
const drawer = setupDrawer();

function draw() {
  drawPath(elements.lines, state.path, state.floor, panzoom?.getScale() || 1);
  renderPublicMarkers(elements.markers, data.nodes, state.floor, nodesById.get(state.startId), state.path, chooseDestination);
}

function showDirectory() {
  if (state.path.length) { hide(elements.directory); return; }
  const list = document.getElementById('directory-list');
  const items = state.search.items.filter(({ node }) => node.floorId === state.floor);
  setText(document.getElementById('directory-title'), `На ${state.floor}-м этаже`);
  setText(document.getElementById('directory-count'), items.length);
  list.replaceChildren();
  for (const { node, specialists } of items) {
    const row = element('li');
    const button = element('button', 'directory-item');
    button.type = 'button';
    button.style.setProperty('--point-color', getNodeColor(node));
    const label = element('span');
    label.textContent = node.type === 'cabinet' ? `Кабинет ${node.name}` : node.name;
    if (specialists.length) {
      const detail = element('small');
      detail.textContent = specialists.map((item) => `${item.specialty} · ${item.lastName}`).join(', ');
      label.append(detail);
    }
    button.append(label);
    button.addEventListener('click', () => chooseDestination(node));
    row.append(button);
    list.append(row);
  }
  elements.directory.hidden = !items.length;
}

function switchFloor(floor) {
  state.floor = Number(floor);
  document.querySelectorAll('.floor-btn').forEach((button) => { const active = Number(button.dataset.floor) === state.floor; button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active)); });
  const floorData = data.floors.find((floorDataItem) => floorDataItem.number === state.floor);
  if (floorData) updateFloorImage({ wrapper: elements.wrapper, image: elements.image, src: floorData.imagePath, alt: `План ${floorData.name}` });
  showDirectory();
  draw();
}

function showDestination() {
  const end = nodesById.get(state.endId); if (!end || end.type !== 'cabinet') { hide(elements.destination); return; }
  const specialists = data.specialists.filter((item) => item.nodeId === end.id);
  const presentation = getDestinationPresentation(end);
  elements.destination.style.setProperty('--destination-color', presentation.color);
  setText(document.getElementById('dest-category-label'), presentation.label);
  setText(document.getElementById('dest-cabinet-name'), `Кабинет ${end.name}`);
  setText(document.getElementById('dest-doctor-name'), specialists.length ? specialists.map((item) => `${item.lastName} ${item.firstName} ${item.middleName}`).join(', ') : 'Нет данных о специалисте');
  setText(document.getElementById('dest-doctor-spec'), specialists.map((item) => item.specialty).join(', '));
  show(elements.destination);
}

function clearRoute() {
  routeController.cancel();
  state.path = [];
  clearDestinationCookie();
  elements.routeList.replaceChildren();
  elements.weight.textContent = '';
  hide(elements.route);
  hide(elements.destination);
  showDirectory();
  draw();
}

function chooseDestination(node) {
  state.endId = node.id;
  elements.input.value = node.name;
  show(elements.clear);
  if (!state.startId) {
    drawer.open();
    elements.status.textContent = 'Выберите точку старта, чтобы построить маршрут.';
    elements.status.classList.remove('sr-only');
    elements.origin.focus();
    elements.origin.scrollIntoView({ block: 'nearest' });
    return;
  }
  routeController.calculate();
  if (drawer.mobile) {
    if (state.startId === state.endId) drawer.open();
    else drawer.close();
  }
}

const routeController = createRouteController({
  api,
  nodes: nodesById,
  get startId() { return state.startId; },
  get endId() { return state.endId; },
  accessible: () => document.getElementById('accessible-toggle').checked,
  region: elements.route,
  onSuccess: (path, totalWeight) => {
    state.path = path;
    setDestinationCookie(state.endId);
    elements.weight.textContent = `Сумма весов — ${totalWeight.toLocaleString('ru-RU', { maximumSignificantDigits: 12 })}`;
    show(elements.route);
    renderTimeline(elements.routeList, path, (step) => {
      switchFloor(step.node.floorId);
      if (drawer.mobile) drawer.close();
    });
    showDestination();
    document.getElementById('app-sidebar').scrollTop = 0;
    const start = nodesById.get(state.startId);
    if (start) switchFloor(start.floorId); else draw();
  },
  onError: (error) => {
    clearRoute();
    showToast(getErrorMessage(error, 'Невозможно построить маршрут.'));
  },
});

async function init() {
  startLoading();
  try {
    data = await api.getMap();
    const { floors, nodes, specialists } = data;
    for (const floor of floors) floor.number = Number(floor.number);
    for (const node of nodes) {
      node.floorId = Number(node.floorId);
      nodesById.set(node.id, node);
    }
    state.search = createSearchIndex(nodes, specialists);
    if (!floors.length) throw new Error('Нет доступных этажей.');
    state.floor = floors[0].number;
    const floorControls = document.querySelector('.floor-controls');
    floorControls.replaceChildren();
    floors.forEach((floor) => { const button = document.createElement('button'); button.type = 'button'; button.className = 'floor-btn'; button.dataset.floor = String(floor.number); button.textContent = String(floor.number); button.setAttribute('aria-label', floor.name); button.addEventListener('click', () => switchFloor(floor.number)); floorControls.append(button); });
    const params = new URLSearchParams(window.location.search); const paramStart = params.get('start');
    const kioskId = import.meta.env.VITE_KIOSK_NODE_ID;
    const { node: startNode, message: originMessage } = resolveOrigin(data.nodes, paramStart, kioskId);
    elements.status.textContent = originMessage;
    elements.status.classList.toggle('sr-only', !!startNode || (!paramStart && !kioskId));
    for (const floor of floors) {
      const group = element('optgroup');
      group.label = floor.name;
      for (const node of nodes.filter((item) => item.floorId === floor.number)) {
        const option = element('option');
        option.value = node.id;
        option.textContent = `${node.name} · ${floor.number} этаж`;
        group.append(option);
      }
      if (group.childElementCount) elements.origin.append(group);
    }
    state.startId = startNode?.id || null;
    elements.origin.value = state.startId || '';
    if (startNode) state.floor = startNode.floorId;
    elements.origin.addEventListener('change', () => {
      state.startId = elements.origin.value || null;
      const start = nodesById.get(state.startId);
      elements.status.textContent = start ? `Начало: ${start.name}` : 'Выберите начальную точку для маршрута.';
      elements.status.classList.toggle('sr-only', !!start);
      clearRoute();
      if (start) switchFloor(start.floorId);
      if (start && state.endId) chooseDestination(nodesById.get(state.endId));
    });
    const search = setupSearch({ input: elements.input, list: document.getElementById('autocomplete-list'), index: state.search, onSelect: chooseDestination });
    const editDestination = () => {
      elements.clear.hidden = !elements.input.value;
      if (!state.endId) return;
      state.endId = null;
      clearRoute();
    };
    elements.input.addEventListener('input', editDestination);
    elements.input.disabled = false;
    elements.clear.addEventListener('click', () => {
      elements.input.value = '';
      search.close();
      editDestination();
      elements.input.focus();
    });
    document.getElementById('show-map').addEventListener('click', drawer.close);
    document.getElementById('accessible-toggle').addEventListener('change', (event) => {
      event.target.setAttribute('aria-checked', String(event.target.checked));
      if (state.endId && state.startId) routeController.calculate();
    });
    panzoom = createPanzoom({ container: document.getElementById('map-container'), wrapper: elements.wrapper, markers: elements.markers, lines: elements.lines, mobile: drawer.mobile });
    switchFloor(state.floor);
    panzoom.render();
    const saved = getDestinationCookie();
    if (saved && nodesById.has(saved)) {
      state.endId = saved;
      elements.input.value = nodesById.get(saved).name;
      show(elements.clear);
      if (state.startId) routeController.calculate();
    } else if (saved) clearDestinationCookie();
  } catch (error) { showError('Карта временно недоступна', getErrorMessage(error)); } finally { stopLoading(); }
}

init();
