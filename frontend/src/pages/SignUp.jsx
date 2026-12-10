import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import AuthCard from '../components/auth/AuthCard';
import { useAuth } from '../context/AuthContext';

const PASSWORD_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

export default function SignUp() {
  const { signUp, confirmSignUp, resendCode } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [step, setStep] = useState(location.state?.step || 'data');
  const [values, setValues] = useState({ name: '', email: location.state?.email || '', password: '', confirm: '', code: '' });
  const [errors, setErrors] = useState({});
  const [askEmail] = useState(location.state?.step === 'confirm' && !location.state?.email);
  const [loading, setLoading] = useState(false);
  const set = (f) => (e) => setValues({ ...values, [f]: e.target.value });
  const email = values.email.trim().toLowerCase();

  const register = async (e) => {
    e.preventDefault();
    const err = {};
    if (values.name.trim().length < 3) err.name = 'Escribe tu nombre completo.';
    if (!/^\S+@\S+\.\S+$/.test(email)) err.email = 'Ingresa un correo válido.';
    if (!PASSWORD_RE.test(values.password)) err.password = 'Mínimo 8 caracteres, con mayúsculas, minúsculas y números.';
    if (values.password !== values.confirm) err.confirm = 'Las contraseñas no coinciden.';
    setErrors(err);
    if (Object.keys(err).length) return;
    setLoading(true);
    try {
      await signUp(values.name.trim(), email, values.password);
      toast.success('Te enviamos un código de verificación a tu correo.');
      setStep('confirm');
    } catch (ex) {
      setErrors({ form: ex.message });
    } finally {
      setLoading(false);
    }
  };

  const confirm = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(values.code.trim())) return setErrors({ code: 'El código tiene 6 dígitos.' });
    setLoading(true);
    try {
      await confirmSignUp(email, values.code.trim());
      toast.success('Cuenta verificada. Ya puedes iniciar sesión.');
      navigate('/login', { state: { email } });
    } catch (ex) {
      setErrors({ code: ex.message });
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    try {
      await resendCode(email);
      toast.success('Código reenviado.');
    } catch (ex) {
      toast.error(ex.message);
    }
  };

  const field = (name, label, type = 'text', auto = undefined) => (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} type={type} autoComplete={auto} className="input" value={values[name]} onChange={set(name)} />
      {errors[name] && <p className="field-error">{errors[name]}</p>}
    </div>
  );

  if (step === 'confirm') {
    return (
      <AuthCard title="Verifica tu correo" subtitle={`Ingresa el código de 6 dígitos que enviamos a ${email || 'tu correo'}.`}>
        <form onSubmit={confirm} noValidate className="space-y-4">
          {askEmail && field('email', 'Correo electrónico', 'email', 'email')}
          {field('code', 'Código de verificación', 'text', 'one-time-code')}
          <button type="submit" className="btn-primary w-full" disabled={loading}>{loading ? 'Verificando...' : 'Verificar cuenta'}</button>
        </form>
        <button className="mt-4 w-full text-center text-sm font-semibold text-agro-700 hover:underline" onClick={resend}>Reenviar código</button>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Crear cuenta" subtitle="Las cuentas nuevas reciben el rol de Operador.">
      <form onSubmit={register} noValidate className="space-y-4">
        {field('name', 'Nombre completo', 'text', 'name')}
        {field('email', 'Correo electrónico', 'email', 'email')}
        {field('password', 'Contraseña', 'password', 'new-password')}
        {field('confirm', 'Confirmar contraseña', 'password', 'new-password')}
        {errors.form && <p className="field-error">{errors.form}</p>}
        <button type="submit" className="btn-primary w-full" disabled={loading}>{loading ? 'Registrando...' : 'Crear cuenta'}</button>
      </form>
      <p className="mt-5 text-center text-sm text-slate-500">
        ¿Ya tienes cuenta? <Link to="/login" className="font-semibold text-agro-700 hover:underline">Inicia sesión</Link>
      </p>
    </AuthCard>
  );
}
