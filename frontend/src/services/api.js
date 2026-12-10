import axios from 'axios';
import { getValidIdToken, SESSION_EXPIRED } from './cognito';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_GATEWAY_URL,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

// Agrega el IdToken de Cognito; el autorizador JWT de API Gateway lo valida en cada solicitud.
api.interceptors.request.use(async (config) => {
  const token = await getValidIdToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Convierte cualquier fallo en un mensaje claro para la interfaz.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    let message;
    if (error.response) {
      const { status, data } = error.response;
      if (status === 401) window.dispatchEvent(new Event(SESSION_EXPIRED));
      const detail = data?.details?.length ? `: ${data.details.join('; ')}` : '';
      message = status === 401 ? 'Tu sesión expiró. Inicia sesión de nuevo.' : `Error ${status}${data?.error ? ` - ${data.error}` : ''}${detail}`;
    } else if (error.code === 'ECONNABORTED') {
      message = 'La API tardó demasiado en responder. Intenta de nuevo.';
    } else {
      message = 'No se pudo conectar con la API. Revisa tu conexión a internet.';
    }
    return Promise.reject({ status: error.response?.status ?? 0, message });
  }
);

export const getShipments = () => api.get('/shipments').then((r) => r.data);
export const createShipment = (data) => api.post('/shipments', data).then((r) => r.data);
export const getShipment = (id) => api.get(`/shipments/${id}`).then((r) => r.data);
export const getLatest = (id) => api.get(`/shipments/${id}/latest`).then((r) => r.data);
export const getTelemetry = (id) => api.get(`/shipments/${id}/telemetry`).then((r) => r.data);
export const updateShipment = (id, data) => api.put(`/shipments/${id}`, data).then((r) => r.data);
export const deleteShipment = (id) => api.delete(`/shipments/${id}`).then((r) => r.data);
export const getReceipt = (id) => api.get(`/shipments/${id}/receipt`).then((r) => r.data);
export const updateShipmentStatus = (id, data) => api.patch(`/shipments/${id}/status`, data).then((r) => r.data);
export const getDevices = () => api.get('/devices').then((r) => r.data);
export const getAlerts = (status) => api.get('/alerts', { params: status ? { status } : {} }).then((r) => r.data);

export default api;
