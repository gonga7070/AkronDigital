import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { adminApi } from "@/lib/api";
import { RESTAURANT_STATUS } from "@/lib/requestMeta";
import { Logo } from "./AdminHome";
import { ProfileTab } from "./ProfileTab";
import { MenuTab } from "./MenuTab";
import { DevicesTab } from "./DevicesTab";

export default function RestaurantDetail() {
  const { rid } = useParams();
  const [r, setR] = useState(null);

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
        <div className="flex-1 min-w-0">
          <h1 className="font-display font-semibold text-3xl sm:text-4xl" data-testid="restaurant-detail-name">{r.name}</h1>
          <div className="flex flex-wrap items-center gap-3 mt-2 text-sm text-[var(--muted)]">
            <span>Restaurant ID <span className="font-mono-d text-[var(--ink)] font-bold" data-testid="restaurant-detail-code">{r.code}</span></span>
            <Badge variant="outline" className={`capitalize ${RESTAURANT_STATUS[r.status]}`} data-testid="restaurant-detail-status">{r.status}</Badge>
            <span>{r.currency}</span>
          </div>
        </div>
        <a href="/restaurant/login" target="_blank" rel="noreferrer" className="text-sm inline-flex items-center gap-1 hover:text-[var(--accent)]" data-testid="open-restaurant-login-link">
          Restaurant login <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
      <Tabs defaultValue="menu">
        <TabsList className="bg-white border border-[var(--line)] h-11 p-1 rounded-full">
          <TabsTrigger value="menu" className="rounded-full px-5" data-testid="tab-menu">Menu</TabsTrigger>
          <TabsTrigger value="devices" className="rounded-full px-5" data-testid="tab-devices">Tables & iPads</TabsTrigger>
          <TabsTrigger value="profile" className="rounded-full px-5" data-testid="tab-profile">Profile & account</TabsTrigger>
        </TabsList>
        <TabsContent value="menu" className="mt-6"><MenuTab r={r} /></TabsContent>
        <TabsContent value="devices" className="mt-6"><DevicesTab r={r} /></TabsContent>
        <TabsContent value="profile" className="mt-6"><ProfileTab r={r} onSaved={setR} /></TabsContent>
      </Tabs>
    </div>
  );
}
