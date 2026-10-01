// @ts-check
import { api } from './core/api.js';
import { createMapData } from './core/map-data.js';
import { getErrorMessage, showError, showToast } from './core/errors.js';
import { startLoading, stopLoading } from './ui/loading.js';
import { createPanzoom } from './map/panzoom.js';
import { drawGraph, renderAdminMarkers } from './map/render.js';
import { findNodeAt, pointPercent } from './map/geometry.js';
import { setupAdminAuth } from './features/admin/auth.js';
import { setupSpecialists } from './features/admin/specialists.js';
import { createFrameScheduler } from './utils/frame.js';
import { createDialog } from './utils/dialog.js';
import { runPending } from './utils/pending.js';
import { updateFloorImage } from './map/floor-transition.js';
import { setupEdgeEditor } from './features/admin/edges.js';
import { setupDrawer } from './features/public/drawer.js';

const data = createMapData();
const state = { floor: 1, mode: 'select', selected: null, linking: null, pointer: null, drag: null, tempPosition: null, edgePending: false };
const ui = {
  image: document.getElementById('floor-image'),
  wrapper: document.getElementById('map-wrapper'),
  lines: document.getElementById('lines-layer'),
  markers: document.getElementById('markers-layer'),
  properties: document.getElementById('node-properties'),
  nodeForm: document.getElementById('node-form'),
  modal: document.getElementById('add-node-modal'),
  newForm: document.getElementById('new-node-form'),
  nodeList: document.getElementById('admin-node-list'),
  deleteButton: document.getElementById('btn-delete'),
};
let panzoom;
let edgeEditor;
let specialistEditor;
const drawer = setupDrawer();
const nodeSelect = document.getElementById('node-name-select'); const newNodeSelect = document.getElementById('new-node-name-select');
function nodePayload(node) { return { floorId: node.floorId, name: node.name, type: node.type, x: node.x, y: node.y, triage: node.triage || '', careType: node.careType || '', patientCategory: node.patientCategory || '' }; }

function drawMap() {
  drawGraph(ui.lines, data.nodes, data.edges, state.floor, panzoom?.getScale() || 1, state.mode, state.linking, state.pointer, (edge) => edgeEditor?.select(edge));
  renderAdminMarkers(ui.markers, data.nodes, state.floor, state.selected, onMarkerSelect);
  attachDragHandlers();
}

const mapFrame = createFrameScheduler(drawMap);

function draw() {
  drawMap();
  renderNodeList();
  edgeEditor?.render();
}

function renderNodeList() {
  const query = document.getElementById('admin-node-search').value.trim().toLocaleLowerCase();
  ui.nodeList.replaceChildren(); data.nodes.filter((node) => node.floorId === state.floor && node.name.toLocaleLowerCase().includes(query)).forEach((node) => { const item = document.createElement('li'); const button = document.createElement('button'); button.type = 'button'; button.className = 'entity-main'; button.textContent = `${node.name} (${node.type})`; button.addEventListener('click', () => onMarkerSelect(node)); item.append(button); ui.nodeList.append(item); });
}

function updateInputMode(type, input, select) { input.hidden = false; select.hidden = true; input.required = true; select.required = false; }

function showProperties(node) { ui.properties.hidden = false; document.getElementById('node-type').value = node.type; document.getElementById('node-triage').value = node.triage || ''; document.getElementById('node-caretype').value = node.careType || ''; document.getElementById('node-patientcategory').value = node.patientCategory || ''; document.getElementById('node-name').value = node.name; document.getElementById('node-x').value = node.x; document.getElementById('node-y').value = node.y; updateInputMode(node.type, document.getElementById('node-name'), nodeSelect); }

function resetNewNodeForm() {
  ui.newForm.reset();
  state.tempPosition = null;
  updateInputMode(document.getElementById('new-node-type').value, document.getElementById('new-node-name'), newNodeSelect);
}

const nodeDialog = createDialog({ overlay: ui.modal, dialog: ui.newForm, onClose: resetNewNodeForm });

function onMarkerSelect(node) {
  if (state.mode === 'add-edge') {
    if (state.edgePending) return;
    if (!state.linking) {
      state.linking = node;
      drawMap();
    } else if (state.linking.id !== node.id) {
      const start = state.linking;
      state.linking = null;
      drawMap();
      createEdge(start, node);
    }
    return;
  }
  state.selected = node; showProperties(node); drawMap();
}

