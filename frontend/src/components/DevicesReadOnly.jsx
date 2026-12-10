import { Tablet, MonitorSmartphone } from "lucide-react";

const Status = ({ d }) => {
  const label = !d.paired ? "Not paired" : d.online ? "Online" : "Offline";
  const color = !d.paired ? "bg-stone-300" : d.online ? "bg-emerald-500" : "bg-red-400";
  return <span className="flex items-center gap-2 text-sm"><span className={`h-2.5 w-2.5 rounded-full ${color}`} />{label}</span>;
};

export const DevicesReadOnly = ({ tables, devices }) => {
  const staff = devices.filter((d) => d.kind === "staff");
  return (
    <div className="space-y-6" data-testid="devices-readonly">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {tables.map((t) => {
          const d = devices.find((x) => x.table_id === t.id);
          return (
            <div key={t.id} className="rounded-2xl bg-white border border-[var(--line)] p-5" data-testid={`rest-table-card-${t.number}`}>
              <div className="flex items-center justify-between">
                <span className="font-display font-semibold text-2xl">Table {t.number}</span>
                <Tablet className="h-5 w-5 text-[var(--muted)]" />
              </div>
              <div className="mt-4">{d ? <Status d={d} /> : <span className="text-sm text-[var(--muted)]">No iPad assigned</span>}</div>
            </div>
          );
        })}
      </div>
      {staff.map((d) => (
        <div key={d.id} className="rounded-2xl bg-[var(--ink)] text-white p-5 flex items-center gap-4">
          <MonitorSmartphone className="h-6 w-6" />
          <span className="flex-1 font-semibold">{d.label}</span>
          <Status d={d} />
        </div>
      ))}
    </div>
  );
};
