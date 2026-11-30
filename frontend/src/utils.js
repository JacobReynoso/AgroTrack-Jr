export const STATUS = {
  EN_TRANSITO: { label: 'En tránsito', cls: 'bg-blue-100 text-blue-800' },
  ENTREGADO: { label: 'Entregado', cls: 'bg-agro-100 text-agro-800' },
  CANCELADO: { label: 'Cancelado', cls: 'bg-slate-200 text-slate-700' },
  EN_REVISION: { label: 'En revisión', cls: 'bg-amber-100 text-amber-800' },
};

export const ALERT_TYPES = {
  TEMP_ALTA: 'Temperatura alta',
  TEMP_BAJA: 'Temperatura baja',
  HUM_ALTA: 'Humedad alta',
  HUM_BAJA: 'Humedad baja',
};

export const formatDate = (iso) =>
  iso ? new Date(iso).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }) : '—';

export const formatTime = (iso) => new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

/** Un dispositivo se considera conectado si envió datos en los últimos 15 minutos. */
export const ONLINE_MINUTES = 15;
export const isOnline = (device) =>
  Boolean(device.last_seen) && Date.now() - new Date(device.last_seen).getTime() <= ONLINE_MINUTES * 60000;
