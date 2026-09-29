/** @param {HTMLElement} scope @param {Function} task @param {string} [pendingLabel] */
export async function runPending(scope, task, pendingLabel = '') {
  if (scope.dataset.pending === 'true') return undefined;
  scope.dataset.pending = 'true';
  scope.setAttribute('aria-busy', 'true');
  const controls = scope.matches('button, input, select, textarea') ? [scope] : [...scope.querySelectorAll('button, input, select, textarea')];
  const states = controls.map((control) => ({ control, disabled: control.disabled }));
  const submit = scope.matches('button') ? scope : scope.querySelector('button[type="submit"]');
  const originalLabel = submit?.textContent;
  controls.forEach((control) => { control.disabled = true; });
  if (submit && pendingLabel) submit.textContent = pendingLabel;
  try {
    return await task();
  } finally {
    states.forEach(({ control, disabled }) => { control.disabled = disabled; });
    if (submit && pendingLabel) submit.textContent = originalLabel;
    scope.removeAttribute('aria-busy');
    delete scope.dataset.pending;
  }
}
