import { getMarkerAriaLabel } from '../../map/markers.js';
import { clear, element } from '../../utils/dom.js';
import { getErrorMessage, showToast } from '../../core/errors.js';
import { runPending } from '../../utils/pending.js';

function componentCount(nodes, edges) {
  const adjacent = new Map(nodes.map((node) => [node.id, []]));
  edges.filter((edge) => edge.isActive).forEach((edge) => { adjacent.get(edge.nodeAId)?.push(edge.nodeBId); adjacent.get(edge.nodeBId)?.push(edge.nodeAId); });
  const visited = new Set(); let count = 0;
  for (const node of nodes) {
    if (visited.has(node.id)) continue;
    count += 1; const stack = [node.id]; visited.add(node.id);
    while (stack.length) for (const next of adjacent.get(stack.pop()) || []) { if (!visited.has(next)) { visited.add(next); stack.push(next); } }
  }
  return count;
}

const kindNames = { walk: 'Проход', stairs: 'Лестница', elevator: 'Лифт' };

function canConnect(a, b) {
  return a.id !== b.id && (a.floorId === b.floorId ||
    (a.type === b.type && ['stairs', 'elevator'].includes(a.type)));
}

function pointName(node) {
  return node.type === 'turn' ? `Поворот · ${node.name}` : getMarkerAriaLabel(node);
}

