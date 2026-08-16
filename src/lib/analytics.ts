import "server-only";
import { db } from "./db";

/**
 * Shared query layer. Every page reads its numbers from here so the same
 * quantity can never be computed two different ways on two different screens.
 *
 * Definitions used consistently across the whole app:
 *   • covers      — guests across channels that track guests (dining + events)
 *   • average check — dining revenue ÷ dining covers (events excluded: an event
 *     guest spends ~3× a walk-in and would otherwise distort the trend)
 *   • a trading day — any date with at least one entry logged
 */

export const DOW_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const DOW_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function monthBounds(year: number, month: number) {
  const daysInMonth = new Date(year, month, 0).getDate();
  const p = (n: number) => String(n).padStart(2, "0");
  return {
    start: `${year}-${p(month)}-01`,
    end: `${year}-${p(month)}-${p(daysInMonth)}`,
    daysInMonth,
  };
}

export function isoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Monday = 0 … Sunday = 6, from a 'YYYY-MM-DD' string, with no timezone drift. */
export function dowIndex(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

export function addMonths(year: number, month: number, delta: number) {
  const d = new Date(year, month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

/* ─────────────────────────────── channels ──────────────────────────────── */

export type ChannelKind = "dining" | "delivery" | "event";

export type ChannelSummary = {
  id: number;
  name: string;
  slug: string;
  color: string;
  kind: ChannelKind;
  commissionPct: number;
  active: boolean;
  tracksGuests: boolean;
  tracksOrders: boolean;
  revenue: number;
  guests: number;
  orders: number;
  target: number;
};

export function getChannelSummaries(year: number, month: number, through?: string): ChannelSummary[] {
  const { start, end } = monthBounds(year, month);
  const hi = through && through < end ? through : end;
  const rows = db
    .prepare(
      `SELECT rc.id, rc.name, rc.slug, rc.color, rc.kind, rc.commission_pct as commissionPct,
              rc.active, rc.tracks_guests as tg, rc.tracks_orders as to_,
              COALESCE(SUM(de.revenue_net), 0) as revenue,
              COALESCE(SUM(de.guests), 0) as guests,
              COALESCE(SUM(de.orders), 0) as orders,
              COALESCE((SELECT target_amount FROM monthly_targets mt
                        WHERE mt.channel_id = rc.id AND mt.year = ? AND mt.month = ?), 0) as target
       FROM revenue_channels rc
       LEFT JOIN daily_entries de ON de.channel_id = rc.id AND de.date >= ? AND de.date <= ?
       GROUP BY rc.id
       ORDER BY rc.sort_order, rc.id`
    )
    .all(year, month, start, hi) as (Omit<ChannelSummary, "kind" | "active" | "tracksGuests" | "tracksOrders"> & {
      kind: string; active: number; tg: number; to_: number;
    })[];

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    color: r.color,
    kind: (["dining", "delivery", "event"].includes(r.kind) ? r.kind : "dining") as ChannelKind,
    commissionPct: r.commissionPct ?? 0,
    active: !!r.active,
    tracksGuests: !!r.tg,
    tracksOrders: !!r.to_,
    revenue: r.revenue,
    guests: r.guests,
    orders: r.orders,
    target: r.target,
  }));
}

/* ──────────────────────────── month aggregates ─────────────────────────── */

export type MonthTotals = {
  year: number;
  month: number;
  revenue: number;
  covers: number;
  orders: number;
  daysLogged: number;
  daysInMonth: number;
  diningRevenue: number;
  diningCovers: number;
  avgCheck: number | null;
  target: number;
  coversTarget: number;
};

