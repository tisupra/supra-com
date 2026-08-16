/* eslint-disable @typescript-eslint/no-require-imports */
import fs from "fs";
import path from "path";
import { db } from "../src/lib/db";

const importPath = path.join(process.cwd(), "data", "import.json");

if (!fs.existsSync(importPath)) {
  console.log("No data/import.json found — skipping historical import. Starting with an empty database.");
  process.exit(0);
}

const raw = JSON.parse(fs.readFileSync(importPath, "utf-8"));

type ChannelSeed = {
  slug: string;
  name: string;
  color: string;
  tracksGuests: number;
  tracksOrders: number;
  tracksEventCount: number;
  tracksDiscount: number;
  sortOrder: number;
};

const channelIdBySlug = new Map<string, number>();

const insertChannel = db.prepare(`
  INSERT INTO revenue_channels (name, slug, color, tracks_guests, tracks_orders, tracks_event_count, tracks_discount, sort_order, active)
  VALUES (@name, @slug, @color, @tracksGuests, @tracksOrders, @tracksEventCount, @tracksDiscount, @sortOrder, 1)
  ON CONFLICT(slug) DO UPDATE SET
    name = excluded.name, color = excluded.color,
    tracks_guests = excluded.tracks_guests, tracks_orders = excluded.tracks_orders,
    tracks_event_count = excluded.tracks_event_count, tracks_discount = excluded.tracks_discount,
    sort_order = excluded.sort_order
`);

const getChannelId = db.prepare(`SELECT id FROM revenue_channels WHERE slug = ?`);

const tx = db.transaction(() => {
  for (const ch of raw.channels as ChannelSeed[]) {
    insertChannel.run(ch);
    const row = getChannelId.get(ch.slug) as { id: number };
    channelIdBySlug.set(ch.slug, row.id);
  }

  const insertEntry = db.prepare(`
    INSERT INTO daily_entries (date, channel_id, guests, orders, event_count, revenue_gross, revenue_net, discount)
    VALUES (@date, @channelId, @guests, @orders, @eventCount, @revenueGross, @revenueNet, @discount)
    ON CONFLICT(date, channel_id) DO UPDATE SET
      guests = excluded.guests, orders = excluded.orders, event_count = excluded.event_count,
      revenue_gross = excluded.revenue_gross, revenue_net = excluded.revenue_net, discount = excluded.discount
  `);

  for (const e of raw.dailyEntries) {
    const channelId = channelIdBySlug.get(e.channelSlug);
    if (!channelId) continue;
    insertEntry.run({
      date: e.date,
      channelId,
      guests: e.guests,
      orders: e.orders,
      eventCount: e.eventCount,
      revenueGross: e.revenueGross,
      revenueNet: e.revenueNet ?? 0,
      discount: e.discount,
    });
  }

  const insertTarget = db.prepare(`
    INSERT INTO monthly_targets (year, month, channel_id, target_amount)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(year, month, channel_id) DO UPDATE SET target_amount = excluded.target_amount
  `);
  for (const t of raw.monthlyTargets) {
    const channelId = channelIdBySlug.get(t.channelSlug);
    if (!channelId) continue;
    insertTarget.run(t.year, t.month, channelId, t.targetAmount);
  }

  const insertCoversTarget = db.prepare(`
    INSERT INTO monthly_covers_target (year, month, target)
    VALUES (?, ?, ?)
    ON CONFLICT(year, month) DO UPDATE SET target = excluded.target
  `);
  for (const c of raw.monthlyCoversTarget) {
    insertCoversTarget.run(c.year, c.month, c.target);
  }
});

tx();

console.log(`Seeded ${raw.channels.length} channels, ${raw.dailyEntries.length} daily entries, ${raw.monthlyTargets.length} monthly targets.`);
