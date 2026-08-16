import "server-only";
import { db } from "./db";
import { VERDICTS, type Verdict } from "./decision-types";

/**
 * The decision log — the part most dashboards leave out.
 *
 * A dashboard tells you what happened. This records what you *did* about it,
 * what you expected, and what actually followed. Without it the same questions
 * get re-decided from memory every quarter, and the same failed idea gets
 * proposed again as if it were new.
 */

export { VERDICTS, VERDICT_LABELS, VERDICT_CHIP } from "./decision-types";
export type { Verdict } from "./decision-types";

export type Decision = {
  id: number;
  decidedOn: string;
  title: string;
  trigger: string | null;
  expected: string | null;
  metric: string | null;
  baseline: string | null;
  reviewDays: number;
  result: string | null;
  verdict: Verdict;
  monthlyImpact: number | null;
  createdByName: string | null;
  /** True once the review window has elapsed and no verdict has been recorded. */
  dueForReview: boolean;
  reviewOn: string;
};

type Row = {
  id: number; decided_on: string; title: string; trigger: string | null; expected: string | null;
  metric: string | null; baseline: string | null; review_days: number; result: string | null;
  verdict: string; monthly_impact: number | null; createdByName: string | null;
};

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d) + days * 864e5);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

function mapRow(r: Row, today: string): Decision {
  const verdict = (VERDICTS as readonly string[]).includes(r.verdict) ? (r.verdict as Verdict) : "measuring";
  const reviewOn = addDays(r.decided_on, r.review_days || 30);
  return {
    id: r.id,
    decidedOn: r.decided_on,
    title: r.title,
    trigger: r.trigger,
    expected: r.expected,
    metric: r.metric,
    baseline: r.baseline,
    reviewDays: r.review_days,
    result: r.result,
    verdict,
    monthlyImpact: r.monthly_impact,
    createdByName: r.createdByName,
    dueForReview: verdict === "measuring" && reviewOn <= today,
    reviewOn,
  };
}

export function listDecisions(today: string): Decision[] {
  const rows = db
    .prepare(
      `SELECT d.*, u.name as createdByName FROM decisions d
       LEFT JOIN users u ON u.id = d.created_by
       ORDER BY d.decided_on DESC, d.id DESC`
    )
    .all() as Row[];
  return rows.map((r) => mapRow(r, today));
}

export function createDecision(input: {
  decidedOn: string; title: string; trigger: string | null; expected: string | null;
  metric: string | null; baseline: string | null; reviewDays: number; createdBy: number | null;
}): number {
  const info = db
    .prepare(
      `INSERT INTO decisions (decided_on, title, trigger, expected, metric, baseline, review_days, created_by)
       VALUES (@decidedOn, @title, @trigger, @expected, @metric, @baseline, @reviewDays, @createdBy)`
    )
    .run(input);
  return Number(info.lastInsertRowid);
}

export function updateDecision(
  id: number,
  patch: { result?: string | null; verdict?: Verdict; monthlyImpact?: number | null }
): void {
  const sets: string[] = [];
  const vals: unknown[] = [];
  if (patch.result !== undefined) { sets.push("result = ?"); vals.push(patch.result); }
  if (patch.verdict !== undefined) { sets.push("verdict = ?"); vals.push(patch.verdict); }
  if (patch.monthlyImpact !== undefined) { sets.push("monthly_impact = ?"); vals.push(patch.monthlyImpact); }
  if (!sets.length) return;
  sets.push("updated_at = datetime('now')");
  vals.push(id);
  db.prepare(`UPDATE decisions SET ${sets.join(", ")} WHERE id = ?`).run(...vals);
}

export function deleteDecision(id: number): void {
  db.prepare(`DELETE FROM decisions WHERE id = ?`).run(id);
}

export type DecisionStats = {
  total: number;
  worked: number;
  failed: number;
  measuring: number;
  reforecast: number;
  dueForReview: number;
  netMonthlyImpact: number;
  hitRate: number | null;
};

export function decisionStats(decisions: Decision[]): DecisionStats {
  const worked = decisions.filter((d) => d.verdict === "worked").length;
  const failed = decisions.filter((d) => d.verdict === "failed").length;
  const reforecast = decisions.filter((d) => d.verdict === "reforecast").length;
  const measuring = decisions.filter((d) => d.verdict === "measuring").length;
  const resolved = worked + failed + reforecast;
  return {
    total: decisions.length,
    worked, failed, measuring, reforecast,
    dueForReview: decisions.filter((d) => d.dueForReview).length,
    netMonthlyImpact: decisions
      .filter((d) => d.verdict === "worked" && d.monthlyImpact)
      .reduce((a, d) => a + (d.monthlyImpact ?? 0), 0),
    hitRate: resolved > 0 ? worked / resolved : null,
  };
}
