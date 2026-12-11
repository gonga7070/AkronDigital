import { useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ImageUpload } from "@/components/ImageUpload";
import { CredentialsDialog } from "@/components/CredentialsDialog";
import { DeleteRestaurant } from "./DeleteRestaurant";
import { adminApi, errMsg, CURRENCIES } from "@/lib/api";

const FIELDS = [["name", "Restaurant name"], ["tagline", "Tagline"], ["address", "Address"], ["phone", "Phone"], ["contact_email", "Contact email"]];

const AccountCard = ({ r, onSaved }) => {
  const [creds, setCreds] = useState(null);
  const setStatus = async (status) => {
    try {
      const { data } = await adminApi.put(`/admin/restaurants/${r.id}`, { status });
      onSaved(data);
      toast.success(`Account is now ${status}`);
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  const setTheme = async (menu_theme) => {
    try {
      const { data } = await adminApi.put(`/admin/restaurants/${r.id}`, { menu_theme });
      onSaved(data);
      toast.success(menu_theme === "dark" ? "Menu set to dark mode" : "Menu set to light mode");
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  const reset = async () => {
    if (!window.confirm("Generate a new password? The old one stops working and the restaurant is signed out.")) return;
    try {
      const { data } = await adminApi.post(`/admin/restaurants/${r.id}/reset-password`);
      setCreds(data);
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  return (
    <div className="rounded-2xl border border-[var(--line)] bg-white p-6 space-y-6">
      <h3 className="font-display font-semibold text-xl">Account</h3>
      <div className="space-y-2">
        <Label>Status</Label>
        <Select value={r.status} onValueChange={setStatus}>
          <SelectTrigger data-testid="restaurant-status-select"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
            <SelectItem value="suspended">Suspended</SelectItem>
          </SelectContent>
        </Select>
        <p className="text-xs text-[var(--muted)]">Inactive or suspended accounts can't sign in and their iPads stop working.</p>
      </div>
      <div className="space-y-2">
        <Label>Menu appearance</Label>
        <Select value={r.menu_theme || "light"} onValueChange={setTheme}>
          <SelectTrigger data-testid="menu-theme-select"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="light">Light mode</SelectItem>
            <SelectItem value="dark">Dark mode</SelectItem>
          </SelectContent>
        </Select>
        <p className="text-xs text-[var(--muted)]">Used on the table iPads and the restaurant dashboard menu.</p>
      </div>
      <div className="space-y-2">
        <Label>Password</Label>
        <Button variant="outline" className="w-full rounded-full" onClick={reset} data-testid="reset-password-button">Reset password</Button>
      </div>
      <CredentialsDialog creds={creds} onClose={() => setCreds(null)} title="New password generated" />
      <DeleteRestaurant r={r} />
    </div>
  );
};

export const ProfileTab = ({ r, onSaved }) => {
  const [form, setForm] = useState({ ...r });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e?.target ? e.target.value : e });

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { name, tagline, address, phone, contact_email, currency, brand_color, logo_url } = form;
      const { data } = await adminApi.put(`/admin/restaurants/${r.id}`, { name, tagline, address, phone, contact_email, currency, brand_color, logo_url });
      onSaved(data);
      toast.success("Restaurant saved");
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-[1fr_340px] gap-6">
      <form onSubmit={save} className="rounded-2xl border border-[var(--line)] bg-white p-6 space-y-6" data-testid="restaurant-profile-form">
        <h3 className="font-display font-semibold text-xl">Branding & details</h3>
        <div className="flex items-center gap-5">
          <ImageUpload value={form.logo_url} onChange={set("logo_url")} testid="logo-upload" className="h-24 w-24" />
          <div className="text-sm text-[var(--muted)]">Logo shown on table iPads and the staff dashboard. Square images work best.</div>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          {FIELDS.map(([k, label]) => (
            <div key={k} className="space-y-2"><Label>{label}</Label><Input value={form[k] || ""} onChange={set(k)} required={k === "name"} data-testid={`profile-${k}-input`} /></div>
          ))}
          <div className="space-y-2"><Label>Currency</Label>
            <Select value={form.currency} onValueChange={set("currency")}>
              <SelectTrigger data-testid="profile-currency-select"><SelectValue /></SelectTrigger>
              <SelectContent>{CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-2"><Label>Brand colour</Label><Input type="color" value={form.brand_color} onChange={set("brand_color")} className="h-10 p-1" data-testid="profile-color-input" /></div>
        </div>
        <Button type="submit" disabled={busy} className="rounded-full px-6 bg-[var(--ink)] hover:bg-black" data-testid="profile-save-button">{busy ? "Saving…" : "Save changes"}</Button>
      </form>
      <AccountCard r={r} onSaved={(d) => { onSaved(d); setForm((f) => ({ ...f, status: d.status })); }} />
    </div>
  );
};