function attachDragHandlers() {
  ui.markers.querySelectorAll('.admin-marker').forEach((marker) => marker.addEventListener('pointerdown', (event) => {
    if (state.mode !== 'select' || event.button !== 0) return;
    const node = data.nodes.find((item) => item.id === marker.dataset.nodeId); if (!node) return;
    state.selected = node; state.drag = { node, oldX: node.x, oldY: node.y, pointerId: event.pointerId }; marker.setPointerCapture?.(event.pointerId); event.preventDefault();
    const move = (moveEvent) => { if (!state.drag || moveEvent.pointerId !== state.drag.pointerId) return; const point = pointPercent(ui.lines, moveEvent.clientX, moveEvent.clientY); node.x = Math.max(0, Math.min(100, point.x)); node.y = Math.max(0, Math.min(100, point.y)); mapFrame.schedule(); };
    const up = async (upEvent) => {
      if (!state.drag || upEvent.pointerId !== state.drag.pointerId) return;
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up);
      const drag = state.drag; state.drag = null; mapFrame.cancel(); drawMap();
      try { await api.updateNode(drag.node.id, nodePayload(drag.node)); showProperties(drag.node); showToast('Позиция сохранена', 'success'); }
      catch (error) { drag.node.x = drag.oldX; drag.node.y = drag.oldY; drawMap(); showToast(getErrorMessage(error)); }
    };
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
  }));
}

async function createEdge(nodeA, nodeB) {
  if (state.edgePending) return;
  state.edgePending = true;
  const edgeMode = document.querySelector('input[name="mode"][value="add-edge"]');
  edgeMode.disabled = true;
  try {
    const weight = nodeA.floorId === nodeB.floorId ? Math.hypot(nodeA.x - nodeB.x, nodeA.y - nodeB.y) : 50;
    const edge = await api.createEdge({ nodeAId: nodeA.id, nodeBId: nodeB.id, weight, kind: nodeA.floorId === nodeB.floorId ? 'walk' : nodeA.type });
    data.edges.push(edge); drawMap(); showToast('Ребро создано', 'success');
  } catch (error) {
    showToast(getErrorMessage(error));
  } finally {
    state.edgePending = false;
    edgeMode.disabled = false;
  }
}

function setupCanvas() {
  ui.lines.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const point = pointPercent(ui.lines, event.clientX, event.clientY);
    const node = findNodeAt(data.nodes, state.floor, point.x, point.y);
    if (state.mode === 'add-node') {
      state.tempPosition = point;
      document.getElementById('new-node-x').value = point.x.toFixed(2); document.getElementById('new-node-y').value = point.y.toFixed(2);
      nodeDialog.open(document.getElementById('new-node-name'));
    } else if (state.mode === 'add-edge' && node) onMarkerSelect(node);
    else if (state.mode === 'select' && !node) { state.selected = null; ui.properties.hidden = true; drawMap(); }
  });
  ui.lines.addEventListener('pointermove', (event) => {
    if (state.mode !== 'add-edge' || !state.linking) return;
    state.pointer = pointPercent(ui.lines, event.clientX, event.clientY);
    mapFrame.schedule();
  });
}

