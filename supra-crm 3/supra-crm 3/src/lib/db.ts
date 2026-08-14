import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
// Imported at BUILD time, so this data is baked into the compiled app —
// it survives even if the runtime `data/` folder is replaced by an empty
// mounted volume (e.g. when persistent storage is attached on a host).
import seedData from "../../data/import.json";

const DB_PATH = path.join(process.cwd(), "data", "supra.db");

// Ensure data dir exists
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

declare global {
  // eslint-disable-next-line no-var
  var __supraDb: Database.Database | undefined;
}

function createConnection() {
  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS revenue_channels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      color TEXT NOT NULL DEFAULT '#2f6f4f',
      tracks_guests INTEGER NOT NULL DEFAULT 0,
      tracks_orders INTEGER NOT NULL DEFAULT 0,
      tracks_event_count INTEGER NOT NULL DEFAULT 0,
      tracks_discount INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS daily_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      channel_id INTEGER NOT NULL REFERENCES revenue_channels(id) ON DELETE CASCADE,
      guests REAL,
      orders REAL,
      event_count REAL,
      revenue_gross REAL,
      revenue_net REAL NOT NULL DEFAULT 0,
      discount REAL,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(date, channel_id)
    );

    CREATE TABLE IF NOT EXISTS monthly_targets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      year INTEGER NOT NULL,
      month INTEGER NOT NULL,
      channel_id INTEGER NOT NULL REFERENCES revenue_channels(id) ON DELETE CASCADE,
      target_amount REAL NOT NULL DEFAULT 0,
      UNIQUE(year, month, channel_id)
    );

    CREATE TABLE IF NOT EXISTS monthly_covers_target (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      year INTEGER NOT NULL,
      month INTEGER NOT NULL,
      target REAL NOT NULL DEFAULT 0,
      UNIQUE(year, month)
    );

    CREATE INDEX IF NOT EXISTS idx_daily_entries_date ON daily_entries(date);
    CREATE INDEX IF NOT EXISTS idx_daily_entries_channel ON daily_entries(channel_id);
  `);

  autoSeedIfEmpty(db);

  return db;
}

// If the database is brand new (no channels yet), load the historical data
// that was bundled into the app at build time. This makes the app self-heal
// after any event that wipes the runtime data folder — a fresh deploy, a
// newly attached volume, etc — without needing a manual command.
function autoSeedIfEmpty(db: Database.Database) {
  const { c: channelCount } = db
    .prepare(`SELECT COUNT(*) as c FROM revenue_channels`)
    .get() as { c: number };
  if (channelCount > 0) return;

  const data = seedData as {
    channels: {
      slug: string;
      name: string;
      color: string;
      tracksGuests: number;
      tracksOrders: number;
      tracksEventCount: number;
      tracksDiscount: number;
      sortOrder: number;
    }[];
    dailyEntries: {
      date: string;
      channelSlug: string;
      guests: number | null;
      orders: number | null;
      eventCount: number | null;
      revenueGross: number | null;
      revenueNet: number | null;
      discount: number | null;
    }[];
    monthlyTargets: { year: number; month: number; channelSlug: string; targetAmount: number }[];
    monthlyCoversTarget: { year: number; month: number; target: number }[];
  };

  if (!data?.channels?.length) return;

  const channelIdBySlug = new Map<string, number>();

  const insertChannel = db.prepare(`
    INSERT INTO revenue_channels (name, slug, color, tracks_guests, tracks_orders, tracks_event_count, tracks_discount, sort_order, active)
    VALUES (@name, @slug, @color, @tracksGuests, @tracksOrders, @tracksEventCount, @tracksDiscount, @sortOrder, 1)
    ON CONFLICT(slug) DO NOTHING
  `);
  const getChannelId = db.prepare(`SELECT id FROM revenue_channels WHERE slug = ?`);

  const tx = db.transaction(() => {
    for (const ch of data.channels) {
      insertChannel.run(ch);
      const row = getChannelId.get(ch.slug) as { id: number };
      channelIdBySlug.set(ch.slug, row.id);
    }

    const insertEntry = db.prepare(`
      INSERT INTO daily_entries (date, channel_id, guests, orders, event_count, revenue_gross, revenue_net, discount)
      VALUES (@date, @channelId, @guests, @orders, @eventCount, @revenueGross, @revenueNet, @discount)
      ON CONFLICT(date, channel_id) DO NOTHING
    `);
    for (const e of data.dailyEntries) {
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
      ON CONFLICT(year, month, channel_id) DO NOTHING
    `);
    for (const t of data.monthlyTargets) {
      const channelId = channelIdBySlug.get(t.channelSlug);
      if (!channelId) continue;
      insertTarget.run(t.year, t.month, channelId, t.targetAmount);
    }

    const insertCoversTarget = db.prepare(`
      INSERT INTO monthly_covers_target (year, month, target)
      VALUES (?, ?, ?)
      ON CONFLICT(year, month) DO NOTHING
    `);
    for (const c of data.monthlyCoversTarget) {
      insertCoversTarget.run(c.year, c.month, c.target);
    }
  });

  tx();
}

export const db = global.__supraDb ?? createConnection();
if (process.env.NODE_ENV !== "production") global.__supraDb = db;
