import { useState } from 'react';
import { Outlet, useParams } from 'react-router-dom';
import ShipmentList from '../components/shipments/ShipmentList';
import ErrorMessage from '../components/common/ErrorMessage';
import useApi from '../hooks/useApi';
import { getShipments } from '../services/api';

export default function Shipments() {
  const { id } = useParams();
  const [filter, setFilter] = useState('TODOS');
  const [panelOpen, setPanelOpen] = useState(false);
  const { data, loading, error, refresh } = useApi(getShipments, [], 60000);

  return (
    <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
      <aside className="card h-fit">
        <button className="flex w-full items-center justify-between font-semibold text-slate-800 lg:pointer-events-none" onClick={() => setPanelOpen(!panelOpen)}>
          Envíos <span className="lg:hidden">{panelOpen ? '▲' : '▼'}</span>
        </button>
        <div className={`${panelOpen ? 'block' : 'hidden'} mt-3 lg:block`} onClick={(e) => e.target.closest('a') && setPanelOpen(false)}>
          <ErrorMessage error={error} onRetry={refresh} />
          <ShipmentList shipments={data} loading={loading && !data} filter={filter} onFilter={setFilter} />
        </div>
      </aside>
      <section>
        {id ? <Outlet context={{ refreshList: refresh }} /> : (
          <div className="card flex h-64 items-center justify-center text-center text-slate-500">Selecciona un envío de la lista para ver su ubicación y métricas.</div>
        )}
      </section>
    </div>
  );
}
