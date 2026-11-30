import Skeleton from '../common/Skeleton';

export default function KpiCard({ title, value, hint, loading, accent = 'text-agro-700' }) {
  return (
    <div className="card">
      <p className="text-sm text-slate-500">{title}</p>
      {loading ? <Skeleton className="mt-2 h-8 w-20" /> : <p className={`mt-1 text-3xl font-bold ${accent}`}>{value}</p>}
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}
