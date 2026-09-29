import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFrameScheduler } from '../utils/frame.js';

describe('frame scheduler', () => {
  let callback;

  beforeEach(() => {
    callback = null;
    vi.stubGlobal('requestAnimationFrame', vi.fn((next) => { callback = next; return 7; }));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });

  it('coalesces repeated redraw requests into one frame', () => {
    const draw = vi.fn();
    const scheduler = createFrameScheduler(draw);
    scheduler.schedule();
    scheduler.schedule();
    expect(requestAnimationFrame).toHaveBeenCalledTimes(1);
    callback();
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it('can cancel a scheduled frame', () => {
    const scheduler = createFrameScheduler(vi.fn());
    scheduler.schedule();
    scheduler.cancel();
    expect(cancelAnimationFrame).toHaveBeenCalledWith(7);
  });
});
