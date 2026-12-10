import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { adminApi, imgSrc } from "@/lib/api";
import { RESTAURANT_STATUS } from "@/lib/requestMeta";
import { CreateRestaurantDialog } from "./CreateRestaurantDialog";

const Stat = ({ label, value, id }) => (
  <div className="rounded-2xl border border-[var(--line)] bg-white p-5">
    <div className="text-xs uppercase tracking-[0.15em] text-[var(--muted)]">{label}</div>
    <div className="font-display font-semibold text-3xl mt-3" data-testid={id}>{value ?? "—"}</div>
  </div>
);

export const Logo = ({ r, size = "h-10 w-10" }) => r.logo_url
  ? <img src={imgSrc(r.logo_url)} alt="" className={`${size} rounded-lg object-cover bg-white border border-[var(--line)]`} />
  : <div className={`${size} rounded-lg grid place-items-center text-white font-display font-semibold`} style={{ background: r.brand_color || "#B4532A" }}>{r.name?.[0]}</div>;

export default function AdminHome() {
  const nav = useNavigate();
  const [stats, setStats] = useState(null);
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    const [s, r] = await Promise.all([adminApi.get("/admin/stats"), adminApi.get("/admin/restaurants")]);
    setStats(s.data);
    setRows(r.data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => rows.filter((r) => `${r.name} ${r.code}`.toLowerCase().includes(q.toLowerCase())), [rows, q]);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 rise">
        <div>
          <div className="text-xs uppercase tracking-[0.2em] text-[var(--accent)] font-semibold">Owner console</div>
          <h1 className="font-display font-semibold text-4xl mt-2">Restaurants</h1>
        </div>
        <Button onClick={() => setOpen(true)} className="rounded-full h-11 px-5 bg-[var(--ink)] hover:bg-black" data-testid="new-restaurant-button">
          <Plus className="h-4 w-4 mr-1" /> New restaurant
        </Button>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Restaurants" value={stats?.restaurants} id="stat-restaurants" />
        <Stat label="Active" value={stats?.active_restaurants} id="stat-active" />
        <Stat label="iPads online" value={stats && `${stats.online_devices}/${stats.devices}`} id="stat-devices" />
        <Stat label="Open requests" value={stats?.open_requests} id="stat-open-requests" />
      </div>
      <div className="rounded-2xl border border-[var(--line)] bg-white overflow-hidden">
        <div className="p-4 border-b border-[var(--line)] flex items-center gap-2">
          <Search className="h-4 w-4 text-[var(--muted)]" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or Restaurant ID" className="border-0 shadow-none focus-visible:ring-0" data-testid="restaurant-search-input" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-[var(--muted)]">
              <tr>{["Restaurant", "ID", "Status", "Tables", "iPads", "Menu items", "Open requests"].map((h) => <th key={h} className="px-5 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} onClick={() => nav(`/admin/restaurants/${r.id}`)} data-testid={`restaurant-row-${r.code}`}
                  className="border-t border-[var(--line)] hover:bg-[var(--paper)] cursor-pointer transition-colors">
                  <td className="px-5 py-4"><div className="flex items-center gap-3"><Logo r={r} /><div><div className="font-semibold">{r.name}</div><div className="text-xs text-[var(--muted)]">{r.tagline}</div></div></div></td>
                  <td className="px-5 py-4 font-mono-d">{r.code}</td>
                  <td className="px-5 py-4"><Badge variant="outline" className={`capitalize ${RESTAURANT_STATUS[r.status]}`}>{r.status}</Badge></td>
                  <td className="px-5 py-4">{r.tables}</td>
                  <td className="px-5 py-4">{r.devices}</td>
                  <td className="px-5 py-4">{r.menu_items}</td>
                  <td className="px-5 py-4">{r.open_requests}</td>
                </tr>
              ))}
              {!filtered.length && <tr><td colSpan={7} className="px-5 py-14 text-center text-[var(--muted)]">No restaurants yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      <CreateRestaurantDialog open={open} onOpenChange={setOpen} onCreated={(r) => nav(`/admin/restaurants/${r.id}`, { state: { created: true } })} />
    </div>
  );
}
