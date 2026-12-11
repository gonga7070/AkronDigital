import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { undoSignOut } from "@/lib/api";

export const LoginShell = ({ eyebrow, title, subtitle, children }) => {
  const nav = useNavigate();
  const back = () => {
    const from = undoSignOut();
    if (from) return nav(from, { replace: true });
    return window.history.length > 1 ? nav(-1) : nav("/");
  };
  return (
    <div className="min-h-screen grid place-items-center bg-[var(--paper)] p-6">
      <div className="w-full max-w-sm bg-white border border-[var(--line)] rounded-2xl p-8">
        <div className="text-sm text-[var(--muted)]">{eyebrow}</div>
        <h1 className="font-semibold text-2xl mt-1">{title}</h1>
        <p className="text-sm text-[var(--muted)] mt-1 mb-6">{subtitle}</p>
        {children}
        <button type="button" onClick={back} data-testid="login-go-back-button"
          className="mt-3 w-full h-12 rounded-full border border-[var(--line)] bg-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[var(--paper)] transition-colors">
          <ArrowLeft className="h-4 w-4" /> Go back
        </button>
      </div>
    </div>
  );
};
