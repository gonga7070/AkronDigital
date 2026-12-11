import { useState } from "react";
import { Minus, Plus, Receipt, UtensilsCrossed, Wine } from "lucide-react";
import { imgSrc, money } from "@/lib/api";
import { CATEGORIES } from "@/lib/requestMeta";

const OTHER = ["bill", "napkins", "cutlery", "condiments", "container", "custom"];

const OtherSection = ({ onService }) => (
  <section className="mt-8">
    <h2 className="font-serif-d text-3xl mb-4">Other requests</h2>
    <div className="grid grid-cols-2 xl:grid-cols-3 gap-4">
      {OTHER.map((t) => {
        const Icon = t === "bill" ? Receipt : CATEGORIES[t].icon;
        const label = t === "waiter" ? "Call waiter" : t === "bill" ? "Request the bill" : CATEGORIES[t].label;
        return (
          <button key={t} onClick={() => onService(t)} data-testid={`other-${t}-button`}
            className={`h-32 rounded-2xl border flex flex-col items-center justify-center gap-2 text-lg font-semibold active:scale-95 transition-transform ${t === "bill" ? "bg-[var(--ink)] text-white border-transparent" : "bg-white border-[var(--line)]"}`}>
            <Icon className="h-7 w-7" strokeWidth={1.7} />{label}
          </button>
        );
      })}
    </div>
  </section>
);

export const Stepper = ({ qty, onChange, id }) => (
  <div className="flex items-center gap-1 rounded-full bg-[var(--ink)] text-white p-1">
    <button onClick={() => onChange(qty - 1)} className="h-10 w-10 rounded-full grid place-items-center active:bg-white/20" data-testid={`${id}-minus`}><Minus className="h-4 w-4" /></button>
    <span className="w-6 text-center font-semibold" data-testid={`${id}-qty`}>{qty}</span>
    <button onClick={() => onChange(qty + 1)} className="h-10 w-10 rounded-full grid place-items-center active:bg-white/20" data-testid={`${id}-plus`}><Plus className="h-4 w-4" /></button>
  </div>
);

const Thumb = ({ item, kind }) => {
  const Icon = kind === "drink" ? Wine : UtensilsCrossed;
  return (
    <div className={`h-20 w-20 sm:h-28 sm:w-28 shrink-0 rounded-2xl overflow-hidden bg-[var(--paper)] grid place-items-center ${item.sold_out ? "opacity-40 grayscale" : ""}`} data-testid={`item-thumb-${item.id}`}>
      {item.image_url
        ? <img src={imgSrc(item.image_url)} alt={item.name} className="h-full w-full object-cover" />
        : <Icon className="h-8 w-8 text-[var(--muted)] opacity-50" strokeWidth={1.5} />}
    </div>
  );
};

const ItemCard = ({ item, kind, currency, qty, setQty, brand }) => (
  <div className="rounded-2xl bg-white border border-[var(--line)] p-3 flex gap-4" data-testid={`customer-item-${item.id}`}>
    <Thumb item={item} kind={kind} />
    <div className={`flex flex-col flex-1 min-w-0 py-1 ${item.sold_out ? "text-[var(--muted)]" : ""}`}>
      <div className="font-serif-d text-lg leading-tight">{item.name}</div>
      <p className="text-sm text-[var(--muted)] mt-1 flex-1 line-clamp-2">{item.description}</p>
      <div className="flex items-center justify-between gap-2 mt-2">
        <span className="font-semibold text-lg">{money(item.price, currency)}</span>
        {item.sold_out ? (
          <span className="h-10 px-4 rounded-full bg-red-600 text-white text-sm font-bold uppercase grid place-items-center whitespace-nowrap" data-testid={`sold-out-${item.id}`}>Sold out</span>
        ) : qty > 0 ? <Stepper qty={qty} onChange={setQty} id={`item-${item.id}`} /> : (
          <button onClick={() => setQty(1)} data-testid={`add-item-${item.id}`} style={{ background: brand }} aria-label={`Add ${item.name}`}
            className="h-11 w-11 rounded-full text-white grid place-items-center active:scale-95 transition-transform">
            <Plus className="h-6 w-6" />
          </button>
        )}
      </div>
    </div>
  </div>
);

export const MenuGrid = ({ menu, currency, cart, setCart, brand, onService }) => {
  const [section, setSection] = useState(menu.categories.some((c) => c.kind === "food") ? "food" : "drink");
  const cats = menu.categories.filter((c) => c.kind === section && menu.items.some((i) => i.category_id === c.id));
  const [catId, setCatId] = useState("all");
  const shown = cats.filter((c) => catId === "all" || c.id === catId);
  const setQty = (id) => (q) => setCart({ ...cart, [id]: Math.max(0, Math.min(50, q)) });

  return (
    <main className="p-6 min-w-0">
      <div className="flex gap-2 p-1.5 rounded-full bg-white border border-[var(--line)] w-fit">
        {[["food", "Food"], ["drink", "Drinks"]].filter(([k]) => menu.categories.some((c) => c.kind === k && menu.items.some((i) => i.category_id === c.id))).concat([["other", "Other"]]).map(([k, l]) => (
          <button key={k} onClick={() => { setSection(k); setCatId("all"); }} data-testid={`section-${k}`}
            className={`h-12 px-8 rounded-full text-base font-semibold transition-colors ${section === k ? "text-white" : "text-[var(--muted)]"}`}
            style={section === k ? { background: "var(--ink)" } : undefined}>{l}</button>
        ))}
      </div>
      {section !== "other" && <div className="flex gap-2 mt-5 overflow-x-auto no-scrollbar">
        {[{ id: "all", name: "All" }, ...cats].map((c) => (
          <button key={c.id} onClick={() => setCatId(c.id)} data-testid={`customer-category-${c.id}`}
            className={`shrink-0 h-11 px-5 rounded-full border text-sm font-semibold transition-colors ${catId === c.id ? "border-transparent text-white" : "border-[var(--line)] bg-white"}`}
            style={catId === c.id ? { background: brand } : undefined}>{c.name}</button>
        ))}
      </div>}
      {section === "other" && <OtherSection onService={onService} />}
      {section !== "other" && shown.map((c) => {
        const items = menu.items.filter((i) => i.category_id === c.id);
        if (!items.length) return null;
        return (
          <section key={c.id} className="mt-8">
            <h2 className="font-serif-d text-3xl mb-4">{c.name}</h2>
            <div className="grid lg:grid-cols-2 gap-3">
              {items.map((i) => <ItemCard key={i.id} item={i} kind={c.kind} currency={currency} qty={cart[i.id] || 0} setQty={setQty(i.id)} brand={brand} />)}
            </div>
          </section>
        );
      })}
      {section !== "other" && !cats.length && <p className="mt-10 text-[var(--muted)]">Nothing here yet.</p>}
    </main>
  );
};
