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

export function setupEdgeEditor({ api, data, getFloor, onChanged }) {
  const form = document.getElementById('edge-form'); const list = document.getElementById('admin-edge-list');
  const start = document.getElementById('edge-start'); const targetFloor = document.getElementById('edge-target-floor'); const end = document.getElementById('edge-end'); const weight = document.getElementById('edge-weight'); const kind = document.getElementById('edge-kind'); const active = document.getElementById('edge-active'); const remove = document.getElementById('edge-delete'); const submit = form.querySelector('button[type="submit"]');
  let selected = null;
  const node = (id) => data.nodes.find((item) => item.id === id);
  const fill = (select, values, selectedValue) => { clear(select); values.forEach(({ value, label }) => { const option = element('option'); option.value = value; option.textContent = label; select.append(option); }); if (selectedValue) select.value = selectedValue; };
  const nodeOptions = (nodes) => nodes.map((item) => ({ value: item.id, label: `${item.name} (${item.type}, ${item.floorId} этаж)` }));
  const refreshEnd = (selectedValue) => {
    const source = node(start.value); const floor = Number(targetFloor.value);
    const compatible = data.nodes.filter((item) => item.floorId === floor && (floor === source?.floorId || (['stairs', 'elevator'].includes(source?.type) && item.type === source.type)));
    fill(end, nodeOptions(compatible), selectedValue);
  };
  const reset = () => { selected = null; form.reset(); remove.disabled = true; submit.textContent = 'Создать связь'; start.disabled = false; end.disabled = false; targetFloor.disabled = false; kind.disabled = false; render(); };
  const select = (edge) => {
    selected = edge;
    const a = node(edge.nodeAId), b = node(edge.nodeBId);
    const source = a.floorId === getFloor() ? a : b; const destination = source.id === a.id ? b : a;
    render(); start.value = source.id; targetFloor.value = String(destination.floorId); refreshEnd(destination.id); weight.value = edge.weight; kind.value = edge.kind; active.checked = edge.isActive;
    start.disabled = true; end.disabled = true; targetFloor.disabled = true; kind.disabled = true; remove.disabled = false; submit.textContent = 'Сохранить связь'; weight.focus();
  };
  const render = () => {
    const floor = getFloor(); const oldStart = start.value, oldFloor = targetFloor.value, oldEnd = end.value;
    fill(start, nodeOptions(data.nodes.filter((item) => item.floorId === floor)), oldStart);
    fill(targetFloor, data.floors.map((item) => ({ value: String(item.number), label: item.name })), oldFloor || String(floor));
    refreshEnd(oldEnd);
    clear(list);
    data.edges.filter((edge) => node(edge.nodeAId)?.floorId === floor || node(edge.nodeBId)?.floorId === floor).forEach((edge) => {
      const item = element('li'); const button = element('button', 'entity-main'); button.type = 'button'; button.textContent = `${node(edge.nodeAId)?.name} ↔ ${node(edge.nodeBId)?.name} · ${edge.kind} · вес ${edge.weight}${edge.isActive ? '' : ' · закрыта'}`; button.setAttribute('aria-pressed', String(edge.id === selected?.id)); button.addEventListener('click', () => select(edge)); item.append(button); list.append(item);
    });
  };
  start.addEventListener('change', () => { const source = node(start.value); if (source && targetFloor.value === String(source.floorId)) kind.value = 'walk'; refreshEnd(); });
  targetFloor.addEventListener('change', () => { const source = node(start.value); if (source && Number(targetFloor.value) !== source.floorId && ['stairs', 'elevator'].includes(source.type)) kind.value = source.type; else kind.value = 'walk'; refreshEnd(); });
  form.addEventListener('submit', async (event) => {
    event.preventDefault(); const source = node(start.value), destination = node(end.value), value = Number(weight.value);
    if (!Number.isFinite(value) || value <= 0) { showToast('Вес должен быть положительным числом.'); return; }
    if (!selected && (!source || !destination || source.id === destination.id)) { showToast('Выберите две разные точки.'); return; }
    if (!selected && source.floorId !== destination.floorId) {
      if (!['stairs', 'elevator'].includes(kind.value) || source.type !== kind.value || destination.type !== kind.value) { showToast('Межэтажная связь требует совместимые узлы лестницы или лифта.'); return; }
      if (!window.confirm(`Связать ${source.name} (${source.floorId} этаж) и ${destination.name} (${destination.floorId} этаж) через ${kind.value === 'stairs' ? 'лестницу' : 'лифт'}?`)) return;
    }
    await runPending(form, async () => {
      try {
        if (selected) { const updated = await api.updateEdge(selected.id, { weight: value, isActive: active.checked }); data.edges = data.edges.map((edge) => edge.id === updated.id ? updated : edge); }
        else { const created = await api.createEdge({ nodeAId: source.id, nodeBId: destination.id, weight: value, kind: kind.value, isActive: active.checked }); data.edges.push(created); }
        reset(); onChanged(); showToast('Связь сохранена', 'success');
      } catch (error) { showToast(getErrorMessage(error)); }
    }, 'Сохраняем…');
  });
  remove.addEventListener('click', async () => {
    if (!selected) return;
    const edge = selected; const disconnected = componentCount(data.nodes, data.edges.filter((item) => item.id !== edge.id)) > componentCount(data.nodes, data.edges);
    if (!window.confirm(disconnected ? 'Удаление этой связи разорвёт маршрут между точками. Продолжить?' : 'Удалить выбранную связь?')) return;
    await runPending(remove, async () => { try { await api.deleteEdge(edge.id); data.edges = data.edges.filter((item) => item.id !== edge.id); reset(); onChanged(); showToast('Связь удалена', 'success'); } catch (error) { showToast(getErrorMessage(error)); } });
  });
  render(); return { render, select, reset };
}
