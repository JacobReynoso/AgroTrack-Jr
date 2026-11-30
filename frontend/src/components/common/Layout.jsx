import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';

const links = [
  { to: '/', label: 'Inicio', end: true },
  { to: '/envios', label: 'Envíos y rastreo' },
  { to: '/registro', label: 'Registrar envío' },
];

export default function Layout() {
  const [open, setOpen] = useState(false);
  const linkCls = ({ isActive }) =>
    `block rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-agro-800 text-white' : 'text-agro-100 hover:bg-agro-800/60'}`;

  return (
    <div className="min-h-screen">
      <header className="bg-agro-900 text-white shadow">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <NavLink to="/" className="flex items-center gap-2 text-lg font-bold">
            <img src="/favicon.svg" alt="" className="h-8 w-8" />
            AgroTrack
          </NavLink>
          <nav className="hidden gap-1 md:flex">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={linkCls}>{l.label}</NavLink>
            ))}
          </nav>
          <button className="rounded p-2 md:hidden" onClick={() => setOpen(!open)} aria-label="Abrir menú">
            <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
        </div>
        {open && (
          <nav className="space-y-1 px-4 pb-3 md:hidden" onClick={() => setOpen(false)}>
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={linkCls}>{l.label}</NavLink>
            ))}
          </nav>
        )}
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
