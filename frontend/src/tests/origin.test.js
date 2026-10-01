import { describe, expect, it } from 'vitest';
import { resolveOrigin } from '../features/public/origin.js';

const nodes = [{ id: 'qr', name: 'Вход' }, { id: 'kiosk', name: 'Стойка' }];

describe('origin resolution', () => {
  it('uses a valid QR start', () => { expect(resolveOrigin(nodes, 'qr', 'kiosk').node?.id).toBe('qr'); });
  it('does not invent an origin for an invalid QR', () => { const result = resolveOrigin(nodes, 'unknown', 'kiosk'); expect(result.node).toBeNull(); expect(result.message).toContain('QR-код'); });
  it('requires manual selection when no start is configured', () => { expect(resolveOrigin(nodes, null, null).node).toBeNull(); });
  it('uses only an explicitly configured kiosk', () => { expect(resolveOrigin(nodes, null, 'kiosk').node?.id).toBe('kiosk'); });
});
