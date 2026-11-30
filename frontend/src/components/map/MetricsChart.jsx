import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatDate, formatTime } from '../../utils';

export default function MetricsChart({ data, dataKey, name, unit, color, min, max }) {
  return (
    <div className="card">
      <h3 className="mb-2 text-sm font-semibold text-slate-700">{name} vs tiempo</h3>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={data} margin={{ top: 5, right: 10, left: -15, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="timestamp" tickFormatter={formatTime} minTickGap={30} fontSize={11} />
          <YAxis fontSize={11} domain={['auto', 'auto']} unit={unit} />
          <Tooltip labelFormatter={formatDate} formatter={(v) => [`${v} ${unit}`, name]} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {min != null && <ReferenceLine y={min} stroke="#dc2626" strokeDasharray="4 4" label={{ value: 'mín', fontSize: 10, fill: '#dc2626' }} />}
          {max != null && <ReferenceLine y={max} stroke="#dc2626" strokeDasharray="4 4" label={{ value: 'máx', fontSize: 10, fill: '#dc2626' }} />}
          <Line type="monotone" dataKey={dataKey} name={`${name} (${unit})`} stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
