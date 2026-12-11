import { CheckCheck, X } from "lucide-react";
import { clock, minutesAgo, money } from "@/lib/api";
import { CATEGORIES, STATUS } from "@/lib/requestMeta";

const Dash = () => <div className="border-t border-dashed border-current opacity-30 my-3" />;

const Lines = ({ req, currency }) => {
  if (req.items?.length) {
    return req.items.map((i) => (
      <div key={i.item_id} className="flex gap-2 text-sm">
        <span className="w-8 shrink-0 font-bold">{i.quantity}×</span>
        <span className="flex-1">{i.name}</span>
        <span className="tabular-nums">{money(i.price * i.quantity, currency)}</span>
      </div>
    ));
  }
  return <div className="text-base font-bold uppercase">{req.title}</div>;
};

export const RequestCard = ({ req, onStatus, dark, currency }) => {
  const meta = CATEGORIES[req.category] || CATEGORIES.custom;
  const st = STATUS[req.status];
  const bill = req.type === "bill";
  const open = ["pending", "accepted", "in_progress"].includes(req.status);
  const total = req.items?.reduce((s, i) => s + i.price * i.quantity, 0);
  const paper = bill ? "bg-amber-300 text-[var(--ink)] border-amber-500" : dark ? "bg-[#1c1d19] text-stone-100 border-white/20" : "bg-white text-[#18181b] border-[#18181b]";
  return (
    <div data-testid={`request-card-${req.id}`} className={`font-mono-d border-2 rounded-none p-4 shadow-[4px_4px_0_0_rgba(0,0,0,0.12)] ${paper}`}>
      <div className="flex items-baseline justify-between">
        <span className="text-2xl font-bold" data-testid={`request-table-${req.id}`}>TABLE {req.table_number}</span>
        <span className="text-sm tabular-nums" data-testid={`request-time-${req.id}`}>{clock(req.created_at)}</span>
      </div>
      <div className="flex justify-between text-[11px] uppercase tracking-wider opacity-70 mt-1">
        <span>{bill ? "Bill request" : meta.label}{req.source === "staff" && " · staff"}</span>
        <span>{minutesAgo(req.created_at)}</span>
      </div>
      <Dash />
      <div className="space-y-1" data-testid={`request-title-${req.id}`}><Lines req={req} currency={currency} /></div>
      {req.items?.length > 0 && req.details && <div className="text-sm mt-1">{req.details}</div>}
      {req.note && <div className="text-sm mt-2">NOTE: {req.note}</div>}
      {total > 0 && (
        <>
          <Dash />
          <div className="flex justify-between text-sm font-bold"><span>TOTAL</span><span className="tabular-nums">{money(total, currency)}</span></div>
        </>
      )}
      <Dash />
      <div className="flex items-center justify-between text-xs">
        <span className="opacity-60">#{req.id.slice(0, 6).toUpperCase()}</span>
        <span className={`px-2 py-0.5 border font-bold uppercase ${st.chip}`} data-testid={`request-status-${req.id}`}>{st.label}</span>
      </div>
      {open && (
        <div className="flex gap-2 mt-3">
          <button onClick={() => onStatus(req, "completed")} data-testid={`complete-${req.id}`}
            className="flex-1 h-12 rounded-none bg-[#18181b] text-white font-bold uppercase tracking-wider flex items-center justify-center gap-2 active:translate-y-px">
            <CheckCheck className="h-5 w-5" /> Delivered
          </button>
          <button onClick={() => window.confirm("Cancel this request?") && onStatus(req, "cancelled")} data-testid={`cancel-${req.id}`}
            className="h-12 w-12 shrink-0 rounded-none border-2 border-current grid place-items-center opacity-60 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
};
