import { Link } from "react-router-dom";
import { Wallet, Users, Building2, Landmark } from "lucide-react";
import { cn } from "@/lib/utils";

export function FinanceScopeNav({ current }: { current: "personal" | "band" | "company" }) {
  const links = [
    { id: "personal", label: "Personal finances", to: "/finances?tab=personal", icon: Wallet },
    { id: "band", label: "Band treasuries", to: "/finances?tab=bands", icon: Users },
    { id: "company", label: "Company finances", to: "/my-companies?tab=finances", icon: Building2 },
    { id: "banking", label: "Banking", to: "/finance/banking", icon: Landmark },
  ] as const;
  return <nav aria-label="Finance scopes" className="grid grid-cols-2 gap-2 rounded-xl border border-border/60 bg-card p-3 lg:grid-cols-4">
    {links.map(({ id, label, to, icon: Icon }) => <Link key={id} to={to} aria-current={id === current ? "page" : undefined} className={cn("flex min-h-14 min-w-0 items-center gap-2 rounded-lg p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", id === current ? "bg-primary/15 font-semibold text-primary ring-1 ring-inset ring-primary/30" : "hover:bg-accent")}><Icon aria-hidden="true" className="h-4 w-4 shrink-0" /><span>{label}</span></Link>)}
  </nav>;
}
