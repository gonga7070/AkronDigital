export const LoginShell = ({ eyebrow, title, subtitle, children }) => (
  <div className="min-h-screen grid lg:grid-cols-2 bg-[var(--paper)]">
    <div className="relative hidden lg:block overflow-hidden grain">
      <img src="/seed/steak.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
      <div className="absolute bottom-0 p-12 text-white">
        <div className="font-display font-semibold text-lg">Tableside</div>
        <p className="font-serif-d text-3xl mt-3 max-w-md leading-tight">Every table, heard instantly.</p>
      </div>
    </div>
    <div className="flex items-center justify-center p-6 sm:p-12">
      <div className="w-full max-w-sm rise">
        <div className="text-xs uppercase tracking-[0.2em] text-[var(--accent)] font-semibold">{eyebrow}</div>
        <h1 className="font-display font-semibold text-4xl mt-3">{title}</h1>
        <p className="text-sm text-[var(--muted)] mt-2 mb-10">{subtitle}</p>
        {children}
      </div>
    </div>
  </div>
);
