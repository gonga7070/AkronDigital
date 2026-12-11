import { useState } from "react";
import { toast } from "sonner";
import { Check, Pencil, Plus, Trash2, UserRound, X } from "lucide-react";
import { errMsg } from "@/lib/api";

const TableChips = ({ tables, picked, owners, mine, onToggle, dark, wid }) => {
  const free = tables.filter((t) => !owners[t.id] || mine.includes(t.id));
  if (!free.length) return <p className="text-sm opacity-60" data-testid={`waiter-${wid}-no-tables`}>All tables already have a waiter.</p>;
  return (
  <div className="flex gap-2 overflow-x-auto no-scrollbar overscroll-x-contain snap-x py-1 px-1 -mx-1" style={{ WebkitOverflowScrolling: "touch" }} data-testid={`waiter-${wid}-table-strip`}>
    {free.map((t) => {
      const on = picked.includes(t.id);
      return (
        <button key={t.id} onClick={() => onToggle(t.id)} aria-pressed={on} data-testid={`waiter-${wid}-table-${t.number}`}
          className={`shrink-0 snap-start h-11 min-w-11 px-3 rounded-lg border text-sm font-semibold tabular-nums transition-[background-color,color,border-color,transform] active:scale-95 ${on
            ? (dark ? "bg-[#fafafa] text-[#18181b] border-[#fafafa]" : "bg-[#18181b] text-white border-[#18181b]")
            : (dark ? "border-white/10 text-stone-400" : "border-[var(--line)] text-[var(--muted)]")}`}>
          {t.number}
        </button>
      );
    })}
  </div>
  );
};

const WaiterSummary = ({ waiter, tables, onEdit, dark }) => {
  const nums = tables.filter((t) => waiter.table_ids.includes(t.id)).map((t) => t.number);
  const card = dark ? "bg-[#1c1d19] border-white/15" : "bg-white border-[var(--line)]";
  return (
    <div className={`rounded-lg border px-4 py-3 flex items-center gap-3 ${card}`} data-testid={`waiter-row-${waiter.id}`}>
      <UserRound className="h-5 w-5 opacity-60 shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="font-semibold truncate" data-testid={`waiter-${waiter.id}-name`}>{waiter.name}</div>
        <div className="text-sm opacity-70" data-testid={`waiter-${waiter.id}-tables`}>{nums.length ? `Tables ${nums.join(", ")}` : "No tables yet"}</div>
      </div>
      <button onClick={onEdit} aria-label={`Edit ${waiter.name}`} data-testid={`waiter-${waiter.id}-edit-button`}
        className={`h-11 w-11 rounded-full border grid place-items-center transition-transform active:scale-95 ${dark ? "border-white/15 hover:bg-white/10" : "border-[var(--line)] hover:bg-[#ececee]"}`}>
        <Pencil className="h-4 w-4" />
      </button>
    </div>
  );
};

const WaiterEditor = ({ api, waiter, tables, owners, onChanged, onDone, dark }) => {
  const [name, setName] = useState(waiter?.name || "");
  const [picked, setPicked] = useState(waiter?.table_ids || []);
  const [busy, setBusy] = useState(false);
  const wid = waiter?.id || "new";
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const dirty = !waiter || name !== waiter.name || [...picked].sort().join() !== [...waiter.table_ids].sort().join();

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
      onDone?.();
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
      onDone?.();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const card = dark ? "bg-[#1c1d19] border-white/15" : "bg-white border-[var(--line)]";
  return (
    <div className={`rounded-lg border p-4 space-y-3 ${card}`} data-testid={`waiter-${waiter ? "edit" : "row"}-${wid}`}>
      <div className="flex flex-wrap items-center gap-3">
        <UserRound className="h-5 w-5 opacity-60 shrink-0" />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={waiter ? "" : "Waiter name"} maxLength={60}
          className={`flex-1 basis-[calc(100%-2rem)] sm:basis-0 min-w-0 h-11 px-3 rounded-lg border bg-transparent font-semibold outline-none ${dark ? "border-white/15" : "border-[var(--line)]"}`}
          data-testid={`waiter-${wid}-name-input`} />
        <div className="flex items-center gap-1 ml-8 sm:ml-0">
        <button onClick={save} disabled={busy || !dirty} data-testid={`waiter-${wid}-save-button`}
          className={`h-11 px-5 rounded-full border text-sm font-semibold transition-[opacity,transform] active:scale-95 disabled:opacity-40 ${dark ? "bg-[#2a2a2e] text-white border-white/15" : "bg-white text-[#18181b] border-[var(--line)]"}`}>
          {waiter ? <span className="flex items-center gap-1.5"><Check className="h-4 w-4" /> Save</span> : <span className="flex items-center gap-1.5"><Plus className="h-4 w-4" /> Add waiter</span>}
        </button>
        {waiter && (
          <>
            <button onClick={remove} aria-label={`Remove ${waiter.name}`} data-testid={`waiter-${wid}-delete-button`}
              className="h-11 w-11 rounded-full grid place-items-center opacity-50 hover:opacity-100 hover:text-red-600 transition-opacity">
              <Trash2 className="h-4 w-4" />
            </button>
            <button onClick={onDone} aria-label="Close without saving" data-testid={`waiter-${wid}-cancel-button`}
              className="h-11 w-11 rounded-full grid place-items-center opacity-50 hover:opacity-100 transition-opacity">
              <X className="h-4 w-4" />
            </button>
          </>
        )}
        </div>
      </div>
      <TableChips tables={tables} picked={picked} owners={owners} mine={waiter?.table_ids || []} onToggle={toggle} dark={dark} wid={wid} />
    </div>
  );
};

