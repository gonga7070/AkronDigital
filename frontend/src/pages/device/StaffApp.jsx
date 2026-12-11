import { useEffect, useState } from "react";
import { deviceApi } from "@/lib/api";
import { useInterval } from "@/lib/realtime";
import { RequestBoard } from "@/components/RequestBoard";
import { Logo } from "@/pages/admin/AdminHome";

export const StaffApp = ({ info, onLost }) => {
  const r = info.restaurant;
  const [tables, setTables] = useState([]);
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    deviceApi.get("/staff/overview").then(({ data }) => setTables(data.tables)).catch(onLost);
  }, [onLost]);
  useInterval(() => {
    setNow(new Date());
    deviceApi.post("/device/heartbeat").catch((e) => [401, 403].includes(e?.response?.status) && onLost());
  }, 30000);

  return (
    <div className="kiosk min-h-screen bg-[var(--paper)]" data-testid="staff-app">
      <header className="flex items-center gap-4 px-6 py-4 bg-white border-b border-[var(--line)]">
        <Logo r={r} size="h-11 w-11" />
        <div className="flex-1">
          <div className="font-display font-semibold text-xl">{r.name}</div>
          <div className="text-xs text-[var(--muted)]">Staff iPad · all tables</div>
        </div>
        <div className="font-display text-3xl font-semibold tabular-nums">{now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
      </header>
      <main className="p-5"><RequestBoard api={deviceApi} kind="device" tables={tables} currency={r.currency} onAuthLost={onLost} /></main>
    </div>
  );
};
