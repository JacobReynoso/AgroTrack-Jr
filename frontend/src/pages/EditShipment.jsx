import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import ShipmentForm from '../components/shipments/ShipmentForm';
import ErrorMessage from '../components/common/ErrorMessage';
import { Spinner } from '../components/common/Skeleton';
import useApi from '../hooks/useApi';
import { getDevices, getShipment, updateShipment } from '../services/api';

const loadData = async (id) => {
  const [shipment, devices] = await Promise.all([getShipment(id), getDevices()]);
  return { shipment, devices };
};

/** Edición completa de un envío (ruta protegida para el rol ADMIN). */
export default function EditShipment() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data, loading, error, refresh } = useApi(() => loadData(id), [id]);
  const [saving, setSaving] = useState(false);
  const finished = ['ENTREGADO', 'CANCELADO'].includes(data?.shipment.status);

  const save = async (payload) => {
    setSaving(true);
    try {
      const { shipment_id: _, ...fields } = payload;
      const updated = await updateShipment(id, fields);
      toast.success(`Envío ${updated.shipment_id} actualizado`);
      navigate(`/envios/${updated.shipment_id}`);
      return true;
    } catch (err) {
      toast.error(err.message);
      return false;
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Editar envío {id}</h1>
          <p className="text-sm text-slate-500">Modifica los datos generales y los rangos de tolerancia.</p>
        </div>
        <Link to={`/envios/${id}`} className="btn-secondary">Volver al detalle</Link>
      </div>
      <div className="card">
        <ErrorMessage error={error} onRetry={refresh} />
        {loading && <Spinner text="Cargando envío..." />}
        {data && finished && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Los envíos entregados o cancelados no se pueden editar.</p>}
        {data && !finished && (
          <ShipmentForm devices={data.devices} initial={data.shipment} onSubmit={save} submitting={saving} submitLabel="Guardar cambios" />
        )}
      </div>
    </div>
  );
}
