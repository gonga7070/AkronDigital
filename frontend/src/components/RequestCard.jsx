import { Check, Play, CheckCheck, X, Receipt } from "lucide-react";
import { clock, minutesAgo, money } from "@/lib/api";
import { CATEGORIES, STATUS } from "@/lib/requestMeta";

const ActionBtn = ({ onClick, children, primary, id, dark }) => (
  <button onClick={onClick} data-testid={id}
    className={`flex-1 inline-flex items-center justify-center gap-1.5 h-11 rounded-xl text-sm font-semibold transition-[transform,background-color] active:scale-95 ${
      primary ? "bg-[var(--accent)] text-white hover:bg-[#9a4523]" : dark ? "bg-white/10 hover:bg-white/15" : "bg-[var(--paper)] hover:bg-[var(--line)]"}`}>
    {children}
  </button>
);

export const RequestCard = ({ req, onStatus, dark, currency }) => {
  const meta = CATEGORIES[req.category] || CATEGORIES.custom;
  const st = STATUS[req.status];
  const bill = req.type === "bill";
  const open = ["pending", "accepted", "in_progress"].includes(req.status);
  const base = dark ? "bg-[#1c1d19] border-white/10 text-stone-100" : "bg-white border-[var(--line)]";
  const total = req.items?.reduce((s, i) => s + i.price * i.quantity, 0);
  return (
    <div data-testid={`request-card-${req.id}`}
      className={`rise rounded-2xl border p-4 space-y-3 ${bill ? "bg-amber-400 text-[var(--ink)] border-amber-500" : base} ${req.status === "pending" ? "ring-pulse" : ""}`}>
      <div className="flex items-start gap-3">
        <div className={`h-14 w-14 shrink-0 rounded-xl grid place-items-center ${bill ? "bg-[var(--ink)] text-amber-300" : dark ? "bg-white/10" : "bg-[var(--paper)]"}`}>
          <div className="text-center leading-none"><div className="text-[9px] uppercase tracking-widest opacity-70">Table</div><div className="font-display font-bold text-xl" data-testid={`request-table-${req.id}`}>{req.table_number}</div></div>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 text-xs uppercase tracking-[0.12em] opacity-75">
            {bill ? <Receipt className="h-3.5 w-3.5" /> : <meta.icon className="h-3.5 w-3.5" />}{bill ? "Bill request" : meta.label}{req.source === "staff" && " · placed by staff"}
          </div>
          <div className="font-semibold leading-snug mt-1" data-testid={`request-title-${req.id}`}>{req.title}</div>
          {req.note && <div className="text-sm italic opacity-80 mt-1">“{req.note}”</div>}
          {total > 0 && <div className="text-xs opacity-70 mt-1 font-mono-d">{money(total, currency)}</div>}
        </div>
      </div>
      <div className="flex items-center justify-between text-xs">
        <span className="opacity-75" data-testid={`request-time-${req.id}`}>{clock(req.created_at)} · {minutesAgo(req.created_at)}</span>
        <span className={`px-2 py-0.5 rounded-full border font-semibold ${st.chip}`} data-testid={`request-status-${req.id}`}>{st.label}</span>
      </div>
      {open && (
        <div className="flex gap-2">
          {req.status === "pending" && <ActionBtn primary dark={dark} onClick={() => onStatus(req, "accepted")} id={`accept-${req.id}`}><Check className="h-4 w-4" />Accept</ActionBtn>}
          {req.status !== "in_progress" && <ActionBtn dark={dark} onClick={() => onStatus(req, "in_progress")} id={`progress-${req.id}`}><Play className="h-4 w-4" />In progress</ActionBtn>}
          {req.status !== "pending" && <ActionBtn primary dark={dark} onClick={() => onStatus(req, "completed")} id={`complete-${req.id}`}><CheckCheck className="h-4 w-4" />Complete</ActionBtn>}
          <button onClick={() => window.confirm("Cancel this request?") && onStatus(req, "cancelled")} data-testid={`cancel-${req.id}`}
            className="h-11 w-11 shrink-0 rounded-xl grid place-items-center opacity-60 hover:opacity-100"><X className="h-4 w-4" /></button>
        </div>
      )}
    </div>
  );
};
