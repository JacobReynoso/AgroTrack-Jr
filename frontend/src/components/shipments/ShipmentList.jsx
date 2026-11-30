import { NavLink } from 'react-router-dom';
import StatusBadge from '../common/StatusBadge';
import Skeleton from '../common/Skeleton';

export default function ShipmentList({ shipments, loading, filter, onFilter }) {
  const visible = (shipments || []).filter((s) => filter === 'TODOS' || s.status === filter);
  return (
    <div>
      <select className="input mb-3" value={filter} onChange={(e) => onFilter(e.target.value)} aria-label="Filtrar por estado">
        <option value="TODOS">Todos los envíos</option>
        <option value="EN_TRANSITO">En tránsito</option>
        <option value="EN_REVISION">En revisión</option>
        <option value="ENTREGADO">Entregados</option>
        <option value="CANCELADO">Cancelados</option>
      </select>
      {loading && <div className="space-y-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full" />)}</div>}
      {!loading && !visible.length && <p className="py-4 text-center text-sm text-slate-500">Sin envíos para este filtro.</p>}
      <ul className="space-y-2">
        {visible.map((s) => (
          <li key={s.shipment_id}>
            <NavLink
              to={`/envios/${s.shipment_id}`}
              className={({ isActive }) => `block rounded-lg border p-3 transition ${isActive ? 'border-agro-600 bg-agro-50' : 'border-slate-200 bg-white hover:border-agro-500'}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-800">{s.shipment_id}</span>
                <StatusBadge status={s.status} />
              </div>
              <p className="mt-1 text-xs text-slate-500">{s.product} · {s.origin} → {s.destination}</p>
            </NavLink>
          </li>
        ))}
      </ul>
    </div>
  );
}
