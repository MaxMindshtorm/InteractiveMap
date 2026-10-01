import { describe, expect, it } from 'vitest';
import { findNodeAt, pointPercent } from '../map/geometry.js';

describe('map geometry', () => {
  it('converts client coordinates to map percentages', () => {
    const layer = { getBoundingClientRect: () => ({ left: 100, top: 50, width: 400, height: 200 }) };
    expect(pointPercent(layer, 300, 100)).toEqual({ x: 50, y: 25 });
  });

  it('finds only a nearby node on the active floor', () => {
    const nodes = [{ id: 'a', floorId: 1, x: 50, y: 50 }, { id: 'b', floorId: 2, x: 50, y: 50 }];
    expect(findNodeAt(nodes, 1, 51, 51)?.id).toBe('a');
    expect(findNodeAt(nodes, 1, 60, 60)).toBeNull();
  });
});
