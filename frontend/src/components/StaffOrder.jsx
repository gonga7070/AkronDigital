import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Lock, BellRing } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errMsg } from "@/lib/api";
import { MenuGrid } from "@/pages/device/MenuGrid";
import { Cart } from "@/pages/device/ServicePanel";
import { ServiceDialog } from "@/pages/device/ServiceDialog";

export const StaffOrder = ({ api, menu, currency, tables, brand }) => {
  const [tableId, setTableId] = useState("");
  const [cart, setCart] = useState({});
  const [service, setService] = useState(null);
  const [busy, setBusy] = useState(false);
  const available = useMemo(() => ({ ...menu, items: menu.items.filter((i) => i.available) }), [menu]);
  const table = tables.find((t) => t.id === tableId);

  const send = async (body) => {
    if (!table) {
      toast.error("Choose a table first");
      return false;
    }
    setBusy(true);
    try {
      await api.post("/staff/requests", { ...body, table_id: tableId });
      toast.success(`Sent to the desk for Table ${table.number}`);
      setService(null);
      return true;
    } catch (e) {
      toast.error(errMsg(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const sendOrder = async (note) => {
    const items = Object.entries(cart).filter(([id, q]) => q > 0 && available.items.some((i) => i.id === id)).map(([item_id, quantity]) => ({ item_id, quantity }));
    if (await send({ type: "order", items, note })) {
      setCart({});
      return true;
    }
    return false;
  };

  return (
    <div className="rounded-2xl bg-white border border-[var(--line)]" data-testid="staff-order">
      <div className="flex flex-wrap items-center gap-3 px-6 pt-5">
        <span className="font-semibold">Ordering for</span>
        <Select value={tableId} onValueChange={setTableId}>
          <SelectTrigger className="w-44 h-11" data-testid="staff-order-table-select"><SelectValue placeholder="Choose table" /></SelectTrigger>
          <SelectContent>{tables.map((t) => <SelectItem key={t.id} value={t.id}>Table {t.number}</SelectItem>)}</SelectContent>
        </Select>
        <button onClick={() => send({ type: "waiter" })} disabled={busy} data-testid="request-waiter-button"
          className="h-11 px-5 rounded-full bg-[var(--ink)] text-white font-semibold flex items-center gap-2 active:scale-95 transition-transform disabled:opacity-50">
          <BellRing className="h-4 w-4" /> Request waiter
        </button>
        <span className="flex items-center gap-1.5 text-xs text-[var(--muted)] ml-auto"><Lock className="h-3.5 w-3.5" /> Menu and prices are managed by your platform provider</span>
      </div>
      <div className="grid lg:grid-cols-[1fr_340px]">
        <MenuGrid menu={available} currency={currency} cart={cart} setCart={setCart} brand={brand} onService={setService} />
        <aside className="p-6 lg:pl-0 lg:sticky lg:top-4 h-fit">
          <Cart menu={available} currency={currency} cart={cart} setCart={setCart} onSendOrder={sendOrder} busy={busy} brand={brand} />
        </aside>
      </div>
      <ServiceDialog type={service} onClose={() => setService(null)} onSend={send} busy={busy} brand={brand} />
    </div>
  );
};
