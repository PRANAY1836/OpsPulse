import axios from 'axios';

export const TOKEN_KEY = 'opspulse_token';

/**
 * One configured axios instance for the whole app.
 * In development "/api" is proxied to the Express server by Vite (see vite.config.js).
 */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 15000,
});

// Attach the JWT to every request.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// If the server says our token is no longer valid, log out everywhere.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const isAuthCall = error.config?.url?.startsWith('/auth/login') || error.config?.url?.startsWith('/auth/register');
    if (error.response?.status === 401 && !isAuthCall) {
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new Event('auth:logout'));
    }
    return Promise.reject(error);
  },
);

/** Human-readable message from any API/network error. */
export function getErrorMessage(error) {
  if (error.response?.data?.error?.message) return error.response.data.error.message;
  if (error.code === 'ECONNABORTED') return 'The server took too long to respond. Please try again.';
  if (!error.response) return 'Cannot reach the server. Is the API running?';
  // A 5xx without our JSON error body means a proxy/gateway answered, not the API itself.
  if (error.response.status >= 500) return 'The server is unavailable right now. Please try again shortly.';
  return 'Something went wrong. Please try again.';
}

/** { fieldName: message } from a 400 validation response, for showing errors under inputs. */
export function getFieldErrors(error) {
  const details = error.response?.data?.error?.details || [];
  return Object.fromEntries(details.map((d) => [d.field, d.message]));
}
