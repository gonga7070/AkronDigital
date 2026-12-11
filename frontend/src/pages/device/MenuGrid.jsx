import { useState } from "react";
import { Leaf, Minus, Plus, Receipt } from "lucide-react";
import { imgSrc, price } from "@/lib/api";
import { CATEGORIES } from "@/lib/requestMeta";

const OTHER = ["bill", "napkins", "cutlery", "condiments", "container", "custom"];

const OtherSection = ({ onService }) => (
  <section className="mt-8 rise-in">
    <h2 className="font-serif-d text-3xl mb-4">Other requests</h2>
    <div className="grid grid-cols-2 xl:grid-cols-3 gap-4">
      {OTHER.map((t) => {
        const Icon = t === "bill" ? Receipt : CATEGORIES[t].icon;
        const label = t === "waiter" ? "Call waiter" : t === "bill" ? "Request the bill" : CATEGORIES[t].label;
        return (
          <button key={t} onClick={() => onService(t)} data-testid={`other-${t}-button`}
            className="h-32 rounded-2xl flex flex-col items-center justify-center gap-2 text-lg font-semibold glass">
            <Icon className="h-7 w-7" strokeWidth={1.7} />{label}
          </button>
        );
      })}
    </div>
  </section>
);

export const Stepper = ({ qty, onChange, id }) => (
  <div className="pop flex items-center gap-1 rounded-full glass-ink p-1">
    <button onClick={() => onChange(qty - 1)} className="h-10 w-10 rounded-full grid place-items-center transition-[background-color,transform] active:bg-white/25 active:scale-90" data-testid={`${id}-minus`}><Minus className="h-4 w-4" /></button>
    <span key={qty} className="pop w-6 text-center font-semibold tabular-nums" data-testid={`${id}-qty`}>{qty}</span>
    <button onClick={() => onChange(qty + 1)} className="h-10 w-10 rounded-full grid place-items-center transition-[background-color,transform] active:bg-white/25 active:scale-90" data-testid={`${id}-plus`}><Plus className="h-4 w-4" /></button>
  </div>
);

