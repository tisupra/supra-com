import "server-only";
import { getMonthModel } from "./costs";
import { costBaseConfirmed, getFlag, getNumber } from "./settings";
import {
  addMonths, forecastMonthRevenue, getChannelSummaries, getDayOfWeekStats,
  getMissingDays, getMonthSeries, getMonthTotals, monthBounds,
} from "./analytics";

/**
 * The Health Score and the alerts that sit under it.
 *
 * Two rules this file exists to enforce:
 *  1. The score is never typed in — it is a consequence of the daily close.
 *  2. No alert is emitted without a number, the money it is worth, and the
 *     decision it is asking for. Anything merely interesting belongs on an
 *     analysis page, not here.
 */

export type Severity = "critical" | "serious" | "warning" | "good";

export type Alert = {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  action: string;
  /** Monthly value at stake, positive for opportunity, negative for cost. */
  worth?: number;
};

export type Pillar = { key: string; label: string; score: number; note: string };

export type Health = {
  score: number;
  band: "strong" | "stable" | "pressure" | "attention";
  bandLabel: string;
  verdict: string;
  pillars: Pillar[];
  alerts: Alert[];
  costBaseConfirmed: boolean;
};

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

/** ratio of 1.0 means "on target" and scores 85; the curve is deliberately gentle. */
function scoreAt(ratio: number): number {
  if (!Number.isFinite(ratio)) return 50;
  return clamp(85 + (ratio - 1) * 200);
}
/** For metrics where lower is better (cost percentages). */
function scoreUnder(actual: number, ceiling: number): number {
  if (!actual || !ceiling) return 50;
  return scoreAt(ceiling / actual);
}

