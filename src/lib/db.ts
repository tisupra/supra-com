import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
// Imported at BUILD time, so this data is baked into the compiled app —
// it survives even if the runtime `data/` folder is replaced by an empty
// mounted volume (e.g. when persistent storage is attached on a host).
import seedData from "../../data/import.json";

export const DB_PATH = path.join(process.cwd(), "data", "supra.db");
export const CWD = process.cwd();
export const SEED_CHANNEL_COUNT = (seedData as { channels?: unknown[] })?.channels?.length ?? 0;
export let lastSeedError: string | null = null;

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
      tracks_tables INTEGER NOT NULL DEFAULT 0,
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
      tables REAL,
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

    -- ── Phase 1: access control ──────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'server',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Phase 1: day-level operating data (one row per trading day) ──────
    -- daily_entries is per channel; this is the stuff that belongs to the
    -- day as a whole and is what unlocks the labour and capacity pages.
    CREATE TABLE IF NOT EXISTS daily_ops (
      date TEXT PRIMARY KEY,
      labour_hours REAL,
      staff_on_shift REAL,
      food_waste REAL,
      no_shows REAL,
      weather TEXT,
      note TEXT,
      closed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      closed_at TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Phase 1: decision log ────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS decisions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      decided_on TEXT NOT NULL,
      title TEXT NOT NULL,
      trigger TEXT,
      expected TEXT,
      metric TEXT,
      baseline TEXT,
      review_days INTEGER NOT NULL DEFAULT 30,
      result TEXT,
      verdict TEXT NOT NULL DEFAULT 'measuring',
      monthly_impact REAL,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Phase 1: key/value settings (cost base, benchmarks, alert rules) ─
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_daily_entries_date ON daily_entries(date);
    CREATE INDEX IF NOT EXISTS idx_daily_entries_channel ON daily_entries(channel_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_decisions_date ON decisions(decided_on);
  `);

  runMigrations(db);

  try {
    autoSeedIfEmpty(db);
  } catch (err) {
    lastSeedError = err instanceof Error ? `${err.message}\n${err.stack ?? ""}` : String(err);
    console.error("[autoSeedIfEmpty] failed:", err);
  }

  return db;
}

// `CREATE TABLE IF NOT EXISTS` above only shapes a *brand new* database — it's
// a no-op against a database file that already exists on disk (like the live
// production one, which already has real data). Whenever a new trackable field
// is added, it also needs to be added to any already-existing table here, or
// the column simply won't exist and every query referencing it will throw.
// This checks each table's actual columns via PRAGMA and adds anything missing,
// so it's safe to run on every boot regardless of whether the DB is brand new,
// mid-migration, or fully up to date.
function runMigrations(db: Database.Database) {
  function columnExists(table: string, column: string): boolean {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
    return cols.some((c) => c.name === column);
  }
  function addColumnIfMissing(table: string, column: string, ddl: string) {
    if (!columnExists(table, column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
    }
  }

  addColumnIfMissing("revenue_channels", "tracks_tables", "INTEGER NOT NULL DEFAULT 0");
  addColumnIfMissing("daily_entries", "tables", "REAL");

  // Phase 1 additions
  addColumnIfMissing("users", "last_login_at", "TEXT");
  addColumnIfMissing("revenue_channels", "commission_pct", "REAL NOT NULL DEFAULT 0");
  addColumnIfMissing("revenue_channels", "kind", "TEXT NOT NULL DEFAULT 'dining'");

  seedDefaultSettings(db);
  backfillChannelKinds(db);
  backfillChannelColors(db);
  enableTableTracking(db);
}

/**
 * Revenue per table was specifically asked for, so switch the field on for
 * dining channels once. After this the owner controls it from Settings.
 */
function enableTableTracking(db: Database.Database) {
  const done = db.prepare(`SELECT value FROM settings WHERE key = 'tables_enabled'`).get() as
    | { value: string }
    | undefined;
  if (done?.value === "1") return;
  db.exec(`UPDATE revenue_channels SET tracks_tables = 1 WHERE kind = 'dining'`);
  db.prepare(
    `INSERT INTO settings (key, value) VALUES ('tables_enabled', '1')
     ON CONFLICT(key) DO UPDATE SET value = '1'`
  ).run();
}

/**
 * `kind` and `commission_pct` are new columns, so every existing channel starts
 * at the column default. Infer sensible values once from the tracking flags the
 * user already set — delivery channels are the ones that count orders — then
 * record that it has run so the owner's own edits are never overwritten.
 */
function backfillChannelKinds(db: Database.Database) {
  const done = db.prepare(`SELECT value FROM settings WHERE key = 'channels_backfilled'`).get() as
    | { value: string }
    | undefined;
  if (done?.value === "1") return;

  db.exec(`
    UPDATE revenue_channels SET kind = CASE
      WHEN tracks_orders = 1 THEN 'delivery'
      WHEN tracks_event_count = 1 THEN 'event'
      ELSE 'dining' END;
    UPDATE revenue_channels SET commission_pct = 30 WHERE kind = 'delivery' AND commission_pct = 0;
  `);
  db.prepare(
    `INSERT INTO settings (key, value) VALUES ('channels_backfilled', '1')
     ON CONFLICT(key) DO UPDATE SET value = '1'`
  ).run();
}

/**
 * Move existing channels onto the validated categorical palette. The slot
 * ORDER is the colour-vision-safety mechanism, not decoration — adjacent slots
 * are the ones that must stay distinguishable in a stacked bar, so channels are
 * assigned in their display order and never cycled.
 */
const SERIES_PALETTE = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#4a3aa7", "#e34948"];

function backfillChannelColors(db: Database.Database) {
  const done = db.prepare(`SELECT value FROM settings WHERE key = 'palette_backfilled'`).get() as
    | { value: string }
    | undefined;
  if (done?.value === "1") return;

  const rows = db.prepare(`SELECT id FROM revenue_channels ORDER BY sort_order, id`).all() as { id: number }[];
  const upd = db.prepare(`UPDATE revenue_channels SET color = ? WHERE id = ?`);
  const tx = db.transaction(() => {
    rows.forEach((r, i) => upd.run(SERIES_PALETTE[i % SERIES_PALETTE.length], r.id));
  });
  tx();
  db.prepare(
    `INSERT INTO settings (key, value) VALUES ('palette_backfilled', '1')
     ON CONFLICT(key) DO UPDATE SET value = '1'`
  ).run();
}

// The cost base and benchmarks the whole app reasons from. Seeded once with
// sensible defaults so no page is ever blank; every value is editable in
// Settings and nothing here is treated as fact until the owner confirms it.
export const DEFAULT_SETTINGS: Record<string, string> = {
  // cost base — percentages are of revenue
  food_cost_pct: "31",
  labour_cost_pct: "30",
  labour_variable_share: "45", // % of labour that flexes with volume
  rent_monthly: "735000",
  utilities_monthly: "321500",
  utilities_fixed_share: "60",
  marketing_monthly: "183700",
  other_opex_monthly: "459300",
  packaging_pct_delivery: "2.5",
  // capacity
  seats: "60",
  tables: "20",
  services_per_day: "2",
  avg_party_size: "3.4",
  // benchmarks
  bm_food_cost_pct: "30",
  bm_labour_cost_pct: "30",
  bm_prime_cost_pct: "60",
  bm_net_margin_pct: "12",
  bm_seat_utilisation_pct: "60",
  // alert rules (1 = on)
  alert_below_breakeven: "1",
  alert_pace_off: "1",
  alert_prime_cost: "1",
  alert_labour: "1",
  alert_avg_check_falling: "1",
  alert_unlogged_day: "1",
  // which optional fields appear on the daily close. Off by default is
  // deliberate: the close staying under two minutes is what keeps it happening.
  field_labour_hours: "0",
  field_staff_on_shift: "0",
  field_food_waste: "0",
  field_no_shows: "0",
  field_weather: "1",
  field_note: "1",
  // misc
  currency: "RSD",
  cost_base_confirmed: "0",
};

function seedDefaultSettings(db: Database.Database) {
  const insert = db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING`
  );
  const tx = db.transaction(() => {
    for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) insert.run(k, v);
  });
  tx();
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