const TableStatus = ({ tables, activeIds, owners, dark }) => {
  const active = new Set(activeIds);
  const card = dark ? "bg-[#1c1d19] border-white/15" : "bg-white border-[var(--line)]";
  return (
    <div className={`rounded-lg border p-4 space-y-3 lg:sticky lg:top-4 ${card}`} data-testid="table-status">
      <div className="flex items-baseline justify-between gap-3">
        <div className="font-semibold">Table screens</div>
        <div className="text-sm opacity-70" data-testid="table-status-summary">{active.size} active · {tables.length - active.size} inactive</div>
      </div>
      <div className="flex gap-2 overflow-x-auto no-scrollbar overscroll-x-contain pb-1 lg:pb-0 lg:grid lg:grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] lg:overflow-x-visible lg:max-h-[calc(100vh-14rem)] lg:overflow-y-auto">
        {tables.map((t) => {
          const on = active.has(t.id);
          return (
            <div key={t.id} data-testid={`table-status-${t.number}`} data-active={on ? "true" : "false"} title={owners[t.id] ? `Waiter: ${owners[t.id]}` : ""}
              className={`shrink-0 min-w-16 lg:min-w-0 h-14 px-2 rounded-lg border flex flex-col items-center justify-center ${on
                ? (dark ? "border-emerald-400/50 bg-emerald-400/10" : "border-emerald-600/40 bg-emerald-50")
                : (dark ? "border-white/10 opacity-50" : "border-[var(--line)] opacity-60")}`}>
              <span className="font-semibold tabular-nums">{t.number}</span>
              <span className={`flex items-center gap-1 text-[11px] ${on ? (dark ? "text-emerald-300" : "text-emerald-700") : ""}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${on ? "bg-emerald-500" : "bg-stone-400"}`} />{on ? "Active" : "Inactive"}
              </span>
            </div>
          );
        })}
      </div>
      <p className="text-xs opacity-60">Active means a menu screen is open and set to that table right now.</p>
    </div>
  );
};

export const WaiterTables = ({ api, waiters, tables, activeIds = [], onChanged, dark }) => {
  const [editing, setEditing] = useState(null);
  const owners = {};
  waiters.forEach((w) => w.table_ids.forEach((t) => { owners[t] = w.name; }));
  const intro = "Type your name and tap the tables you're serving. New orders from those tables will show your name. Tap the pencil to change it later.";
  return (
    <div className="space-y-3 max-w-[1400px]">
    <p className="hidden lg:block text-sm opacity-70">{intro}</p>
    <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)] gap-4 items-start" data-testid="waiter-tables">
      <div className="lg:order-2"><TableStatus tables={tables} activeIds={activeIds} owners={owners} dark={dark} /></div>
      <div className="flex flex-col gap-3 min-w-0 lg:order-1">
        <p className="lg:hidden text-sm opacity-70">{intro}</p>
        {waiters.map((w) => editing === w.id
          ? <WaiterEditor key={w.id} api={api} waiter={w} tables={tables} owners={owners} onChanged={onChanged} onDone={() => setEditing(null)} dark={dark} />
          : <WaiterSummary key={w.id} waiter={w} tables={tables} onEdit={() => setEditing(w.id)} dark={dark} />)}
        <WaiterEditor api={api} tables={tables} owners={owners} onChanged={onChanged} dark={dark} />
      </div>
    </div>
    </div>
  );
};
