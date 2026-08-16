"use server";

import { revalidatePath } from "next/cache";
import { requireCapability } from "@/lib/auth";
import { createDecision, deleteDecision, updateDecision } from "@/lib/decisions";
import { VERDICTS, type Verdict } from "@/lib/decision-types";

export type DecisionState = { ok?: boolean; error?: string } | undefined;

function str(fd: FormData, k: string): string | null {
  const v = String(fd.get(k) ?? "").trim();
  return v === "" ? null : v;
}

export async function createDecisionAction(_prev: DecisionState, fd: FormData): Promise<DecisionState> {
  const user = await requireCapability("decisions");
  const title = str(fd, "title");
  if (!title) return { error: "Write what you are changing — one line is enough." };

  const decidedOn = str(fd, "decidedOn") ?? new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(decidedOn)) return { error: "That date doesn't look right." };

  const reviewDays = Number(fd.get("reviewDays")) || 30;

  createDecision({
    decidedOn,
    title,
    trigger: str(fd, "trigger"),
    expected: str(fd, "expected"),
    metric: str(fd, "metric"),
    baseline: str(fd, "baseline"),
    reviewDays: Math.max(1, Math.min(365, reviewDays)),
    createdBy: user.id,
  });

  revalidatePath("/decisions");
  return { ok: true };
}

export async function recordOutcomeAction(_prev: DecisionState, fd: FormData): Promise<DecisionState> {
  await requireCapability("decisions");
  const id = Number(fd.get("id"));
  if (!id) return { error: "Missing decision." };

  const verdictRaw = String(fd.get("verdict") ?? "measuring");
  const verdict = (VERDICTS as readonly string[]).includes(verdictRaw) ? (verdictRaw as Verdict) : "measuring";
  const impactRaw = String(fd.get("monthlyImpact") ?? "").replace(/[\s,]/g, "");
  const impact = impactRaw === "" ? null : Number(impactRaw);

  updateDecision(id, {
    result: str(fd, "result"),
    verdict,
    monthlyImpact: impact !== null && Number.isFinite(impact) ? impact : null,
  });

  revalidatePath("/decisions");
  revalidatePath("/health");
  return { ok: true };
}

export async function deleteDecisionAction(fd: FormData): Promise<void> {
  await requireCapability("decisions");
  const id = Number(fd.get("id"));
  if (id) deleteDecision(id);
  revalidatePath("/decisions");
}
