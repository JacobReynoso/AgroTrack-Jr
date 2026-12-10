import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ReceiptButton from './ReceiptButton';
import { getShipment } from '../../services/api';
import { formatDate } from '../../utils';

/** Confirmación del registro: consulta el envío cada 2 s (máx. 30 s) hasta que la tarea asíncrona genera el comprobante. */
export default function ShipmentConfirmation({ created, onNew }) {
  const [s, setShipment] = useState(created);
  const [timedOut, setTimedOut] = useState(false);
  const pending = s.receipt_status !== 'GENERADO';

  useEffect(() => {
    if (!pending) return undefined;
    let tries = 0;
    const timer = setInterval(async () => {
      tries += 1;
      try {
        const fresh = await getShipment(created.shipment_id);
        if (fresh.receipt_status === 'GENERADO') setShipment(fresh);
      } catch { /* se reintenta en el siguiente ciclo */ }
      if (tries >= 15) { clearInterval(timer); setTimedOut(true); }
    }, 2000);
    return () => clearInterval(timer);
  }, [pending, created.shipment_id]);

  return (
    <div className="card space-y-4 border-l-4 border-agro-600">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wide text-agro-700">Envío registrado</p>
        <h2 className="text-xl font-bold text-slate-800">{s.shipment_id}</h2>
        <p className="text-sm text-slate-600">{s.product} · {s.origin} → {s.destination}</p>
        <p className="text-xs text-slate-500">Registrado el {formatDate(s.created_at)} por {s.created_by}</p>
      </div>
      <div className="rounded-lg bg-slate-50 p-3 text-sm">
        {pending ? (
          <p className="flex items-center gap-2 text-slate-600">
            {timedOut ? 'El comprobante está tardando más de lo normal; podrás consultarlo en el detalle del envío.' : (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-agro-600 border-t-transparent" />
                Generando comprobante...
              </>
            )}
          </p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-slate-700">Comprobante <strong>{s.receipt_folio}</strong> generado el {formatDate(s.receipt_generated_at)}</p>
            <ReceiptButton shipment={s} className="btn-primary" />
          </div>
        )}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <button className="btn-secondary" onClick={onNew}>Registrar otro envío</button>
        <Link to={`/envios/${s.shipment_id}`} className="btn-primary">Ver detalle del envío</Link>
      </div>
    </div>
  );
}
