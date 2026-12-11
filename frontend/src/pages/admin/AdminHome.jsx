import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Search, Eye, EyeOff, Copy, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { adminApi, imgSrc } from "@/lib/api";
import { RESTAURANT_STATUS } from "@/lib/requestMeta";
import { CreateRestaurantDialog } from "./CreateRestaurantDialog";

export const Logo = ({ r, size = "h-10 w-10" }) => (r.logo_url
  ? <img src={imgSrc(r.logo_url)} alt="" className={`${size} shrink-0 rounded-lg object-cover bg-white border border-[var(--line)]`} data-testid="restaurant-logo" />
  : null);

const PasswordCell = ({ r, sfx = "" }) => {
  const [show, setShow] = useState(false);
  if (!r.password) return <span className="text-xs text-[var(--muted)]">Reset password to see it</span>;
  return (
    <span className="flex items-center gap-1">
      <span className="font-mono-d whitespace-nowrap" data-testid={`restaurant-password-${r.code}${sfx}`}>{show ? r.password : "••••••••"}</span>
      <button onClick={(e) => { e.stopPropagation(); setShow(!show); }} aria-label="Show password" className="h-10 w-10 grid place-items-center rounded hover:bg-[var(--paper)]" data-testid={`toggle-password-${r.code}${sfx}`}>{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
      <button onClick={(e) => { e.stopPropagation(); navigator.clipboard?.writeText(r.password); toast.success("Password copied"); }} aria-label="Copy password" className="h-10 w-10 grid place-items-center rounded hover:bg-[var(--paper)]" data-testid={`copy-password-${r.code}${sfx}`}><Copy className="h-4 w-4" /></button>
    </span>
  );
};

const RestaurantCard = ({ r, nav }) => (
  <div onClick={() => nav(`/admin/restaurants/${r.id}`)} className="p-4 border-t border-[var(--line)] first:border-t-0 space-y-3 cursor-pointer active:bg-[var(--paper)]" data-testid={`restaurant-card-${r.code}`}>
    <div className="flex items-center gap-3">
      <Logo r={r} />
      <div className="flex-1 min-w-0">
        <div className="font-semibold truncate">{r.name}</div>
        <div className="text-xs text-[var(--muted)] truncate">{r.tagline}</div>
      </div>
      <Badge variant="outline" className={`capitalize ${RESTAURANT_STATUS[r.status]}`}>{r.status}</Badge>
    </div>
    <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
      <span className="flex items-center gap-1"><span className="text-xs text-[var(--muted)]">ID</span> <span className="font-mono-d">{r.code}</span>
        <button onClick={(e) => { e.stopPropagation(); navigator.clipboard?.writeText(r.code); toast.success("ID number copied"); }} aria-label="Copy ID" className="h-10 w-10 grid place-items-center rounded hover:bg-[var(--paper)]" data-testid={`copy-id-${r.code}-m`}><Copy className="h-4 w-4" /></button>
      </span>
      <span className="flex items-center gap-1"><span className="text-xs text-[var(--muted)]">Password</span> <PasswordCell r={r} sfx="-m" /></span>
    </div>
    <div className="flex items-center justify-between text-xs text-[var(--muted)]">
      <span>{r.tables} tables · {r.menu_items} menu items</span>
      <button onClick={(e) => { e.stopPropagation(); nav(`/admin/restaurants/${r.id}?tab=profile`); }} aria-label={`Edit ${r.name}`}
        className="h-10 px-4 rounded-full border border-[var(--line)] bg-white inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]" data-testid={`edit-restaurant-${r.code}-m`}>
        <Pencil className="h-3.5 w-3.5" /> Edit
      </button>
    </div>
  </div>
);

export default function AdminHome() {
  const nav = useNavigate();
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    const r = await adminApi.get("/admin/restaurants");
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
      <div className="rounded-2xl border border-[var(--line)] bg-white overflow-hidden">
        <div className="p-4 border-b border-[var(--line)] flex items-center gap-2">
          <Search className="h-4 w-4 text-[var(--muted)]" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or Restaurant ID" className="border-0 shadow-none focus-visible:ring-0" data-testid="restaurant-search-input" />
        </div>
        <div className="lg:hidden" data-testid="restaurant-cards">
          {filtered.map((r) => <RestaurantCard key={r.id} r={r} nav={nav} />)}
          {!filtered.length && <div className="px-5 py-14 text-center text-[var(--muted)]">No restaurants yet.</div>}
        </div>
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-[var(--muted)]">
              <tr>{["Restaurant", "ID number", "Password", "Status", "Tables", "Menu items", ""].map((h, i) => <th key={i} className="px-5 py-3 font-medium whitespace-nowrap">{h}</th>)}</tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} onClick={() => nav(`/admin/restaurants/${r.id}`)} data-testid={`restaurant-row-${r.code}`}
                  className="border-t border-[var(--line)] hover:bg-[var(--paper)] cursor-pointer transition-colors">
                  <td className="px-5 py-4"><div className="flex items-center gap-3"><Logo r={r} /><div><div className="font-semibold">{r.name}</div><div className="text-xs text-[var(--muted)]">{r.tagline}</div></div></div></td>
                  <td className="px-5 py-4 font-mono-d" data-testid={`restaurant-id-${r.code}`}>
                    <span className="flex items-center gap-2">
                      {r.code}
                      <button onClick={(e) => { e.stopPropagation(); navigator.clipboard?.writeText(r.code); toast.success("ID number copied"); }} className="p-1.5 rounded hover:bg-[var(--paper)]" data-testid={`copy-id-${r.code}`}><Copy className="h-4 w-4" /></button>
                    </span>
                  </td>
                  <td className="px-5 py-4"><PasswordCell r={r} /></td>
                  <td className="px-5 py-4"><Badge variant="outline" className={`capitalize ${RESTAURANT_STATUS[r.status]}`}>{r.status}</Badge></td>
                  <td className="px-5 py-4">{r.tables}</td>
                  <td className="px-5 py-4">{r.menu_items}</td>
                  <td className="px-5 py-4 text-right">
                    <button onClick={(e) => { e.stopPropagation(); nav(`/admin/restaurants/${r.id}?tab=profile`); }} aria-label={`Edit ${r.name}`}
                      className="h-9 px-3 rounded-full border border-[var(--line)] bg-white inline-flex items-center gap-1.5 text-xs font-semibold hover:bg-[var(--paper)]" data-testid={`edit-restaurant-${r.code}`}>
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </button>
                  </td>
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
