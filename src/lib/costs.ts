import "server-only";
import { db } from "./db";
import { getNumber, getRate } from "./settings";
import { forecastMonthRevenue } from "./analytics";

/**
 * The single place the cost model lives. Every profitability, break-even and
 * contribution figure in the app comes from here, so the numbers can never
 * disagree between two pages.
 *
 * The split that matters is fixed vs variable:
 *   • variable — food, the part of labour that flexes with volume, platform
 *     commission, packaging, and the metered part of utilities.
 *   • fixed — rent, the standing part of utilities, marketing, other opex,
 *     and the part of labour that is paid whether anyone turns up or not.
 *
 * Contribution margin = 1 − variable rate. Break-even = fixed ÷ contribution
 * margin. Everything else follows from those two.
 */

export type CostModel = {
  revenue: number;
  daysInMonth: number;

  foodCost: number;
  labourCost: number;
  commission: number;
  packaging: number;
  rent: number;
  utilities: number;
  marketing: number;
  otherOpex: number;

  totalCosts: number;
  netProfit: number;
  netMargin: number | null;

  foodCostPct: number | null;
  labourCostPct: number | null;
  primeCost: number;
  primeCostPct: number | null;

  fixedCosts: number;
  variableCosts: number;
  variableRate: number;
  contributionMargin: number;

  breakEvenRevenue: number;
  breakEvenPerDay: number;
  pctOfBreakEven: number | null;
  marginOfSafety: number | null;
  breakEvenDayOfMonth: number | null;

  /** Contribution margin for in-house covers only (no platform commission). */
  diningContributionMargin: number;
};

/**
 * Average revenue of the last complete months with data. Used only to size the
 * *fixed* half of labour, so break-even stays a stable number instead of
 * drifting down in a quiet month — which would defeat the whole point of it.
 */
export function referenceRevenue(year: number, month: number): number {
  const key = `${year}-${String(month).padStart(2, "0")}`;
  const rows = db
    .prepare(
      `SELECT substr(date,1,7) as ym, SUM(revenue_net) as rev
       FROM daily_entries GROUP BY ym HAVING ym < ? ORDER BY ym DESC LIMIT 3`
    )
    .all(key) as { ym: string; rev: number }[];
  if (!rows.length) return 0;
  return rows.reduce((a, r) => a + r.rev, 0) / rows.length;
}

function monthBounds(year: number, month: number) {
  const daysInMonth = new Date(year, month, 0).getDate();
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const end = `${year}-${String(month).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`;
  return { start, end, daysInMonth };
}

/** Revenue and commission for a month, commission taken per channel rate. */
export function revenueAndCommission(start: string, end: string) {
  const rows = db
    .prepare(
      `SELECT rc.id, rc.commission_pct as pct, COALESCE(SUM(de.revenue_net), 0) as rev
       FROM revenue_channels rc
       LEFT JOIN daily_entries de ON de.channel_id = rc.id AND de.date >= ? AND de.date <= ?
       GROUP BY rc.id`
    )
    .all(start, end) as { id: number; pct: number; rev: number }[];

  let revenue = 0;
  let commission = 0;
  let commissionableRevenue = 0;
  for (const r of rows) {
    revenue += r.rev;
    if (r.pct > 0) {
      commission += r.rev * (r.pct / 100);
      commissionableRevenue += r.rev;
    }
  }
  return { revenue, commission, commissionableRevenue };
}

/**
 * Build the model for a calendar month. `revenueOverride` lets a caller
 * evaluate the model at a different revenue level (used for forecasts and the
 * what-if levers) without re-querying.
 */
