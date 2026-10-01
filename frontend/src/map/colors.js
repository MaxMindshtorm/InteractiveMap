export const COLORS = {
  accent: '#008742',
  finish: '#ee7e31',
  adult: '#00aeef',
  child: '#008742',
  edge: '#bcbbbb',
  danger: '#f23830',
};

/** @param {object} node @param {boolean} [selected] */
export function getNodeColor(node, selected = false) {
  if (selected) return '#f7b70b';
  if (node.careType === 'red') return COLORS.danger;
  if (node.careType === 'green') return COLORS.accent;
  if (node.careType === 'blue') return COLORS.adult;
  if (node.careType === 'purple') return COLORS.finish;
  if (node.careType === 'pediatrics') return COLORS.child;
  if (node.careType === 'radiology') return COLORS.adult;
  if (node.careType === 'functional_diagnostics') return COLORS.finish;
  if (node.triage === 'red') return COLORS.danger;
  if (node.triage === 'green') return COLORS.accent;
  if (node.triage === 'yellow') return '#f7b70b';
  return node.type === 'cabinet' ? COLORS.finish : '#262626';
}

/** @param {object} node */
export function getDestinationPresentation(node) {
  const careTypes = {
    red: ['Неотложная помощь', COLORS.danger],
    green: ['Профилактика', COLORS.accent],
    blue: ['Терапия', COLORS.adult],
    purple: ['Узкий специалист', COLORS.finish],
    pediatrics: ['Педиатрия', COLORS.child],
    radiology: ['Лучевая диагностика', COLORS.adult],
    functional_diagnostics: ['Функциональная диагностика', COLORS.finish],
  };
  const triageTypes = {
    red: ['Красная зона', COLORS.danger],
    yellow: ['Жёлтая зона', '#f7b70b'],
    green: ['Зелёная зона', COLORS.accent],
  };
  if (node.careType && careTypes[node.careType]) {
    const [label, color] = careTypes[node.careType];
    return { label, color };
  }
  if (node.triage && triageTypes[node.triage]) {
    const [label, color] = triageTypes[node.triage];
    return { label, color };
  }
  if (node.patientCategory === 'adult') return { label: 'Для взрослых', color: COLORS.adult };
  if (node.patientCategory === 'child') return { label: 'Для детей', color: COLORS.child };
  return { label: 'Кабинет', color: COLORS.finish };
}

/** @param {object} a @param {object} b */
export function getEdgeColors(a, b) {
  if (a.patientCategory === 'adult' && b.patientCategory === 'adult') return [COLORS.adult];
  if (a.patientCategory === 'child' && b.patientCategory === 'child') return [COLORS.child];
  if (a.patientCategory && b.patientCategory && a.patientCategory !== b.patientCategory) return [COLORS.child, COLORS.adult];
  return [COLORS.edge];
}
