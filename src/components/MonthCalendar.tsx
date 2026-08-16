import Link from "next/link";
import type { DayLogStatus } from "@/lib/analytics";
import { DOW_SHORT } from "@/lib/analytics";
import { fmtK } from "@/components/charts";
import { MONTH_NAMES } from "@/lib/format";

/**
 * A month at a glance: which days are logged, which are closed off, and which
 * are still missing. Missing days are the point of this component — the app
 * shows a gap as a gap rather than quietly averaging over it.
 */
export default function MonthCalendar({
  days, year, month, selected, prevHref, nextHref, showRevenue = true,
}: {
  days: DayLogStatus[];
  year: number;
  month: number;
  selected: string;
  prevHref: string;
  nextHref: string | null;
  showRevenue?: boolean;
}) {
  const past = days.filter((d) => !d.isFuture);
  const logged = past.filter((d) => d.logged);
  const missing = past.filter((d) => !d.logged);
  const closed = past.filter((d) => d.closed);

  // Pad the grid so the 1st lands under the right weekday (Monday-first).
  const lead = days.length ? days[0].dow : 0;

  return (
    <div className="card">
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 4 }}>
        <h3 style={{ marginBottom: 0 }}>{MONTH_NAMES[month - 1]} {year}</h3>
        <div style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
          <Link className="pill" href={prevHref}>←</Link>
          {nextHref ? <Link className="pill" href={nextHref}>→</Link> : <span className="pill" style={{ opacity: 0.4 }}>→</span>}
        </div>
      </div>

      <div className="cs" style={{ marginBottom: 10 }}>
        {logged.length} of {past.length} days logged
        {missing.length > 0 && (
          <> · <b style={{ color: "var(--crit-ink)" }}>{missing.length} missing</b></>
        )}
        {closed.length > 0 && <> · {closed.length} closed off</>}
      </div>

      <div className="cal">
        {DOW_SHORT.map((d) => (
          <div key={d} className="cal-h">{d}</div>
        ))}
        {Array.from({ length: lead }).map((_, i) => <div key={`pad${i}`} />)}

        {days.map((d) => {
          const state = d.isFuture ? "future" : d.closed ? "closed" : d.logged ? "logged" : "missing";
          const isSel = d.date === selected;
          const title =
            state === "future" ? `${d.day} ${MONTH_NAMES[month - 1]} — not yet`
              : state === "missing" ? `${d.day} ${MONTH_NAMES[month - 1]} — nothing logged. Click to fill it in.`
                : `${d.day} ${MONTH_NAMES[month - 1]} — ${Math.round(d.revenue).toLocaleString("en-US")} RSD across ${d.channels} channel${d.channels === 1 ? "" : "s"}${d.closed ? ", closed off" : ""}`;

          return (
            <Link
              key={d.date}
              href={`/entry?date=${d.date}`}
              className={`cal-d ${state}${isSel ? " sel" : ""}${d.isToday ? " today" : ""}`}
              title={title}
            >
              <span className="n">{d.day}</span>
              {showRevenue && state !== "future" && (
                <span className="v">{d.logged ? fmtK(d.revenue) : "—"}</span>
              )}
              {state === "closed" && <span className="tick">✓</span>}
            </Link>
          );
        })}
      </div>

      <div className="lg" style={{ marginTop: 12 }}>
        <span><i style={{ background: "#0ca30c" }} />Closed off</span>
        <span><i style={{ background: "#9ec5f4" }} />Logged</span>
        <span><i style={{ background: "#f6c6c6" }} />Missing</span>
        <span><i style={{ background: "#f0efec" }} />Still to come</span>
      </div>

      {missing.length > 0 && (
        <div className="ins crit" style={{ marginTop: 12 }}>
          <div className="h">Days still to fill in</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 2 }}>
            {missing.map((d) => (
              <Link key={d.date} className="pill" href={`/entry?date=${d.date}`}>
                {d.day} {MONTH_NAMES[month - 1].slice(0, 3)}
              </Link>
            ))}
          </div>
          <div className="note" style={{ marginTop: 8 }}>
            Every figure on every other page is built from these. A gap here is a gap everywhere.
          </div>
        </div>
      )}
    </div>
  );
}
