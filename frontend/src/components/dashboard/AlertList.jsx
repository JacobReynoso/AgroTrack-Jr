import { Link } from 'react-router-dom';
import { ALERT_TYPES, formatDate } from '../../utils';

export default function AlertList({ alerts }) {
  if (!alerts.length) return <p className="py-6 text-center text-sm text-slate-500">No hay incidencias abiertas.</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {alerts.map((a) => (
        <li key={`${a.shipment_id}-${a.alert_id}`} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <div>
            <p className="text-sm font-semibold text-red-700">
              {ALERT_TYPES[a.type] || a.type}: {a.value}{a.family === 'TEMP' ? ' °C' : ' %'}
            </p>
            <p className="text-xs text-slate-500">
              Rango permitido {a.limit_min} a {a.limit_max}{a.family === 'TEMP' ? ' °C' : ' %'} · {formatDate(a.created_at)}
            </p>
          </div>
          <Link to={`/envios/${a.shipment_id}`} className="text-sm font-medium text-agro-700 hover:underline">{a.shipment_id} →</Link>
        </li>
      ))}
    </ul>
  );
}
