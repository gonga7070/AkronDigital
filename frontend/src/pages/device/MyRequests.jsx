import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { clock } from "@/lib/api";
import { CATEGORIES, STATUS } from "@/lib/requestMeta";


const Progress = ({ status }) => {
  if (status === "cancelled") return <div className="text-sm text-[var(--muted)]">This request was cancelled.</div>;
  const done = status === "completed";
  return (
    <div className="flex gap-1.5 mt-3">
      {["Waiting", "Delivered"].map((l, i) => (
        <div key={l} className="flex-1">
          <div className={`h-1.5 rounded-full ${i === 0 || done ? "bg-[var(--ink)]" : "bg-[var(--line)]"}`} />
          <div className={`text-[11px] mt-1.5 ${i === 0 || done ? "text-[var(--ink)] font-semibold" : "text-[var(--muted)]"}`}>{l}</div>
        </div>
      ))}
    </div>
  );
};

export const MyRequests = ({ open, onOpenChange, reqs }) => (
  <Sheet open={open} onOpenChange={onOpenChange}>
    <SheetContent className="kiosk w-full sm:max-w-md bg-[#faf8f3] overflow-y-auto" data-testid="my-requests-sheet">
      <SheetHeader>
        <SheetTitle className="font-serif-d text-3xl font-normal">My requests</SheetTitle>
        <SheetDescription>Updates appear here as staff respond.</SheetDescription>
      </SheetHeader>
      <div className="space-y-3 mt-6">
        {reqs.map((r) => {
          const M = CATEGORIES[r.category] || CATEGORIES.custom;
          return (
            <div key={r.id} className="rounded-2xl bg-white border border-[var(--line)] p-4" data-testid={`my-request-${r.id}`}>
              <div className="flex items-start gap-3">
                <M.icon className="h-5 w-5 mt-0.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold leading-snug">{r.title}</div>
                  <div className="text-xs text-[var(--muted)] mt-0.5">{clock(r.created_at)}</div>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full border font-semibold ${STATUS[r.status].chip}`} data-testid={`my-request-status-${r.id}`}>{STATUS[r.status].label}</span>
              </div>
              <Progress status={r.status} />
            </div>
          );
        })}
        {!reqs.length && <p className="text-[var(--muted)] py-10 text-center">No requests yet.</p>}
      </div>
    </SheetContent>
  </Sheet>
);