function rsd(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

export function buildHealth(year: number, month: number, through: string): Health {
  const { daysInMonth, end } = monthBounds(year, month);
  const upTo = through < end ? through : end;
  const dayNo = Number(upTo.slice(8, 10));

  const totals = getMonthTotals(year, month, upTo);
  const series = getMonthSeries(6);
  const complete = series.filter((s) => s.year !== year || s.month !== month);
  const channels = getChannelSummaries(year, month, upTo).filter((c) => c.active);
  const dow = getDayOfWeekStats();

  const forecast = forecastMonthRevenue(year, month, upTo);
  const model = getMonthModel(year, month, upTo);
  const breakEvenDay = model.breakEvenPerDay;

  /* ───────────────────────────── pillars ───────────────────────────── */

  // Revenue & growth
  const paceRatio = totals.target > 0 ? forecast / totals.target : 1;
  const last3 = complete.slice(-3);
  const prev3 = complete.slice(-6, -3);
  const avg = (xs: { revenue: number }[]) => (xs.length ? xs.reduce((a, b) => a + b.revenue, 0) / xs.length : 0);
  const growthRatio = avg(prev3) > 0 ? avg(last3) / avg(prev3) : 1;
  const revenueScore = 0.6 * scoreAt(paceRatio) + 0.4 * scoreAt(growthRatio);

  // Profitability
  const bmNet = getNumber("bm_net_margin_pct", 12) / 100;
  const bmPrime = getNumber("bm_prime_cost_pct", 60) / 100;
  const marginScore = model.netMargin !== null ? scoreAt(model.netMargin / bmNet) : 50;
  const primeScore = model.primeCostPct !== null ? scoreUnder(model.primeCostPct, bmPrime) : 50;
  const profitScore = 0.5 * marginScore + 0.5 * primeScore;

  // Guests & demand
  const coversForecast = dayNo > 0 ? (totals.covers / dayNo) * daysInMonth : 0;
  const coversRatio = totals.coversTarget > 0 ? coversForecast / totals.coversTarget : 1;
  const coversTrend =
    complete.length >= 4 && complete[complete.length - 4].covers > 0
      ? complete[complete.length - 1].covers / complete[complete.length - 4].covers
      : 1;
  const guestScore = 0.5 * scoreAt(coversRatio) + 0.5 * scoreAt(coversTrend);

  // Capacity & ops
  const tradingDows = dow.filter((d) => d.days > 0);
  const aboveBE = tradingDows.filter((d) => d.avgRevenue >= breakEvenDay).length;
  const beShare = tradingDows.length ? aboveBE / tradingDows.length : 1;
  const missing = getMissingDays(year, month, upTo);
  const completeness = dayNo > 0 ? (dayNo - missing.length) / dayNo : 1;
  const opsScore = 0.6 * clamp(beShare * 100) + 0.4 * clamp(completeness * 100);

  // Team & labour
  const bmLabour = getNumber("bm_labour_cost_pct", 30) / 100;
  const labourScore = model.labourCostPct !== null ? scoreUnder(model.labourCostPct, bmLabour) : 50;

  const pillars: Pillar[] = [
    { key: "revenue", label: "Revenue & growth", score: Math.round(revenueScore), note: `${Math.round(paceRatio * 100)}% of target on current pace` },
    { key: "profit", label: "Profitability", score: Math.round(profitScore), note: `${((model.netMargin ?? 0) * 100).toFixed(1)}% net margin · ${((model.primeCostPct ?? 0) * 100).toFixed(1)}% prime` },
    { key: "guests", label: "Guests & demand", score: Math.round(guestScore), note: totals.coversTarget > 0 ? `${Math.round(coversRatio * 100)}% of the covers target` : "no covers target set" },
    { key: "ops", label: "Capacity & ops", score: Math.round(opsScore), note: `${aboveBE} of ${tradingDows.length} weekdays clear break-even` },
    { key: "team", label: "Team & labour", score: Math.round(labourScore), note: `${((model.labourCostPct ?? 0) * 100).toFixed(1)}% of revenue on labour` },
  ];

  const score = Math.round(
    0.25 * revenueScore + 0.25 * profitScore + 0.2 * guestScore + 0.15 * opsScore + 0.15 * labourScore
  );

  /* ───────────────────────────── alerts ────────────────────────────── */

  const alerts: Alert[] = [];

  // 1 — trading days that lose money
  const below = tradingDows.filter((d) => d.avgRevenue < breakEvenDay).sort((a, b) => a.avgRevenue - b.avgRevenue);
  if (below.length && breakEvenDay > 0) {
    const monthlyCost = below.reduce((sum, d) => sum + (breakEvenDay - d.avgRevenue) * (daysInMonth / 7), 0);
    const names = below.map((d) => d.name).join(" and ");
    alerts.push({
      id: "below-breakeven",
      severity: "critical",
      title: `${names} trade${below.length === 1 ? "s" : ""} below break-even`,
      detail: `You need <b>${rsd(breakEvenDay)} RSD/day</b> to cover costs. ${below
        .map((d) => `${d.name} averages <b>${rsd(d.avgRevenue)}</b>`)
        .join(", ")}. Every one of those days you open, you lose money.`,
      action: `<b>Costing ≈ ${rsd(monthlyCost)} RSD/month</b> (≈${(monthlyCost * 12 / 1e6).toFixed(1)}M a year).<br/>Decide: cut a shift, add a midweek offer, or close.`,
      worth: -monthlyCost,
    });
  }

  // 2 — growth carried by price rather than people
  if (complete.length >= 3) {
    const first = complete[0];
    const last = complete[complete.length - 1];
    if (first.avgCheck && last.avgCheck && first.diningCovers > 0 && last.diningCovers > 0) {
      const checkChange = last.avgCheck / first.avgCheck - 1;
      const coverChange = last.diningCovers / first.diningCovers - 1;
      if (checkChange >= 0.04 && coverChange <= -0.04) {
        alerts.push({
          id: "price-led",
          severity: "warning",
          title: "Growth is price-led, not traffic-led",
          detail: `Average check is up <b>${(checkChange * 100).toFixed(1)}%</b> since ${monthName(first.month)} (${rsd(first.avgCheck)} → ${rsd(last.avgCheck)} RSD), but covers are down <b>${(Math.abs(coverChange) * 100).toFixed(1)}%</b> (${rsd(first.diningCovers)} → ${rsd(last.diningCovers)}).`,
          action: `<b>Revenue is holding up only because each guest spends more.</b><br/>Decide: how much further can price go before traffic breaks?`,
        });
      }
    }
  }

  // 3 — channels off pace, worst first
  const parPace = dayNo / daysInMonth;
  const behind = channels
    .filter((c) => c.target > 0 && parPace > 0.15)
    .map((c) => ({ c, ratio: c.revenue / (c.target * parPace) }))
    .filter((x) => x.ratio < 0.9)
    // Ranked by the money at stake, so the biggest channel surfaces first
    // rather than whichever small line happens to be furthest off in percent.
    .sort((a, b) => (b.c.target - b.c.revenue) - (a.c.target - a.c.revenue))
    .slice(0, 2);
  for (const { c, ratio } of behind) {
    const expected = c.target * parPace;
    const perDayNeeded = (c.target - c.revenue) / Math.max(daysInMonth - dayNo, 1);
    const perDayNow = c.revenue / Math.max(dayNo, 1);
    alerts.push({
      id: `behind-${c.slug}`,
      severity: ratio < 0.8 ? "serious" : "warning",
      title: `${c.name} is ${Math.round((1 - ratio) * 100)}% behind its ${monthName(month)} pace`,
      detail: `${rsd(c.revenue)} RSD booked against <b>${rsd(expected)}</b> expected by day ${dayNo}. To reach ${rsd(c.target)} you now need <b>${rsd(perDayNeeded)}/day</b> — you are running ${rsd(perDayNow)}.`,
      action: `<b>Gap: ${rsd(Math.max(c.target - c.revenue, 0))} RSD across ${daysInMonth - dayNo} days.</b><br/>Decide: reforecast the target, or push the remaining weekends.`,
      worth: -(c.target - c.revenue),
    });
  }

  // 4 — channels running ahead
  const ahead = channels
    .filter((c) => c.target > 0 && parPace > 0.15)
    .map((c) => ({ c, ratio: c.revenue / (c.target * parPace) }))
    .filter((x) => x.ratio > 1.25)
    .sort((a, b) => b.ratio - a.ratio)
    .slice(0, 1);
  for (const { c, ratio } of ahead) {
    alerts.push({
      id: `ahead-${c.slug}`,
      severity: "good",
      title: `${c.name} is your fastest-growing line`,
      detail: `Already <b>${rsd(c.revenue)} of the ${rsd(c.target)} target</b> (${Math.round((c.revenue / c.target) * 100)}%) on day ${dayNo} — running <b>${Math.round((ratio - 1) * 100)}% ahead</b> of where it needs to be.`,
      action: `<b>This is the growth engine right now.</b><br/>Decide: protect next month's capacity and staff it properly.`,
    });
  }

  // 5 — the cheapest available win: a day only just clearing break-even
  const marginal = tradingDows
    .filter((d) => d.avgRevenue >= breakEvenDay && d.avgRevenue < breakEvenDay * 1.12)
    .sort((a, b) => a.avgRevenue - b.avgRevenue)[0];
  const strong = [...tradingDows].sort((a, b) => b.avgRevenue - a.avgRevenue)[3];
  if (marginal && strong && strong.avgRevenue > marginal.avgRevenue && breakEvenDay > 0) {
    const uplift = (strong.avgRevenue - marginal.avgRevenue) * (daysInMonth / 7);
    alerts.push({
      id: "cheapest-win",
      severity: "good",
      title: `${marginal.name} is the cheapest win available`,
      detail: `At ${rsd(marginal.avgRevenue)} RSD it clears break-even by only <b>${Math.round((marginal.avgRevenue / breakEvenDay - 1) * 100)}%</b>. Lifting it to ${strong.name}'s level is <b>+${rsd(strong.avgRevenue - marginal.avgRevenue)}/day</b> — on staff and rent you already pay.`,
      action: `<b>≈ +${rsd(uplift)} RSD/month at near-zero extra fixed cost.</b><br/>Decide: what goes on ${marginal.name}?`,
      worth: uplift,
    });
  }

  // 6 — prime cost over the ceiling
  if (getFlag("alert_prime_cost") && model.primeCostPct !== null && model.primeCostPct > bmPrime) {
    const over = model.primeCostPct - bmPrime;
    alerts.push({
      id: "prime-cost",
      severity: over > 0.03 ? "serious" : "warning",
      title: `Prime cost is ${(over * 100).toFixed(1)} points over your ceiling`,
      detail: `Food and labour together are <b>${(model.primeCostPct * 100).toFixed(1)}%</b> of revenue against a ceiling of ${(bmPrime * 100).toFixed(0)}%. Food ${(model.foodCostPct! * 100).toFixed(1)}%, labour ${(model.labourCostPct! * 100).toFixed(1)}%.`,
      action: `<b>Every point is worth ${rsd(model.revenue * 0.01)} RSD/month.</b><br/>Decide: is it the menu, the supplier, or the roster?`,
      worth: -(over * model.revenue),
    });
  }

  // 7 — labour over the ceiling
  if (getFlag("alert_labour") && model.labourCostPct !== null && model.labourCostPct > bmLabour + 0.005) {
    alerts.push({
      id: "labour",
      severity: "warning",
      title: `Labour is above ${(bmLabour * 100).toFixed(0)}% of revenue`,
      detail: `Running at <b>${(model.labourCostPct * 100).toFixed(1)}%</b>. Labour is semi-fixed — when covers fall and the roster does not shrink with them, margin goes within a single month.`,
      action: `<b>Decide: does the roster flex with the forecast, or with habit?</b>`,
    });
  }

  // 8 — average check falling two months running
  if (getFlag("alert_avg_check_falling") && complete.length >= 3) {
    const [a, b, c] = complete.slice(-3);
    if (a.avgCheck && b.avgCheck && c.avgCheck && b.avgCheck < a.avgCheck && c.avgCheck < b.avgCheck) {
      alerts.push({
        id: "check-falling",
        severity: "warning",
        title: "Average check has fallen two months running",
        detail: `${rsd(a.avgCheck)} → ${rsd(b.avgCheck)} → <b>${rsd(c.avgCheck)} RSD</b>. Spend per guest is the lever that has been holding revenue up.`,
        action: `<b>Decide: discounting, menu mix, or a change in who is coming in?</b>`,
      });
    }
  }

  // 9 — missing days
  if (getFlag("alert_unlogged_day") && missing.length > 0) {
    alerts.push({
      id: "missing-days",
      severity: missing.length > 2 ? "serious" : "warning",
      title: `${missing.length} day${missing.length > 1 ? "s" : ""} not logged this month`,
      detail: `Missing: <b>${missing.slice(0, 5).map((d) => d.slice(8)).join(", ")}${missing.length > 5 ? "…" : ""} ${monthName(month)}</b>. Every figure on every page is built from the daily close, so a gap here is a gap everywhere.`,
      action: `<b>The app shows these as missing rather than averaging over them.</b><br/>Decide: fill them in, or mark the day as closed.`,
    });
  }

  // 10 — the cost base is still the seeded default
  if (!costBaseConfirmed()) {
    alerts.push({
      id: "cost-base",
      severity: "warning",
      title: "Your cost base has not been confirmed yet",
      detail: `Break-even, net margin and every contribution figure are currently built on <b>starting estimates</b>, not your real numbers. Rent, food cost, labour and commission rates all need one pass.`,
      action: `<b>About an hour of work, once.</b><br/>Go to Settings → Cost base and confirm each figure.`,
    });
  }

  const order: Record<Severity, number> = { critical: 0, serious: 1, warning: 2, good: 3 };
  alerts.sort((a, b) => order[a.severity] - order[b.severity]);

  // A restaurant with an unresolved critical finding is not "strong", however
  // well the averages read. The score stays honest; the label refuses to gloss.
  const hasCritical = alerts.some((a) => a.severity === "critical");
  let band: Health["band"] = score >= 80 ? "strong" : score >= 65 ? "stable" : score >= 50 ? "pressure" : "attention";
  if (hasCritical && band === "strong") band = "stable";
  const bandLabel = { strong: "STRONG", stable: "STABLE", pressure: "UNDER PRESSURE", attention: "NEEDS ATTENTION" }[band];

  const verdict = buildVerdict(band, below.length, alerts);

  return { score, band, bandLabel, verdict, pillars, alerts, costBaseConfirmed: costBaseConfirmed() };
}

function buildVerdict(band: Health["band"], daysBelow: number, alerts: Alert[]): string {
  const priceLed = alerts.some((a) => a.id === "price-led");
  const head = {
    strong: "The restaurant is performing well",
    stable: "The restaurant is profitable and stable",
    pressure: "The restaurant is under real pressure",
    attention: "This month needs your attention",
  }[band];

  const clauses: string[] = [];
  if (daysBelow > 0) clauses.push(`<b>${daysBelow} of seven trading days lose money</b>`);
  if (priceLed) clauses.push("growth is being carried by <b>spend per guest rather than guest numbers</b>");
  if (!clauses.length) return `${head}, with nothing structural demanding a decision this week.`;
  const joined = clauses.length === 1 ? clauses[0] : `${clauses.slice(0, -1).join(", ")}, and ${clauses[clauses.length - 1]}`;
  return `${head} — but ${joined}.`;
}

function monthName(m: number): string {
  return ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][m - 1] ?? "";
}

/** Count of alerts that actually demand a decision — used for the nav badge. */
export function actionableAlertCount(health: Health): number {
  return health.alerts.filter((a) => a.severity !== "good").length;
}

export { addMonths };
