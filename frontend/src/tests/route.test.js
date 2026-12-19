import { describe, expect, it, vi } from 'vitest';
import { buildTimeline, createRouteController } from '../features/public/route.js';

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
    expect(steps[0].label).toContain('Вы уже здесь');
  });
});

it.each([
  [[1, 1, 2], ['start', 'waypoint', 'finish']],
  [[1, 2], ['start', 'finish']],
  [['2', 2, 10], ['start', 'waypoint', 'finish']],
])('emits one instruction per node for %j', (floors, expected) => {
  const steps = buildTimeline(floors.map((floor, i) => node(String(i), floor)));
  expect(steps.map((step) => step.kind)).toEqual(expected);
});

it.each([['2', '10', 'Поднимитесь'], ['10', '2', 'Спуститесь']])('compares %s and %s numerically', (a, b, label) => {
  const steps = buildTimeline([node('a', a), node('b', b), node('c', b)]);
  expect(steps[1].label).toContain(label);
});

it('cancels the pending route and completes locally for identical endpoints', async () => {
  const point = node('a', 1);
  let resolve;
  const getRoute = vi.fn(() => new Promise((done) => { resolve = done; }));
  const options = {
    startId: 'a', endId: 'b', nodes: new Map([['a', point]]),
    api: { getRoute }, accessible: () => false, onSuccess: vi.fn(), onError: vi.fn(),
  };
  const controller = createRouteController(options);
  const old = controller.calculate();
  options.endId = 'a';
  await controller.calculate();
  expect(getRoute).toHaveBeenCalledTimes(1);
  expect(getRoute.mock.calls[0][3].aborted).toBe(true);
  resolve({ ids: ['a', 'b'], totalWeight: 1 });
  await old;
  expect(options.onSuccess).toHaveBeenCalledExactlyOnceWith([point], 0);
  expect(options.onError).not.toHaveBeenCalled();
});
