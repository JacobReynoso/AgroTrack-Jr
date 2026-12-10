import { useState } from 'react';
import toast from 'react-hot-toast';
import { getReceipt } from '../../services/api';

/** Abre el comprobante del envío mediante una URL prefirmada de S3 (vigencia de 5 minutos). */
export default function ReceiptButton({ shipment, className = 'btn-secondary' }) {
  const [loading, setLoading] = useState(false);
  if (shipment.receipt_status === 'PENDIENTE') {
    return <span className="text-xs text-slate-500">Comprobante en generación...</span>;
  }
  if (shipment.receipt_status !== 'GENERADO') return null; // envíos registrados antes del módulo de comprobantes
  const open = async () => {
    const win = window.open('', '_blank');
    setLoading(true);
    try {
      const { url } = await getReceipt(shipment.shipment_id);
      if (win) win.location.href = url;
      else window.location.href = url;
    } catch (err) {
      win?.close();
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };
  return (
    <button className={className} onClick={open} disabled={loading}>
      {loading ? 'Abriendo...' : 'Ver comprobante'}
    </button>
  );
}
