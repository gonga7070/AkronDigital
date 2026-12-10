import { useState } from "react";
import { toast } from "sonner";
import { Tablet } from "lucide-react";
import { publicApi, setToken, errMsg } from "@/lib/api";

export const PairScreen = ({ onPaired }) => {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await publicApi.post("/devices/pair", { code });
      setToken("device", data.token);
      onPaired();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="kiosk min-h-screen bg-[var(--paper)] grid place-items-center p-8">
      <form onSubmit={submit} className="w-full max-w-md text-center bg-white border border-[var(--line)] rounded-2xl p-8" data-testid="pair-form">
        <Tablet className="h-8 w-8 mx-auto" strokeWidth={1.5} />
        <h1 className="font-semibold text-3xl mt-4">Pair this iPad</h1>
        <p className="text-[var(--muted)] mt-2">Enter the 6-character code from the owner console.</p>
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 6))} autoFocus autoCapitalize="characters" autoComplete="off"
          className="mt-10 w-full h-20 rounded-2xl bg-[var(--paper)] border border-[var(--line)] text-center font-mono-d text-4xl tracking-[0.5em] outline-none focus:border-[var(--accent)]"
          placeholder="······" data-testid="pair-code-input" />
        <button type="submit" disabled={busy || code.length !== 6} data-testid="pair-submit-button"
          className="mt-6 w-full h-16 rounded-full bg-[var(--accent)] text-lg font-semibold disabled:opacity-40 active:scale-[0.98] transition-transform">
          {busy ? "Pairing…" : "Pair iPad"}
        </button>
      </form>
    </div>
  );
};
