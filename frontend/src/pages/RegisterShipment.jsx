import { useState } from 'react';
import toast from 'react-hot-toast';
import ShipmentForm from '../components/shipments/ShipmentForm';
import ShipmentConfirmation from '../components/shipments/ShipmentConfirmation';
import ErrorMessage from '../components/common/ErrorMessage';
import { Spinner } from '../components/common/Skeleton';
import useApi from '../hooks/useApi';
import { createShipment, getDevices } from '../services/api';

export default function RegisterShipment() {
  const devices = useApi(getDevices);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState(null);

  const handleSubmit = async (payload) => {
    setSubmitting(true);
    try {
      const created = await createShipment(payload);
      toast.success(`Envío ${created.shipment_id} registrado correctamente`);
      setCreated(created);
      return true;
    } catch (err) {
      toast.error(err.message);
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Registro de envío</h1>
        <p className="text-sm text-slate-500">Da de alta un nuevo transporte de productos agrícolas.</p>
      </div>
      {created ? <ShipmentConfirmation created={created} onNew={() => setCreated(null)} /> : (
      <div className="card">
        <ErrorMessage error={devices.error} onRetry={devices.refresh} />
        {devices.loading ? <Spinner text="Cargando dispositivos..." /> : <ShipmentForm devices={devices.data || []} onSubmit={handleSubmit} submitting={submitting} />}
      </div>
      )}
    </div>
  );
}
