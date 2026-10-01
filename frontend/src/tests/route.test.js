import { describe, expect, it } from 'vitest';
import { buildTimeline } from '../features/public/route.js';

const node = (id, floorId, type = 'turn', name = id) => ({ id, floorId, type, name });

describe('route timeline', () => {
  it('contains start, landmarks, floor transitions and finish', () => {
    const steps = buildTimeline([node('start', 1, 'cabinet', '101'), node('turn', 1), node('lift', 2, 'elevator', 'Лифт'), node('finish', 2, 'cabinet', '202')]);
    expect(steps.map((step) => step.kind)).toEqual(['start', 'waypoint', 'transition', 'finish']);
    expect(steps[2].label).toContain('2 этаж');
  });

  it('returns an empty timeline for an empty path', () => {
    expect(buildTimeline([])).toEqual([]);
  });

  it('does not duplicate the point when start and finish are the same', () => {
    const steps = buildTimeline([node('start', 1, 'cabinet', '101')]);
    expect(steps).toHaveLength(1);
    expect(steps[0].label).toContain('Вы на месте');
  });
});
