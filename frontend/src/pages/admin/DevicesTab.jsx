import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, RefreshCw, Trash2, X, Tablet, MonitorSmartphone } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { adminApi, errMsg } from "@/lib/api";

export const parseTables = (s) => s.split(",").flatMap((part) => {
  const m = part.trim().match(/^(\d+)\s*-\s*(\d+)$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return b >= a && b - a < 200 ? Array.from({ length: b - a + 1 }, (_, i) => String(a + i)) : [];
  }
  return part.trim() ? [part.trim()] : [];
});

const TablesCard = ({ rid, tables, devices, reload }) => {
  const [input, setInput] = useState("");
  const add = async (e) => {
    e.preventDefault();
    const numbers = parseTables(input);
    if (!numbers.length) return;
    try {
      const { data } = await adminApi.post(`/admin/restaurants/${rid}/tables`, { numbers });
      toast.success(`${data.created.length} table(s) added`);
      setInput("");
      reload();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  const remove = async (t) => {
    try {
      await adminApi.delete(`/admin/tables/${t.id}`);
      reload();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  const bulkDevices = async () => {
    const free = tables.filter((t) => !devices.some((d) => d.table_id === t.id));
    for (const t of free) {
      await adminApi.post(`/admin/restaurants/${rid}/devices`, { kind: "customer", table_id: t.id, label: `Table ${t.number} iPad` });
    }
    toast.success(`${free.length} iPad(s) registered`);
    reload();
  };
  return (
    <div className="rounded-2xl border border-[var(--line)] bg-white p-6 space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="font-display font-semibold text-xl">Tables <span className="text-[var(--muted)] font-normal text-base">({tables.length})</span></h3>
        <Button variant="outline" size="sm" className="rounded-full" onClick={bulkDevices} data-testid="register-ipads-all-tables-button">Register iPads for all free tables</Button>
      </div>
      <div className="flex flex-wrap gap-2" data-testid="tables-list">
        {tables.map((t) => (
          <span key={t.id} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] pl-3 pr-1.5 py-1 text-sm" data-testid={`table-chip-${t.number}`}>
            Table <b>{t.number}</b>
            <button onClick={() => remove(t)} className="p-0.5 rounded-full hover:bg-[var(--paper)]" data-testid={`delete-table-${t.number}`}><X className="h-3.5 w-3.5" /></button>
          </span>
        ))}
      </div>
      <form onSubmit={add} className="flex gap-2">
        <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Add tables: 1-12, 14, Patio 1" data-testid="add-tables-input" />
        <Button type="submit" className="bg-[var(--ink)]" data-testid="add-tables-button"><Plus className="h-4 w-4 mr-1" /> Add</Button>
      </form>
    </div>
  );
};

const RegisterDevice = ({ rid, tables, devices, reload }) => {
  const [kind, setKind] = useState("customer");
  const [tableId, setTableId] = useState("");
  const free = tables.filter((t) => !devices.some((d) => d.table_id === t.id));
  const add = async () => {
    try {
      const t = tables.find((x) => x.id === tableId);
      await adminApi.post(`/admin/restaurants/${rid}/devices`, { kind, table_id: kind === "customer" ? tableId : null,
        label: kind === "staff" ? "Staff iPad" : `Table ${t?.number} iPad` });
      setTableId("");
      reload();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  return (
    <div className="flex flex-wrap gap-2 items-center">
      <Select value={kind} onValueChange={setKind}>
        <SelectTrigger className="w-44" data-testid="device-kind-select"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="customer">Table iPad</SelectItem><SelectItem value="staff">Staff iPad</SelectItem></SelectContent>
      </Select>
      {kind === "customer" && (
        <Select value={tableId} onValueChange={setTableId}>
          <SelectTrigger className="w-40" data-testid="device-table-select"><SelectValue placeholder="Choose table" /></SelectTrigger>
          <SelectContent>{free.map((t) => <SelectItem key={t.id} value={t.id}>Table {t.number}</SelectItem>)}</SelectContent>
        </Select>
      )}
      <Button onClick={add} disabled={kind === "customer" && !tableId} className="rounded-full bg-[var(--accent)] hover:bg-[#9a4523]" data-testid="register-device-button">
        <Plus className="h-4 w-4 mr-1" /> Register iPad
      </Button>
    </div>
  );
};

const DeviceRow = ({ d, tables, reload }) => {
  const table = tables.find((t) => t.id === d.table_id);
  const act = async (fn) => {
    try {
      await fn();
      reload();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-4 p-4 border-t border-[var(--line)]" data-testid={`device-row-${d.id}`}>
      <div className="h-10 w-10 rounded-lg bg-[var(--paper)] grid place-items-center">{d.kind === "staff" ? <MonitorSmartphone className="h-5 w-5" /> : <Tablet className="h-5 w-5" />}</div>
      <div className="flex-1 min-w-[160px]">
        <div className="font-semibold">{d.label}</div>
        <div className="text-xs text-[var(--muted)]">{d.kind === "staff" ? "Receives all requests" : `Table ${table?.number ?? "?"}`} · ID <span className="font-mono-d">{d.id.slice(0, 8)}</span></div>
      </div>
      {d.paired ? (
        <span className="flex items-center gap-2 text-sm" data-testid={`device-status-${d.id}`}>
          <span className={`h-2.5 w-2.5 rounded-full ${d.online ? "bg-emerald-500" : "bg-stone-300"}`} />{d.online ? "Online" : "Offline"}
        </span>
      ) : (
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-[0.15em] text-[var(--muted)]">Pairing code</div>
          <div className="font-mono-d font-bold text-xl tracking-[0.2em]" data-testid={`device-pair-code-${d.id}`}>{d.pair_code}</div>
        </div>
      )}
      {d.status === "disabled" && <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">Disabled</Badge>}
      <div className="flex gap-1">
        <Button variant="ghost" size="sm" onClick={() => act(() => adminApi.post(`/admin/devices/${d.id}/new-code`))} data-testid={`device-new-code-${d.id}`}><RefreshCw className="h-3.5 w-3.5 mr-1" />New code</Button>
        <Button variant="ghost" size="sm" onClick={() => act(() => adminApi.put(`/admin/devices/${d.id}`, { status: d.status === "active" ? "disabled" : "active" }))} data-testid={`device-toggle-${d.id}`}>
          {d.status === "active" ? "Disable" : "Enable"}
        </Button>
        <Button variant="ghost" size="sm" className="text-red-700" onClick={() => window.confirm("Remove this iPad?") && act(() => adminApi.delete(`/admin/devices/${d.id}`))} data-testid={`device-delete-${d.id}`}><Trash2 className="h-3.5 w-3.5" /></Button>
      </div>
    </div>
  );
};

const SetupGuide = () => (
  <div className="rounded-2xl bg-[var(--ink)] text-stone-300 p-6 space-y-3 text-sm">
    <h3 className="font-display font-semibold text-xl text-white">Setting up an iPad</h3>
    <ol className="list-decimal pl-5 space-y-2">
      <li>In Safari, open <span className="font-mono-d text-white">{window.location.origin}/device</span></li>
      <li>Enter the 6-character pairing code shown here. Codes work once.</li>
      <li>Tap Share → <b className="text-white">Add to Home Screen</b>, then open it from the home screen for full-screen mode.</li>
      <li>Lock it: Settings → Accessibility → <b className="text-white">Guided Access</b> → on, set a passcode. Open the app and triple-click the side/home button to start.</li>
      <li>"New code" unpairs the current iPad immediately.</li>
    </ol>
  </div>
);

export const DevicesTab = ({ r }) => {
  const [data, setData] = useState({ tables: [], devices: [] });
  const load = useCallback(async () => {
    const res = await adminApi.get(`/admin/restaurants/${r.id}/setup`);
    setData(res.data);
  }, [r.id]);
  useEffect(() => {
    load();
    const id = setInterval(load, 20000);
    return () => {
      clearInterval(id);
    };
  }, [load]);

  return (
    <div className="grid xl:grid-cols-[1fr_380px] gap-6">
      <div className="space-y-6">
        <TablesCard rid={r.id} tables={data.tables} devices={data.devices} reload={load} />
        <div className="rounded-2xl border border-[var(--line)] bg-white">
          <div className="p-6 flex flex-wrap items-center justify-between gap-4">
            <h3 className="font-display font-semibold text-xl">iPads <span className="text-[var(--muted)] font-normal text-base">({data.devices.length})</span></h3>
            <RegisterDevice rid={r.id} tables={data.tables} devices={data.devices} reload={load} />
          </div>
          {data.devices.map((d) => <DeviceRow key={d.id} d={d} tables={data.tables} reload={load} />)}
        </div>
      </div>
      <SetupGuide />
    </div>
  );
};
