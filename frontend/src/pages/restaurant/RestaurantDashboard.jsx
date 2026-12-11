import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LockedSignOut } from "@/components/LockedSignOut";
import { restApi, clearToken, getToken } from "@/lib/api";
import { useInterval, useRealtime } from "@/lib/realtime";
import { StaffOrder } from "@/components/StaffOrder";
import { Logo } from "@/pages/admin/AdminHome";
import { useMenuTheme } from "@/lib/theme";

export default function RestaurantDashboard() {
  const nav = useNavigate();
  const [data, setData] = useState(null);
  useMenuTheme(data?.restaurant?.menu_theme);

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
  const [reqVersion, setReqVersion] = useState(0);
  const [menuTable, setMenuTable] = useState("");
  useRealtime("restaurant", useCallback((m) => {
    if (m.type === "menu.updated") load();
    if (m.type?.startsWith("request.")) setReqVersion((v) => v + 1);
  }, [load]), !!data, undefined, `table:${menuTable}`);

  if (!data) return <div className="min-h-screen grid place-items-center text-[var(--muted)]">Loading…</div>;
  const r = data.restaurant;

  return (
    <div className="min-h-screen glass-scene" style={{ "--tint": "var(--btn)" }}>
      <header className="glass-panel !border-x-0 !border-t-0 sticky top-0 z-20">
        <div className="max-w-[1500px] mx-auto px-5 sm:px-8 py-4 flex items-center gap-4">
          <Logo r={r} size="h-11 w-11" />
          <div className="flex-1 min-w-0">
            <div className="font-display font-semibold text-xl truncate" data-testid="restaurant-dashboard-name">{r.name}</div>
            {r.tagline && <div className="text-xs text-[var(--muted)]">{r.tagline}</div>}
          </div>
        </div>
      </header>
      <main className="max-w-[1500px] mx-auto px-5 sm:px-8 py-8">
        <StaffOrder api={restApi} restaurantId={r.id} menu={data.menu} currency={r.currency} tables={data.tables} brand="var(--btn)" reqVersion={reqVersion} onTable={setMenuTable} />
      </main>
      <footer className="max-w-[1500px] mx-auto px-5 sm:px-8 pb-8 flex justify-center">
        <LockedSignOut api={restApi} onSignOut={() => { clearToken("restaurant"); nav("/restaurant/login"); }} />
      </footer>
    </div>
  );
}
