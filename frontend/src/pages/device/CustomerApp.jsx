import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ListChecks } from "lucide-react";
import { deviceApi, errMsg, imgSrc } from "@/lib/api";
import { useRealtime, useInterval } from "@/lib/realtime";
import { MenuGrid } from "./MenuGrid";
import { ServicePanel } from "./ServicePanel";
import { ServiceDialog } from "./ServiceDialog";
import { MyRequests } from "./MyRequests";
import { SentOverlay } from "./SentOverlay";
import { useMenuTheme } from "@/lib/theme";

export const CustomerApp = ({ info, onLost, onRefresh }) => {
  const r = info.restaurant;
  const brand = r.brand_color || "#B4532A";
  useMenuTheme(r.menu_theme);
  const [cart, setCart] = useState({});
  const [service, setService] = useState(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reqs, setReqs] = useState([]);
  const [showReqs, setShowReqs] = useState(false);

  const loadReqs = useCallback(async () => {
    try {
      const { data } = await deviceApi.get("/device/requests");
      setReqs(data);
    } catch (e) {
      if ([401, 403].includes(e?.response?.status)) onLost();
    }
  }, [onLost]);

  useEffect(() => {
    loadReqs();
  }, [loadReqs]);
  useInterval(loadReqs, 15000);
  useRealtime("device", useCallback((m) => (m.type === "menu.updated" ? onRefresh() : loadReqs()), [onRefresh, loadReqs]));

  const send = async (body) => {
    setBusy(true);
    try {
      await deviceApi.post("/device/requests", body);
      setService(null);
      setSent(true);
      setTimeout(() => setSent(false), 3200);
      loadReqs();
      return true;
    } catch (e) {
      toast.error(errMsg(e));
      if ([401, 403].includes(e?.response?.status)) onLost();
      return false;
    } finally {
      setBusy(false);
    }
  };

  const sendOrder = async (note) => {
    const items = Object.entries(cart).filter(([id, q]) => q > 0 && info.menu.items.some((i) => i.id === id && !i.sold_out)).map(([item_id, quantity]) => ({ item_id, quantity }));
    if (await send({ type: "order", items, note })) {
      setCart({});
      return true;
    }
    return false;
  };

  const active = useMemo(() => reqs.filter((x) => ["pending", "accepted", "in_progress"].includes(x.status)).length, [reqs]);

  return (
    <div className="kiosk min-h-screen bg-[#faf8f3]" style={{ "--brand": brand }} data-testid="customer-app">
      <header className="sticky top-0 z-30 bg-[#faf8f3]/90 backdrop-blur-md border-b border-[var(--line)]">
        <div className="flex items-center gap-4 px-6 py-4">
          {r.logo_url ? <img src={imgSrc(r.logo_url)} alt="" className="h-12 w-12 rounded-xl object-cover" />
            : <div className="h-12 w-12 rounded-xl grid place-items-center text-white font-serif-d text-xl" style={{ background: brand }}>{r.name[0]}</div>}
          <div className="flex-1 min-w-0">
            <div className="font-serif-d text-2xl leading-tight truncate" data-testid="customer-restaurant-name">{r.name}</div>
            {r.tagline && <div className="text-sm text-[var(--muted)] truncate">{r.tagline}</div>}
          </div>
          <div className="rounded-full px-5 h-12 grid place-items-center text-white font-display font-semibold" style={{ background: brand }} data-testid="customer-table-number">
            Table {info.table?.number}
          </div>
          <button onClick={() => setShowReqs(true)} data-testid="my-requests-button"
            className="relative h-12 px-5 rounded-full bg-white border border-[var(--line)] flex items-center gap-2 font-semibold active:scale-95 transition-transform">
            <ListChecks className="h-5 w-5" /> My requests
            {active > 0 && <span className="absolute -top-1.5 -right-1.5 h-6 min-w-6 px-1.5 rounded-full bg-[var(--ink)] text-white text-xs grid place-items-center" data-testid="my-requests-count">{active}</span>}
          </button>
        </div>
      </header>
      <div className="grid md:grid-cols-[1fr_300px] lg:grid-cols-[1fr_370px]">
        <MenuGrid menu={info.menu} currency={r.currency} cart={cart} setCart={setCart} brand={brand} onService={setService} />
        <ServicePanel menu={info.menu} currency={r.currency} cart={cart} setCart={setCart} onSendOrder={sendOrder} onService={setService} busy={busy} brand={brand} />
      </div>
      <ServiceDialog type={service} onClose={() => setService(null)} onSend={send} busy={busy} brand={brand} />
      <MyRequests open={showReqs} onOpenChange={setShowReqs} reqs={reqs} />
      {sent && <SentOverlay brand={brand} />}
    </div>
  );
};
