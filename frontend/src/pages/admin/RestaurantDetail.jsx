import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { adminApi } from "@/lib/api";
import { RESTAURANT_STATUS } from "@/lib/requestMeta";
import { Logo } from "./AdminHome";
import { ProfileTab } from "./ProfileTab";
import { MenuTab } from "./MenuTab";
import { TablesTab } from "./TablesTab";
import { StatusToggle } from "./StatusToggle";

export default function RestaurantDetail() {
  const { rid } = useParams();
  const [r, setR] = useState(null);
  const [params] = useSearchParams();
  const [tab, setTab] = useState(params.get("tab") || "menu");

  const load = useCallback(async () => {
    const { data } = await adminApi.get(`/admin/restaurants/${rid}`);
    setR(data);
  }, [rid]);

  useEffect(() => {
    load();
  }, [load]);

  if (!r) return <div className="text-[var(--muted)]">Loading…</div>;

  return (
    <div className="space-y-8">
      <Link to="/admin" className="inline-flex items-center gap-2 text-sm text-[var(--muted)] hover:text-[var(--ink)]" data-testid="back-to-restaurants">
        <ArrowLeft className="h-4 w-4" /> All restaurants
      </Link>
      <div className="flex flex-wrap items-center gap-5 rise">
        <Logo r={r} size="h-16 w-16" />
        <div className="flex-1 min-w-[12rem]">
          <h1 className="font-display font-semibold text-3xl sm:text-4xl" data-testid="restaurant-detail-name">{r.name}</h1>
          <div className="flex flex-wrap items-center gap-3 mt-2 text-sm text-[var(--muted)]">
            <span>Restaurant ID <span className="font-mono-d text-[var(--ink)] font-bold" data-testid="restaurant-detail-code">{r.code}</span></span>
            <Badge variant="outline" className={`capitalize ${RESTAURANT_STATUS[r.status]}`} data-testid="restaurant-detail-status">{r.status}</Badge>
            <span>{r.currency}</span>
          </div>
        </div>
        <StatusToggle r={r} onSaved={setR} />
        <a href="/restaurant/login" target="_blank" rel="noreferrer" className="text-sm inline-flex items-center gap-1 hover:text-[var(--accent)]" data-testid="open-restaurant-login-link">
          Restaurant Menu Login <ExternalLink className="h-3.5 w-3.5" />
        </a>
        <a href="/restaurant/login?next=/desk" target="_blank" rel="noreferrer" className="text-sm inline-flex items-center gap-1 hover:text-[var(--accent)]" data-testid="open-dashboard-login-link">
          Dashboard Login <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
      {r.status !== "active" && (
        <div className="rounded-2xl border border-[var(--ink)] bg-white p-4 text-sm" data-testid="restaurant-inactive-banner">
          This restaurant is <b>{r.status}</b>. Staff can't sign in and table menus are closed until you mark it active.
        </div>
      )}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="bg-white border border-[var(--line)] h-11 p-1 rounded-full">
          <TabsTrigger value="menu" className="rounded-full px-5" data-testid="tab-menu">Menu</TabsTrigger>
          <TabsTrigger value="tables" className="rounded-full px-5" data-testid="tab-tables">Tables</TabsTrigger>
          <TabsTrigger value="profile" className="rounded-full px-5" data-testid="tab-profile">Profile & account</TabsTrigger>
        </TabsList>
        <TabsContent value="menu" className="mt-6"><MenuTab r={r} /></TabsContent>
        <TabsContent value="tables" className="mt-6"><TablesTab r={r} /></TabsContent>
        <TabsContent value="profile" className="mt-6"><ProfileTab r={r} onSaved={setR} /></TabsContent>
      </Tabs>
    </div>
  );
}