function setupForms() {
  document.getElementById('admin-node-search').addEventListener('input', renderNodeList);
  document.getElementById('btn-add-node-form').addEventListener('click', () => { state.tempPosition = null; document.getElementById('new-node-x').value = ''; document.getElementById('new-node-y').value = ''; nodeDialog.open(document.getElementById('new-node-name')); });
  document.querySelectorAll('input[name="mode"]').forEach((radio) => radio.addEventListener('change', (event) => { state.mode = event.target.value; state.selected = null; state.linking = null; state.pointer = null; ui.properties.hidden = true; drawMap(); }));
  document.querySelectorAll('.floor-btn').forEach((button) => button.addEventListener('click', () => {
    state.floor = Number(button.dataset.floor);
    document.querySelectorAll('.floor-btn').forEach((item) => { const active = item === button; item.classList.toggle('active', active); item.setAttribute('aria-pressed', String(active)); });
    const floor = data.floors.find((item) => item.number === state.floor);
    if (floor) updateFloorImage({ wrapper: ui.wrapper, image: ui.image, src: floor.imagePath, alt: `План ${floor.name}` });
    state.selected = null; state.linking = null; state.pointer = null; ui.properties.hidden = true; edgeEditor?.reset(); panzoom.reset(); draw();
  }));
  document.getElementById('node-type').addEventListener('change', (event) => updateInputMode(event.target.value, document.getElementById('node-name'), nodeSelect)); document.getElementById('new-node-type').addEventListener('change', (event) => updateInputMode(event.target.value, document.getElementById('new-node-name'), newNodeSelect));
  ui.nodeForm.addEventListener('submit', async (event) => {
    event.preventDefault(); if (!state.selected) return;
    await runPending(ui.nodeForm, async () => {
      const node = state.selected; const type = document.getElementById('node-type').value; const previous = { ...node };
      Object.assign(node, { type, triage: document.getElementById('node-triage').value, careType: document.getElementById('node-caretype').value, patientCategory: document.getElementById('node-patientcategory').value, name: document.getElementById('node-name').value.trim(), x: Number(document.getElementById('node-x').value), y: Number(document.getElementById('node-y').value) });
      try { const result = await api.updateNode(node.id, nodePayload(node)); Object.assign(node, result); draw(); showToast('Точка сохранена', 'success'); }
      catch (error) { Object.assign(node, previous); drawMap(); showToast(getErrorMessage(error)); }
    }, 'Сохраняем…');
  });
  ui.deleteButton.addEventListener('click', async () => {
    if (!state.selected || !window.confirm(`Удалить точку «${state.selected.name}»?`)) return;
    const selected = state.selected;
    await runPending(ui.deleteButton, async () => {
      try { await api.deleteNode(selected.id); data.nodes = data.nodes.filter((node) => node.id !== selected.id); data.edges = data.edges.filter((edge) => edge.nodeAId !== selected.id && edge.nodeBId !== selected.id); data.specialists = data.specialists.filter((specialist) => specialist.nodeId !== selected.id); state.selected = null; ui.properties.hidden = true; edgeEditor?.reset(); specialistEditor?.updateSelects(); specialistEditor?.refresh(); draw(); showToast('Точка удалена', 'success'); }
      catch (error) { showToast(getErrorMessage(error)); }
    }, 'Удаляем…');
  });
  document.getElementById('btn-qr').addEventListener('click', () => { if (state.selected) window.open(`/api/nodes/${state.selected.id}/qr`, '_blank', 'noopener'); });
  document.getElementById('btn-cancel-node').addEventListener('click', nodeDialog.close);
  ui.newForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    await runPending(ui.newForm, async () => {
      const type = document.getElementById('new-node-type').value;
      const payload = { floorId: state.floor, name: document.getElementById('new-node-name').value.trim(), type, triage: document.getElementById('new-node-triage').value, careType: document.getElementById('new-node-caretype').value, patientCategory: document.getElementById('new-node-patientcategory').value, x: Number(document.getElementById('new-node-x').value), y: Number(document.getElementById('new-node-y').value) };
      try { const node = await api.createNode(payload); data.nodes.push(node); nodeDialog.close(); specialistEditor?.updateSelects(); draw(); showToast('Точка создана', 'success'); }
      catch (error) { showToast(getErrorMessage(error)); }
    }, 'Создаём…');
  });
  document.getElementById('tab-btn-graph').addEventListener('click', () => switchTab('graph')); document.getElementById('tab-btn-specs').addEventListener('click', () => switchTab('specs'));
}

function switchTab(tab, moveFocus = false) {
  const graph = tab === 'graph';
  const graphButton = document.getElementById('tab-btn-graph'); const specsButton = document.getElementById('tab-btn-specs');
  document.getElementById('tab-graph').hidden = !graph; document.getElementById('tab-specs').hidden = graph;
  graphButton.classList.toggle('active', graph); graphButton.setAttribute('aria-selected', String(graph)); graphButton.tabIndex = graph ? 0 : -1;
  specsButton.classList.toggle('active', !graph); specsButton.setAttribute('aria-selected', String(!graph)); specsButton.tabIndex = graph ? -1 : 0;
  if (moveFocus) (graph ? graphButton : specsButton).focus();
}

function setupTabKeyboard() {
  const tabs = document.querySelector('.admin-tabs');
  tabs.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    switchTab(document.getElementById('tab-graph').hidden ? 'graph' : 'specs', true);
  });
}

async function init() {
  startLoading('Загружаем редактор…');
  try {
    const [floors, nodes, edges, specialists] = await Promise.all([api.getFloors(), api.getNodes(), api.getEdges(), api.getSpecialists()]);
    Object.assign(data, { floors, nodes, edges, specialists });
    if (!floors.length) throw new Error('Нет доступных этажей.');
    state.floor = floors[0].number;
    const floorControls = document.querySelector('.floor-controls'); floorControls.replaceChildren();
    floors.forEach((floor) => { const button = document.createElement('button'); button.type = 'button'; button.className = 'floor-btn'; button.dataset.floor = String(floor.number); button.textContent = String(floor.number); button.setAttribute('aria-label', floor.name); floorControls.append(button); });
    setupCanvas(); setupForms(); setupTabKeyboard();
    panzoom = createPanzoom({ container: document.getElementById('map-container'), wrapper: ui.wrapper, markers: ui.markers, lines: ui.lines, admin: true });
    edgeEditor = setupEdgeEditor({ api, data, getFloor: () => state.floor, onChanged: draw });
    specialistEditor = setupSpecialists({ api, data, nodeSelects: [nodeSelect, newNodeSelect], onChanged: draw });
    setupAdminAuth({ onAuthenticated: drawer.open });
    updateInputMode('select', document.getElementById('node-name'), nodeSelect);
    updateInputMode('cabinet', document.getElementById('new-node-name'), newNodeSelect);
    switchTab('graph');
    document.querySelector('.floor-btn')?.click(); draw();
  } catch (error) { showError('Редактор временно недоступен', getErrorMessage(error)); } finally { stopLoading(); }
}

init();
