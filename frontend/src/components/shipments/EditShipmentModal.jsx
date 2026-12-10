import { useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../common/Modal';
import { updateShipmentStatus } from '../../services/api';
import { STATUS } from '../../utils';

export default function EditShipmentModal({ shipment, onClose, onSaved }) {
  const [values, setValues] = useState({
    status: shipment.status,
    temp_min: shipment.temp_min, temp_max: shipment.temp_max,
    hum_min: shipment.hum_min, hum_max: shipment.hum_max,
    observations: shipment.observations || '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (f) => (e) => setValues({ ...values, [f]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    const n = (f) => Number(values[f]);
    if (['temp_min', 'temp_max', 'hum_min', 'hum_max'].some((f) => values[f] === '' || Number.isNaN(n(f)))) return setError('Los límites deben ser numéricos.');
    if (n('temp_min') >= n('temp_max')) return setError('La temperatura mínima debe ser menor que la máxima.');
    if (n('hum_min') < 0 || n('hum_max') > 100 || n('hum_min') >= n('hum_max')) return setError('La humedad debe estar entre 0 y 100 % y la mínima ser menor que la máxima.');
    setError('');
    setSaving(true);
    try {
      const updated = await updateShipmentStatus(shipment.shipment_id, {
        status: values.status, observations: values.observations,
        temp_min: n('temp_min'), temp_max: n('temp_max'), hum_min: n('hum_min'), hum_max: n('hum_max'),
      });
      toast.success(`Envío ${updated.shipment_id} actualizado: ${STATUS[updated.status].label}`);
      onSaved(updated);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={`Actualizar estado del envío ${shipment.shipment_id}`} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div>
          <label className="label" htmlFor="status">Estado del envío</label>
          <select id="status" className="input" value={values.status} onChange={set('status')}>
            {Object.keys(STATUS).map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {[['temp_min', 'Temp. mín. (°C)'], ['temp_max', 'Temp. máx. (°C)'], ['hum_min', 'Humedad mín. (%)'], ['hum_max', 'Humedad máx. (%)']].map(([f, l]) => (
            <div key={f}>
              <label className="label" htmlFor={f}>{l}</label>
              <input id={f} type="number" step="0.1" className="input" value={values[f]} onChange={set(f)} />
            </div>
          ))}
        </div>
        <div>
          <label className="label" htmlFor="observations">Observaciones del viaje</label>
          <textarea id="observations" rows="3" maxLength="500" className="input" value={values.observations} onChange={set('observations')} />
        </div>
        {error && <p className="field-error">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Guardando...' : 'Guardar cambios'}</button>
        </div>
      </form>
    </Modal>
  );
}
