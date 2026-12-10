import { useState } from 'react';

const EMPTY = { shipment_id: '', product: '', origin: '', destination: '', device_id: '', temp_min: '', temp_max: '', hum_min: '', hum_max: '', observations: '' };
const PRODUCTS = ['Aguacate Hass', 'Jitomate', 'Mango Ataúlfo', 'Fresa', 'Limón persa', 'Berries'];

export function validateShipment(v) {
  const e = {};
  if (!/^[A-Z0-9][A-Z0-9-]{2,29}$/.test(v.shipment_id.trim().toUpperCase())) e.shipment_id = 'Usa de 3 a 30 caracteres: letras, números y guiones (ej. ENV-2026-001).';
  ['product', 'origin', 'destination', 'device_id'].forEach((f) => { if (!String(v[f]).trim()) e[f] = 'Campo obligatorio.'; });
  ['temp_min', 'temp_max', 'hum_min', 'hum_max'].forEach((f) => {
    if (v[f] === '' || Number.isNaN(Number(v[f]))) e[f] = 'Ingresa un número.';
  });
  const n = (f) => Number(v[f]);
  if (!e.temp_min && !e.temp_max) {
    if (n('temp_min') >= n('temp_max')) e.temp_max = 'Debe ser mayor que la mínima.';
    if (n('temp_min') < -40 || n('temp_max') > 85) e.temp_min = 'Rango permitido: -40 a 85 °C.';
  }
  if (!e.hum_min && !e.hum_max) {
    if (n('hum_min') < 0 || n('hum_max') > 100) e.hum_min = 'Rango permitido: 0 a 100 %.';
    if (n('hum_min') >= n('hum_max')) e.hum_max = 'Debe ser mayor que la mínima.';
  }
  return e;
}

const toForm = (s) => Object.fromEntries(Object.keys(EMPTY).map((k) => [k, s[k] ?? '']));

/** Formulario de alta y de edición (en edición el identificador no se modifica). */
export default function ShipmentForm({ devices, onSubmit, submitting, initial = null, submitLabel = 'Registrar envío' }) {
  const editing = Boolean(initial);
  const [values, setValues] = useState(() => (initial ? toForm(initial) : EMPTY));
  const [errors, setErrors] = useState({});
  const set = (f) => (ev) => setValues({ ...values, [f]: ev.target.value });

  const handleSubmit = async (ev) => {
    ev.preventDefault();
    const e = validateShipment(values);
    setErrors(e);
    if (Object.keys(e).length) return;
    const payload = { ...values, shipment_id: values.shipment_id.trim().toUpperCase() };
    ['temp_min', 'temp_max', 'hum_min', 'hum_max'].forEach((f) => { payload[f] = Number(values[f]); });
    const ok = await onSubmit(payload);
    if (ok && !editing) setValues(EMPTY);
  };

  const Field = ({ name, label, children }) => (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      {children}
      {errors[name] && <p className="field-error">{errors[name]}</p>}
    </div>
  );

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        {Field({ name: 'shipment_id', label: 'Identificador de envío *', children: <input id="shipment_id" className="input uppercase disabled:bg-slate-100" placeholder="ENV-2026-003" value={values.shipment_id} onChange={set('shipment_id')} disabled={editing} /> })}
        {Field({ name: 'product', label: 'Producto agrícola *', children: (
          <>
            <input id="product" className="input" list="products" placeholder="Selecciona o escribe" value={values.product} onChange={set('product')} />
            <datalist id="products">{PRODUCTS.map((p) => <option key={p} value={p} />)}</datalist>
          </>
        ) })}
        {Field({ name: 'origin', label: 'Origen *', children: <input id="origin" className="input" placeholder="Ciudad o almacén de partida" value={values.origin} onChange={set('origin')} /> })}
        {Field({ name: 'destination', label: 'Destino *', children: <input id="destination" className="input" placeholder="Ciudad o almacén de llegada" value={values.destination} onChange={set('destination')} /> })}
        {Field({ name: 'device_id', label: 'Dispositivo IoT asignado *', children: (
          <select id="device_id" className="input" value={values.device_id} onChange={set('device_id')}>
            <option value="">Selecciona un dispositivo</option>
            {devices.map((d) => <option key={d.device_id} value={d.device_id}>{d.device_id}</option>)}
          </select>
        ) })}
      </div>
      <fieldset className="grid gap-4 rounded-lg border border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <legend className="px-1 text-sm font-semibold text-slate-700">Rangos de tolerancia</legend>
        {Field({ name: 'temp_min', label: 'Temp. mínima (°C) *', children: <input id="temp_min" type="number" step="0.1" className="input" value={values.temp_min} onChange={set('temp_min')} /> })}
        {Field({ name: 'temp_max', label: 'Temp. máxima (°C) *', children: <input id="temp_max" type="number" step="0.1" className="input" value={values.temp_max} onChange={set('temp_max')} /> })}
        {Field({ name: 'hum_min', label: 'Humedad mínima (%) *', children: <input id="hum_min" type="number" step="0.1" className="input" value={values.hum_min} onChange={set('hum_min')} /> })}
        {Field({ name: 'hum_max', label: 'Humedad máxima (%) *', children: <input id="hum_max" type="number" step="0.1" className="input" value={values.hum_max} onChange={set('hum_max')} /> })}
      </fieldset>
      {Field({ name: 'observations', label: 'Observaciones', children: <textarea id="observations" rows="2" maxLength="500" className="input" value={values.observations} onChange={set('observations')} /> })}
      <div className="flex justify-end gap-2">
        {!editing && <button type="button" className="btn-secondary" onClick={() => { setValues(EMPTY); setErrors({}); }}>Limpiar</button>}
        <button type="submit" className="btn-primary" disabled={submitting}>{submitting ? 'Guardando...' : submitLabel}</button>
      </div>
    </form>
  );
}
