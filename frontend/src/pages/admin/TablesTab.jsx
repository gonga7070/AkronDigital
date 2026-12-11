import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { adminApi, errMsg } from "@/lib/api";

const parseTables = (s) => s.split(",").flatMap((part) => {
  const m = part.trim().match(/^(\d+)\s*-\s*(\d+)$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return b >= a && b - a < 200 ? Array.from({ length: b - a + 1 }, (_, i) => String(a + i)) : [];
  }
  return part.trim() ? [part.trim()] : [];
});

export const TablesTab = ({ r }) => {
  const [tables, setTables] = useState([]);
  const [input, setInput] = useState("");
  const load = useCallback(async () => {
    const res = await adminApi.get(`/admin/restaurants/${r.id}/setup`);
    setTables(res.data.tables);
  }, [r.id]);
  useEffect(() => {
    load();
  }, [load]);

  const add = async (e) => {
    e.preventDefault();
    const numbers = parseTables(input);
    if (!numbers.length) return;
    try {
      const { data } = await adminApi.post(`/admin/restaurants/${r.id}/tables`, { numbers });
      toast.success(`${data.created.length} table(s) added`);
      setInput("");
      load();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  const remove = async (t) => {
    try {
      await adminApi.delete(`/admin/tables/${t.id}`);
      load();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  return (
    <div className="rounded-2xl border border-[var(--line)] bg-white p-6 space-y-5 max-w-3xl" data-testid="tables-tab">
      <h3 className="font-display font-semibold text-xl">Tables <span className="text-[var(--muted)] font-normal text-base">({tables.length})</span></h3>
      <p className="text-sm text-[var(--muted)]">Staff choose from these table numbers on the menu.</p>
      <div className="flex flex-wrap gap-2" data-testid="tables-list">
        {tables.map((t) => (
          <span key={t.id} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] pl-3 pr-1.5 py-1 text-sm" data-testid={`table-chip-${t.number}`}>
            Table <b>{t.number}</b>
            <button onClick={() => remove(t)} aria-label={`Remove table ${t.number}`} className="p-0.5 rounded-full hover:bg-[var(--paper)]" data-testid={`delete-table-${t.number}`}><X className="h-3.5 w-3.5" /></button>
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
