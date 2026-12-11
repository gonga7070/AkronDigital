import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LogOut, Home } from "lucide-react";
import { restApi, clearToken, getToken } from "@/lib/api";
import { useInterval } from "@/lib/realtime";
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

  if (!data) return <div className="min-h-screen grid place-items-center text-[var(--muted)]">Loading…</div>;
  const r = data.restaurant;

  return (
    <div className="min-h-screen bg-[var(--paper)]">
      <header className="bg-white border-b border-[var(--line)]">
        <div className="max-w-[1500px] mx-auto px-5 sm:px-8 py-4 flex items-center gap-4">
          <Logo r={r} size="h-11 w-11" />
          <div className="flex-1 min-w-0">
            <div className="font-display font-semibold text-xl truncate" data-testid="restaurant-dashboard-name">{r.name}</div>
            {r.tagline && <div className="text-xs text-[var(--muted)]">{r.tagline}</div>}
          </div>
          <Link to="/" className="flex items-center gap-2 text-sm hover:text-[var(--accent)]" data-testid="home-button"><Home className="h-4 w-4" /> Home</Link>
          <button onClick={() => { clearToken("restaurant"); nav("/restaurant/login"); }} className="flex items-center gap-2 text-sm hover:text-[var(--accent)]" data-testid="restaurant-logout-button">
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      </header>
      <main className="max-w-[1500px] mx-auto px-5 sm:px-8 py-8">
        <StaffOrder api={restApi} restaurantId={r.id} menu={data.menu} currency={r.currency} tables={data.tables} brand={r.brand_color || "#B4532A"} />
      </main>
    </div>
  );
}
