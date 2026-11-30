import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="card mx-auto max-w-md text-center">
      <h1 className="text-2xl font-bold text-slate-800">Página no encontrada</h1>
      <p className="my-3 text-sm text-slate-500">La ruta solicitada no existe en AgroTrack.</p>
      <Link to="/" className="btn-primary">Volver al inicio</Link>
    </div>
  );
}
