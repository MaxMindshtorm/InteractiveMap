import { api } from '../../core/api.js';
import { clearToken, getToken, setToken } from '../../core/auth-session.js';
import { ApiError, getErrorMessage, showToast } from '../../core/errors.js';
import { hide, show } from '../../utils/dom.js';

export function setupAdminAuth({ onAuthenticated }) {
  let verified = false;
  const overlay = document.getElementById('auth-overlay'); const form = document.getElementById('login-form'); const password = document.getElementById('login-password'); const message = document.getElementById('auth-message'); const logout = document.getElementById('logout-button');
  const setLocked = (locked) => { verified = !locked; overlay.hidden = !locked; document.querySelector('.admin-sidebar')?.toggleAttribute('inert', locked); document.querySelector('.admin-shell .map-area')?.toggleAttribute('inert', locked); document.getElementById('sidebar-toggle')?.toggleAttribute('inert', locked); if (locked) { password.value = ''; password.focus(); } };
  const showLogin = (text = 'Введите пароль администратора.') => { message.textContent = text; setLocked(true); };
  const login = async (event) => {
    event.preventDefault(); const button = form.querySelector('button[type="submit"]'); button.disabled = true;
    try { const result = await api.login(password.value); setToken(result.token); setLocked(false); logout?.focus(); onAuthenticated?.(); }
    catch (error) { message.textContent = error instanceof ApiError && error.status === 401 ? 'Неверный пароль.' : getErrorMessage(error, 'Ошибка авторизации.'); }
    finally { button.disabled = false; }
  };
  form.addEventListener('submit', login);
  logout?.addEventListener('click', () => { clearToken(); showLogin('Вы вышли из админ-панели.'); });
  window.addEventListener('auth:expired', () => { clearToken(); showLogin('Сессия истекла. Войдите снова.'); showToast('Сессия администратора истекла.'); });
  setLocked(true);
  if (getToken()) api.checkSession().then(() => { setLocked(false); onAuthenticated?.(); }).catch(() => { clearToken(); showLogin(); });
  else showLogin();
  return { showLogin, isAuthenticated: () => verified, setLocked, hide: () => hide(overlay), show: () => show(overlay) };
}
