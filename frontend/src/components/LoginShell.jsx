export const LoginShell = ({ eyebrow, title, subtitle, children }) => (
  <div className="min-h-screen grid place-items-center bg-[var(--paper)] p-6">
    <div className="w-full max-w-sm bg-white border border-[var(--line)] rounded-2xl p-8">
      <div className="text-sm text-[var(--muted)]">{eyebrow}</div>
      <h1 className="font-semibold text-2xl mt-1">{title}</h1>
      <p className="text-sm text-[var(--muted)] mt-1 mb-6">{subtitle}</p>
      {children}
    </div>
  </div>
);
