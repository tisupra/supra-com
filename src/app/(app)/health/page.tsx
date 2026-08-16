import { requireCapability } from "@/lib/auth";
import { buildHealth, type Severity } from "@/lib/health";
import { getMonthModel } from "@/lib/costs";
import {
  forecastMonthRevenue, getAvailableMonths, getDayOfWeekStats, getMonthSeries,
  getMonthTotals, isoDate, monthBounds,
} from "@/lib/analytics";
import { formatNumber, formatRSD, MONTH_NAMES } from "@/lib/format";
import { VBar, Ring, SERIES, STATUS, fmtK } from "@/components/charts";
import { Card, Delta, MonthPicker, TopBar } from "@/components/ui";
import Link from "next/link";

export const dynamic = "force-dynamic";

const SEV_CLASS: Record<Severity, string> = { critical: "c", serious: "s", warning: "w", good: "g" };
const SEV_ICON: Record<Severity, string> = { critical: "!", serious: "▼", warning: "◐", good: "▲" };

export default async function HealthPage({
  searchParams,
}: { searchParams: Promise<{ year?: string; month?: string }> }) {
  const user = await requireCapability("health");
  const params = await searchParams;
  const now = new Date();
  const year = Number(params.year) || now.getFullYear();
  const month = Number(params.month) || now.getMonth() + 1;
  const showMoney = user.role !== "chef" && user.role !== "server";

  const { end, daysInMonth } = monthBounds(year, month);
  const today = isoDate(now);
  const through = today < end ? today : end;
  const dayNo = Math.min(Number(through.slice(8, 10)), daysInMonth);

  const health = buildHealth(year, month, through);
  const totals = getMonthTotals(year, month, through);
  const forecast = forecastMonthRevenue(year, month, through);
  const model = getMonthModel(year, month, through);
  const dow = getDayOfWeekStats();
  const series = getMonthSeries(6);
  const months = getAvailableMonths();

  // Same slice of the previous month, so a mid-month comparison is like for like.
  const prevM = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
  const prevDays = new Date(prevM.year, prevM.month, 0).getDate();
  const prevThrough = `${prevM.year}-${String(prevM.month).padStart(2, "0")}-${String(Math.min(dayNo, prevDays)).padStart(2, "0")}`;
  const prev = getMonthTotals(prevM.year, prevM.month, prevThrough);
  const vsPrev = prev.revenue > 0 ? totals.revenue / prev.revenue - 1 : null;

  const beDay = model.breakEvenPerDay;
  const ringColor = health.band === "strong" ? STATUS.good : health.band === "stable" ? STATUS.warn : health.band === "pressure" ? STATUS.serious : STATUS.crit;
  const pillarColor = (s: number) => (s >= 75 ? STATUS.good : s >= 60 ? STATUS.warn : s >= 45 ? STATUS.serious : STATUS.crit);
  const pillarInk = (s: number) => (s >= 75 ? "var(--good-ink)" : s >= 60 ? "var(--warn-ink)" : s >= 45 ? "var(--serious-ink)" : "var(--crit-ink)");

  const wins = health.alerts.filter((a) => a.severity === "good");
  const attention = health.alerts.filter((a) => a.severity !== "good");

  const noData = totals.revenue === 0 && totals.daysLogged === 0;

  return (
    <>
      <TopBar title="Health Score" sub={`${MONTH_NAMES[month - 1]} ${year} · day ${dayNo} of ${daysInMonth}`}>
        <MonthPicker path="/health" year={year} month={month} months={months} />
        <Link className="pill pri" href="/entry">Log today</Link>
      </TopBar>

      <div className="page-body">
        {noData ? (
          <Card title={`Nothing logged for ${MONTH_NAMES[month - 1]} ${year} yet`}
            subtitle="The Health Score is built entirely from the daily close — there is nothing to score until a day is logged.">
            <Link className="btn" href="/entry" style={{ display: "inline-block", textDecoration: "none", marginTop: 6 }}>
              Log a day
            </Link>
          </Card>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 336px", gap: 14 }} className="max-xl:grid-cols-1">
            {/* ── left column ── */}
            <div className="stack">
              {/* hero */}
              <div className="card" style={{ padding: "16px 18px" }}>
                <div style={{ display: "flex", gap: 20, alignItems: "center", flexWrap: "wrap" }}>
                  <div style={{ textAlign: "center" }}>
                    <Ring value={health.score} color={ringColor} size={116} fontSize={33} />
                    <div style={{
                      fontSize: 10.5, fontWeight: 660, marginTop: 8, display: "inline-block",
                      padding: "3px 10px", borderRadius: 20,
                      color: pillarInk(health.score), background: health.band === "strong" ? "#e7f6e7" : health.band === "stable" ? "#fdf3dd" : health.band === "pressure" ? "#fdeee7" : "#fbeaea",
                    }}>
                      {health.bandLabel}
                    </div>
                  </div>
                  <div style={{ width: 250, flex: "0 0 250px" }}>
                    <h3 style={{ fontSize: 14.5 }}>Supra Health Score</h3>
                    <div style={{ fontSize: 12, color: "var(--ink-2)", lineHeight: 1.55, marginTop: 7 }}
                      dangerouslySetInnerHTML={{ __html: health.verdict }} />
                    <div style={{ fontSize: 10.5, color: "var(--ink-3)", marginTop: 10, lineHeight: 1.5 }}>
                      A weighted blend of the five pillars, rebuilt from your own numbers every time this page loads.
                    </div>
                  </div>
                  <div style={{ flex: 1, minWidth: 260, paddingLeft: 20, borderLeft: "1px solid var(--grid)" }}>
                    {health.pillars.map((p) => (
                      <div key={p.key} style={{ display: "flex", alignItems: "center", gap: 11, padding: "7px 0", borderBottom: "1px solid var(--grid)" }}>
                        <div style={{ fontSize: 11.8, fontWeight: 580, width: 126, flex: "0 0 126px" }} title={p.note}>{p.label}</div>
                        <div style={{ flex: 1 }}>
                          <div className="bar"><i style={{ width: `${p.score}%`, background: pillarColor(p.score) }} /></div>
                        </div>
                        <div className="tabular" style={{ fontSize: 12.5, fontWeight: 680, width: 30, textAlign: "right", color: pillarInk(p.score) }}>
                          {p.score}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* alerts */}
              <Card
                title="What needs your attention"
                subtitle="Generated from your own numbers. Each one names the number, the money it is worth, and the decision it is asking you to make."
              >
                {health.alerts.length === 0 ? (
                  <div style={{ fontSize: 12, color: "var(--ink-3)", padding: "6px 0" }}>
                    Nothing is asking for a decision this week.
                  </div>
                ) : (
                  <div className="g-3" style={{ gap: 10 }}>
                    {health.alerts.map((a) => (
                      <div key={a.id} className={`al ${SEV_CLASS[a.severity]}`}>
                        <div className="ai">{SEV_ICON[a.severity]}</div>
                        <div style={{ minWidth: 0 }}>
                          <div className="t">{a.title}</div>
                          <div className="d" dangerouslySetInnerHTML={{ __html: a.detail }} />
                          <div className="act" dangerouslySetInnerHTML={{ __html: a.action }} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* break-even proof */}
              {showMoney && beDay > 0 && (
                <Card title="Average revenue by day of week — against your break-even line">
                  <div className="cs" style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
                    <span>All channels, every logged day.</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 660, color: "var(--crit-ink)" }}>
                      <svg width="22" height="3"><line x1="0" y1="1.5" x2="22" y2="1.5" stroke={STATUS.crit} strokeWidth="2.4" strokeDasharray="5 3" /></svg>
                      BREAK-EVEN {formatNumber(beDay)} RSD/day
                    </span>
                  </div>
                  <VBar
                    w={860} h={200} bw={58} line={beDay}
                    label="Average revenue by day of week against break-even"
                    data={dow.map((d) => {
                      const below = d.avgRevenue < beDay;
                      const marginal = !below && d.avgRevenue < beDay * 1.12;
                      return {
                        k: d.short,
                        v: d.avgRevenue,
                        c: below ? STATUS.crit : marginal ? STATUS.warn : SERIES[0],
                        labelColor: below ? "var(--crit-ink)" : marginal ? "var(--warn-ink)" : undefined,
                        keyColor: below ? "#a52a2a" : marginal ? "#8a6000" : undefined,
                        keyBold: below || marginal,
                        title: `${d.name}: ${formatRSD(d.avgRevenue)} average over ${d.days} days`,
                      };
                    })}
                  />
                  <div className="note">
                    {(() => {
                      const sorted = [...dow].filter((d) => d.days > 0).sort((a, b) => b.avgRevenue - a.avgRevenue);
                      const best = sorted[0];
                      const worst = sorted[sorted.length - 1];
                      if (!best || !worst) return null;
                      return (
                        <>
                          <b style={{ color: "var(--crit-ink)" }}>Read this:</b>{" "}
                          {best.name} averages <b>{formatRSD(best.avgRevenue)}</b> against {worst.name}&apos;s{" "}
                          <b>{formatRSD(worst.avgRevenue)}</b> — a {(best.avgRevenue / Math.max(worst.avgRevenue, 1)).toFixed(1)}× gap
                          on the same rent and largely the same roster.
                        </>
                      );
                    })()}
                  </div>
                </Card>
              )}
            </div>

            {/* ── right rail ── */}
            <div className="stack" style={{ gap: 12 }}>
              <Card title={`${MONTH_NAMES[month - 1]} at a glance`}>
                <div className="g-2" style={{ gap: 10 }}>
                  <MiniStat label="Revenue MTD" value={formatNumber(totals.revenue)} sub={<><Delta value={vsPrev} /> vs same days last month</>} />
                  <MiniStat label="Month-end forecast" value={formatNumber(forecast)}
                    sub={totals.target > 0 ? `${Math.round((forecast / totals.target) * 100)}% of ${fmtK(totals.target)} target` : "no target set"} />
                </div>
                <div style={{ height: 1, background: "var(--grid)", margin: "12px 0" }} />
                <div className="g-2" style={{ gap: 10 }}>
                  <MiniStat label="Average check" value={totals.avgCheck ? formatNumber(totals.avgCheck) : "—"} unit="RSD"
                    sub={(() => {
                      const done = series.filter((s) => !(s.year === year && s.month === month));
                      const p = done[done.length - 1];
                      if (!p?.avgCheck || !totals.avgCheck) return "dining covers";
                      return <><Delta value={totals.avgCheck / p.avgCheck - 1} /> vs {MONTH_NAMES[p.month - 1].slice(0, 3)}</>;
                    })()} />
                  <MiniStat label="Covers" value={formatNumber(totals.covers)}
                    sub={totals.coversTarget > 0 ? `${Math.round(((totals.covers / Math.max(dayNo, 1)) * daysInMonth / totals.coversTarget) * 100)}% of target on pace` : "no target set"} />
                </div>
                {showMoney && (
                  <>
                    <div style={{ height: 1, background: "var(--grid)", margin: "12px 0" }} />
                    <div className="g-2" style={{ gap: 10 }}>
                      <MiniStat label="Net margin" value={((model.netMargin ?? 0) * 100).toFixed(1)} unit="%"
                        sub={<span className={`chip ${(model.netMargin ?? 0) >= 0.1 ? "g" : "w"}`} style={{ fontSize: 9.5 }}>
                          {(model.netMargin ?? 0) >= 0.1 ? "healthy" : "thin"}
                        </span>} />
                      <MiniStat label="Prime cost" value={((model.primeCostPct ?? 0) * 100).toFixed(1)} unit="%"
                        sub={<span className={`chip ${(model.primeCostPct ?? 1) <= 0.6 ? "g" : "w"}`} style={{ fontSize: 9.5 }}>
                          {(model.primeCostPct ?? 1) <= 0.6 ? "within ceiling" : `${(((model.primeCostPct ?? 0) - 0.6) * 100).toFixed(1)}pt over`}
                        </span>} />
                    </div>
                  </>
                )}
              </Card>

              <Card title="Revenue — last 6 months" subtitle="Current month shown as forecast">
                <VBar
                  w={300} h={152} bw={30} m={{ t: 16, r: 4, b: 24, l: 40 }}
                  label="Revenue by month"
                  data={series.map((s) => {
                    const isCurrent = s.year === year && s.month === month;
                    const v = isCurrent ? forecast : s.revenue;
                    return {
                      k: MONTH_NAMES[s.month - 1].slice(0, 3),
                      v,
                      c: isCurrent ? "#9ec5f4" : SERIES[0],
                      labelColor: isCurrent ? "#1c5cab" : undefined,
                      title: `${MONTH_NAMES[s.month - 1]} ${s.year}: ${formatRSD(v)}${isCurrent ? " (forecast)" : ""}`,
                    };
                  })}
                />
                {series.length >= 2 && (
                  <div className="note">
                    6-month average{" "}
                    <b>{formatRSD(series.reduce((a, s) => a + (s.year === year && s.month === month ? forecast : s.revenue), 0) / series.length)}</b>.
                  </div>
                )}
              </Card>

              {wins.length > 0 && (
                <Card title="Working well" subtitle="Keep doing these">
                  {wins.map((w) => (
                    <div key={w.id} style={{ display: "flex", gap: 9, alignItems: "flex-start", padding: "8px 0", borderBottom: "1px solid var(--grid)", fontSize: 11.3, lineHeight: 1.45, color: "var(--ink-2)" }}>
                      <span style={{ width: 6, height: 6, borderRadius: "50%", flex: "0 0 6px", marginTop: 5, background: STATUS.good }} />
                      <span><b style={{ color: "var(--ink)" }}>{w.title}.</b>{" "}
                        <span dangerouslySetInnerHTML={{ __html: w.detail.replace(/<\/?b>/g, "") }} />
                      </span>
                    </div>
                  ))}
                </Card>
              )}

              {attention.length > 0 && (
                <Card title="Turn one into a decision" subtitle="Logging it means the app measures whether it worked">
                  <Link className="btn" href="/decisions" style={{ display: "inline-block", textDecoration: "none" }}>
                    Open the decision log
                  </Link>
                </Card>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function MiniStat({ label, value, unit, sub }: { label: string; value: string; unit?: string; sub?: React.ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: ".5px", color: "var(--ink-3)", fontWeight: 640 }}>{label}</div>
      <div className="tabular" style={{ fontSize: 20, fontWeight: 660, letterSpacing: "-.8px", marginTop: 3 }}>
        {value}{unit && <small style={{ fontSize: 11, color: "var(--ink-3)", fontWeight: 550 }}> {unit}</small>}
      </div>
      {sub && <div style={{ fontSize: 10.5, marginTop: 3, color: "var(--ink-3)", display: "flex", gap: 4, alignItems: "center", flexWrap: "wrap" }}>{sub}</div>}
    </div>
  );
}