export function getMonthTotals(year: number, month: number, through?: string): MonthTotals {
  const { start, end, daysInMonth } = monthBounds(year, month);
  const hi = through && through < end ? through : end;

  const agg = db
    .prepare(
      `SELECT COALESCE(SUM(de.revenue_net), 0) as revenue,
              COALESCE(SUM(CASE WHEN rc.tracks_guests = 1 THEN de.guests ELSE 0 END), 0) as covers,
              COALESCE(SUM(de.orders), 0) as orders,
              COALESCE(SUM(CASE WHEN rc.kind = 'dining' THEN de.revenue_net ELSE 0 END), 0) as diningRevenue,
              COALESCE(SUM(CASE WHEN rc.kind = 'dining' THEN de.guests ELSE 0 END), 0) as diningCovers,
              COUNT(DISTINCT de.date) as daysLogged
       FROM daily_entries de JOIN revenue_channels rc ON rc.id = de.channel_id
       WHERE de.date >= ? AND de.date <= ?`
    )
    .get(start, hi) as {
      revenue: number; covers: number; orders: number; diningRevenue: number; diningCovers: number; daysLogged: number;
    };

  const target = (db
    .prepare(`SELECT COALESCE(SUM(target_amount), 0) as t FROM monthly_targets WHERE year = ? AND month = ?`)
    .get(year, month) as { t: number }).t;

  const coversTarget = (db
    .prepare(`SELECT COALESCE(target, 0) as t FROM monthly_covers_target WHERE year = ? AND month = ?`)
    .get(year, month) as { t: number } | undefined)?.t ?? 0;

  return {
    year, month,
    revenue: agg.revenue,
    covers: agg.covers,
    orders: agg.orders,
    daysLogged: agg.daysLogged,
    daysInMonth,
    diningRevenue: agg.diningRevenue,
    diningCovers: agg.diningCovers,
    avgCheck: agg.diningCovers > 0 ? agg.diningRevenue / agg.diningCovers : null,
    target,
    coversTarget,
  };
}

/** The most recent `count` months that have any data, oldest first. */
export function getRecentMonths(count = 6): { year: number; month: number }[] {
  const rows = db
    .prepare(
      `SELECT DISTINCT substr(date,1,4) as y, substr(date,6,2) as m
       FROM daily_entries ORDER BY y DESC, m DESC LIMIT ?`
    )
    .all(count) as { y: string; m: string }[];
  return rows.map((r) => ({ year: Number(r.y), month: Number(r.m) })).reverse();
}

export function getMonthSeries(count = 6, through?: string): MonthTotals[] {
  return getRecentMonths(count).map((m) => getMonthTotals(m.year, m.month, through));
}

/** Every month that has data, newest first — for the month picker. */
export function getAvailableMonths(): { year: number; month: number }[] {
  const rows = db
    .prepare(`SELECT DISTINCT substr(date,1,4) as y, substr(date,6,2) as m FROM daily_entries ORDER BY y DESC, m DESC`)
    .all() as { y: string; m: string }[];
  return rows.map((r) => ({ year: Number(r.y), month: Number(r.m) }));
}

/* ──────────────────────────── day of week ──────────────────────────────── */

export type DowStat = { dow: number; name: string; short: string; avgRevenue: number; avgCovers: number; days: number; avgCheck: number | null };

/** All-channel revenue by weekday, averaged over every logged day. */
export function getDayOfWeekStats(fromDate?: string): DowStat[] {
  const rows = db
    .prepare(
      `SELECT de.date as date,
              SUM(de.revenue_net) as revenue,
              SUM(CASE WHEN rc.tracks_guests = 1 THEN COALESCE(de.guests,0) ELSE 0 END) as covers,
              SUM(CASE WHEN rc.kind = 'dining' THEN de.revenue_net ELSE 0 END) as diningRevenue,
              SUM(CASE WHEN rc.kind = 'dining' THEN COALESCE(de.guests,0) ELSE 0 END) as diningCovers
       FROM daily_entries de JOIN revenue_channels rc ON rc.id = de.channel_id
       ${fromDate ? "WHERE de.date >= ?" : ""}
       GROUP BY de.date`
    )
    .all(...(fromDate ? [fromDate] : [])) as {
      date: string; revenue: number; covers: number; diningRevenue: number; diningCovers: number;
    }[];

  const acc = Array.from({ length: 7 }, () => ({ rev: 0, covers: 0, dRev: 0, dCovers: 0, days: 0 }));
  for (const r of rows) {
    const i = dowIndex(r.date);
    acc[i].rev += r.revenue ?? 0;
    acc[i].covers += r.covers ?? 0;
    acc[i].dRev += r.diningRevenue ?? 0;
    acc[i].dCovers += r.diningCovers ?? 0;
    acc[i].days += 1;
  }
  return acc.map((a, i) => ({
    dow: i,
    name: DOW_NAMES[i],
    short: DOW_SHORT[i],
    avgRevenue: a.days ? a.rev / a.days : 0,
    avgCovers: a.days ? a.covers / a.days : 0,
    avgCheck: a.dCovers > 0 ? a.dRev / a.dCovers : null,
    days: a.days,
  }));
}

/* ───────────────────────────── daily series ────────────────────────────── */

