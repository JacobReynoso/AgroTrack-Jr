import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_GATEWAY_URL,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

// Convierte cualquier fallo en un mensaje claro para la interfaz.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    let message;
    if (error.response) {
      const { status, data } = error.response;
      const detail = data?.details?.length ? `: ${data.details.join('; ')}` : '';
      message = `Error ${status}${data?.error ? ` - ${data.error}` : ''}${detail}`;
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
export const updateShipmentStatus = (id, data) => api.patch(`/shipments/${id}/status`, data).then((r) => r.data);
export const getDevices = () => api.get('/devices').then((r) => r.data);
export const getAlerts = (status) => api.get('/alerts', { params: status ? { status } : {} }).then((r) => r.data);

export default api;
