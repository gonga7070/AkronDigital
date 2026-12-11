import { Clock } from "lucide-react";
import { clock, money } from "@/lib/api";

const Lines = ({ req, currency }) => (req.items?.length
  ? req.items.map((i) => (
    <div key={i.item_id} className="flex gap-2 text-sm">
      <span className="w-7 shrink-0 tabular-nums">{i.quantity}×</span>
      <span className="flex-1 min-w-0">{i.name}</span>
      <span className="tabular-nums text-[var(--muted)]">{money(i.price * i.quantity, currency)}</span>
    </div>
  ))
  : <div className="text-sm">{req.title}</div>);

export const TableWaiting = ({ reqs, currency }) => {
  if (!reqs.length) return null;
  return (
    <div className="rounded-3xl glass-panel p-5 mt-4 rise-in" data-testid="table-waiting">
      <div className="font-semibold text-lg">Waiting</div>
      <p className="text-xs text-[var(--muted)] mb-3">Sent to the desk. These stay here until staff mark them delivered.</p>
      <div className="space-y-3">
        {reqs.map((r) => (
          <div key={r.id} className="rounded-2xl border border-[var(--line)] p-3" data-testid={`table-waiting-${r.id}`}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-[var(--muted)] tabular-nums">{clock(r.created_at)}</span>
              <span className="flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800" data-testid={`table-waiting-status-${r.id}`}>
                <Clock className="h-3 w-3" /> Waiting
              </span>
            </div>
            <Lines req={r} currency={currency} />
            {r.note && <div className="text-xs text-[var(--muted)] mt-1">Note: {r.note}</div>}
          </div>
        ))}
      </div>
    </div>
  );
};
