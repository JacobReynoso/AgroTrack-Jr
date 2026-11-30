export default function Skeleton({ className = 'h-4 w-full' }) {
  return <div className={`animate-pulse rounded bg-slate-200 ${className}`} />;
}

export function Spinner({ text = 'Cargando...' }) {
  return (
    <div className="flex items-center justify-center gap-2 p-6 text-sm text-slate-500">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-agro-600 border-t-transparent" />
      {text}
    </div>
  );
}
