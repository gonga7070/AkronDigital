import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { adminApi, errMsg } from "@/lib/api";

export const CredentialsEditor = ({ r, onSaved }) => {
  const [code, setCode] = useState(r.code);
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [taken, setTaken] = useState(false);
  const codeOk = /^\d{6,12}$/.test(code);
  useEffect(() => {
    setTaken(false);
    if (!codeOk || code === r.code) return;
    const t = setTimeout(() => {
      adminApi.get(`/admin/restaurants/${r.id}/code-available`, { params: { code } })
        .then(({ data }) => setTaken(!data.available)).catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [code, codeOk, r.id, r.code]);
  const pwOk = pw === "" || pw.length >= 10;
  const changed = code !== r.code || pw !== "";
  const save = async () => {
    if (pw && !window.confirm("Change the password? The restaurant is signed out and must use the new password.")) return;
    setBusy(true);
    try {
      const body = { ...(code !== r.code && { code }), ...(pw && { password: pw }) };
      const { data } = await adminApi.put(`/admin/restaurants/${r.id}/credentials`, body);
      onSaved(data);
      setPw("");
      toast.success("Sign-in details updated");
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3" data-testid="credentials-editor">
      <div className="space-y-2">
        <Label htmlFor="cred-code">ID number</Label>
        <Input id="cred-code" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} maxLength={12} className="font-mono-d" data-testid="cred-code-input" />
        {!codeOk && <p className="text-xs text-red-600" data-testid="cred-code-error">Use 6 to 12 digits.</p>}
        {codeOk && taken && <p className="text-xs text-red-600" data-testid="cred-code-taken">That ID number is already used by another restaurant.</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="cred-pw">New password</Label>
        <div className="relative">
          <Input id="cred-pw" type={show ? "text" : "password"} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Leave empty to keep current" className="pr-11" data-testid="cred-password-input" />
          <button type="button" onClick={() => setShow(!show)} aria-label="Show password" className="absolute right-1 top-1/2 -translate-y-1/2 h-9 w-9 grid place-items-center text-[var(--muted)]" data-testid="cred-password-toggle">
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <p className={`text-xs ${pwOk ? "text-[var(--muted)]" : "text-red-600"}`} data-testid="cred-password-hint">At least 10 characters{pw ? ` (${pw.length}/10)` : ""}.</p>
      </div>
      <Button className="w-full rounded-full" disabled={!changed || !codeOk || taken || !pwOk || busy} onClick={save} data-testid="cred-save-button">
        {busy ? "Saving…" : "Save sign-in details"}
      </Button>
    </div>
  );
};
