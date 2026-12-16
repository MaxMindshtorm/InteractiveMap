// @ts-check
import { clear, element } from '../../utils/dom.js';
import { setBusy } from '../../ui/loading.js';

/** @param {object[]} path */
export function buildTimeline(path) {
  if (!path.length) return [];
  if (path.length === 1) {
    return [{ kind: 'finish', node: path[0], label: `Вы на месте · ${path[0].name}`, detail: `${path[0].floorId} этаж` }];
  }
  const steps = [{ kind: 'start', node: path[0], label: `Начало · ${path[0].name}`, detail: `${path[0].floorId} этаж` }];
  for (let index = 1; index < path.length; index += 1) {
    const previous = path[index - 1]; const current = path[index];
    if (previous.floorId !== current.floorId) {
      const direction = current.floorId > previous.floorId ? 'Поднимитесь' : 'Спуститесь';
      const method = current.type === 'elevator' || previous.type === 'elevator' ? 'на лифте' : 'по лестнице';
      steps.push({ kind: 'transition', node: current, label: `${direction} на ${current.floorId} этаж`, detail: method });
    } else if (index < path.length - 1) {
      steps.push({ kind: 'waypoint', node: current, label: `Продолжайте к точке «${current.name}»`, detail: `${current.floorId} этаж` });
    }
  }
  const last = path.at(-1);
  steps.push({ kind: 'finish', node: last, label: `Финиш · ${last.name}`, detail: `${last.floorId} этаж` });
  return steps;
}

/** @param {HTMLElement} list @param {object[]} path @param {(step: object) => void} [onStep] */
export function renderTimeline(list, path, onStep) {
  clear(list);
  for (const step of buildTimeline(path)) {
    const item = element('li', `timeline-step timeline-${step.kind}`);
    const marker = element('span', 'timeline-marker'); marker.setAttribute('aria-hidden', 'true'); marker.textContent = String(list.childElementCount + 1);
    const content = element('div'); const title = element('button', 'timeline-action'); title.type = 'button'; title.textContent = step.kind === 'transition' ? `${step.label} · Показать этаж` : step.label; title.addEventListener('click', () => { list.querySelectorAll('.timeline-step').forEach((entry) => entry.classList.remove('active')); item.classList.add('active'); onStep?.(step); }); const detail = element('span', 'muted small'); detail.textContent = step.detail; content.append(title, detail); item.append(marker, content); list.append(item);
  }
}

/** @param {{api: object, nodes: Map<string, object>, startId: string|null, endId: string|null, accessible: () => boolean, region: HTMLElement, onSuccess: Function, onError: Function}} options */
export function createRouteController(options) {
  let controller = null; let requestId = 0;
  return {
    async calculate() {
      if (!options.startId || !options.endId) return;
      controller?.abort(); controller = new AbortController(); const currentRequest = ++requestId;
      setBusy(options.region, true);
      try {
        const ids = await options.api.getRouteIds(options.startId, options.endId, options.accessible(), controller.signal);
        if (currentRequest !== requestId) return;
        if (!Array.isArray(ids) || !ids.length) throw new Error('Маршрут не найден.');
        const path = ids.map((id) => options.nodes.get(id));
        if (path.some((node) => !node)) throw new Error('Карта изменилась. Обновите страницу, чтобы построить маршрут.');
        options.onSuccess(path);
      } catch (error) {
        if (error.name === 'AbortError' || currentRequest !== requestId) return;
        options.onError(error);
      } finally {
        if (currentRequest === requestId) setBusy(options.region, false);
      }
    },
    cancel() { controller?.abort(); requestId += 1; setBusy(options.region, false); },
  };
}
