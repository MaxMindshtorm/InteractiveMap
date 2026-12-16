// @ts-check
import { getToken } from './auth-session.js';
import { ApiError } from './errors.js';

const API_BASE = '/api';

/** @param {RequestInit} [options] @returns {RequestInit} */
function withHeaders(options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const token = getToken();
  if (token && options.auth !== false) headers.set('Authorization', `Bearer ${token}`);
  const requestOptions = { ...options };
  delete requestOptions.auth;
  return { ...requestOptions, headers };
}

/** @param {string} path @param {RequestInit & {auth?: boolean}} [options] */
export async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const response = await fetch(url, withHeaders(options));
  let payload = null;
  const contentType = response.headers.get('content-type') || '';
  if (response.status !== 204) {
    payload = contentType.includes('application/json') ? await response.json().catch(() => null) : await response.text().catch(() => '');
  }
  if (!response.ok) {
    const message = typeof payload === 'object' && payload?.error ? payload.error : `HTTP ${response.status}`;
    if (response.status === 401 && options.auth !== false) window.dispatchEvent(new CustomEvent('auth:expired'));
    throw new ApiError(message, response.status, url);
  }
  return payload;
}

export const api = {
  getMap: () => request('/map', { auth: false }),
  getFloors: () => request('/floors', { auth: false }),
  getNodes: () => request('/nodes', { auth: false }),
  getEdges: () => request('/edges', { auth: false }),
  getSpecialists: () => request('/specialists', { auth: false }),
  getRouteIds: (start, end, accessible, signal) => request(`/route?${new URLSearchParams({ start, end, accessible: String(accessible), format: 'ids' })}`, { auth: false, signal }),
  login: (password) => request('/login', { method: 'POST', body: JSON.stringify({ password }), auth: false }),
  checkSession: () => request('/auth/session'),
  createNode: (data) => request('/nodes', { method: 'POST', body: JSON.stringify(data) }),
  updateNode: (id, data) => request(`/nodes/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteNode: (id) => request(`/nodes/${id}`, { method: 'DELETE' }),
  createEdge: (data) => request('/edges', { method: 'POST', body: JSON.stringify(data) }),
  updateEdge: (id, data) => request(`/edges/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteEdge: (id) => request(`/edges/${id}`, { method: 'DELETE' }),
  createSpecialist: (data) => request('/specialists', { method: 'POST', body: JSON.stringify(data) }),
  updateSpecialist: (id, data) => request(`/specialists/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteSpecialist: (id) => request(`/specialists/${id}`, { method: 'DELETE' }),
};
