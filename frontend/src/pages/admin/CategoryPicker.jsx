import { useState } from "react";
import { Plus, Check } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const PRESET_CATEGORIES = [
  { name: "Starters", kind: "food", on: true },
  { name: "Mains", kind: "food", on: true },
  { name: "Sides", kind: "food", on: false },
  { name: "Desserts", kind: "food", on: true },
  { name: "Kids", kind: "kids", on: false },
  { name: "Soft drinks", kind: "drink", on: true },
  { name: "Hot drinks", kind: "drink", on: true },
  { name: "Cocktails", kind: "drink", on: false },
  { name: "Wine", kind: "drink", on: false },
  { name: "Beer", kind: "drink", on: false },
];

export const CategoryPicker = ({ cats, setCats }) => {
  const [name, setName] = useState("");
  const [kind, setKind] = useState("food");
  const toggle = (i) => setCats(cats.map((c, j) => (j === i ? { ...c, on: !c.on } : c)));
  const add = () => {
    const n = name.trim();
    if (!n) return;
    if (cats.some((c) => c.name.toLowerCase() === n.toLowerCase())) {
      toast.error(`"${n}" is already in the list`);
      return;
    }
    setCats([...cats, { name: n, kind, on: true }]);
    setName("");
  };
  return (
    <div className="space-y-2">
      <Label>Menu categories <span className="text-[var(--muted)] font-normal">(tap to include)</span></Label>
      {[["food", "Food"], ["kids", "Kids"], ["drink", "Drinks"]].map(([k, l]) => (
        <div key={k} className="flex flex-wrap gap-2 items-center">
          <span className="text-xs text-[var(--muted)] w-12">{l}</span>
          {cats.map((c, i) => c.kind === k && (
            <button type="button" key={c.name} onClick={() => toggle(i)} data-testid={`preset-category-${c.name.replace(/\W+/g, "-").toLowerCase()}`}
              className={`h-8 px-3 rounded-full border text-sm flex items-center gap-1 transition-colors ${c.on ? "bg-[var(--ink)] text-white border-transparent" : "border-[var(--line)] text-[var(--muted)]"}`}>
              {c.on && <Check className="h-3.5 w-3.5" />}{c.name}
            </button>
          ))}
        </div>
      ))}
      <div className="flex gap-2 pt-1">
        <Input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          placeholder="Custom category, e.g. Brunch" data-testid="custom-category-input" />
        <select value={kind} onChange={(e) => setKind(e.target.value)} className="h-10 rounded-md border border-[var(--line)] bg-transparent px-2 text-sm" data-testid="custom-category-kind">
          <option value="food">Food</option>
          <option value="kids">Kids</option>
          <option value="drink">Drink</option>
        </select>
        <button type="button" onClick={add} className="h-10 w-10 shrink-0 rounded-md bg-[var(--ink)] text-white grid place-items-center" data-testid="custom-category-add-button"><Plus className="h-4 w-4" /></button>
      </div>
    </div>
  );
};
