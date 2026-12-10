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
    <div className="kiosk min-h-screen bg-[var(--ink)] text-white grid place-items-center p-8 relative grain">
      <form onSubmit={submit} className="w-full max-w-md text-center rise" data-testid="pair-form">
        <div className="mx-auto h-16 w-16 rounded-2xl bg-white/10 grid place-items-center"><Tablet className="h-8 w-8" strokeWidth={1.5} /></div>
        <h1 className="font-display font-semibold text-4xl mt-8">Pair this iPad</h1>
        <p className="text-stone-400 mt-3">Enter the 6-character code from the owner console.</p>
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 6))} autoFocus autoCapitalize="characters" autoComplete="off"
          className="mt-10 w-full h-20 rounded-2xl bg-white/5 border border-white/15 text-center font-mono-d text-4xl tracking-[0.5em] outline-none focus:border-[var(--accent)]"
          placeholder="······" data-testid="pair-code-input" />
        <button type="submit" disabled={busy || code.length !== 6} data-testid="pair-submit-button"
          className="mt-6 w-full h-16 rounded-full bg-[var(--accent)] text-lg font-semibold disabled:opacity-40 active:scale-[0.98] transition-transform">
          {busy ? "Pairing…" : "Pair iPad"}
        </button>
      </form>
    </div>
  );
};
