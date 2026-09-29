import { describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { createSearchIndex, setupSearch } from '../features/public/search.js';

const nodes = [
  { id: 'cabinet', name: '101', type: 'cabinet', floorId: 1 },
  { id: 'reception', name: 'Регистратура', type: 'reception', floorId: 1 },
  { id: 'exit', name: 'Выход', type: 'exit', floorId: 1 },
  { id: 'turn', name: 'Поворот', type: 'turn', floorId: 1 },
];
const specialists = [
  { nodeId: 'cabinet', lastName: 'Иванов', firstName: 'Иван', specialty: 'Терапевт' },
  { nodeId: 'cabinet', lastName: 'Петров', firstName: 'Пётр', specialty: 'Хирург' },
];

describe('destination search', () => {
  it('indexes public destinations and all specialists by stable node ID', () => {
    const index = createSearchIndex(nodes, specialists);
    expect(index.items.map((item) => item.node.id)).toEqual(['cabinet', 'reception', 'exit']);
    expect(index.fuse.search('Петров')[0].item.node.id).toBe('cabinet');
  });
  it('supports arrow, Enter and Escape keys', () => {
    const dom = new JSDOM('<div class="search-box"><input id="input"><div id="list"></div></div>');
    vi.stubGlobal('document', dom.window.document);
    dom.window.HTMLElement.prototype.scrollIntoView = () => {};
    const input = dom.window.document.getElementById('input'); const list = dom.window.document.getElementById('list'); const onSelect = vi.fn();
    setupSearch({ input, list, index: createSearchIndex(nodes, specialists), onSelect });
    input.value = 'Регистратура'; input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    expect(input.getAttribute('aria-expanded')).toBe('true');
    input.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(input.getAttribute('aria-activedescendant')).toBe('search-option-0');
    input.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(onSelect).toHaveBeenCalledWith(nodes[1]);
    input.value = 'Выход'; input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    input.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(input.getAttribute('aria-expanded')).toBe('false');
    vi.unstubAllGlobals();
  });
});
