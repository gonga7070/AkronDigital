import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut, Lock } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { restApi, clearToken, getToken } from "@/lib/api";
import { useInterval } from "@/lib/realtime";
import { RequestBoard } from "@/components/RequestBoard";
import { MenuReadOnly } from "@/components/MenuReadOnly";
import { DevicesReadOnly } from "@/components/DevicesReadOnly";
import { Logo } from "@/pages/admin/AdminHome";

export default function RestaurantDashboard() {
  const nav = useNavigate();
  const [data, setData] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await restApi.get("/staff/overview");
      setData(res.data);
    } catch (e) {
      if ([401, 403].includes(e?.response?.status)) {
        clearToken("restaurant");
        nav("/restaurant/login", { replace: true });
      }
    }
  }, [nav]);

  useEffect(() => {
    if (!getToken("restaurant")) {
      nav("/restaurant/login", { replace: true });
      return;
    }
    load();
  }, [load, nav]);
  useInterval(load, 30000);

  if (!data) return <div className="min-h-screen grid place-items-center text-[var(--muted)]">Loading…</div>;
  const r = data.restaurant;

  return (
    <div className="min-h-screen bg-[var(--paper)]">
      <header className="bg-white border-b border-[var(--line)]">
        <div className="max-w-[1500px] mx-auto px-5 sm:px-8 py-4 flex items-center gap-4">
          <Logo r={r} size="h-11 w-11" />
          <div className="flex-1 min-w-0">
            <div className="font-display font-semibold text-xl truncate" data-testid="restaurant-dashboard-name">{r.name}</div>
            <div className="text-xs text-[var(--muted)]">Restaurant ID <span className="font-mono-d">{r.code}</span></div>
          </div>
          <button onClick={() => { clearToken("restaurant"); nav("/restaurant/login"); }} className="flex items-center gap-2 text-sm hover:text-[var(--accent)]" data-testid="restaurant-logout-button">
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      </header>
      <main className="max-w-[1500px] mx-auto px-5 sm:px-8 py-8">
        <Tabs defaultValue="requests">
          <TabsList className="bg-white border border-[var(--line)] h-11 p-1 rounded-full">
            <TabsTrigger value="requests" className="rounded-full px-5" data-testid="rest-tab-requests">Live requests</TabsTrigger>
            <TabsTrigger value="menu" className="rounded-full px-5" data-testid="rest-tab-menu">Menu</TabsTrigger>
            <TabsTrigger value="devices" className="rounded-full px-5" data-testid="rest-tab-devices">Tables & iPads</TabsTrigger>
          </TabsList>
          <TabsContent value="requests" className="mt-6"><RequestBoard api={restApi} kind="restaurant" tables={data.tables} currency={r.currency} /></TabsContent>
          <TabsContent value="menu" className="mt-6">
            <div className="flex items-center gap-2 text-sm text-[var(--muted)] mb-5"><Lock className="h-4 w-4" /> Menu, prices and branding are managed by your platform provider.</div>
            <MenuReadOnly menu={data.menu} currency={r.currency} />
          </TabsContent>
          <TabsContent value="devices" className="mt-6"><DevicesReadOnly tables={data.tables} devices={data.devices} /></TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
