import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import AuthCard from '../components/auth/AuthCard';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [values, setValues] = useState({ email: location.state?.email || '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const set = (f) => (e) => setValues({ ...values, [f]: e.target.value });

  if (user) return <Navigate to={location.state?.from || '/'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    if (!values.email.trim() || !values.password) return setError('Ingresa tu correo y contraseña.');
    setError('');
    setLoading(true);
    try {
      const u = await login(values.email.trim().toLowerCase(), values.password);
      toast.success(`Bienvenido, ${u.name}`);
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) {
      if (err.code === 'UserNotConfirmedException') {
        navigate('/crear-cuenta', { state: { email: values.email.trim().toLowerCase(), step: 'confirm' } });
        toast(err.message);
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCard title="Iniciar sesión" subtitle="Accede al panel de monitoreo de envíos.">
      <form onSubmit={submit} noValidate className="space-y-4">
        <div>
          <label className="label" htmlFor="email">Correo electrónico</label>
          <input id="email" type="email" autoComplete="email" className="input" value={values.email} onChange={set('email')} />
        </div>
        <div>
          <label className="label" htmlFor="password">Contraseña</label>
          <input id="password" type="password" autoComplete="current-password" className="input" value={values.password} onChange={set('password')} />
        </div>
        {error && <p className="field-error">{error}</p>}
        <button type="submit" className="btn-primary w-full" disabled={loading}>{loading ? 'Validando...' : 'Iniciar sesión'}</button>
      </form>
      <p className="mt-5 text-center text-sm text-slate-500">
        ¿No tienes cuenta? <Link to="/crear-cuenta" className="font-semibold text-agro-700 hover:underline">Regístrate</Link>
      </p>
    </AuthCard>
  );
}
