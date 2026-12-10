/** Contenedor de las pantallas públicas (inicio de sesión y registro) con la identidad de AgroTrack. */
export default function AuthCard({ title, subtitle, children }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-agro-900 to-agro-700 px-4 py-8">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <img src="/favicon.svg" alt="Logotipo de AgroTrack" className="h-11 w-11" />
          <div>
            <p className="text-lg font-bold text-agro-900">AgroTrack</p>
            <p className="text-xs text-slate-500">Monitoreo de envíos agrícolas</p>
          </div>
        </div>
        <h1 className="text-xl font-bold text-slate-800">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}
