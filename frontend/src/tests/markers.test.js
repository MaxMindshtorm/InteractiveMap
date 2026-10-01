import { describe, expect, it } from 'vitest';
import { getMarkerAriaLabel } from '../map/markers.js';

describe('marker accessible labels', () => {
  it('names public and portal marker types accurately', () => {
    for (const [type, name, expected] of [
      ['cabinet', '101', 'Кабинет 101'],
      ['reception', 'Старт', 'Регистратура Старт'],
      ['exit', 'Выход', 'Выход'],
      ['stairs', 'Лестница 1', 'Лестница 1'],
      ['elevator', 'Лифт 2', 'Лифт 2'],
    ]) {
      expect(getMarkerAriaLabel({ type, name })).toBe(expected);
    }
  });
});
