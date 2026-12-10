import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Volume2, VolumeX, Wifi, WifiOff } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errMsg } from "@/lib/api";
import { useRealtime, useInterval } from "@/lib/realtime";
import { chime, unlockAudio, audioReady } from "@/lib/sound";
import { CATEGORIES } from "@/lib/requestMeta";
import { RequestCard } from "./RequestCard";

const COLUMNS = [["pending", "New"], ["accepted", "Accepted"], ["in_progress", "In progress"]];
const SCOPES = [["open", "Outstanding"], ["completed", "Completed"], ["cancelled", "Cancelled"]];

const Filters = ({ tables, table, setTable, category, setCategory, dark }) => {
  const cls = dark ? "bg-white/5 border-white/10 text-white" : "bg-white";
  return (
    <div className="flex gap-2">
      <Select value={table} onValueChange={setTable}>
        <SelectTrigger className={`w-36 ${cls}`} data-testid="filter-table-select"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="all">All tables</SelectItem>{tables.map((t) => <SelectItem key={t.id} value={t.id}>Table {t.number}</SelectItem>)}</SelectContent>
      </Select>
      <Select value={category} onValueChange={setCategory}>
        <SelectTrigger className={`w-40 ${cls}`} data-testid="filter-category-select"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="all">All categories</SelectItem>{Object.entries(CATEGORIES).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );
};

export const RequestBoard = ({ api, kind, tables, dark = false, currency }) => {
  const [scope, setScope] = useState("open");
  const [table, setTable] = useState("all");
  const [category, setCategory] = useState("all");
  const [reqs, setReqs] = useState([]);
  const [sound, setSound] = useState(audioReady());
  const [, tick] = useState(0);

  const load = useCallback(async () => {
    const params = { scope };
    if (table !== "all") params.table_id = table;
    if (category !== "all") params.category = category;
    const { data } = await api.get("/staff/requests", { params });
    setReqs(data);
  }, [api, scope, table, category]);

  useEffect(() => {
    load();
  }, [load]);
  useInterval(() => { load(); tick((n) => n + 1); }, 20000);

  const connected = useRealtime(kind, useCallback((m) => {
    if (m.type === "request.created") {
      const bill = m.request.type === "bill";
      if (sound) chime(bill);
      toast(bill ? `Table ${m.request.table_number} wants the bill` : `Table ${m.request.table_number}: ${m.request.title}`);
    }
    load();
  }, [load, sound]));

  const setStatus = async (req, status) => {
    try {
      await api.patch(`/staff/requests/${req.id}`, { status });
      load();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  const enableSound = () => {
    unlockAudio();
    setSound(true);
    chime();
  };

  const counts = Object.fromEntries(COLUMNS.map(([s]) => [s, reqs.filter((r) => r.status === s).length]));
  const tabCls = (on) => on ? (dark ? "bg-white text-[var(--ink)]" : "bg-[var(--ink)] text-white") : (dark ? "text-stone-400 hover:text-white" : "text-[var(--muted)] hover:text-[var(--ink)]");

  return (
    <div className="space-y-5" data-testid="request-board">
      <div className="flex flex-wrap items-center gap-3">
        <div className={`flex rounded-full p-1 border ${dark ? "border-white/10" : "border-[var(--line)] bg-white"}`}>
          {SCOPES.map(([k, l]) => <button key={k} onClick={() => setScope(k)} data-testid={`scope-${k}`} className={`px-4 h-9 rounded-full text-sm font-medium transition-colors ${tabCls(scope === k)}`}>{l}</button>)}
        </div>
        <Filters tables={tables} table={table} setTable={setTable} category={category} setCategory={setCategory} dark={dark} />
        <div className="flex-1" />
        <span className={`flex items-center gap-1.5 text-xs ${connected ? "text-emerald-500" : "text-amber-500"}`} data-testid="realtime-status">
          {connected ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}{connected ? "Live" : "Reconnecting"}
        </span>
        <button onClick={sound ? () => setSound(false) : enableSound} data-testid="sound-toggle-button"
          className={`flex items-center gap-2 h-10 px-4 rounded-full text-sm font-semibold ${sound ? (dark ? "bg-white/10" : "bg-white border border-[var(--line)]") : "bg-[var(--accent)] text-white"}`}>
          {sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}{sound ? "Sound on" : "Tap to enable sound"}
        </button>
      </div>
      {scope === "open" ? (
        <div className="grid md:grid-cols-3 gap-5">
          {COLUMNS.map(([s, label]) => (
            <div key={s} className={`rounded-3xl p-3 min-h-[50vh] ${dark ? "bg-white/[0.03]" : "bg-[#e9e9ec]"}`} data-testid={`column-${s}`}>
              <div className="flex items-center justify-between px-2 py-2">
                <span className="font-display font-semibold text-lg">{label}</span>
                <span className={`text-sm font-mono-d ${dark ? "text-stone-400" : "text-[var(--muted)]"}`} data-testid={`column-count-${s}`}>{counts[s]}</span>
              </div>
              <div className="space-y-3">
                {reqs.filter((r) => r.status === s).map((r) => <RequestCard key={r.id} req={r} onStatus={setStatus} dark={dark} currency={currency} />)}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {reqs.map((r) => <RequestCard key={r.id} req={r} onStatus={setStatus} dark={dark} currency={currency} />)}
          {!reqs.length && <div className="text-sm opacity-60 py-10">Nothing here yet.</div>}
        </div>
      )}
    </div>
  );
};
