import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { LoginShell } from "@/components/LoginShell";
import { QuickEnter } from "@/components/QuickEnter";
import { publicApi, setToken, errMsg } from "@/lib/api";

export default function AdminLogin() {
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await publicApi.post("/auth/admin/login", { email, password });
      setToken("admin", data.token);
      nav("/admin");
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <LoginShell eyebrow="Owner console" title="Welcome back" subtitle="Sign in to manage every restaurant on your platform.">
      <form onSubmit={submit} className="space-y-5" data-testid="admin-login-form">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-12 bg-white" data-testid="admin-login-email-input" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pw">Password</Label>
          <Input id="pw" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 bg-white" data-testid="admin-login-password-input" />
        </div>
        <Button type="submit" disabled={busy} className="w-full h-12 rounded-full bg-[var(--ink)] hover:bg-black" data-testid="admin-login-submit-button">
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      <QuickEnter kind="admin" onDone={() => nav("/admin")} testid="admin-quick-enter-button" />
    </LoginShell>
  );
}
