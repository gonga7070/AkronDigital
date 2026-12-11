import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { toast } from "sonner";
import { Sun, Moon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { adminApi, errMsg } from "@/lib/api";

const Card = ({ title, desc, children }) => (
  <div className="rounded-2xl border border-[var(--line)] bg-white p-6 space-y-5">
    <div>
      <h3 className="font-semibold text-xl">{title}</h3>
      {desc && <p className="text-sm text-[var(--muted)] mt-1">{desc}</p>}
    </div>
    {children}
  </div>
);

const Appearance = ({ theme, setTheme }) => (
  <Card title="Appearance" desc="Only changes how the owner console looks for you.">
    <div className="grid grid-cols-2 gap-3 max-w-md">
      {[["light", "Light mode", Sun], ["dark", "Dark mode", Moon]].map(([k, l, Icon]) => (
        <button key={k} onClick={() => setTheme(k)} data-testid={`owner-theme-${k}`}
          className={`h-20 rounded-xl border-2 flex flex-col items-center justify-center gap-1.5 font-semibold transition-colors ${theme === k ? "border-[var(--accent)]" : "border-[var(--line)]"}`}>
          <Icon className="h-5 w-5" /> {l}
        </button>
      ))}
    </div>
  </Card>
);

const Profile = ({ admin, setAdmin }) => {
  const [name, setName] = useState(admin.name || "");
  const save = async (e) => {
    e.preventDefault();
    try {
      const { data } = await adminApi.put("/admin/me", { name });
      setAdmin(data);
      toast.success("Name saved");
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  return (
    <Card title="Your profile">
      <form onSubmit={save} className="space-y-4 max-w-md" data-testid="owner-profile-form">
        <div className="space-y-2"><Label>Email</Label><Input value={admin.email} disabled /></div>
        <div className="space-y-2"><Label>Display name</Label><Input value={name} onChange={(e) => setName(e.target.value)} required data-testid="owner-name-input" /></div>
        <Button type="submit" className="rounded-full bg-[var(--accent)] hover:bg-[#9a4523] text-white" data-testid="owner-name-save-button">Save</Button>
      </form>
    </Card>
  );
};

const Password = () => {
  const [form, setForm] = useState({ current_password: "", new_password: "", confirm: "" });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault();
    if (form.new_password !== form.confirm) {
      toast.error("New passwords don't match");
      return;
    }
    try {
      await adminApi.post("/admin/change-password", { current_password: form.current_password, new_password: form.new_password });
      setForm({ current_password: "", new_password: "", confirm: "" });
      toast.success("Password changed");
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  return (
    <Card title="Change password" desc="At least 8 characters.">
      <form onSubmit={save} className="space-y-4 max-w-md" data-testid="owner-password-form">
        <div className="space-y-2"><Label>Current password</Label><Input type="password" required value={form.current_password} onChange={set("current_password")} data-testid="owner-current-password-input" /></div>
        <div className="space-y-2"><Label>New password</Label><Input type="password" required minLength={8} value={form.new_password} onChange={set("new_password")} data-testid="owner-new-password-input" /></div>
        <div className="space-y-2"><Label>Repeat new password</Label><Input type="password" required minLength={8} value={form.confirm} onChange={set("confirm")} data-testid="owner-confirm-password-input" /></div>
        <Button type="submit" className="rounded-full bg-[var(--accent)] hover:bg-[#9a4523] text-white" data-testid="owner-password-save-button">Change password</Button>
      </form>
    </Card>
  );
};

export default function OwnerSettings() {
  const { admin, setAdmin, theme, setTheme } = useOutletContext();
  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <div className="text-xs uppercase tracking-[0.2em] text-[var(--accent)] font-semibold">Owner console</div>
        <h1 className="font-semibold text-4xl mt-2">Settings</h1>
      </div>
      <Appearance theme={theme} setTheme={setTheme} />
      <Profile admin={admin} setAdmin={setAdmin} />
      <Password />
    </div>
  );
}
