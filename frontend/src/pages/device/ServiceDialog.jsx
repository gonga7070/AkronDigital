import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { CATEGORIES } from "@/lib/requestMeta";
import { Stepper } from "./MenuGrid";

const CONFIG = {
  water: { title: "Water", desc: "What would you like?", options: ["Still", "Sparkling", "Tap water"], single: true, count: true },
  condiments: { title: "Condiments", desc: "Pick as many as you like.", options: ["Ketchup", "Mayonnaise", "Mustard", "Salt & pepper", "Olive oil", "Hot sauce", "Lemon"] },
  napkins: { title: "Napkins", desc: "We'll bring fresh napkins to your table.", count: true },
  cutlery: { title: "Cutlery", desc: "What do you need?", options: ["Fork", "Knife", "Spoon", "Full set", "Chopsticks"] },
  waiter: { title: "Call a waiter", desc: "A member of staff will come to your table." },
  bill: { title: "Request the bill", desc: "Your server will bring the bill to your table." },
  container: { title: "Takeout container", desc: "We'll bring containers to pack your food.", count: true },
  custom: { title: "Custom request", desc: "Tell us what you need.", text: true },
};

export const ServiceDialog = ({ type, onClose, onSend, busy, brand }) => {
  const cfg = CONFIG[type];
  const [picked, setPicked] = useState([]);
  const [count, setCount] = useState(1);
  const [note, setNote] = useState("");

  useEffect(() => {
    setPicked(type === "water" ? ["Still"] : []);
    setCount(1);
    setNote("");
  }, [type]);

  if (!cfg) return null;
  const Icon = CATEGORIES[type].icon;
  const toggle = (o) => setPicked(cfg.single ? [o] : picked.includes(o) ? picked.filter((x) => x !== o) : [...picked, o]);
  const submit = () => {
    if (type === "custom") return onSend({ type, details: note });
    const parts = [];
    if (cfg.count && count > 1) parts.push(`${count}×`);
    if (picked.length) parts.push(picked.join(", "));
    return onSend({ type, details: parts.join(" "), note });
  };
  const disabled = busy || (type === "custom" && !note.trim()) || (cfg.options && !cfg.single && !picked.length);

  return (
    <Dialog open={!!type} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="kiosk sm:max-w-lg rounded-3xl p-8" data-testid="service-dialog">
        <DialogHeader>
          <div className="h-14 w-14 rounded-2xl grid place-items-center text-white mb-2" style={{ background: type === "bill" ? "var(--ink)" : brand }}><Icon className="h-7 w-7" /></div>
          <DialogTitle className="font-serif-d text-3xl font-normal">{cfg.title}</DialogTitle>
          <DialogDescription className="text-base">{cfg.desc}</DialogDescription>
        </DialogHeader>
        {cfg.options && (
          <div className="flex flex-wrap gap-2">
            {cfg.options.map((o) => (
              <button key={o} onClick={() => toggle(o)} data-testid={`service-option-${o.replace(/\W+/g, "-").toLowerCase()}`}
                className={`h-12 px-5 rounded-full border font-semibold transition-colors ${picked.includes(o) ? "text-white border-transparent" : "bg-white border-[var(--line)]"}`}
                style={picked.includes(o) ? { background: brand } : undefined}>{o}</button>
            ))}
          </div>
        )}
        {cfg.count && <div className="flex items-center justify-between"><span className="font-semibold">How many?</span><Stepper qty={count} onChange={(n) => setCount(Math.max(1, Math.min(12, n)))} id="service-count" /></div>}
        {type !== "bill" && (
          <textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 300))} rows={type === "custom" ? 4 : 2}
            placeholder={type === "custom" ? "e.g. Could we have a high chair?" : "Anything else? (optional)"}
            className="w-full rounded-2xl bg-[var(--paper)] p-4 outline-none text-base" data-testid="service-note-input" />
        )}
        <button onClick={submit} disabled={disabled} data-testid="service-send-button" style={{ background: type === "bill" ? "var(--ink)" : brand }}
          className="w-full h-16 rounded-2xl text-white text-lg font-semibold active:scale-[0.98] transition-transform disabled:opacity-40">
          {busy ? "Sending…" : type === "bill" ? "Yes, bring the bill" : "Send request"}
        </button>
      </DialogContent>
    </Dialog>
  );
};
