import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { errMsg } from "@/lib/api";

export const TableLockDialog = ({ open, onOpenChange, api, tables, onPicked }) => {
  const [code, setCode] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [num, setNum] = useState("");

  useEffect(() => {
    if (open) {
      setCode("");
      setNum("");
      setUnlocked(false);
    }
  }, [open]);

  const pick = (e) => {
    e.preventDefault();
    const t = tables.find((x) => x.number.toLowerCase() === num.trim().toLowerCase());
    if (!t) {
      toast.error(`There is no table ${num.trim()}`);
      return;
    }
    toast.dismiss();
    onPicked(t.id);
    onOpenChange(false);
  };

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
          <DialogTitle className="text-2xl">{unlocked ? "Enter the table number" : "Staff only"}</DialogTitle>
          <DialogDescription>{unlocked ? "Orders from this menu will go to the table you type." : "Enter the Restaurant ID to set or change the table."}</DialogDescription>
        </DialogHeader>
        {!unlocked ? (
          <form onSubmit={verify} className="space-y-4">
            <Input type="password" inputMode="numeric" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Restaurant ID"
              className="h-14 text-center font-mono-d text-2xl tracking-[0.4em]" data-testid="table-lock-code-input" />
            <Button type="submit" disabled={busy || !code} className="w-full h-12 rounded-full bg-[var(--accent)] hover:bg-[#9a4523] text-white" data-testid="table-lock-submit-button">Unlock</Button>
          </form>
        ) : (
          <form onSubmit={pick} className="space-y-4">
            <Input autoFocus inputMode="numeric" autoComplete="off" value={num} onChange={(e) => setNum(e.target.value)} placeholder="Table number"
              className="h-14 text-center text-2xl font-semibold" data-testid="table-number-input" />
            <Button type="submit" disabled={!num.trim()} className="w-full h-12 rounded-full bg-[var(--accent)] hover:bg-[#9a4523] text-white" data-testid="table-number-submit-button">Set table</Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};
