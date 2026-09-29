import Fuse from 'fuse.js';
import { clear, element } from '../../utils/dom.js';

/** @param {object[]} nodes @param {object[]} specialists */
export function createSearchIndex(nodes, specialists) {
  const items = nodes.filter((node) => ['cabinet', 'reception', 'exit'].includes(node.type)).map((node) => {
    const matched = specialists.filter((item) => item.nodeId === node.id);
    return { node, specialists: matched, searchString: [node.name, ...matched.flatMap((item) => [item.lastName, item.firstName, item.middleName, item.specialty])].filter(Boolean).join(' ') };
  });
  return { items, fuse: new Fuse(items, { keys: ['searchString'], threshold: 0.4, ignoreLocation: true }) };
}

/** @param {{input: HTMLInputElement, list: HTMLElement, index: ReturnType<typeof createSearchIndex>, onSelect: Function}} options */
export function setupSearch(options) {
  const { input, list, index, onSelect } = options;
  let activeIndex = -1;
  const close = () => { clear(list); activeIndex = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const render = () => {
    clear(list);
    const query = input.value.trim();
    if (!query) { close(); return; }
    const results = index.fuse.search(query).slice(0, 10);
    results.forEach((result, resultIndex) => {
      const { node, specialists: matched } = result.item;
      const option = element('button', 'autocomplete-option'); option.type = 'button'; option.id = `search-option-${resultIndex}`; option.setAttribute('role', 'option'); option.dataset.index = String(resultIndex);
      const title = element('strong'); title.textContent = node.type === 'cabinet' ? `Кабинет ${node.name}` : node.name;
      const floor = element('span', 'option-floor'); floor.textContent = `${node.floorId} этаж`;
      const detail = element('small'); detail.textContent = matched.length ? matched.map((item) => `${item.specialty} · ${item.lastName}`).join(', ') : node.type === 'cabinet' ? 'Специалист не указан' : `${node.floorId} этаж`;
      option.append(title, floor, detail);
      option.addEventListener('click', () => { input.value = node.name; close(); onSelect(node); });
      list.append(option);
    });
    activeIndex = -1; input.setAttribute('aria-expanded', String(results.length > 0));
  };
  const moveActive = (delta) => {
    const optionsList = [...list.querySelectorAll('[role="option"]')]; if (!optionsList.length) return;
    activeIndex = (activeIndex + delta + optionsList.length) % optionsList.length;
    optionsList.forEach((option, i) => option.setAttribute('aria-selected', String(i === activeIndex)));
    input.setAttribute('aria-activedescendant', optionsList[activeIndex].id);
    optionsList[activeIndex].scrollIntoView({ block: 'nearest' });
  };
  input.addEventListener('input', render);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') { event.preventDefault(); moveActive(1); }
    if (event.key === 'ArrowUp') { event.preventDefault(); moveActive(-1); }
    if (event.key === 'Enter' && activeIndex >= 0) { event.preventDefault(); list.querySelectorAll('[role="option"]')[activeIndex]?.click(); }
    if (event.key === 'Escape') close();
  });
  document.addEventListener('click', (event) => { if (!input.closest('.search-box')?.contains(event.target)) close(); });
  return { close };
}
