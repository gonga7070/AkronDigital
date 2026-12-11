import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, UserRound } from "lucide-react";
import { errMsg } from "@/lib/api";

const TableChips = ({ tables, picked, owners, onToggle, dark, wid }) => (
  <div className="flex flex-wrap gap-2">
    {tables.map((t) => {
      const on = picked.includes(t.id);
      const other = !on && owners[t.id];
      return (
        <button key={t.id} onClick={() => onToggle(t.id)} data-testid={`waiter-${wid}-table-${t.number}`} title={other ? `Now with ${other}` : ""}
          className={`h-11 min-w-11 px-3 rounded-lg border text-sm font-semibold tabular-nums transition-[background-color,color,transform] active:scale-95 ${on
            ? (dark ? "bg-[#3a3a40] text-white border-white/20" : "bg-white text-[#18181b] border-[#18181b]")
            : other ? "opacity-35 border-transparent" : (dark ? "border-white/10 text-stone-400" : "border-[var(--line)] text-[var(--muted)]")}`}>
          {t.number}
        </button>
      );
    })}
  </div>
);

const WaiterRow = ({ api, waiter, tables, owners, onChanged, dark }) => {
  const [name, setName] = useState(waiter?.name || "");
  const [picked, setPicked] = useState(waiter?.table_ids || []);
  const [busy, setBusy] = useState(false);
  const wid = waiter?.id || "new";
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const dirty = !waiter || name !== waiter.name || picked.join() !== waiter.table_ids.join();

  const save = async () => {
    if (!name.trim()) return toast.error("Enter the waiter's name");
    setBusy(true);
    try {
      const body = { name: name.trim(), table_ids: picked };
      if (waiter) await api.put(`/staff/waiters/${waiter.id}`, body);
      else await api.post("/staff/waiters", body);
      toast.success(`${name.trim()} saved`);
      if (!waiter) { setName(""); setPicked([]); }
      onChanged();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    try {
      await api.delete(`/staff/waiters/${waiter.id}`);
      toast.success(`${waiter.name} removed`);
      onChanged();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const card = dark ? "bg-[#1c1d19] border-white/15" : "bg-white border-[var(--line)]";
  return (
    <div className={`rounded-lg border p-4 space-y-3 ${card}`} data-testid={`waiter-row-${wid}`}>
      <div className="flex items-center gap-3">
        <UserRound className="h-5 w-5 opacity-60 shrink-0" />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={waiter ? "" : "Waiter name"} maxLength={60}
          className={`flex-1 min-w-0 h-11 px-3 rounded-lg border bg-transparent font-semibold outline-none ${dark ? "border-white/15" : "border-[var(--line)]"}`}
          data-testid={`waiter-${wid}-name-input`} />
        <button onClick={save} disabled={busy || !dirty} data-testid={`waiter-${wid}-save-button`}
          className={`h-11 px-5 rounded-full border text-sm font-semibold transition-[opacity,transform] active:scale-95 disabled:opacity-40 ${dark ? "bg-[#2a2a2e] text-white border-white/15" : "bg-white text-[#18181b] border-[var(--line)]"}`}>
          {waiter ? "Save" : <span className="flex items-center gap-1.5"><Plus className="h-4 w-4" /> Add waiter</span>}
        </button>
        {waiter && (
          <button onClick={remove} aria-label={`Remove ${waiter.name}`} data-testid={`waiter-${wid}-delete-button`}
            className="h-11 w-11 rounded-full grid place-items-center opacity-50 hover:opacity-100 hover:text-red-600 transition-opacity">
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
      <TableChips tables={tables} picked={picked} owners={owners} onToggle={toggle} dark={dark} wid={wid} />
    </div>
  );
};

export const WaiterTables = ({ api, waiters, tables, onChanged, dark }) => {
  const owners = {};
  waiters.forEach((w) => w.table_ids.forEach((t) => { owners[t] = w.name; }));
  return (
    <div className="space-y-4 max-w-4xl" data-testid="waiter-tables">
      <p className="text-sm opacity-70">Add each waiter and tap the tables they're serving. New orders from those tables will show the waiter's name. A table can only have one waiter.</p>
      {waiters.map((w) => <WaiterRow key={`${w.id}-${w.updated_at}`} api={api} waiter={w} tables={tables} owners={owners} onChanged={onChanged} dark={dark} />)}
      <WaiterRow api={api} tables={tables} owners={owners} onChanged={onChanged} dark={dark} />
    </div>
  );
};
