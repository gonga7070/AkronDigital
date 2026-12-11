import { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { adminApi, errMsg, CURRENCIES } from "@/lib/api";
import { CredentialsDialog } from "@/components/CredentialsDialog";
import { CategoryPicker, PRESET_CATEGORIES } from "./CategoryPicker";
import { ImageUpload } from "@/components/ImageUpload";

const empty = { name: "", tagline: "", currency: "CAD", brand_color: "#B4532A", table_count: "10", logo_url: "" };

export const CreateRestaurantDialog = ({ open, onOpenChange, onCreated }) => {
  const [form, setForm] = useState(empty);
  const [cats, setCats] = useState(PRESET_CATEGORIES);
  const [busy, setBusy] = useState(false);
  const [creds, setCreds] = useState(null);
  const [created, setCreated] = useState(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target ? e.target.value : e });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const categories = cats.filter((c) => c.on).map(({ name, kind }) => ({ name, kind }));
      const { data } = await adminApi.post("/admin/restaurants", { ...form, table_count: Number(form.table_count) || 0, categories });
      setCreated(data.restaurant);
      setCreds(data.credentials);
      setForm(empty);
      setCats(PRESET_CATEGORIES);
      onOpenChange(false);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">New restaurant</DialogTitle>
            <DialogDescription>A unique Restaurant ID and password are generated for you.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4" data-testid="create-restaurant-form">
            <div className="space-y-2"><Label>Restaurant name</Label><Input required value={form.name} onChange={set("name")} data-testid="create-restaurant-name-input" /></div>
            <div className="space-y-2"><Label>Tagline</Label><Input value={form.tagline} onChange={set("tagline")} placeholder="e.g. Coastal kitchen & bar" data-testid="create-restaurant-tagline-input" /></div>
            <div className="flex items-center gap-4">
              <ImageUpload value={form.logo_url} onChange={set("logo_url")} testid="create-restaurant-logo" className="h-20 w-20" />
              <div className="text-sm text-[var(--muted)]"><span className="font-medium text-[var(--ink)]">Logo (optional)</span><br />If you skip it, no logo is shown.</div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2"><Label>Currency</Label>
                <Select value={form.currency} onValueChange={set("currency")}>
                  <SelectTrigger data-testid="create-restaurant-currency-select"><SelectValue /></SelectTrigger>
                  <SelectContent>{CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2"><Label>Number of tables</Label>
              <Input type="number" min="0" max="300" required value={form.table_count} onChange={set("table_count")} data-testid="create-restaurant-tables-input" />
              <p className="text-xs text-[var(--muted)]">Tables 1 to this number are created. Staff pick from them on the menu.</p>
            </div>
            <CategoryPicker cats={cats} setCats={setCats} />
            <Button type="submit" disabled={busy} className="w-full rounded-full h-11 bg-[var(--ink)] hover:bg-black" data-testid="create-restaurant-submit-button">
              {busy ? "Creating…" : "Create restaurant"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <CredentialsDialog creds={creds} onClose={() => { setCreds(null); if (created) onCreated(created); }} title="Restaurant created" />
    </>
  );
};
