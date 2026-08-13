import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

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
  return db;
}

export const db = global.__supraDb ?? createConnection();
if (process.env.NODE_ENV !== "production") global.__supraDb = db;
