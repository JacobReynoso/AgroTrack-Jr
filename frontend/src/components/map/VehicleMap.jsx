import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import { formatDate } from '../../utils';

// Vite no resuelve las imágenes por defecto de Leaflet, se asignan manualmente.
L.Icon.Default.mergeOptions({ iconUrl: markerIcon, iconRetinaUrl: markerIcon2x, shadowUrl: markerShadow });

function FollowVehicle({ position }) {
  const map = useMap();
  useEffect(() => { map.panTo(position); }, [map, position[0], position[1]]);
  return null;
}

export default function VehicleMap({ latestTelemetry, historicalCoordinates }) {
  if (!latestTelemetry || latestTelemetry.latitude == null || latestTelemetry.longitude == null) {
    return <div className="flex h-[300px] items-center justify-center rounded-lg bg-slate-50 p-4 text-center text-slate-500 md:h-[450px]">Esperando señal GPS del vehículo...</div>;
  }
  const currentPosition = [latestTelemetry.latitude, latestTelemetry.longitude];

  return (
    <MapContainer center={currentPosition} zoom={10} className="h-[300px] w-full rounded-lg md:h-[450px]">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FollowVehicle position={currentPosition} />
      <Marker position={currentPosition}>
        <Popup>
          <div className="font-sans">
            <h4 className="text-base font-bold">Envío: {latestTelemetry.shipment_id}</h4>
            <p><strong>Temp:</strong> {latestTelemetry.temperature_c} °C</p>
            <p><strong>Humedad:</strong> {latestTelemetry.humidity_pct} %</p>
            <p><strong>Velocidad:</strong> {latestTelemetry.speed_kmh} km/h</p>
            <p className="text-xs text-gray-500">Última lectura: {formatDate(latestTelemetry.timestamp)}</p>
          </div>
        </Popup>
      </Marker>
      {historicalCoordinates?.length > 1 && (
        <Polyline positions={historicalCoordinates} pathOptions={{ color: 'blue', weight: 4, opacity: 0.7 }} />
      )}
    </MapContainer>
  );
}
