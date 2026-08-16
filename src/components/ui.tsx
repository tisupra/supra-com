import Link from "next/link";
import { MONTH_NAMES } from "@/lib/format";

export function TopBar({
  title, sub, children,
}: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="topbar">
      <h1>{title}</h1>
      {sub && <div className="sub">{sub}</div>}
      {children && <div className="sp">{children}</div>}
    </div>
  );
}

export function Tile({
  label, value, unit, sub, tone,
}: {
  label: string; value: React.ReactNode; unit?: string; sub?: React.ReactNode;
  tone?: "good" | "bad" | "warn";
}) {
  const cls = tone === "bad" ? " hl" : tone === "good" ? " hg" : tone === "warn" ? " hw" : "";
  return (
    <div className={`tile${cls}`}>
      <div className="l">{label}</div>
      <div className="v tabular">
        {value}
        {unit && <small> {unit}</small>}
      </div>
      {sub && <div className="d">{sub}</div>}
    </div>
  );
}

export function Card({
  title, subtitle, children, className, style,
}: {
  title?: string; subtitle?: React.ReactNode; children: React.ReactNode;
  className?: string; style?: React.CSSProperties;
}) {
  return (
    <div className={`card${className ? " " + className : ""}`} style={style}>
      {title && <h3>{title}</h3>}
      {subtitle && <div className="cs">{subtitle}</div>}
      {children}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="lg">
      {items.map((i) => (
        <span key={i.label}>
          <i style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

export function Insight({
  heading, tone = "info", children,
}: { heading: string; tone?: "info" | "warn" | "crit" | "good"; children: React.ReactNode }) {
  const cls = tone === "info" ? "" : ` ${tone}`;
  return (
    <div className={`ins${cls}`}>
      <div className="h">{heading}</div>
      {children}
    </div>
  );
}

/** Month navigation that preserves the current path. */
export function MonthPicker({
  path, year, month, months,
}: {
  path: string; year: number; month: number; months: { year: number; month: number }[];
}) {
  const idx = months.findIndex((m) => m.year === year && m.month === month);
  const older = idx >= 0 && idx < months.length - 1 ? months[idx + 1] : null;
  const newer = idx > 0 ? months[idx - 1] : null;
  const href = (m: { year: number; month: number }) => `${path}?year=${m.year}&month=${m.month}`;

  return (
    <>
      {older ? (
        <Link className="pill" href={href(older)}>←</Link>
      ) : (
        <span className="pill" style={{ opacity: 0.4 }}>←</span>
      )}
      <span className="pill on">{MONTH_NAMES[month - 1]} {year}</span>
      {newer ? (
        <Link className="pill" href={href(newer)}>→</Link>
      ) : (
        <span className="pill" style={{ opacity: 0.4 }}>→</span>
      )}
    </>
  );
}

export function Delta({ value, suffix }: { value: number | null; suffix?: string }) {
  if (value === null || !Number.isFinite(value)) return <span style={{ color: "var(--ink-3)" }}>—</span>;
  const up = value >= 0;
  return (
    <span className={up ? "up" : "dn"}>
      {up ? "▲" : "▼"} {Math.abs(value * 100).toFixed(1)}%{suffix ? ` ${suffix}` : ""}
    </span>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="card" style={{ textAlign: "center", padding: "38px 24px" }}>
      <div style={{ fontSize: 13.5, fontWeight: 640 }}>{title}</div>
      {children && (
        <div style={{ fontSize: 12, color: "var(--ink-3)", marginTop: 7, lineHeight: 1.55, maxWidth: 460, marginInline: "auto" }}>
          {children}
        </div>
      )}
    </div>
  );
}
