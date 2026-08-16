import "server-only";
import { db, DEFAULT_SETTINGS } from "./db";

/**
 * Everything the app reasons from that isn't a logged transaction lives here:
 * the cost base, capacity, benchmarks and alert switches. All editable in
 * Settings — the app never invents a number and then hides where it came from.
 */

let cache: Map<string, string> | null = null;

function load(): Map<string, string> {
  if (cache) return cache;
  const rows = db.prepare(`SELECT key, value FROM settings`).all() as { key: string; value: string }[];
  cache = new Map(rows.map((r) => [r.key, r.value]));
  return cache;
}

export function invalidateSettingsCache(): void {
  cache = null;
}

export function getSetting(key: string): string {
  return load().get(key) ?? DEFAULT_SETTINGS[key] ?? "";
}

export function getNumber(key: string, fallback = 0): number {
  const raw = getSetting(key);
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

/** A percentage stored as "31" comes back as 0.31. */
export function getRate(key: string, fallback = 0): number {
  return getNumber(key, fallback * 100) / 100;
}

export function getFlag(key: string): boolean {
  return getSetting(key) === "1";
}

export function getAllSettings(): Record<string, string> {
  const out: Record<string, string> = { ...DEFAULT_SETTINGS };
  for (const [k, v] of load()) out[k] = v;
  return out;
}

export function setSetting(key: string, value: string): void {
  db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  ).run(key, value);
  invalidateSettingsCache();
}

export function setSettings(patch: Record<string, string>): void {
  const stmt = db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  );
  const tx = db.transaction(() => {
    for (const [k, v] of Object.entries(patch)) stmt.run(k, v);
  });
  tx();
  invalidateSettingsCache();
}

/** Has the owner reviewed the seeded defaults? Until they have, we say so on screen. */
export function costBaseConfirmed(): boolean {
  return getFlag("cost_base_confirmed");
}
