import { UtensilsCrossed, Wine, GlassWater, Soup, Layers, Utensils, BellRing, Receipt, MessageSquareText, Package } from "lucide-react";

export const CATEGORIES = {
  food: { label: "Food", icon: UtensilsCrossed },
  drinks: { label: "Drinks", icon: Wine },
  water: { label: "Water", icon: GlassWater },
  condiments: { label: "Condiments", icon: Soup },
  napkins: { label: "Napkins", icon: Layers },
  cutlery: { label: "Cutlery", icon: Utensils },
  waiter: { label: "Waiter", icon: BellRing },
  bill: { label: "Bill", icon: Receipt },
  container: { label: "Takeout container", icon: Package },
  custom: { label: "Custom", icon: MessageSquareText },
};

export const STATUS = {
  pending: { label: "Waiting", dot: "bg-amber-500", chip: "bg-amber-100 text-amber-900 border-amber-200" },
  accepted: { label: "Waiting", dot: "bg-amber-500", chip: "bg-amber-100 text-amber-900 border-amber-200" },
  in_progress: { label: "Waiting", dot: "bg-amber-500", chip: "bg-amber-100 text-amber-900 border-amber-200" },
  completed: { label: "Delivered", dot: "bg-emerald-600", chip: "bg-emerald-100 text-emerald-900 border-emerald-200" },
  cancelled: { label: "Cancelled", dot: "bg-stone-400", chip: "bg-stone-100 text-stone-600 border-stone-200" },
};

export const RESTAURANT_STATUS = {
  active: "bg-emerald-100 text-emerald-900 border-emerald-200",
  inactive: "bg-stone-100 text-stone-700 border-stone-200",
  suspended: "bg-red-100 text-red-800 border-red-200",
};
