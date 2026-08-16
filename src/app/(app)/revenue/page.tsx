import Link from "next/link";
import { requireCapability } from "@/lib/auth";
import { getMonthModel } from "@/lib/costs";
import {
  forecastMonthRevenue, getAvailableMonths, getChannelSummaries, getDailySeries,
  getMonthSeries, getMonthTotals, isoDate, monthBounds,
} from "@/lib/analytics";
import { formatNumber, formatRSD, MONTH_NAMES } from "@/lib/format";
import { Bullets, Donut, Lines, Pct100, SBar, Spark, SERIES, fmtK } from "@/components/charts";
import { Card, Delta, Empty, Insight, Legend, MonthPicker, Tile, TopBar } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function RevenuePage({
  searchParams,
}: { searchParams: Promise<{ year?: string; month?: string }> }) {
  await requireCapability("revenue");
  const params = await searchParams;
  const now = new Date();
  const year = Number(params.year) || now.getFullYear();
  const month = Number(params.month) || now.getMonth() + 1;

  const { end, daysInMonth } = monthBounds(year, month);
  const today = isoDate(now);
  const through = today < end ? today : end;
  const dayNo = Math.min(Number(through.slice(8, 10)), daysInMonth);
  const daysLeft = Math.max(daysInMonth - dayNo, 0);

  const totals = getMonthTotals(year, month, through);
  const channels = getChannelSummaries(year, month, through);
  const active = channels.filter((c) => c.active || c.revenue > 0);
  const forecast = forecastMonthRevenue(year, month, through);
  const model = getMonthModel(year, month, through);
  const series = getMonthSeries(6);
  const months = getAvailableMonths();
  const daily = getDailySeries(year, month);

  const prevM = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
  const prevDays = new Date(prevM.year, prevM.month, 0).getDate();
  const prevThrough = `${prevM.year}-${String(prevM.month).padStart(2, "0")}-${String(Math.min(dayNo, prevDays)).padStart(2, "0")}`;
  const prev = getMonthTotals(prevM.year, prevM.month, prevThrough);
  const vsPrev = prev.revenue > 0 ? totals.revenue / prev.revenue - 1 : null;

  const perDay = totals.daysLogged > 0 ? totals.revenue / totals.daysLogged : 0;
  const needPerDay = daysLeft > 0 ? Math.max(totals.target - totals.revenue, 0) / daysLeft : 0;
  const bestDay = [...daily].sort((a, b) => b.revenue - a.revenue)[0];
  const sixMonthTotal = series.reduce((a, s) => a + s.revenue, 0);

  // Per-month channel breakdown, fetched once and reused by the stacked bar,
  // the mix-shift comparison and every sparkline in the table below.
  const seriesChannels = series.map((sm) => ({
    ...sm,
    channels: getChannelSummaries(sm.year, sm.month, sm.year === year && sm.month === month ? through : undefined),
  }));

  const withRevenue = active.filter((c) => c.revenue > 0);
  const mixTotal = withRevenue.reduce((a, c) => a + c.revenue, 0);

  // First month in the window that has data, for the mix-shift comparison.
  const firstMonth = series[0];
  const firstChannels = seriesChannels[0]?.channels ?? [];
  const showShift = !!firstMonth && !(firstMonth.year === year && firstMonth.month === month);

  if (totals.revenue === 0 && totals.daysLogged === 0) {
    return (
      <>
        <TopBar title="Revenue & Growth" sub={`${MONTH_NAMES[month - 1]} ${year}`}>
          <MonthPicker path="/revenue" year={year} month={month} months={months} />
        </TopBar>
        <div className="page-body">
          <Empty title={`Nothing logged for ${MONTH_NAMES[month - 1]} ${year}`}>
            Pick another month above, or <Link href="/entry" style={{ color: "var(--accent)" }}>log a day</Link> to start this one.
          </Empty>
        </div>
      </>
    );
  }

  return (
    <>
      <TopBar title="Revenue & Growth" sub={`${MONTH_NAMES[month - 1]} ${year} · day ${dayNo} of ${daysInMonth} · all channels`}>
        <MonthPicker path="/revenue" year={year} month={month} months={months} />
      </TopBar>

      <div className="page-body stack">
        {/* headline tiles */}
        <div className="g-6">
          <Tile label="Revenue MTD" value={formatNumber(totals.revenue)}
            sub={<><Delta value={vsPrev} /> vs same days last month</>} />
          <Tile label="Month-end forecast" value={formatNumber(forecast)}
            sub={totals.target > 0 ? `${Math.round((forecast / totals.target) * 100)}% of ${fmtK(totals.target)} target` : "no target set"} />
          <Tile label="Avg / trading day" value={formatNumber(perDay)}
            sub={model.breakEvenPerDay > 0
              ? <><span className={perDay >= model.breakEvenPerDay ? "up" : "dn"}>{(perDay / model.breakEvenPerDay).toFixed(2)}×</span> break-even</>
              : "no cost base yet"} />
          <Tile label="Best day" value={bestDay ? formatNumber(bestDay.revenue) : "—"}
            sub={bestDay ? new Date(bestDay.date + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : ""} />
          <Tile label="Needed / day to hit target"
            value={totals.target > 0 && daysLeft > 0 ? formatNumber(needPerDay) : "—"}
            tone={totals.target > 0 && needPerDay > perDay * 1.05 ? "bad" : undefined}
            sub={totals.target > 0 && daysLeft > 0
              ? <><span className={needPerDay > perDay ? "dn" : "up"}>{needPerDay > perDay ? "+" : ""}{perDay > 0 ? (((needPerDay - perDay) / perDay) * 100).toFixed(1) : "0"}%</span> vs current run-rate</>
              : "target met or no target"} />
          <Tile label={`Last ${series.length} months`} value={(sixMonthTotal / 1e6).toFixed(2)} unit="M"
            sub={series.length ? `${MONTH_NAMES[series[0].month - 1].slice(0, 3)}–${MONTH_NAMES[series[series.length - 1].month - 1].slice(0, 3)}` : ""} />
        </div>

        {/* monthly stack + mix */}
        <div className="r-23">
          <Card title="Monthly revenue by channel"
            subtitle="Stacked, so a single strong event month never reads as underlying growth.">
            <SBar
              w={720} h={230} bw={58}
              label="Monthly revenue by channel"
              colors={active.map((c) => c.color)}
              data={seriesChannels.map((s) => ({
                k: MONTH_NAMES[s.month - 1].slice(0, 3),
                vals: active.map((a) => s.channels.find((c) => c.id === a.id)?.revenue ?? 0),
              }))}
            />
            <Legend items={active.map((c) => ({ label: c.name, color: c.color }))} />
            <div className="note">
              {MONTH_NAMES[month - 1]} shows {dayNo} of {daysInMonth} days.
            </div>
          </Card>

          <Card title={`${MONTH_NAMES[month - 1]} mix so far`} subtitle={`Share of the ${formatRSD(totals.revenue)} booked`}>
            <div style={{ display: "flex", justifyContent: "center", margin: "2px 0 12px" }}>
              <Donut
                size={142}
                center={(totals.revenue / 1e6).toFixed(2) + "M"}
                sub="RSD booked"
                data={withRevenue.map((c) => ({ k: c.name, v: c.revenue, c: c.color }))}
              />
            </div>
            {withRevenue
              .slice()
              .sort((a, b) => b.revenue - a.revenue)
              .map((c) => (
                <div key={c.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, padding: "5.5px 0", borderBottom: "1px solid var(--grid)", color: "var(--ink-2)" }}>
                  <span><span className="dot" style={{ background: c.color }} />{c.name}</span>
                  <b className="tabular" style={{ color: "var(--ink)", fontWeight: 640 }}>
                    {mixTotal > 0 ? ((c.revenue / mixTotal) * 100).toFixed(1) : "0.0"}%
                  </b>
                </div>
              ))}
          </Card>
        </div>

        {/* targets + mix shift */}
        <div className="r-23">
          <Card title={`Progress against ${MONTH_NAMES[month - 1]} targets`}
            subtitle={<>Black marker = full-month target. On day {dayNo} of {daysInMonth}, &ldquo;on pace&rdquo; is <b style={{ color: "var(--ink)" }}>{Math.round((dayNo / daysInMonth) * 100)}%</b>.</>}>
            {active.some((c) => c.target > 0) ? (
              <div className="scroll-x">
                <Bullets
                  w={640} rowH={38}
                  label="Revenue against target by channel"
                  data={active.filter((c) => c.target > 0).map((c) => ({ k: c.name, v: c.revenue, t: c.target, c: c.color }))}
                />
              </div>
            ) : (
              <div style={{ fontSize: 12, color: "var(--ink-3)" }}>
                No targets set for this month. <Link href="/settings?tab=targets" style={{ color: "var(--accent)" }}>Set them in Settings</Link> to track pace.
              </div>
            )}
          </Card>

          <Card title="How the revenue mix has shifted"
            subtitle={showShift ? `${MONTH_NAMES[firstMonth.month - 1]} vs ${MONTH_NAMES[month - 1]} — the same total, split differently` : "Needs at least two months of history"}>
            {showShift ? (
              <>
                <MixRow label={MONTH_NAMES[firstMonth.month - 1].slice(0, 3)}
                  data={firstChannels.filter((c) => c.revenue > 0).map((c) => ({ k: c.name, v: c.revenue, c: c.color }))} />
                <MixRow label={MONTH_NAMES[month - 1].slice(0, 3)}
                  data={withRevenue.map((c) => ({ k: c.name, v: c.revenue, c: c.color }))} />
                {(() => {
                  const firstTotal = firstChannels.reduce((a, c) => a + c.revenue, 0);
                  const topFirst = [...firstChannels].sort((a, b) => b.revenue - a.revenue)[0];
                  const nowShare = mixTotal > 0 && topFirst ? (withRevenue.find((c) => c.id === topFirst.id)?.revenue ?? 0) / mixTotal : 0;
                  const thenShare = firstTotal > 0 && topFirst ? topFirst.revenue / firstTotal : 0;
                  if (!topFirst || thenShare === 0) return null;
                  const falling = nowShare < thenShare;
                  return (
                    <Insight heading="What this means" tone={falling ? "info" : "warn"}>
                      Dependence on <b>{topFirst.name}</b> has gone from <b>{(thenShare * 100).toFixed(0)}%</b> to{" "}
                      <b>{(nowShare * 100).toFixed(0)}%</b> of revenue.{" "}
                      {falling
                        ? "That is real diversification — and it is why a shortfall in one channel need not show up in the headline number."
                        : "Concentration is increasing. A single channel carrying more of the business is also carrying more of the risk."}
                    </Insight>
                  );
                })()}
              </>
            ) : (
              <div style={{ fontSize: 12, color: "var(--ink-3)" }}>Come back once a second month has been logged.</div>
            )}
          </Card>
        </div>

        {/* daily trend */}
        <Card title={`Daily revenue — ${MONTH_NAMES[month - 1]} ${year}`}
          subtitle={model.breakEvenPerDay > 0 ? "Dashed line is the daily revenue needed to cover all costs." : "Set your cost base in Settings to see the break-even line."}>
          <div className="scroll-x">
            <Lines
              w={Math.max(760, daily.length * 34)} h={210}
              label="Daily revenue"
              m={{ t: 20, r: 20, b: 26, l: 50 }}
              labels={daily.map((d) => d.date.slice(8))}
              hline={model.breakEvenPerDay > 0 ? model.breakEvenPerDay : undefined}
              series={[{ name: "", v: daily.map((d) => d.revenue), c: SERIES[0], area: true }]}
            />
          </div>
        </Card>

        {/* channel table */}
        <Card title={`Channel detail — ${MONTH_NAMES[month - 1]} month to date`}>
          <div className="scroll-x">
            <table className="data" style={{ marginTop: 6, minWidth: 900 }}>
              <thead>
                <tr>
                  <th>Channel</th>
                  <th className="n">Revenue MTD</th>
                  <th className="n">Share</th>
                  <th className="n">Avg / day</th>
                  <th className="n">Guests / orders</th>
                  <th className="n">Avg ticket</th>
                  <th className="n">Target</th>
                  <th className="n">Pace</th>
                  <th>Status</th>
                  <th>Trend</th>
                </tr>
              </thead>
              <tbody>
                {active.map((c) => {
                  const units = c.tracksOrders ? c.orders : c.guests;
                  const avgTicket = units > 0 ? c.revenue / units : null;
                  const pace = c.target > 0 ? c.revenue / c.target : null;
                  const par = dayNo / daysInMonth;
                  const rel = pace !== null && par > 0 ? pace / par : null;
                  const spark = seriesChannels.map((s) => s.channels.find((x) => x.id === c.id)?.revenue ?? 0);
                  return (
                    <tr key={c.id}>
                      <td className="b"><span className="dot" style={{ background: c.color }} />{c.name}</td>
                      <td className="n b">{formatNumber(c.revenue)}</td>
                      <td className="n">{mixTotal > 0 ? ((c.revenue / mixTotal) * 100).toFixed(1) : "0.0"}%</td>
                      <td className="n">{formatNumber(totals.daysLogged > 0 ? c.revenue / totals.daysLogged : 0)}</td>
                      <td className="n">{units > 0 ? `${formatNumber(units)} ${c.tracksOrders ? "orders" : "guests"}` : "—"}</td>
                      <td className="n">{avgTicket ? formatNumber(avgTicket) : "—"}</td>
                      <td className="n">{c.target > 0 ? formatNumber(c.target) : "—"}</td>
                      <td className="n" style={{ fontWeight: 660, color: rel === null ? "var(--ink-3)" : rel >= 1 ? "#046b04" : rel >= 0.92 ? "#8a6000" : "#a52a2a" }}>
                        {pace !== null ? `${Math.round(pace * 100)}%` : "—"}
                      </td>
                      <td>
                        {rel === null ? <span className="chip n">no target</span>
                          : rel >= 1.15 ? <span className="chip g">{Math.round((rel - 1) * 100)}% ahead</span>
                            : rel >= 0.95 ? <span className="chip g">on pace</span>
                              : rel >= 0.85 ? <span className="chip w">{Math.round((1 - rel) * 100)}% behind</span>
                                : <span className="chip c">{Math.round((1 - rel) * 100)}% behind</span>}
                      </td>
                      <td><Spark v={spark} c={c.color} /></td>
                    </tr>
                  );
                })}
                <tr className="total">
                  <td className="b">TOTAL</td>
                  <td className="n b">{formatNumber(totals.revenue)}</td>
                  <td className="n b">100%</td>
                  <td className="n b">{formatNumber(perDay)}</td>
                  <td className="n">{formatNumber(totals.covers)} / {formatNumber(totals.orders)}</td>
                  <td className="n">—</td>
                  <td className="n b">{totals.target > 0 ? formatNumber(totals.target) : "—"}</td>
                  <td className="n b">{totals.target > 0 ? `${Math.round((totals.revenue / totals.target) * 100)}%` : "—"}</td>
                  <td>
                    {totals.target > 0 && (
                      forecast >= totals.target
                        ? <span className="chip g">on track</span>
                        : <span className="chip w">{Math.round((1 - forecast / totals.target) * 100)}% short on forecast</span>
                    )}
                  </td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  );
}

function MixRow({ label, data }: { label: string; data: { k: string; v: number; c: string }[] }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 11, marginBottom: 9 }}>
      <div style={{ width: 34, flex: "0 0 34px", fontSize: 11, fontWeight: 660, color: "var(--ink-2)" }}>{label}</div>
      <div style={{ flex: 1 }}>
        <Pct100 w={330} h={30} data={data} />
      </div>
    </div>
  );
}
