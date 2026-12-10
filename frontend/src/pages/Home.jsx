import { Link } from 'react-router-dom';
import KpiCard from '../components/dashboard/KpiCard';
import AlertList from '../components/dashboard/AlertList';
import ErrorMessage from '../components/common/ErrorMessage';
import { Spinner } from '../components/common/Skeleton';
import useApi from '../hooks/useApi';
import { getAlerts, getDevices, getShipments } from '../services/api';
import { isOnline, ONLINE_MINUTES } from '../utils';

const loadDashboard = async () => {
  const [shipments, devices, alerts] = await Promise.all([getShipments(), getDevices(), getAlerts()]);
  return { shipments, devices, alerts };
};

export default function Home() {
  const { data, loading, error, refresh, lastUpdate } = useApi(loadDashboard, [], 60000);
  const shipments = data?.shipments || [];
  const devices = data?.devices || [];
  const alerts = data?.alerts || [];
  const active = shipments.filter((s) => s.status === 'EN_TRANSITO').length;
  const online = devices.filter(isOnline).length;
  const last24 = alerts.filter((a) => Date.now() - new Date(a.created_at).getTime() <= 86400000).length;
  const connectivity = devices.length ? Math.round((online / devices.length) * 100) : 0;
  const openAlerts = alerts.filter((a) => a.status === 'ABIERTA');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Panel general</h1>
          <p className="text-sm text-slate-500">Resumen del monitoreo de envíos agrícolas</p>
        </div>
        {lastUpdate && <p className="text-xs text-slate-400">Actualizado: {lastUpdate.toLocaleTimeString('es-MX')}</p>}
      </div>
      <ErrorMessage error={error} onRetry={refresh} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard title="Envíos activos" value={active} hint="Envíos en tránsito" loading={loading && !data} />
        <KpiCard title="Dispositivos IoT conectados" value={`${online} / ${devices.length}`} hint={`Con datos en los últimos ${ONLINE_MINUTES} min`} loading={loading && !data} />
        <KpiCard title="Alertas (últimas 24 h)" value={last24} hint="Temperatura y humedad" accent="text-red-600" loading={loading && !data} />
        <KpiCard title="Conectividad" value={`${connectivity} %`} hint="Dispositivos en línea" loading={loading && !data} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <h2 className="mb-2 font-semibold text-slate-800">Alertas recientes (abiertas)</h2>
          {loading && !data ? <Spinner /> : <AlertList alerts={openAlerts} />}
        </section>
        <section className="card space-y-3">
          <h2 className="font-semibold text-slate-800">Accesos rápidos</h2>
          <Link to="/envios" className="btn-primary w-full">Gestionar envíos y rastreo</Link>
          <Link to="/envios/nuevo" className="btn-secondary w-full">Registrar nuevo envío</Link>
        </section>
      </div>
    </div>
  );
}
