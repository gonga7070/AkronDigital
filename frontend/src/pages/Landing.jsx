import { Link } from "react-router-dom";
import { LayoutDashboard, Store, Tablet } from "lucide-react";

const entries = [
  { to: "/admin", icon: LayoutDashboard, title: "Owner console", text: "Create restaurants, menus and iPads.", id: "landing-owner-link" },
  { to: "/restaurant/login", icon: Store, title: "Restaurant dashboard", text: "Sign in with your Restaurant ID.", id: "landing-restaurant-link" },
  { to: "/device", icon: Tablet, title: "Set up this iPad", text: "Pair a table or staff iPad.", id: "landing-device-link" },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-[var(--paper)] grid place-items-center p-6">
      <div className="w-full max-w-3xl">
        <h1 className="font-semibold text-3xl">Tableside</h1>
        <p className="text-[var(--muted)] mt-1">Restaurant service requests</p>
        <div className="mt-8 grid md:grid-cols-3 gap-4">
          {entries.map((e) => (
            <Link key={e.to} to={e.to} data-testid={e.id} className="rounded-xl border border-[var(--line)] bg-white p-6 hover:border-[var(--ink)] transition-colors">
              <e.icon className="h-6 w-6" />
              <div className="font-semibold text-lg mt-4">{e.title}</div>
              <p className="text-sm text-[var(--muted)] mt-1">{e.text}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
