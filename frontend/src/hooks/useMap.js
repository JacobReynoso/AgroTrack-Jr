import { useMemo } from 'react';

/** Prepara las coordenadas válidas del historial para la polilínea del mapa. */
export default function useMap(telemetry) {
  return useMemo(
    () =>
      (telemetry || [])
        .filter((r) => r.gps_valid !== false && r.latitude != null && r.longitude != null)
        .map((r) => [r.latitude, r.longitude]),
    [telemetry]
  );
}
