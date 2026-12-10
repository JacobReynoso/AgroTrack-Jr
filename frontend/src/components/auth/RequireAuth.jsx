import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

/** Protege rutas privadas. Con `roles`, además exige que el usuario tenga uno de esos roles. */
export default function RequireAuth({ roles }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="card mx-auto max-w-md text-center">
        <h1 className="text-xl font-bold text-slate-800">Acceso restringido</h1>
        <p className="mt-2 text-sm text-slate-500">
          Esta sección requiere el rol {roles.join(' o ')}. Tu rol actual es {user.role || 'sin asignar'}.
        </p>
      </div>
    );
  }
  return <Outlet />;
}
