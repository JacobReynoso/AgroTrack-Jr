import { useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../common/Modal';
import { deleteShipment } from '../../services/api';

export default function DeleteShipmentModal({ shipment, onClose, onDeleted }) {
  const [deleting, setDeleting] = useState(false);
  const inTransit = shipment.status === 'EN_TRANSITO';

  const remove = async () => {
    setDeleting(true);
    try {
      await deleteShipment(shipment.shipment_id);
      toast.success(`Envío ${shipment.shipment_id} eliminado`);
      onDeleted();
    } catch (err) {
      toast.error(err.message);
      setDeleting(false);
    }
  };

  return (
    <Modal title={`Eliminar envío ${shipment.shipment_id}`} onClose={onClose}>
      <p className="text-sm text-slate-600">
        Se eliminará el registro del envío y su comprobante. Esta acción no se puede deshacer.
      </p>
      {inTransit && (
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          El envío está en tránsito. Cámbialo a Cancelado o Entregado antes de eliminarlo.
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn-secondary" onClick={onClose}>Cancelar</button>
        <button className="btn-danger" onClick={remove} disabled={deleting || inTransit}>{deleting ? 'Eliminando...' : 'Eliminar'}</button>
      </div>
    </Modal>
  );
}
