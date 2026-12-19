import { api } from './client.js';

// Every function returns just the useful part of the response body.

export const authApi = {
  login: (credentials) => api.post('/auth/login', credentials).then((r) => r.data.data),
  register: (details) => api.post('/auth/register', details).then((r) => r.data.data),
  me: () => api.get('/auth/me').then((r) => r.data.data.user),
};

/** Drop empty filter values so the URL stays clean and the API validator is happy. */
function cleanParams(params) {
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null && v !== false));
}

export const incidentApi = {
  list: (params = {}) => api.get('/incidents', { params: cleanParams(params) }).then((r) => r.data),
  exportCsv: (params = {}) =>
    api.get('/incidents/export', { params: cleanParams(params), responseType: 'blob' }).then((r) => r.data),
  get: (id) => api.get(`/incidents/${id}`).then((r) => r.data.data),
  create: (incident) => api.post('/incidents', incident).then((r) => r.data.data),
  update: (id, changes) => api.patch(`/incidents/${id}`, changes).then((r) => r.data.data),
  // rootCause is only accepted by the API when status is "resolved".
  changeStatus: (id, status, note, rootCause) =>
    api
      .patch(`/incidents/${id}/status`, { status, note: note || undefined, rootCause: rootCause || undefined })
      .then((r) => r.data.data),
  addNote: (id, message) => api.post(`/incidents/${id}/notes`, { message }).then((r) => r.data.data),
  remove: (id) => api.delete(`/incidents/${id}`),
};

export const userApi = {
  list: () => api.get('/users').then((r) => r.data.data),
};

export const statsApi = {
  summary: () => api.get('/stats/summary').then((r) => r.data.data),
};
