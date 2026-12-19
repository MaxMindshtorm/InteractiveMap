import { hide, show } from '../utils/dom.js';

export class ApiError extends Error {
  /** @param {string} message @param {number} status @param {string} [url] */
  constructor(message, status, url = '') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.url = url;
  }
}

export function getErrorMessage(error, fallback = 'Произошла ошибка. Попробуйте ещё раз.') {
  if (error instanceof ApiError && error.status === 404 && error.url.startsWith('/api/route?')) {
    return error.message.startsWith('Маршрут не найден') ? error.message : 'Точка маршрута не найдена. Обновите карту.';
  }
  if (error instanceof ApiError && error.status === 401) return 'Сессия администратора истекла.';
  if (error instanceof ApiError && error.status >= 500) return 'Сервер временно недоступен. Попробуйте ещё раз.';
  if (error instanceof TypeError) return 'Не удалось связаться с сервером.';
  return error instanceof Error && error.message ? error.message : fallback;
}

/** @param {string} message @param {string} [detail] */
export function showError(message, detail = '') {
  const screen = document.getElementById('error-screen');
  if (!screen) return;
  screen.replaceChildren();
  const title = document.createElement('h1');
  title.textContent = message;
  screen.append(title);
  if (detail) {
    const text = document.createElement('p');
    text.textContent = detail;
    screen.append(text);
  }
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'btn btn-primary';
  retry.textContent = 'Повторить';
  retry.addEventListener('click', () => window.location.reload());
  screen.append(retry);
  show(screen);
}

export function hideError() {
  hide(document.getElementById('error-screen'));
}

/** @param {string} message @param {'error'|'success'|'info'} [kind] */
export function showToast(message, kind = 'error') {
  const region = document.getElementById('toast-region');
  if (!region) return;
  const toast = document.createElement('div');
  toast.className = `toast toast-${kind}`;
  toast.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  toast.textContent = message;
  region.append(toast);
  window.setTimeout(() => toast.remove(), 4500);
}
