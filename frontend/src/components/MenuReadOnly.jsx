import { imgSrc, money } from "@/lib/api";

export const MenuReadOnly = ({ menu, currency }) => (
  <div className="space-y-10" data-testid="menu-readonly">
    {menu.categories.map((c) => {
      const items = menu.items.filter((i) => i.category_id === c.id);
      return (
        <section key={c.id}>
          <div className="flex items-baseline gap-3 mb-4">
            <h3 className="font-display font-semibold text-2xl">{c.name}</h3>
            <span className="text-xs uppercase tracking-[0.15em] text-[var(--muted)]">{c.kind}</span>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {items.map((i) => (
              <div key={i.id} className={`rounded-2xl bg-white border border-[var(--line)] overflow-hidden ${i.available ? "" : "opacity-50"}`}>
                {i.image_url && <img src={imgSrc(i.image_url)} alt="" className="h-36 w-full object-cover" />}
                <div className="p-4">
                  <div className="flex justify-between gap-2"><span className="font-semibold">{i.name}</span><span className="font-mono-d text-sm">{money(i.price, currency)}</span></div>
                  <p className="text-xs text-[var(--muted)] mt-1">{i.description}</p>
                  {!i.available && <p className="text-xs text-red-700 mt-2">Unavailable</p>}
                </div>
              </div>
            ))}
          </div>
        </section>
      );
    })}
  </div>
);
