import { describe, expect, it } from 'vitest';
import { getDestinationPresentation, getEdgeColors, getNodeColor } from '../map/colors.js';

describe('map colors', () => {
  it('prioritizes care type over triage', () => {
    expect(getNodeColor({ careType: 'purple', triage: 'red', type: 'cabinet' })).toBe('#ee7e31');
  });

  it('uses two colors for a mixed patient category edge', () => {
    expect(getEdgeColors({ patientCategory: 'adult' }, { patientCategory: 'child' })).toEqual(['#008742', '#00aeef']);
  });

  it('provides a text label together with destination color', () => {
    expect(getDestinationPresentation({ careType: 'purple' })).toEqual({ label: 'Узкий специалист', color: '#ee7e31' });
    expect(getDestinationPresentation({ patientCategory: 'child' }).label).toBe('Для детей');
  });
});
