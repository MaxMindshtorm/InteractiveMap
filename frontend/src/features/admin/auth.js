import { api } from '../../core/api.js';
import { clearToken, getToken, setToken } from '../../core/auth-session.js';
import { ApiError, getErrorMessage, showToast } from '../../core/errors.js';

export function setupAdminAuth({ onAuthenticated }) {
  const overlay = document.getElementById('auth-overlay');
  const form = document.getElementById('login-form');
  const name = document.getElementById('login-name');
  const password = document.getElementById('login-password');
  const message = document.getElementById('auth-message');
  const logout = document.getElementById('logout-button');
  const logoutAll = document.getElementById('logout-all-button');
  const submit = form.querySelector('button[type="submit"]');

  function setLocked(locked) {
    overlay.hidden = !locked;
    for (const selector of ['.admin-sidebar', '.admin-shell .map-area', '#sidebar-toggle']) {
      document.querySelector(selector)?.toggleAttribute('inert', locked);
    }
    password.value = '';
    if (locked) name.focus();
    else onAuthenticated();
  }

  function showLogin(text) {
    message.textContent = text;
    setLocked(true);
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    if (!name.value.trim()) {
      message.textContent = 'Введите имя пользователя.';
      name.focus();
      return;
    }
    submit.disabled = true;
    try {
      const result = await api.login(name.value.trim(), password.value);
      setToken(result.token);
      setLocked(false);
    } catch (error) {
      message.textContent = error instanceof ApiError && error.status === 401
        ? 'Неверное имя или пароль.' : getErrorMessage(error, 'Ошибка авторизации.');
      password.value = '';
      password.focus();
    } finally {
      submit.disabled = false;
    }
  });

  logout.addEventListener('click', () => {
    clearToken();
    form.reset();
    showLogin('Вы вышли из админ-панели.');
  });

  logoutAll.addEventListener('click', async () => {
    const current = getToken();
    logout.disabled = logoutAll.disabled = true;
    try {
      await api.logoutAll();
      if (current !== getToken()) return;
      clearToken();
      form.reset();
      showLogin('Вы вышли на всех устройствах.');
    } catch (error) {
      if (current === getToken()) showToast(getErrorMessage(error, 'Не удалось завершить сеансы.'));
    } finally {
      logout.disabled = logoutAll.disabled = false;
    }
  });

  window.addEventListener('auth:expired', () => showLogin('Сессия истекла. Войдите снова.'));
  setLocked(true);
  const saved = getToken();
  if (!saved) return;
  submit.disabled = true;
  message.textContent = 'Проверяем сессию…';
  api.checkSession().then(() => {
    if (saved === getToken()) setLocked(false);
  }).catch((error) => {
    if (saved === getToken()) showLogin(getErrorMessage(error, 'Не удалось проверить сессию.'));
  }).finally(() => { submit.disabled = false; });
}