export function getDailySeries(year: number, month: number): { date: string; revenue: number; byChannel: Record<number, number> }[] {
  const { start, end } = monthBounds(year, month);
  const rows = db
    .prepare(
      `SELECT date, channel_id as channelId, COALESCE(SUM(revenue_net),0) as revenue
       FROM daily_entries WHERE date >= ? AND date <= ? GROUP BY date, channel_id ORDER BY date`
    )
    .all(start, end) as { date: string; channelId: number; revenue: number }[];

  const map = new Map<string, { date: string; revenue: number; byChannel: Record<number, number> }>();
  for (const r of rows) {
    if (!map.has(r.date)) map.set(r.date, { date: r.date, revenue: 0, byChannel: {} });
    const p = map.get(r.date)!;
    p.revenue += r.revenue;
    p.byChannel[r.channelId] = (p.byChannel[r.channelId] ?? 0) + r.revenue;
  }
  return [...map.values()];
}

/** Dates in the month with no entry at all — shown as missing, never averaged over. */
export function getMissingDays(year: number, month: number, upTo?: string): string[] {
  const { start, end, daysInMonth } = monthBounds(year, month);
  const hi = upTo && upTo < end ? upTo : end;
  const logged = new Set(
    (db.prepare(`SELECT DISTINCT date FROM daily_entries WHERE date >= ? AND date <= ?`).all(start, hi) as { date: string }[])
      .map((r) => r.date)
  );
  const out: string[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (iso > hi) break;
    if (!logged.has(iso)) out.push(iso);
  }
  return out;
}

/* ───────────────────────────── forecasting ─────────────────────────────── */

/**
 * Project a month to its end. Straight run-rate would over-weight whichever
 * weekdays happen to have passed, so this weights the remaining days by their
 * historic share — a month with three Sundays left is worth more than one with
 * three Mondays left.
 */
export function forecastMonthRevenue(year: number, month: number, through: string): number {
  const totals = getMonthTotals(year, month, through);
  if (totals.revenue === 0) return 0;
  const { start, daysInMonth } = monthBounds(year, month);
  const dow = getDayOfWeekStats();
  const weight = (iso: string) => dow[dowIndex(iso)].avgRevenue || 1;

  // Only days that were actually logged count as "done". An unlogged day is
  // treated as still to come, so a gap in the data never reads as a bad month.
  const logged = new Set(
    (db.prepare(`SELECT DISTINCT date FROM daily_entries WHERE date >= ? AND date <= ?`).all(start, through) as { date: string }[])
      .map((r) => r.date)
  );

  let doneWeight = 0;
  let todoWeight = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (logged.has(iso)) doneWeight += weight(iso);
    else todoWeight += weight(iso);
  }
  if (doneWeight === 0) return totals.revenue;
  return totals.revenue + (totals.revenue / doneWeight) * todoWeight;
}

/** The last date anything was logged for — the app's idea of "today". */
export function lastLoggedDate(): string | null {
  const row = db.prepare(`SELECT MAX(date) as d FROM daily_entries`).get() as { d: string | null };
  return row.d;
}

/* ─────────────────────── which days are logged ─────────────────────────── */

export type DayLogStatus = {
  date: string;
  day: number;
  dow: number;
  /** Any channel has an entry for this date. */
  logged: boolean;
  /** The day was explicitly closed off on the Daily Close screen. */
  closed: boolean;
  revenue: number;
  channels: number;
  isFuture: boolean;
  isToday: boolean;
};

/**
 * Every date in a month with its logging state, so the Daily Close can show at
 * a glance what is done and what is missing. A future date is never "missing".
 */
export function getMonthLogStatus(year: number, month: number, today: string): DayLogStatus[] {
  const { start, end, daysInMonth } = monthBounds(year, month);

  const rows = db
    .prepare(
      `SELECT date, COALESCE(SUM(revenue_net), 0) as revenue, COUNT(*) as channels
       FROM daily_entries WHERE date >= ? AND date <= ? GROUP BY date`
    )
    .all(start, end) as { date: string; revenue: number; channels: number }[];
  const byDate = new Map(rows.map((r) => [r.date, r]));

  const closedRows = db
    .prepare(`SELECT date FROM daily_ops WHERE date >= ? AND date <= ? AND closed_at IS NOT NULL`)
    .all(start, end) as { date: string }[];
  const closed = new Set(closedRows.map((r) => r.date));

  const out: DayLogStatus[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const row = byDate.get(iso);
    out.push({
      date: iso,
      day: d,
      dow: dowIndex(iso),
      logged: !!row,
      closed: closed.has(iso),
      revenue: row?.revenue ?? 0,
      channels: row?.channels ?? 0,
      isFuture: iso > today,
      isToday: iso === today,
    });
  }
  return out;
}
