import { getLatest, getShipment, getTelemetry } from '../services/api';
import useApi from './useApi';

export const POLLING_MS = 30000;

/** Detalle de un envío con su última lectura y su historial, actualizados cada 30 s. */
export default function useShipment(id) {
  const shipment = useApi(() => getShipment(id), [id]);
  const latest = useApi(
    () => getLatest(id).catch((err) => (err.status === 404 ? null : Promise.reject(err))),
    [id],
    POLLING_MS
  );
  const telemetry = useApi(() => getTelemetry(id), [id], POLLING_MS);
  return { shipment, latest, telemetry };
}
