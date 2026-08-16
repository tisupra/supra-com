import Sidebar, { type NavGroup } from "@/components/Sidebar";
import { ROLE_LABELS, allows, requireUser, type Capability, type Role } from "@/lib/auth";
import { actionableAlertCount, buildHealth } from "@/lib/health";
import { isoDate, monthBounds } from "@/lib/analytics";
import { logoutAction } from "../login/actions";

export const dynamic = "force-dynamic";

type Entry = { href: string; label: string; icon: string; cap: Capability; group: string };

/** Phase 1 + 2 + Menu/Guests. Cash flow and marketing are deliberately later. */
const NAV: Entry[] = [
  { group: "Decide", href: "/health", label: "Health Score", icon: "◎", cap: "health" },
  { group: "Decide", href: "/decisions", label: "Decision Log", icon: "✓", cap: "decisions" },
  { group: "Analyse", href: "/revenue", label: "Revenue & Growth", icon: "▲", cap: "revenue" },
  { group: "Operate", href: "/entry", label: "Daily Close", icon: "✎", cap: "entry" },
  { group: "Operate", href: "/settings", label: "Settings & Access", icon: "⚙", cap: "settings" },
];

const SOON = ["Guests & Capacity", "Profitability", "Menu Engineering", "Delivery Economics", "Team & Labour"];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  const groups: NavGroup[] = [];
  for (const e of NAV) {
    if (!allows(user.role, e.cap)) continue;
    let g = groups.find((x) => x.group === e.group);
    if (!g) { g = { group: e.group, items: [] }; groups.push(g); }
    g.items.push({ href: e.href, label: e.label, icon: e.icon });
  }

  // Badge on Health Score — the number of alerts actually asking for a decision.
  if (allows(user.role, "health")) {
    try {
      const now = new Date();
      const { end } = monthBounds(now.getFullYear(), now.getMonth() + 1);
      const through = isoDate(now) < end ? isoDate(now) : end;
      const count = actionableAlertCount(buildHealth(now.getFullYear(), now.getMonth() + 1, through));
      const item = groups.flatMap((g) => g.items).find((i) => i.href === "/health");
      if (item && count > 0) item.badge = count;
    } catch {
      // A badge is never worth failing a page render for.
    }
  }

  return (
    <div className="shell">
      <Sidebar
        groups={groups}
        soon={allows(user.role, "revenue") ? SOON : []}
        user={{ name: user.name, roleLabel: `${ROLE_LABELS[user.role as Role]}${user.role === "owner" ? " · Full access" : ""}` }}
        logout={
          <form action={logoutAction}>
            <button type="submit" title="Sign out">Sign out</button>
          </form>
        }
      />
      <div className="main">{children}</div>
    </div>
  );
}
