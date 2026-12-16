import { clear, element } from '../../utils/dom.js';
import { showToast, getErrorMessage } from '../../core/errors.js';
import { runPending } from '../../utils/pending.js';

export function setupSpecialists({ api, data, nodeSelects, onChanged }) {
  const form = document.getElementById('specialist-form'); const list = document.getElementById('specialist-list'); const id = document.getElementById('spec-id'); const cabinet = document.getElementById('spec-cabinet'); const last = document.getElementById('spec-last'); const first = document.getElementById('spec-first'); const middle = document.getElementById('spec-middle'); const specialty = document.getElementById('spec-specialty'); const cancel = document.getElementById('spec-cancel-btn');
  const cabinetName = (nodeId) => data.nodes.find((node) => node.id === nodeId)?.name || 'Неизвестный кабинет';
  const reset = () => { form.reset(); id.value = ''; cancel.hidden = true; };
  const updateSelects = () => [cabinet, ...nodeSelects].forEach((select) => { clear(select); data.nodes.filter((node) => node.type === 'cabinet').forEach((node) => { const option = element('option'); option.value = node.id; option.textContent = `${node.name} · ${node.floorId} этаж`; select.append(option); }); });
  const refresh = () => {
    clear(list);
    data.specialists.forEach((specialist) => {
      const item = element('li', 'entity-item'); const details = element('button', 'entity-main'); details.type = 'button'; details.textContent = `${cabinetName(specialist.nodeId)} — ${specialist.lastName} ${specialist.firstName} ${specialist.middleName} · ${specialist.specialty}`;
      details.addEventListener('click', () => { id.value = specialist.id; cabinet.value = specialist.nodeId; last.value = specialist.lastName; first.value = specialist.firstName; middle.value = specialist.middleName; specialty.value = specialist.specialty; cancel.hidden = false; last.focus(); });
      const remove = element('button', 'icon-button danger'); remove.type = 'button'; remove.setAttribute('aria-label', `Удалить специалиста ${cabinetName(specialist.nodeId)}`); const cross = element('span', 'icon-close'); cross.setAttribute('aria-hidden', 'true'); remove.append(cross);
      remove.addEventListener('click', async () => {
        if (!window.confirm(`Удалить специалиста из кабинета ${cabinetName(specialist.nodeId)}?`)) return;
        await runPending(remove, async () => {
          try { await api.deleteSpecialist(specialist.id); data.specialists = data.specialists.filter((entry) => entry.id !== specialist.id); refresh(); onChanged?.(); showToast('Специалист удалён', 'success'); }
          catch (error) { showToast(getErrorMessage(error)); }
        });
      });
      item.append(details, remove); list.append(item);
    });
  };
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    await runPending(form, async () => {
      const payload = { nodeId: cabinet.value, lastName: last.value.trim(), firstName: first.value.trim(), middleName: middle.value.trim(), specialty: specialty.value.trim() };
      try { const result = id.value ? await api.updateSpecialist(id.value, payload) : await api.createSpecialist(payload); if (id.value) data.specialists = data.specialists.map((item) => item.id === result.id ? result : item); else data.specialists.push(result); refresh(); reset(); onChanged?.(); showToast('Данные специалиста сохранены', 'success'); }
      catch (error) { showToast(getErrorMessage(error)); }
    }, 'Сохраняем…');
  });
  cancel.addEventListener('click', reset); updateSelects(); refresh(); return { refresh, updateSelects, reset };
}
