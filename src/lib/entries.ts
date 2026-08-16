import { db } from "./db";
import type { DailyEntry } from "./types";

type Row = {
  id: number;
  date: string;
  channel_id: number;
  guests: number | null;
  orders: number | null;
  event_count: number | null;
  tables: number | null;
  revenue_gross: number | null;
  revenue_net: number;
  discount: number | null;
  notes: string | null;
};

function mapRow(r: Row): DailyEntry {
  return {
    id: r.id,
    date: r.date,
    channelId: r.channel_id,
    guests: r.guests,
    orders: r.orders,
    eventCount: r.event_count,
    tables: r.tables,
    revenueGross: r.revenue_gross,
    revenueNet: r.revenue_net,
    discount: r.discount,
    notes: r.notes,
  };
}

export function getEntriesForDate(date: string): DailyEntry[] {
  const rows = db
    .prepare(`SELECT * FROM daily_entries WHERE date = ?`)
    .all(date) as Row[];
  return rows.map(mapRow);
}

export function getEntriesForRange(startDate: string, endDate: string): DailyEntry[] {
  const rows = db
    .prepare(`SELECT * FROM daily_entries WHERE date >= ? AND date <= ? ORDER BY date ASC`)
    .all(startDate, endDate) as Row[];
  return rows.map(mapRow);
}

export function upsertDailyEntry(input: {
  date: string;
  channelId: number;
  guests: number | null;
  orders: number | null;
  eventCount: number | null;
  tables: number | null;
  revenueGross: number | null;
  revenueNet: number;
  discount: number | null;
  notes?: string | null;
}): void {
  db.prepare(
    `INSERT INTO daily_entries
      (date, channel_id, guests, orders, event_count, tables, revenue_gross, revenue_net, discount, notes, updated_at)
     VALUES (@date, @channelId, @guests, @orders, @eventCount, @tables, @revenueGross, @revenueNet, @discount, @notes, datetime('now'))
     ON CONFLICT(date, channel_id) DO UPDATE SET
       guests = excluded.guests,
       orders = excluded.orders,
       event_count = excluded.event_count,
       tables = excluded.tables,
       revenue_gross = excluded.revenue_gross,
       revenue_net = excluded.revenue_net,
       discount = excluded.discount,
       notes = excluded.notes,
       updated_at = datetime('now')`
  ).run({
    date: input.date,
    channelId: input.channelId,
    guests: input.guests,
    orders: input.orders,
    eventCount: input.eventCount,
    tables: input.tables,
    revenueGross: input.revenueGross,
    revenueNet: input.revenueNet,
    discount: input.discount,
    notes: input.notes ?? null,
  });
}

export function deleteEntry(date: string, channelId: number): void {
  db.prepare(`DELETE FROM daily_entries WHERE date = ? AND channel_id = ?`).run(date, channelId);
}
