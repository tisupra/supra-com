import "server-only";
import { db } from "./db";
import { dowIndex } from "./analytics";

/**
 * Everything the Daily Close screen needs.
 *
 * The benchmarks here are what make anomaly flags possible *while the person
 * is still typing* — comparing tonight against the last four of the same
 * weekday, rather than against a monthly average that would call every Monday
 * a disaster and every Saturday a triumph.
 */

export type DailyOps = {
  date: string;
  labourHours: number | null;
  staffOnShift: number | null;
  foodWaste: number | null;
  noShows: number | null;
  weather: string | null;
  note: string | null;
  closedBy: number | null;
  closedAt: string | null;
  closedByName: string | null;
};

export function getDailyOps(date: string): DailyOps | null {
  const r = db
    .prepare(
      `SELECT o.*, u.name as closedByName FROM daily_ops o
       LEFT JOIN users u ON u.id = o.closed_by WHERE o.date = ?`
    )
    .get(date) as
    | {
        date: string; labour_hours: number | null; staff_on_shift: number | null;
        food_waste: number | null; no_shows: number | null; weather: string | null;
        note: string | null; closed_by: number | null; closed_at: string | null; closedByName: string | null;
      }
    | undefined;
  if (!r) return null;
  return {
    date: r.date,
    labourHours: r.labour_hours,
    staffOnShift: r.staff_on_shift,
    foodWaste: r.food_waste,
    noShows: r.no_shows,
    weather: r.weather,
    note: r.note,
    closedBy: r.closed_by,
    closedAt: r.closed_at,
    closedByName: r.closedByName,
  };
}

export type DailyOpsPatch = Partial<{
  labourHours: number | null;
  staffOnShift: number | null;
  foodWaste: number | null;
  noShows: number | null;
  weather: string | null;
  note: string | null;
}>;

const OPS_COLUMNS: Record<keyof DailyOpsPatch, string> = {
  labourHours: "labour_hours",
  staffOnShift: "staff_on_shift",
  foodWaste: "food_waste",
  noShows: "no_shows",
  weather: "weather",
  note: "note",
};

/**
 * Writes only the keys actually present in `patch`. A field that is switched
 * off in Settings is never submitted, and must therefore never be overwritten
 * with null — otherwise turning a field off would silently erase its history.
 */
export function upsertDailyOps(input: {
  date: string;
  patch: DailyOpsPatch;
  closedBy: number | null;
  close: boolean;
}): void {
  const keys = (Object.keys(input.patch) as (keyof DailyOpsPatch)[]).filter((k) => k in OPS_COLUMNS);
  const cols = keys.map((k) => OPS_COLUMNS[k]);

  const insertCols = ["date", ...cols, "closed_by", "closed_at", "updated_at"];
  const insertVals = [
    "@date",
    ...keys.map((k) => `@${k}`),
    "@closedBy",
    "CASE WHEN @close = 1 THEN datetime('now') ELSE NULL END",
    "datetime('now')",
  ];
  const updates = [
    ...cols.map((c) => `${c} = excluded.${c}`),
    "closed_by = COALESCE(excluded.closed_by, daily_ops.closed_by)",
    "closed_at = CASE WHEN @close = 1 THEN datetime('now') ELSE daily_ops.closed_at END",
    "updated_at = datetime('now')",
  ];

  const params: Record<string, unknown> = { date: input.date, closedBy: input.closedBy, close: input.close ? 1 : 0 };
  for (const k of keys) params[k] = input.patch[k] ?? null;

  db.prepare(
    `INSERT INTO daily_ops (${insertCols.join(", ")}) VALUES (${insertVals.join(", ")})
     ON CONFLICT(date) DO UPDATE SET ${updates.join(", ")}`
  ).run(params);
}

/* ───────────────────────────── benchmarks ─────────────────────────────── */

export type ChannelBenchmark = {
  channelId: number;
  samples: number;
  avgRevenue: number;
  avgUnits: number | null; // guests or orders, whichever the channel tracks
};

function previousSameWeekdays(date: string, count: number): string[] {
  const [y, m, d] = date.split("-").map(Number);
  const base = Date.UTC(y, m - 1, d);
  const out: string[] = [];
  for (let i = 1; i <= count; i++) {
    const dt = new Date(base - i * 7 * 864e5);
    out.push(
      `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`
    );
  }
  return out;
}

/** Average of the last `lookback` occurrences of the same weekday, per channel. */
export function getChannelBenchmarks(date: string, lookback = 4): Map<number, ChannelBenchmark> {
  const dates = previousSameWeekdays(date, lookback);
  const out = new Map<number, ChannelBenchmark>();
  if (!dates.length) return out;

  const placeholders = dates.map(() => "?").join(",");
  const rows = db
    .prepare(
      `SELECT de.channel_id as channelId,
              COUNT(*) as samples,
              AVG(de.revenue_net) as avgRevenue,
              AVG(COALESCE(de.guests, de.orders)) as avgUnits
       FROM daily_entries de
       WHERE de.date IN (${placeholders})
       GROUP BY de.channel_id`
    )
    .all(...dates) as { channelId: number; samples: number; avgRevenue: number; avgUnits: number | null }[];

  for (const r of rows) {
    out.set(r.channelId, {
      channelId: r.channelId,
      samples: r.samples,
      avgRevenue: r.avgRevenue ?? 0,
      avgUnits: r.avgUnits,
    });
  }
  return out;
}

/** Whole-day benchmark for the same weekday, used by the day summary. */
export function getDayBenchmark(date: string, lookback = 4): { avgRevenue: number; avgCovers: number; samples: number } {
  const dates = previousSameWeekdays(date, lookback);
  const placeholders = dates.map(() => "?").join(",");
  const rows = db
    .prepare(
      `SELECT de.date as date,
              SUM(de.revenue_net) as revenue,
              SUM(CASE WHEN rc.tracks_guests = 1 THEN COALESCE(de.guests,0) ELSE 0 END) as covers
       FROM daily_entries de JOIN revenue_channels rc ON rc.id = de.channel_id
       WHERE de.date IN (${placeholders}) GROUP BY de.date`
    )
    .all(...dates) as { date: string; revenue: number; covers: number }[];
  if (!rows.length) return { avgRevenue: 0, avgCovers: 0, samples: 0 };
  return {
    avgRevenue: rows.reduce((a, r) => a + (r.revenue ?? 0), 0) / rows.length,
    avgCovers: rows.reduce((a, r) => a + (r.covers ?? 0), 0) / rows.length,
    samples: rows.length,
  };
}

export const WEEKDAY_LABEL = (date: string) =>
  ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][dowIndex(date)];
