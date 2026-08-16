import { db } from "./db";

export function upsertMonthlyTarget(year: number, month: number, channelId: number, amount: number): void {
  db.prepare(
    `INSERT INTO monthly_targets (year, month, channel_id, target_amount)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(year, month, channel_id) DO UPDATE SET target_amount = excluded.target_amount`
  ).run(year, month, channelId, amount);
}

export function getTargetsForMonth(year: number, month: number): { channelId: number; targetAmount: number }[] {
  return db
    .prepare(`SELECT channel_id as channelId, target_amount as targetAmount FROM monthly_targets WHERE year = ? AND month = ?`)
    .all(year, month) as { channelId: number; targetAmount: number }[];
}
