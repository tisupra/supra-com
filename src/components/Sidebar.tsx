"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string; icon: string; badge?: number };
export type NavGroup = { group: string; items: NavItem[] };

export default function Sidebar({
  groups, soon, user, logout,
}: {
  groups: NavGroup[];
  soon: string[];
  user: { name: string; roleLabel: string };
  logout: React.ReactNode;
}) {
  const pathname = usePathname();
  const initials = user.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <aside className="sb">
      <div className="brand">
        <div className="n">Georgian Supra</div>
        <div className="t">Operations Intelligence</div>
      </div>

      {groups.map((g) => (
        <div key={g.group}>
          <div className="grp">{g.group}</div>
          {g.items.map((it) => {
            const active = pathname === it.href || pathname.startsWith(it.href + "/");
            return (
              <Link key={it.href} href={it.href} className={`nav${active ? " on" : ""}`}>
                <span className="ic">{it.icon}</span>
                {it.label}
                {it.badge ? <span className="bdg">{it.badge}</span> : null}
              </Link>
            );
          })}
        </div>
      ))}

      {soon.length > 0 && (
        <div>
          <div className="grp">Coming next</div>
          {soon.map((s) => (
            <div key={s} className="nav soon">
              <span className="ic" style={{ opacity: 0.5 }}>·</span>
              {s}
            </div>
          ))}
        </div>
      )}

      <div className="foot">
        <div className="av">{initials}</div>
        <div style={{ minWidth: 0 }}>
          <div className="nm" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user.name}</div>
          <div className="rl">{user.roleLabel}</div>
        </div>
        {logout}
      </div>
    </aside>
  );
}