export function getCostModel(year: number, month: number, revenueOverride?: number): CostModel {
  const { start, end, daysInMonth } = monthBounds(year, month);
  const actual = revenueAndCommission(start, end);

  // Scale commission with the override so a forecast stays internally coherent.
  const scale = revenueOverride !== undefined && actual.revenue > 0 ? revenueOverride / actual.revenue : 1;
  const revenue = revenueOverride ?? actual.revenue;
  const commission = actual.commission * scale;
  const deliveryRevenue = actual.commissionableRevenue * scale;

  const foodRate = getRate("food_cost_pct", 0.31);
  const labourRate = getRate("labour_cost_pct", 0.3);
  const labourVariableShare = getRate("labour_variable_share", 0.45);
  const utilitiesFixedShare = getRate("utilities_fixed_share", 0.6);
  const packagingRate = getRate("packaging_pct_delivery", 0.025);

  const rent = getNumber("rent_monthly");
  const utilities = getNumber("utilities_monthly");
  const marketing = getNumber("marketing_monthly");
  const otherOpex = getNumber("other_opex_monthly");

  const foodCost = revenue * foodRate;
  const packaging = deliveryRevenue * packagingRate;

  // Labour is semi-fixed. The fixed half is sized off a stable reference month
  // so it behaves like a real standing cost; only the rostered half flexes with
  // trading. At reference revenue this reconciles exactly to the % entered.
  const refRevenue = referenceRevenue(year, month) || revenue;
  const fixedLabour = refRevenue * labourRate * (1 - labourVariableShare);
  const variableLabour = revenue * labourRate * labourVariableShare;
  const labourCost = fixedLabour + variableLabour;

  const totalCosts = foodCost + labourCost + commission + packaging + rent + utilities + marketing + otherOpex;
  const netProfit = revenue - totalCosts;

  const variableCosts =
    foodCost + variableLabour + commission + packaging + utilities * (1 - utilitiesFixedShare);
  const fixedCosts =
    rent + utilities * utilitiesFixedShare + marketing + otherOpex + fixedLabour;

  const variableRate = revenue > 0 ? variableCosts / revenue : 0;
  const contributionMargin = 1 - variableRate;

  const breakEvenRevenue = contributionMargin > 0 ? fixedCosts / contributionMargin : 0;
  const breakEvenPerDay = daysInMonth > 0 ? breakEvenRevenue / daysInMonth : 0;

  const primeCost = foodCost + labourCost;

  return {
    revenue,
    daysInMonth,
    foodCost,
    labourCost,
    commission,
    packaging,
    rent,
    utilities,
    marketing,
    otherOpex,
    totalCosts,
    netProfit,
    netMargin: revenue > 0 ? netProfit / revenue : null,
    foodCostPct: revenue > 0 ? foodCost / revenue : null,
    labourCostPct: revenue > 0 ? labourCost / revenue : null,
    primeCost,
    primeCostPct: revenue > 0 ? primeCost / revenue : null,
    fixedCosts,
    variableCosts,
    variableRate,
    contributionMargin,
    breakEvenRevenue,
    breakEvenPerDay,
    pctOfBreakEven: breakEvenRevenue > 0 ? revenue / breakEvenRevenue : null,
    marginOfSafety: revenue > 0 && breakEvenRevenue > 0 ? (revenue - breakEvenRevenue) / revenue : null,
    breakEvenDayOfMonth:
      revenue > 0 && breakEvenRevenue > 0 && breakEvenRevenue <= revenue
        ? Math.ceil((breakEvenRevenue / revenue) * daysInMonth)
        : null,
    diningContributionMargin: 1 - (foodRate + labourRate * labourVariableShare),
  };
}

/**
 * The model for a month as it should be *read*.
 *
 * A month in progress has only part of its revenue but all of its fixed costs,
 * so evaluating it on revenue-to-date produces a nonsense loss. Every page
 * therefore evaluates an incomplete month at its forecast level, and a finished
 * month at what actually happened.
 */
export function getMonthModel(year: number, month: number, through?: string): CostModel {
  const { end } = monthBounds(year, month);
  if (!through || through >= end) return getCostModel(year, month);
  const forecast = forecastMonthRevenue(year, month, through);
  return getCostModel(year, month, forecast || undefined);
}

/** The most recent month that ran to its end — the fair basis for a preview. */
export function lastCompleteMonth(today: string): { year: number; month: number } | null {
  const rows = db
    .prepare(`SELECT DISTINCT substr(date,1,7) as ym FROM daily_entries ORDER BY ym DESC LIMIT 12`)
    .all() as { ym: string }[];
  for (const r of rows) {
    const [y, m] = r.ym.split("-").map(Number);
    const { end } = monthBounds(y, m);
    if (end < today) return { year: y, month: m };
  }
  return null;
}
