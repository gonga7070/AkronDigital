import { useState } from "react";
import { Receipt, Send } from "lucide-react";
import { money } from "@/lib/api";
import { CATEGORIES } from "@/lib/requestMeta";
import { Stepper } from "./MenuGrid";

const TILES = ["water", "napkins", "cutlery", "condiments", "waiter", "custom"];

const Cart = ({ menu, currency, cart, setCart, onSendOrder, busy, brand }) => {
  const [note, setNote] = useState("");
  const lines = Object.entries(cart).filter(([, q]) => q > 0).map(([id, q]) => ({ item: menu.items.find((i) => i.id === id), q })).filter((l) => l.item);
  if (!lines.length) return null;
  const total = lines.reduce((s, l) => s + l.item.price * l.q, 0);
  return (
    <div className="rounded-3xl bg-white border border-[var(--line)] p-5 rise" data-testid="customer-cart">
      <div className="font-serif-d text-2xl">Your order</div>
      <div className="mt-4 space-y-3">
        {lines.map(({ item, q }) => (
          <div key={item.id} className="flex items-center gap-3">
            <div className="flex-1 min-w-0"><div className="font-semibold truncate">{item.name}</div><div className="text-xs text-[var(--muted)]">{money(item.price * q, currency)}</div></div>
            <Stepper qty={q} onChange={(n) => setCart({ ...cart, [item.id]: Math.max(0, n) })} id={`cart-${item.id}`} />
          </div>
        ))}
      </div>
      <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 300))} placeholder="Add a note (allergies, no ice…)"
        className="mt-4 w-full h-12 rounded-xl bg-[var(--paper)] px-4 outline-none" data-testid="cart-note-input" />
      <div className="flex justify-between mt-4 text-sm text-[var(--muted)]"><span>Estimated total</span><span className="font-semibold text-[var(--ink)]" data-testid="cart-total">{money(total, currency)}</span></div>
      <button onClick={async () => { await onSendOrder(note); setNote(""); }} disabled={busy} data-testid="send-order-button" style={{ background: brand }}
        className="mt-4 w-full h-16 rounded-2xl text-white text-lg font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-50">
        <Send className="h-5 w-5" /> {busy ? "Sending…" : "Send order"}
      </button>
    </div>
  );
};

export const ServicePanel = ({ onService, ...cartProps }) => (
  <aside className="p-6 md:pl-0 space-y-5 md:sticky md:top-[81px] md:h-[calc(100vh-81px)] md:overflow-y-auto no-scrollbar">
    <Cart {...cartProps} />
    <div className="rounded-3xl bg-white border border-[var(--line)] p-5">
      <div className="font-serif-d text-2xl">Need something?</div>
      <div className="grid grid-cols-2 gap-3 mt-4">
        {TILES.map((t) => {
          const M = CATEGORIES[t];
          return (
            <button key={t} onClick={() => onService(t)} data-testid={`service-${t}-button`}
              className="h-24 rounded-2xl bg-[var(--paper)] flex flex-col items-center justify-center gap-2 font-semibold active:scale-95 transition-transform hover:bg-[var(--line)]">
              <M.icon className="h-6 w-6" strokeWidth={1.7} />{t === "waiter" ? "Call waiter" : M.label}
            </button>
          );
        })}
      </div>
      <button onClick={() => onService("bill")} data-testid="service-bill-button"
        className="mt-3 w-full h-20 rounded-2xl bg-[var(--ink)] text-white text-lg font-semibold flex items-center justify-center gap-3 active:scale-[0.98] transition-transform">
        <Receipt className="h-6 w-6" /> Request the bill
      </button>
    </div>
  </aside>
);
