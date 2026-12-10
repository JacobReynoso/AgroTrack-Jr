import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const links = [
  { to: '/', label: 'Inicio', end: true },
  { to: '/envios', label: 'Envíos y rastreo', end: false },
  { to: '/envios/nuevo', label: 'Registrar envío', end: true },
];

const ROLE_CLS = { ADMIN: 'bg-amber-300 text-amber-950', OPERADOR: 'bg-agro-100 text-agro-900' };

export default function Layout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const linkCls = ({ isActive }) =>
    `block rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-agro-800 text-white' : 'text-agro-100 hover:bg-agro-800/60'}`;
  const isActiveEnvios = (to) => (to === '/envios' ? ({ isActive }) => linkCls({ isActive: isActive && pathname !== '/envios/nuevo' }) : linkCls);

  const userBlock = (
    <div className="flex items-center gap-3">
      <div className="text-right leading-tight">
        <p className="max-w-[180px] truncate text-sm font-medium">{user.name}</p>
        <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${ROLE_CLS[user.role] || 'bg-slate-200 text-slate-700'}`}>
          {user.role || 'SIN ROL'}
        </span>
      </div>
      <button onClick={logout} className="rounded-lg border border-agro-600 px-3 py-1.5 text-sm hover:bg-agro-800">Salir</button>
    </div>
  );

  return (
    <div className="min-h-screen">
      <header className="bg-agro-900 text-white shadow">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <NavLink to="/" className="flex items-center gap-2 text-lg font-bold">
            <img src="/favicon.svg" alt="" className="h-8 w-8" />
            AgroTrack
          </NavLink>
          <nav className="hidden gap-1 md:flex">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={isActiveEnvios(l.to)}>{l.label}</NavLink>
            ))}
          </nav>
          <div className="hidden md:block">{userBlock}</div>
          <button className="rounded p-2 md:hidden" onClick={() => setOpen(!open)} aria-label="Abrir menú">
            <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
        </div>
        {open && (
          <div className="space-y-3 px-4 pb-4 md:hidden">
            <nav className="space-y-1" onClick={() => setOpen(false)}>
              {links.map((l) => (
                <NavLink key={l.to} to={l.to} end={l.end} className={isActiveEnvios(l.to)}>{l.label}</NavLink>
              ))}
            </nav>
            <div className="border-t border-agro-800 pt-3">{userBlock}</div>
          </div>
        )}
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
