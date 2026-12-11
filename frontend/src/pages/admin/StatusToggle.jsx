import { useState } from "react";
import { toast } from "sonner";
import { Power } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { adminApi, errMsg } from "@/lib/api";

export const StatusToggle = ({ r, onSaved, testid = "restaurant-status-toggle" }) => {
  const [open, setOpen] = useState(false);
  const active = r.status === "active";
  const next = active ? "inactive" : "active";
  const save = async () => {
    try {
      const { data } = await adminApi.put(`/admin/restaurants/${r.id}`, { status: next });
      onSaved(data);
      toast.success(next === "active" ? `${r.name} is active again` : `${r.name} is now inactive`);
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  return (
    <>
      <button onClick={() => setOpen(true)} data-testid={testid}
        className={`h-11 px-5 rounded-full border inline-flex items-center gap-2 text-sm font-semibold transition-colors ${active ? "border-[var(--line)] bg-white hover:bg-[var(--paper)]" : "border-[var(--ink)] bg-[var(--ink)] text-white hover:bg-black"}`}>
        <Power className="h-4 w-4" /> {active ? "Mark inactive" : "Mark active"}
      </button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent data-testid="status-confirm-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>{active ? `Make ${r.name} inactive?` : `Make ${r.name} active?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {active
                ? "Staff are signed out right away. The Order Desk and table menus stop working until you mark the restaurant active again. Menus, tables and order history are kept."
                : "Staff can sign in again and the Order Desk and table menus start working."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="status-confirm-cancel">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={save} data-testid="status-confirm-ok">{active ? "Mark inactive" : "Mark active"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
