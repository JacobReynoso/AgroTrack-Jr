export default function ErrorMessage({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
      <span><strong>No se pudo cargar la información.</strong> {error.message}</span>
      {onRetry && <button className="btn-secondary" onClick={onRetry}>Reintentar</button>}
    </div>
  );
}
