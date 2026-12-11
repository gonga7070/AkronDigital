import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { errMsg } from "@/lib/api";

export const TableLockDialog = ({ open, onOpenChange, api, tables, current, onPicked }) => {
  const [code, setCode] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setCode("");
      setUnlocked(false);
    }
  }, [open]);

  const verify = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/staff/verify-code", { restaurant_code: code });
      toast.dismiss();
      setUnlocked(true);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="kiosk sm:max-w-md" data-testid="table-lock-dialog">
        <DialogHeader>
          <DialogTitle className="text-2xl">{unlocked ? "Choose the table" : "Staff only"}</DialogTitle>
          <DialogDescription>{unlocked ? "This menu will send orders for the table you pick." : "Enter the Restaurant ID to set or change the table."}</DialogDescription>
        </DialogHeader>
        {!unlocked ? (
          <form onSubmit={verify} className="space-y-4">
            <Input type="password" inputMode="numeric" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Restaurant ID"
              className="h-14 text-center font-mono-d text-2xl tracking-[0.4em]" data-testid="table-lock-code-input" />
            <Button type="submit" disabled={busy || !code} className="w-full h-12 rounded-full bg-[var(--ink)]" data-testid="table-lock-submit-button">Unlock</Button>
          </form>
        ) : (
          <div className="grid grid-cols-3 gap-3 max-h-[50vh] overflow-y-auto">
            {tables.map((t) => (
              <button key={t.id} onClick={() => { onPicked(t.id); onOpenChange(false); }} data-testid={`pick-table-${t.number}`}
                className={`h-16 rounded-xl border font-semibold text-lg ${current === t.id ? "bg-[var(--ink)] text-white border-transparent" : "bg-white border-[var(--line)]"}`}>
                {t.number}
              </button>
            ))}
            {!tables.length && <p className="col-span-3 text-sm text-[var(--muted)]">No tables yet. Ask your platform provider to add them.</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
