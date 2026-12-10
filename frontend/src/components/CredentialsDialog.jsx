import { Copy, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const Row = ({ label, value, id }) => (
  <div className="flex items-center justify-between rounded-xl bg-[var(--paper)] px-4 py-3">
    <div className="min-w-0">
      <div className="text-[11px] uppercase tracking-[0.15em] text-[var(--muted)]">{label}</div>
      <div className="font-mono-d font-bold text-lg break-all" data-testid={id}>{value}</div>
    </div>
    <button onClick={() => { navigator.clipboard?.writeText(value); toast.success("Copied"); }} className="p-2 hover:bg-white rounded-lg" data-testid={`${id}-copy`}>
      <Copy className="h-4 w-4" />
    </button>
  </div>
);

export const CredentialsDialog = ({ creds, onClose, title }) => {
  const loginUrl = `${window.location.origin}/restaurant/login`;
  const all = creds ? `Login: ${loginUrl}\nRestaurant ID: ${creds.restaurant_code}\nPassword: ${creds.password}` : "";
  return (
    <Dialog open={!!creds} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md" data-testid="credentials-dialog">
        <DialogHeader>
          <div className="h-11 w-11 rounded-full bg-[var(--accent)]/10 grid place-items-center mb-2"><KeyRound className="h-5 w-5 text-[var(--accent)]" /></div>
          <DialogTitle className="font-display text-2xl">{title}</DialogTitle>
          <DialogDescription>Share these with the restaurant. The password is shown only once — reset it anytime.</DialogDescription>
        </DialogHeader>
        {creds && (
          <div className="space-y-3">
            <Row label="Login page" value={loginUrl} id="cred-login-url" />
            <Row label="Restaurant ID" value={creds.restaurant_code} id="cred-restaurant-id" />
            <Row label="Password" value={creds.password} id="cred-password" />
            <div className="flex gap-3 pt-2">
              <Button variant="outline" className="flex-1 rounded-full" onClick={() => { navigator.clipboard?.writeText(all); toast.success("All details copied"); }} data-testid="cred-copy-all">Copy all</Button>
              <Button className="flex-1 rounded-full bg-[var(--ink)] hover:bg-black" onClick={onClose} data-testid="cred-done-button">Done</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
