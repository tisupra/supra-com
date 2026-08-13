"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/entry", label: "Daily Entry" },
  { href: "/channels", label: "Revenue Channels" },
];

export default function Nav() {
  const pathname = usePathname();
  return (
    <header className="border-b" style={{ borderColor: "var(--border)" }}>
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <div className="flex items-baseline gap-2">
          <span className="text-lg font-semibold tracking-tight">Georgian Supra</span>
          <span className="text-sm" style={{ color: "var(--text-muted)" }}>
            Sales &amp; Revenue
          </span>
        </div>
        <nav className="flex gap-1">
          {links.map((l) => {
            const active = pathname === l.href;
            return (
              <Link
                key={l.href}
                href={l.href}
                className="rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
                style={{
                  background: active ? "var(--text-primary)" : "transparent",
                  color: active ? "var(--surface-card)" : "var(--text-secondary)",
                }}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