export function setupEdgeEditor({ api, data, getFloor, onChanged, onPreview, drawer }) {
  const form = document.getElementById('edge-form');
  const list = document.getElementById('admin-edge-list');
  const start = document.getElementById('edge-start');
  const end = document.getElementById('edge-end');
  const weight = document.getElementById('edge-weight');
  const active = document.getElementById('edge-active');
  const remove = document.getElementById('edge-delete');
  const submit = form.querySelector('button[type="submit"]');
  const cancel = document.getElementById('edge-cancel');
  const picker = document.getElementById('edge-picker');
  const query = document.getElementById('edge-query');
  const options = document.getElementById('edge-options');
  const pickMap = document.getElementById('edge-pick-map');
  const prompt = document.getElementById('edge-prompt');
  const title = document.getElementById('edge-title');
  let source = null;
  let destination = null;
  let selected = null;
  let pickingEnd = false;

  function setEndpoint(button, node) {
    button.querySelector('strong').textContent = node ? pointName(node) : 'Выберите точку';
    const label = button === start ? 'Начало' : 'Конец';
    button.querySelector('small').textContent = node ? `${label} · ${node.floorId} этаж` : label;
  }

  function updateStatus() {
    document.getElementById('edge-state').textContent = active.checked ? 'Связь открыта' : 'Связь закрыта';
    document.getElementById('edge-hint').hidden = active.checked;
  }

  active.addEventListener('change', updateStatus);

  function showForm() {
    updateStatus();
    picker.hidden = true;
    form.hidden = false;
    document.getElementById('floor-edges').hidden = false;
    title.textContent = selected ? 'Изменить связь' : 'Новая связь';
    cancel.hidden = !source;
    start.disabled = !!selected;
    end.disabled = !source || !!selected;
    setEndpoint(start, source);
    setEndpoint(end, destination);
    pickMap.hidden = !!destination;
    pickMap.querySelector('span').textContent = source ? 'Выбрать конец на карте' : 'Выбрать на карте';
    document.getElementById('edge-settings').hidden = !destination;
    weight.disabled = !destination;
    remove.hidden = !selected;
    submit.textContent = selected ? 'Сохранить' : 'Создать связь';
    if (destination) {
      const kind = source.floorId === destination.floorId ? 'walk' : source.type;
      document.getElementById('edge-kind').textContent = kindNames[kind];
    }
  }

  function finishPicking() {
    prompt.hidden = true;
    onPreview(source ? { source, destination, selected } : null);
    showForm();
  }

  function reset() {
    source = destination = selected = null;
    form.reset();
    finishPicking();
    list.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
  }

  function select(edge) {
    if (form.dataset.pending) return;
    selected = edge;
    const a = data.nodes.find((node) => node.id === edge.nodeAId);
    const b = data.nodes.find((node) => node.id === edge.nodeBId);
    [source, destination] = a.floorId === getFloor() ? [a, b] : [b, a];
    weight.value = edge.weight;
    active.checked = edge.isActive;
    finishPicking();
    render();
    title.scrollIntoView({ block: 'start' });
    cancel.focus({ preventScroll: true });
  }

  function choose(node) {
    const fromMap = !prompt.hidden;
    if (!pickingEnd) {
      source = node;
      destination = null;
      weight.value = '';
      if (fromMap) beginMap();
      else openSearch(true);
      return;
    }
    if (!canConnect(source, node)) {
      showToast(source.id === node.id ? 'Выберите другую точку.' : 'Между этажами соедините две лестницы или два лифта.');
      return;
    }
    const existing = data.edges.find((edge) =>
      (edge.nodeAId === source.id && edge.nodeBId === node.id) ||
      (edge.nodeAId === node.id && edge.nodeBId === source.id));
    if (fromMap) drawer.open();
    if (existing) {
      select(existing);
      showToast('Эти точки уже соединены. Открыта существующая связь.', 'info');
      return;
    }
    destination = node;
    const distance = Math.hypot(source.x - node.x, source.y - node.y);
    weight.value = source.floorId === node.floorId ? Math.max(0.001, Number(distance.toFixed(3))) : 50;
    finishPicking();
    title.scrollIntoView({ block: 'start' });
    submit.focus({ preventScroll: true });
  }

  function beginMap() {
    pickingEnd = !!source;
    showForm();
    prompt.hidden = false;
    document.getElementById('edge-instruction').textContent = source ? 'Выберите конец связи' : 'Выберите начало связи';
    onPreview({ source, picking: true });
    if (drawer.mobile) drawer.close();
  }

  function renderOptions() {
    clear(options);
    const term = query.value.trim().toLocaleLowerCase();
    const matches = data.nodes.filter((node) => {
      const allowed = pickingEnd ? canConnect(source, node) : node.floorId === getFloor();
      return allowed && pointName(node).toLocaleLowerCase().includes(term);
    });
    for (const floor of data.floors) {
      const points = matches.filter((node) => node.floorId === floor.number);
      if (!points.length) continue;
      const heading = element('li', 'edge-floor');
      heading.textContent = floor.name;
      options.append(heading);
      for (const node of points) {
        const item = element('li');
        const button = element('button', 'entity-main');
        button.type = 'button';
        button.textContent = pointName(node);
        button.setAttribute('aria-label', `${button.textContent} · ${node.floorId} этаж`);
        button.addEventListener('click', () => choose(node));
        item.append(button);
        options.append(item);
      }
    }
    if (!matches.length) {
      const empty = element('li', 'empty-state');
      empty.textContent = 'Нет подходящих точек';
      options.append(empty);
    }
  }

  function openSearch(isEnd) {
    finishPicking();
    pickingEnd = isEnd;
    title.textContent = pickingEnd ? 'Выберите конец' : 'Выберите начало';
    form.hidden = true;
    picker.hidden = false;
    document.getElementById('floor-edges').hidden = true;
    cancel.hidden = true;
    query.value = '';
    renderOptions();
    options.scrollTop = 0;
    title.scrollIntoView({ block: 'start' });
    query.focus({ preventScroll: true });
  }

  function render() {
    const byId = new Map(data.nodes.map((node) => [node.id, node]));
    const floor = getFloor();
    clear(list);
    for (const edge of data.edges) {
      const a = byId.get(edge.nodeAId);
      const b = byId.get(edge.nodeBId);
      if (!a || !b || (a.floorId !== floor && b.floorId !== floor)) continue;
      const item = element('li');
      const button = element('button', 'entity-main');
      button.type = 'button';
      button.setAttribute('aria-pressed', String(edge.id === selected?.id));
      const names = element('strong');
      names.textContent = `${a.name} ↔ ${b.name}`;
      const detail = element('small');
      const floors = a.floorId === b.floorId ? '' : ` · ${a.floorId} ↔ ${b.floorId} этаж`;
      detail.textContent = `${kindNames[edge.kind]}${floors} · вес ${edge.weight}${edge.isActive ? '' : ' · закрыта'}`;
      button.append(names, detail);
      if (!edge.isActive) {
        const warning = element('small', 'edge-closed');
        warning.textContent = 'Не используется в маршрутах';
        button.append(warning);
      }
      button.addEventListener('click', () => select(edge));
      item.append(button);
      list.append(item);
    }
    document.getElementById('edge-count').textContent = String(list.childElementCount);
    document.getElementById('edge-empty').hidden = !!list.childElementCount;
  }

  function back() {
    showForm();
    (pickingEnd ? end : start).focus();
  }

  start.addEventListener('click', () => openSearch(false));
  end.addEventListener('click', () => openSearch(true));
  query.addEventListener('input', renderOptions);
  document.getElementById('edge-back').addEventListener('click', back);
  picker.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    back();
  });
  pickMap.addEventListener('click', beginMap);
  document.getElementById('edge-stop').addEventListener('click', () => {
    finishPicking();
    drawer.open();
    pickMap.focus();
  });
  cancel.addEventListener('click', () => {
    if (form.dataset.pending) return;
    reset();
    start.focus();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!source || !destination || !canConnect(source, destination)) return;
    const value = Number(weight.value);
    if (!Number.isFinite(value) || value <= 0) { showToast('Вес должен быть положительным числом.'); return; }
    const kind = source.floorId === destination.floorId ? 'walk' : source.type;
    if (!selected && kind !== 'walk' && !window.confirm(`Связать ${source.name} (${source.floorId} этаж) и ${destination.name} (${destination.floorId} этаж) через ${kind === 'stairs' ? 'лестницу' : 'лифт'}?`)) return;
    const saved = await runPending(form, async () => {
      try {
        const payload = { weight: value, isActive: active.checked };
        if (selected) {
          const updated = await api.updateEdge(selected.id, payload);
          data.edges = data.edges.map((edge) => edge.id === updated.id ? updated : edge);
        } else {
          const created = await api.createEdge({ nodeAId: source.id, nodeBId: destination.id, kind, ...payload });
          data.edges.push(created);
        }
        return true;
      } catch (error) { showToast(getErrorMessage(error)); }
    }, 'Сохраняем…');
    if (saved) { reset(); onChanged(); showToast('Связь сохранена', 'success'); }
  });
  remove.addEventListener('click', async () => {
    if (!selected) return;
    const edge = selected;
    const disconnected = componentCount(data.nodes, data.edges.filter((item) => item.id !== edge.id)) > componentCount(data.nodes, data.edges);
    if (!window.confirm(disconnected ? 'Удаление этой связи разорвёт маршрут между точками. Продолжить?' : 'Удалить выбранную связь?')) return;
    const deleted = await runPending(form, async () => {
      try {
        await api.deleteEdge(edge.id);
        data.edges = data.edges.filter((item) => item.id !== edge.id);
        return true;
      } catch (error) { showToast(getErrorMessage(error)); }
    });
    if (deleted) { reset(); onChanged(); showToast('Связь удалена', 'success'); }
  });
  reset();
  return { render, select, reset, choose, finishPicking };
}
