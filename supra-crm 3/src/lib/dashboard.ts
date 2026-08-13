import { db } from "./db";
import { getAllChannels } from "./channels";

export type ChannelMix = {
  channelId: number;
  name: string;
  color: string;
  revenue: number;
  share: number;
};

export type DailyPoint = {
  date: string;
  total: number;
  byChannel: Record<string, number>; // slug -> revenue
};

export type DashboardData = {
  year: number;
  month: number;
  totalRevenue: number;
  prevMonthRevenue: number;
  vsLastMonthPct: number | null;
  target: number;
  achievedPct: number | null;
  pacePct: number | null;
  totalCovers: number;
  avgPerCover: number | null;
  totalOrders: number;
  avgPerOrder: number | null;
  daysLogged: number;
  daysInMonth: number;
  revenueMix: ChannelMix[];
  dailySeries: DailyPoint[];
  dayOfWeekPerf: { day: string; avgRevenue: number; avgCovers: number; days: number }[];
  monthlyTrend: { year: number; month: number; total: number }[];
};

function monthBounds(year: number, month: number) {
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const daysInMonth = new Date(year, month, 0).getDate();
  const end = `${year}-${String(month).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`;
  return { start, end, daysInMonth };
}

function sumRevenueForRange(start: string, end: string): number {
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(revenue_net), 0) as total FROM daily_entries WHERE date >= ? AND date <= ?`
    )
    .get(start, end) as { total: number };
  return row.total;
}

export function getDashboardData(year: number, month: number): DashboardData {
  const channels = getAllChannels();
  const { start, end, daysInMonth } = monthBounds(year, month);

  const totalRevenue = sumRevenueForRange(start, end);

  const prevDate = new Date(year, month - 2, 1);
  const prevY = prevDate.getFullYear();
  const prevM = prevDate.getMonth() + 1;
  const prevBounds = monthBounds(prevY, prevM);
  const prevMonthRevenue = sumRevenueForRange(prevBounds.start, prevBounds.end);
  const vsLastMonthPct = prevMonthRevenue > 0 ? (totalRevenue - prevMonthRevenue) / prevMonthRevenue : null;

  const targetRow = db
    .prepare(
      `SELECT COALESCE(SUM(target_amount), 0) as t FROM monthly_targets WHERE year = ? AND month = ?`
    )
    .get(year, month) as { t: number };
  const target = targetRow.t;
  const achievedPct = target > 0 ? totalRevenue / target : null;

  const daysLoggedRow = db
    .prepare(`SELECT COUNT(DISTINCT date) as c FROM daily_entries WHERE date >= ? AND date <= ?`)
    .get(start, end) as { c: number };
  const daysLogged = daysLoggedRow.c;
  const pacePct =
    target > 0 && daysLogged > 0
      ? totalRevenue / (target * (daysLogged / daysInMonth))
      : null;

  const coversRow = db
    .prepare(
      `SELECT COALESCE(SUM(guests), 0) as covers, COALESCE(SUM(CASE WHEN rc.tracks_guests = 1 THEN revenue_net ELSE 0 END), 0) as inhouse_rev
       FROM daily_entries de JOIN revenue_channels rc ON rc.id = de.channel_id
       WHERE de.date >= ? AND de.date <= ?`
    )
    .get(start, end) as { covers: number; inhouse_rev: number };
  const totalCovers = coversRow.covers || 0;
  const avgPerCover = totalCovers > 0 ? coversRow.inhouse_rev / totalCovers : null;

  const ordersRow = db
    .prepare(
      `SELECT COALESCE(SUM(orders), 0) as orders, COALESCE(SUM(CASE WHEN rc.tracks_orders = 1 THEN revenue_net ELSE 0 END), 0) as delivery_rev
       FROM daily_entries de JOIN revenue_channels rc ON rc.id = de.channel_id
       WHERE de.date >= ? AND de.date <= ?`
    )
    .get(start, end) as { orders: number; delivery_rev: number };
  const totalOrders = ordersRow.orders || 0;
  const avgPerOrder = totalOrders > 0 ? ordersRow.delivery_rev / totalOrders : null;

  const mixRows = db
    .prepare(
      `SELECT channel_id, COALESCE(SUM(revenue_net),0) as revenue
       FROM daily_entries WHERE date >= ? AND date <= ? GROUP BY channel_id`
    )
    .all(start, end) as { channel_id: number; revenue: number }[];
  const mixByChannel = new Map(mixRows.map((r) => [r.channel_id, r.revenue]));
  const revenueMix: ChannelMix[] = channels
    .map((c) => {
      const revenue = mixByChannel.get(c.id) ?? 0;
      return {
        channelId: c.id,
        name: c.name,
        color: c.color,
        revenue,
        share: totalRevenue > 0 ? revenue / totalRevenue : 0,
      };
    })
    .filter((m) => m.revenue > 0 || channels.find((c) => c.id === m.channelId)?.active);

  const dailyRows = db
    .prepare(
      `SELECT de.date as date, de.channel_id as channel_id, COALESCE(SUM(de.revenue_net),0) as revenue
       FROM daily_entries de WHERE de.date >= ? AND de.date <= ?
       GROUP BY de.date, de.channel_id ORDER BY de.date ASC`
    )
    .all(start, end) as { date: string; channel_id: number; revenue: number }[];
  const channelById = new Map(channels.map((c) => [c.id, c]));
  const dailyMap = new Map<string, DailyPoint>();
  for (const row of dailyRows) {
    const ch = channelById.get(row.channel_id);
    if (!ch) continue;
    if (!dailyMap.has(row.date)) {
      dailyMap.set(row.date, { date: row.date, total: 0, byChannel: {} });
    }
    const point = dailyMap.get(row.date)!;
    point.total += row.revenue;
    point.byChannel[ch.slug] = (point.byChannel[ch.slug] ?? 0) + row.revenue;
  }
  const dailySeries = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  const dowRows = db
    .prepare(
      `SELECT date, COALESCE(SUM(revenue_net),0) as total, COALESCE(SUM(guests),0) as covers
       FROM daily_entries WHERE date >= ? AND date <= ? GROUP BY date`
    )
    .all(start, end) as { date: string; total: number; covers: number }[];
  const dowNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const dowAgg: Record<string, { revSum: number; coversSum: number; days: number }> = {};
  for (const r of dowRows) {
    const d = new Date(r.date + "T00:00:00");
    const name = dowNames[d.getDay()];
    if (!dowAgg[name]) dowAgg[name] = { revSum: 0, coversSum: 0, days: 0 };
    dowAgg[name].revSum += r.total;
    dowAgg[name].coversSum += r.covers;
    dowAgg[name].days += 1;
  }
  const orderedDow = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const dayOfWeekPerf = orderedDow
    .filter((d) => dowAgg[d])
    .map((d) => ({
      day: d,
      avgRevenue: dowAgg[d].revSum / dowAgg[d].days,
      avgCovers: dowAgg[d].coversSum / dowAgg[d].days,
      days: dowAgg[d].days,
    }));

  const monthlyTrendRows = db
    .prepare(
      `SELECT substr(date,1,4) as y, substr(date,6,2) as m, COALESCE(SUM(revenue_net),0) as total
       FROM daily_entries WHERE substr(date,1,4) = ? GROUP BY y, m ORDER BY m ASC`
    )
    .all(String(year)) as { y: string; m: string; total: number }[];
  const monthlyTrend = monthlyTrendRows.map((r) => ({
    year: parseInt(r.y, 10),
    month: parseInt(r.m, 10),
    total: r.total,
  }));

  return {
    year,
    month,
    totalRevenue,
    prevMonthRevenue,
    vsLastMonthPct,
    target,
    achievedPct,
    pacePct,
    totalCovers,
    avgPerCover,
    totalOrders,
    avgPerOrder,
    daysLogged,
    daysInMonth,
    revenueMix,
    dailySeries,
    dayOfWeekPerf,
    monthlyTrend,
  };
}

export function getAvailableMonths(): { year: number; month: number }[] {
  const rows = db
    .prepare(
      `SELECT DISTINCT substr(date,1,4) as y, substr(date,6,2) as m FROM daily_entries ORDER BY y DESC, m DESC`
    )
    .all() as { y: string; m: string }[];
  return rows.map((r) => ({ year: parseInt(r.y, 10), month: parseInt(r.m, 10) }));
}
