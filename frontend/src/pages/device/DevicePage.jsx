import { useCallback, useEffect, useState } from "react";
import { deviceApi, getToken, clearToken, errMsg } from "@/lib/api";
import { useInterval } from "@/lib/realtime";
import { PairScreen } from "./PairScreen";
import { CustomerApp } from "./CustomerApp";
import { StaffApp } from "./StaffApp";

export default function DevicePage() {
  const [state, setState] = useState(getToken("device") ? "loading" : "pair");
  const [info, setInfo] = useState(null);
  const [blocked, setBlocked] = useState("");
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(async () => {
    try {
      const { data } = await deviceApi.get("/device/me");
      setInfo(data);
      setState("ready");
    } catch (e) {
      const code = e?.response?.status;
      if (code === 401) {
        clearToken("device");
        setState("pair");
      } else {
        setBlocked(code === 403 ? errMsg(e) : "Can't reach the server. Retrying…");
        setState("blocked");
        setAttempt((n) => n + 1);
      }
    }
  }, []);

  useEffect(() => {
    if (state === "loading") load();
    if (state === "blocked") {
      const id = setTimeout(load, 15000);
      return () => {
        clearTimeout(id);
      };
    }
    return undefined;
  }, [state, attempt, load]);

  useInterval(() => {
    if (state === "ready") load();
  }, 60000);

  if (state === "pair") return <PairScreen onPaired={() => setState("loading")} />;
  if (state === "blocked") return (
    <div className="kiosk min-h-screen grid place-items-center bg-[var(--paper)] p-10 text-center" data-testid="device-blocked">
      <div><div className="text-3xl font-semibold">Unavailable</div><p className="mt-3 text-[var(--muted)]">{blocked}</p></div>
    </div>
  );
  if (state !== "ready") return <div className="min-h-screen grid place-items-center text-[var(--muted)]">Loading…</div>;
  if (info.kind === "staff") return <StaffApp info={info} onLost={() => setState("loading")} />;
  return <CustomerApp info={info} onLost={() => setState("loading")} onRefresh={load} />;
}
