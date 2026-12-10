import { useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import VehicleMap from '../components/map/VehicleMap';
import MetricsChart from '../components/map/MetricsChart';
import EditShipmentModal from '../components/shipments/EditShipmentModal';
import DeleteShipmentModal from '../components/shipments/DeleteShipmentModal';
import ReceiptButton from '../components/shipments/ReceiptButton';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/common/StatusBadge';
import ErrorMessage from '../components/common/ErrorMessage';
import Skeleton, { Spinner } from '../components/common/Skeleton';
import useShipment, { POLLING_MS } from '../hooks/useShipment';
import useMap from '../hooks/useMap';
import { formatDate } from '../utils';

export default function ShipmentDetail() {
  const { id } = useParams();
  const { refreshList } = useOutletContext();
  const { shipment, latest, telemetry } = useShipment(id);
  const route = useMap(telemetry.data);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const s = shipment.data;

  if (shipment.error) return <ErrorMessage error={shipment.error} onRetry={shipment.refresh} />;

  return (
    <div className="space-y-4">
      <div className="card">
        {!s ? <div className="space-y-2"><Skeleton className="h-6 w-48" /><Skeleton className="h-4 w-72" /></div> : (
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-800">{s.shipment_id}</h1>
                <StatusBadge status={s.status} />
              </div>
              <p className="text-sm text-slate-600">{s.product} · {s.origin} → {s.destination}</p>
              <p className="mt-1 text-xs text-slate-500">
                Dispositivo {s.device_id} · Temp. {s.temp_min} a {s.temp_max} °C · Humedad {s.hum_min} a {s.hum_max} %
              </p>
              {s.observations && <p className="mt-1 text-xs text-slate-500">Observaciones: {s.observations}</p>}
              {s.created_by && <p className="mt-1 text-xs text-slate-400">Registrado por {s.created_by}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ReceiptButton shipment={s} />
              <button className="btn-primary" onClick={() => setEditing(true)}>Actualizar estado</button>
              {isAdmin && <Link to={`/envios/${s.shipment_id}/editar`} className="btn-secondary">Editar</Link>}
              {isAdmin && <button className="btn-danger" onClick={() => setDeleting(true)}>Eliminar</button>}
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>Última posición: {latest.data ? formatDate(latest.data.timestamp) : '—'}</span>
          <span>Actualización automática cada {POLLING_MS / 1000} s{latest.lastUpdate && ` · consultado ${latest.lastUpdate.toLocaleTimeString('es-MX')}`}</span>
        </div>
        <ErrorMessage error={latest.error || telemetry.error} onRetry={() => { latest.refresh(); telemetry.refresh(); }} />
        {latest.loading && !latest.data ? <Spinner text="Consultando posición del vehículo..." /> : <VehicleMap latestTelemetry={latest.data} historicalCoordinates={route} />}
      </div>

      {telemetry.loading && !telemetry.data ? <Spinner text="Cargando historial de mediciones..." /> : (
        telemetry.data?.length > 0 && (
          <div className="grid gap-4 xl:grid-cols-2">
            <MetricsChart data={telemetry.data} dataKey="temperature_c" name="Temperatura" unit="°C" color="#ea580c" min={s?.temp_min} max={s?.temp_max} />
            <MetricsChart data={telemetry.data} dataKey="humidity_pct" name="Humedad relativa" unit="%" color="#2563eb" min={s?.hum_min} max={s?.hum_max} />
          </div>
        )
      )}

      {editing && s && (
        <EditShipmentModal
          shipment={s}
          onClose={() => setEditing(false)}
          onSaved={(updated) => { shipment.setData(updated); setEditing(false); refreshList(); }}
        />
      )}
      {deleting && s && (
        <DeleteShipmentModal
          shipment={s}
          onClose={() => setDeleting(false)}
          onDeleted={() => { refreshList(); navigate('/envios'); }}
        />
      )}
    </div>
  );
}
