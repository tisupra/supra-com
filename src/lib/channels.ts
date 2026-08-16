import { db } from "./db";
import type { RevenueChannel } from "./types";

type Row = {
  id: number;
  name: string;
  slug: string;
  color: string;
  tracks_guests: number;
  tracks_orders: number;
  tracks_event_count: number;
  tracks_discount: number;
  tracks_tables: number;
  sort_order: number;
  active: number;
  created_at: string;
};

function mapRow(r: Row): RevenueChannel {
  return {
    id: r.id,
    name: r.name,
    slug: r.slug,
    color: r.color,
    tracksGuests: !!r.tracks_guests,
    tracksOrders: !!r.tracks_orders,
    tracksEventCount: !!r.tracks_event_count,
    tracksDiscount: !!r.tracks_discount,
    tracksTables: !!r.tracks_tables,
    sortOrder: r.sort_order,
    active: !!r.active,
    createdAt: r.created_at,
  };
}

export function getAllChannels(): RevenueChannel[] {
  const rows = db
    .prepare(`SELECT * FROM revenue_channels ORDER BY sort_order ASC, id ASC`)
    .all() as Row[];
  return rows.map(mapRow);
}

export function getActiveChannels(): RevenueChannel[] {
  return getAllChannels().filter((c) => c.active);
}

export function getChannelBySlug(slug: string): RevenueChannel | undefined {
  const row = db
    .prepare(`SELECT * FROM revenue_channels WHERE slug = ?`)
    .get(slug) as Row | undefined;
  return row ? mapRow(row) : undefined;
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function createChannel(input: {
  name: string;
  color: string;
  tracksGuests: boolean;
  tracksOrders: boolean;
  tracksEventCount: boolean;
  tracksDiscount: boolean;
  tracksTables: boolean;
}): RevenueChannel {
  const baseSlug = slugify(input.name);
  let slug = baseSlug;
  let n = 1;
  while (getChannelBySlug(slug)) {
    n += 1;
    slug = `${baseSlug}-${n}`;
  }
  const maxOrder = db
    .prepare(`SELECT COALESCE(MAX(sort_order), 0) as m FROM revenue_channels`)
    .get() as { m: number };

  const info = db
    .prepare(
      `INSERT INTO revenue_channels
        (name, slug, color, tracks_guests, tracks_orders, tracks_event_count, tracks_discount, tracks_tables, sort_order, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    )
    .run(
      input.name,
      slug,
      input.color,
      input.tracksGuests ? 1 : 0,
      input.tracksOrders ? 1 : 0,
      input.tracksEventCount ? 1 : 0,
      input.tracksDiscount ? 1 : 0,
      input.tracksTables ? 1 : 0,
      maxOrder.m + 1
    );
  const row = db
    .prepare(`SELECT * FROM revenue_channels WHERE id = ?`)
    .get(info.lastInsertRowid) as Row;
  return mapRow(row);
}

export function updateChannel(
  id: number,
  input: Partial<{
    name: string;
    color: string;
    tracksGuests: boolean;
    tracksOrders: boolean;
    tracksEventCount: boolean;
    tracksDiscount: boolean;
    tracksTables: boolean;
    active: boolean;
  }>
): void {
  const current = db
    .prepare(`SELECT * FROM revenue_channels WHERE id = ?`)
    .get(id) as Row | undefined;
  if (!current) throw new Error("Channel not found");

  db.prepare(
    `UPDATE revenue_channels SET
      name = ?, color = ?, tracks_guests = ?, tracks_orders = ?,
      tracks_event_count = ?, tracks_discount = ?, tracks_tables = ?, active = ?
     WHERE id = ?`
  ).run(
    input.name ?? current.name,
    input.color ?? current.color,
    input.tracksGuests !== undefined ? (input.tracksGuests ? 1 : 0) : current.tracks_guests,
    input.tracksOrders !== undefined ? (input.tracksOrders ? 1 : 0) : current.tracks_orders,
    input.tracksEventCount !== undefined
      ? (input.tracksEventCount ? 1 : 0)
      : current.tracks_event_count,
    input.tracksDiscount !== undefined ? (input.tracksDiscount ? 1 : 0) : current.tracks_discount,
    input.tracksTables !== undefined ? (input.tracksTables ? 1 : 0) : current.tracks_tables,
    input.active !== undefined ? (input.active ? 1 : 0) : current.active,
    id
  );
}

export function reorderChannels(orderedIds: number[]): void {
  const stmt = db.prepare(`UPDATE revenue_channels SET sort_order = ? WHERE id = ?`);
  const tx = db.transaction((ids: number[]) => {
    ids.forEach((id, idx) => stmt.run(idx + 1, id));
  });
  tx(orderedIds);
}

// Validated categorical palette (see dataviz skill) — assign new channels the
// next unused slot in this fixed order, never a cycled/random hue.
export const PALETTE = [
  "#2a78d6", // blue
  "#eb6834", // orange
  "#1baf7a", // aqua
  "#eda100", // yellow
  "#e87ba4", // magenta
  "#008300", // green
  "#4a3aa7", // violet
  "#e34948", // red
];

export const SERIES_PALETTE = [
  "#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#4a3aa7", "#e34948",
];

/**
 * Next unused slot from the validated categorical palette. Slots are handed out
 * in fixed order — a ninth channel reuses slot 1 rather than inventing a hue,
 * because a generated colour has no guarantee of staying distinguishable.
 */
export function nextPaletteColor(used: string[]): string {
  const taken = new Set(used.map((c) => c.toLowerCase()));
  return SERIES_PALETTE.find((c) => !taken.has(c.toLowerCase())) ?? SERIES_PALETTE[used.length % SERIES_PALETTE.length];
}