const Thumb = ({ item }) => (
  <div className={`group h-20 w-20 sm:h-28 sm:w-28 shrink-0 rounded-2xl overflow-hidden bg-[var(--paper)] ${item.sold_out ? "opacity-40 grayscale" : ""}`} data-testid={`item-thumb-${item.id}`}>
    <img src={imgSrc(item.image_url)} alt={item.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
  </div>
);

const AddControl = ({ item, qty, setQty, brand }) => (item.sold_out ? (
  <span className="h-10 px-4 rounded-full glass-tint !text-white text-sm font-bold uppercase grid place-items-center whitespace-nowrap" style={{ "--tint": "#dc2626" }} data-testid={`sold-out-${item.id}`}>Sold out</span>
) : qty > 0 ? <Stepper qty={qty} onChange={setQty} id={`item-${item.id}`} /> : (
  <button onClick={() => setQty(1)} data-testid={`add-item-${item.id}`} style={{ "--tint": brand }} aria-label={`Add ${item.name}`}
    className="add-btn h-11 w-11 rounded-full glass-tint grid place-items-center shrink-0">
    <Plus className="h-6 w-6" />
  </button>
));

const ItemTitle = ({ item }) => (
  <div className="font-serif-d text-lg leading-tight">{item.name}{item.vegan && <Leaf className="inline-block h-4 w-4 ml-1.5 -mt-0.5 text-green-600 [.menu-dark_&]:text-green-400" aria-label="Vegan" data-testid={`vegan-icon-${item.id}`} />}</div>
);

const PlainCard = ({ item, currency, qty, setQty, brand }) => (
  <div className="rounded-2xl glass-panel lift py-3 pl-5 pr-3 flex items-center gap-4" data-testid={`customer-item-${item.id}`}>
    <div className={`flex-1 min-w-0 ${item.sold_out ? "text-[var(--muted)]" : ""}`}>
      <ItemTitle item={item} />
      {item.description && <p className="text-sm text-[var(--muted)] mt-1 line-clamp-2">{item.description}</p>}
      <div className="font-semibold text-lg mt-1">{price(item.price, currency)}</div>
    </div>
    <AddControl item={item} qty={qty} setQty={setQty} brand={brand} />
  </div>
);

const ItemCard = (props) => {
  const { item, currency } = props;
  if (!item.image_url) return <PlainCard {...props} />;
  return (
  <div className="rounded-2xl glass-panel lift p-3 flex gap-4" data-testid={`customer-item-${item.id}`}>
    <Thumb item={item} />
    <div className={`flex flex-col flex-1 min-w-0 py-1 ${item.sold_out ? "text-[var(--muted)]" : ""}`}>
      <ItemTitle item={item} />
      <p className="text-sm text-[var(--muted)] mt-1 flex-1 line-clamp-2">{item.description}</p>
      <div className="flex items-center justify-between gap-2 mt-2">
        <span className="font-semibold text-lg">{price(item.price, currency)}</span>
        <AddControl {...props} />
      </div>
    </div>
  </div>
  );
};

const SECTIONS = [["food", "Food"], ["drink", "Drinks"], ["kids", "Kids"]];

export const MenuGrid = ({ menu, currency, cart, setCart, brand, onService }) => {
  const tabs = SECTIONS.filter(([k]) => menu.categories.some((c) => c.kind === k && menu.items.some((i) => i.category_id === c.id))).concat([["other", "Other"]]);
  const [section, setSection] = useState(tabs[0][0]);
  const cats = menu.categories.filter((c) => c.kind === section && menu.items.some((i) => i.category_id === c.id));
  const [catId, setCatId] = useState("all");
  const shown = cats.filter((c) => catId === "all" || c.id === catId);
  const setQty = (id) => (q) => setCart({ ...cart, [id]: Math.max(0, Math.min(50, q)) });

  return (
    <main className="p-4 sm:p-6 min-w-0">
      <div className="w-fit max-w-full">
      <div className="flex gap-1 p-1.5 rounded-full glass w-fit max-w-full overflow-x-auto no-scrollbar">
        {tabs.map(([k, l]) => (
          <button key={k} onClick={() => { setSection(k); setCatId("all"); }} data-testid={`section-${k}`}
            className={`h-12 px-4 sm:px-8 shrink-0 rounded-full text-base font-semibold transition-[background-color,color,transform] duration-300 active:scale-95 ${section === k ? "glass-ink" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}>{l}</button>
        ))}
      </div>
      {section !== "other" && <div className="flex gap-2 mt-5 py-1 pb-2 px-1.5 w-0 min-w-full overflow-x-auto no-scrollbar" data-testid="customer-category-strip">
        {[{ id: "all", name: "All" }, ...cats].map((c) => (
          <button key={c.id} onClick={() => setCatId(c.id)} data-testid={`customer-category-${c.id}`}
            className={`shrink-0 h-11 px-5 rounded-full text-sm font-semibold ${catId === c.id ? "glass-tint" : "glass"}`}
            style={{ "--tint": brand }}>{c.name}</button>
        ))}
      </div>}
      </div>
      {section === "other" && <OtherSection onService={onService} />}
      {section !== "other" && shown.map((c) => {
        const items = menu.items.filter((i) => i.category_id === c.id);
        if (!items.length) return null;
        return (
          <section key={c.id} className="mt-8 rise-in">
            <h2 className="font-serif-d text-3xl mb-4">{c.name}</h2>
            <div className="grid lg:grid-cols-2 gap-3 items-start">
              {items.map((i) => <ItemCard key={i.id} item={i} currency={currency} qty={cart[i.id] || 0} setQty={setQty(i.id)} brand={brand} />)}
            </div>
          </section>
        );
      })}
      {section !== "other" && !cats.length && <p className="mt-10 text-[var(--muted)]">Nothing here yet.</p>}
    </main>
  );
};
