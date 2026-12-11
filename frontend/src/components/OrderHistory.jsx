import { useEffect, useMemo, useState } from "react";
import { History } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { clock, errMsg, money } from "@/lib/api";
import { STATUS } from "@/lib/requestMeta";

const total = (r) => (r.items || []).reduce((s, i) => s + i.price * i.quantity, 0);
const dayLabel = (iso) => new Date(iso).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });

const HistoryRow = ({ r, currency }) => (
  <div className="flex items-start gap-3 py-3 border-t border-[var(--line)] first:border-t-0" data-testid={`history-row-${r.id}`}>
    <span className="w-14 shrink-0 text-xs tabular-nums opacity-60 pt-0.5">{clock(r.created_at)}</span>
    <div className="flex-1 min-w-0">
      <div className="text-sm font-semibold">Table {r.table_number}{r.waiter_name && <span className="font-normal opacity-60"> · {r.waiter_name}</span>}</div>
      <div className="text-sm opacity-80 break-words">{r.title}</div>
    </div>
    <div className="text-right shrink-0 space-y-1">
      {r.items?.length > 0 && <div className="text-sm font-semibold tabular-nums">{money(total(r), currency)}</div>}
      <span className={`inline-block text-[11px] px-2 py-0.5 rounded-full border ${STATUS[r.status]?.chip}`}>{r.status === "completed" ? "Delivered" : STATUS[r.status]?.label}</span>
    </div>
  </div>
);

export const OrderHistory = ({ api, currency, open, onOpenChange }) => {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!open) return;
    setRows(null);
    setError("");
    api.get("/staff/history", { params: { days: 30 } }).then((res) => setRows(res.data)).catch((e) => setError(errMsg(e)));
  }, [open, api]);

  const days = useMemo(() => {
    const out = [];
    (rows || []).forEach((r) => {
      const label = dayLabel(r.created_at);
      if (out.length && out[out.length - 1].label === label) out[out.length - 1].rows.push(r);
      else out.push({ label, rows: [r] });
    });
    return out;
  }, [rows]);
  const orders = (rows || []).filter((r) => r.type === "order");
  const sales = orders.filter((r) => r.status === "completed").reduce((s, r) => s + total(r), 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="kiosk sm:max-w-2xl max-h-[88vh] flex flex-col overflow-hidden" data-testid="order-history-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><History className="h-5 w-5" /> Order history</DialogTitle>
          <DialogDescription>Everything from the last 30 days. Orders are deleted automatically after 45 days.</DialogDescription>
        </DialogHeader>
        {rows && (
          <div className="grid grid-cols-3 gap-2 text-center" data-testid="order-history-summary">
            <div className="rounded-lg border border-[var(--line)] p-3"><div className="text-xl font-semibold">{rows.length}</div><div className="text-xs opacity-60">Requests</div></div>
            <div className="rounded-lg border border-[var(--line)] p-3"><div className="text-xl font-semibold">{orders.length}</div><div className="text-xs opacity-60">Food & drink orders</div></div>
            <div className="rounded-lg border border-[var(--line)] p-3"><div className="text-sm sm:text-xl font-semibold tabular-nums whitespace-nowrap leading-7">{money(sales, currency)}</div><div className="text-xs opacity-60">Delivered orders</div></div>
          </div>
        )}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain -mx-6 px-6" data-testid="order-history-list">
        {error && <p className="text-sm text-red-600" data-testid="order-history-error">{error}</p>}
        {!rows && !error && <p className="text-sm opacity-60 py-8 text-center">Loading…</p>}
        {rows && !rows.length && <p className="text-sm opacity-60 py-8 text-center" data-testid="order-history-empty">No orders in the last 30 days.</p>}
        {days.map((d) => (
          <section key={d.label} data-testid="order-history-day">
            <h3 className="text-xs font-semibold uppercase tracking-wide opacity-60 mt-2 mb-1">{d.label} · {d.rows.length}</h3>
            {d.rows.map((r) => <HistoryRow key={r.id} r={r} currency={currency} />)}
          </section>
        ))}
        </div>
      </DialogContent>
    </Dialog>
  );
};
