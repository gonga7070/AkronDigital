import { Link } from "react-router-dom";
import { ArrowUpRight, LayoutDashboard, Store, Tablet } from "lucide-react";

const entries = [
  { to: "/admin", icon: LayoutDashboard, title: "Owner console", text: "Create restaurants, build menus, register iPads.", id: "landing-owner-link" },
  { to: "/restaurant/login", icon: Store, title: "Restaurant dashboard", text: "Sign in with your Restaurant ID to manage live requests.", id: "landing-restaurant-link" },
  { to: "/device", icon: Tablet, title: "Set up this iPad", text: "Pair a table or staff iPad with its one-time code.", id: "landing-device-link" },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-[var(--paper)] relative overflow-hidden">
      <div className="max-w-6xl mx-auto px-6 sm:px-10 py-14 sm:py-20">
        <div className="flex items-center gap-2 rise">
          <div className="h-8 w-8 rounded-full bg-[var(--ink)] grid place-items-center text-[var(--paper)] font-display font-bold text-sm">T</div>
          <span className="font-display font-semibold text-lg">Tableside</span>
        </div>
        <h1 className="font-display font-semibold text-4xl sm:text-5xl lg:text-6xl mt-16 max-w-3xl leading-[1.02] rise" style={{ animationDelay: "80ms" }}>
          Table service, <span className="text-[var(--accent)]">requested in a tap.</span>
        </h1>
        <p className="mt-6 text-base md:text-lg text-[var(--muted)] max-w-xl rise" style={{ animationDelay: "160ms" }}>
          One platform for every restaurant you serve — branded table iPads, a live staff board, and full owner control.
        </p>
        <div className="mt-14 grid md:grid-cols-3 gap-5">
          {entries.map((e, i) => (
            <Link key={e.to} to={e.to} data-testid={e.id}
              className="group rise rounded-2xl border border-[var(--line)] bg-white/70 p-7 hover:bg-white hover:-translate-y-1 transition-[transform,background-color] duration-300"
              style={{ animationDelay: `${240 + i * 80}ms` }}>
              <div className="flex items-start justify-between">
                <e.icon className="h-7 w-7 text-[var(--accent)]" strokeWidth={1.6} />
                <ArrowUpRight className="h-5 w-5 text-[var(--muted)] group-hover:text-[var(--ink)] transition-colors" />
              </div>
              <div className="font-display font-semibold text-xl mt-10">{e.title}</div>
              <p className="text-sm text-[var(--muted)] mt-2">{e.text}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
