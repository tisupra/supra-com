"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { setSettings } from "@/lib/settings";
import { requireCapability, activeOwnerCount, createUser, updateUser, ROLES, type Role } from "@/lib/auth";
import { createChannel, getAllChannels, nextPaletteColor, reorderChannels, updateChannel } from "@/lib/channels";
import { upsertMonthlyTarget } from "@/lib/targets";

export type SettingsState = { ok?: string; error?: string } | undefined;

const numStr = (fd: FormData, k: string, fallback = "0") => {
  const raw = String(fd.get(k) ?? "").replace(/[\s,]/g, "");
  if (raw === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? String(n) : fallback;
};

function revalidateAll() {
  for (const p of ["/settings", "/health", "/revenue", "/entry", "/decisions"]) revalidatePath(p);
}

/* ─────────────────────────────── cost base ─────────────────────────────── */

export async function saveCostBaseAction(_prev: SettingsState, fd: FormData): Promise<SettingsState> {
  await requireCapability("settings");
  setSettings({
    food_cost_pct: numStr(fd, "food_cost_pct", "31"),
    labour_cost_pct: numStr(fd, "labour_cost_pct", "30"),
    labour_variable_share: numStr(fd, "labour_variable_share", "45"),
    rent_monthly: numStr(fd, "rent_monthly"),
    utilities_monthly: numStr(fd, "utilities_monthly"),
    utilities_fixed_share: numStr(fd, "utilities_fixed_share", "60"),
    marketing_monthly: numStr(fd, "marketing_monthly"),
    other_opex_monthly: numStr(fd, "other_opex_monthly"),
    packaging_pct_delivery: numStr(fd, "packaging_pct_delivery", "2.5"),
    cost_base_confirmed: "1",
  });
  revalidateAll();
  return { ok: "Cost base saved. Break-even and every contribution figure now use your numbers." };
}

export async function saveCapacityAction(_prev: SettingsState, fd: FormData): Promise<SettingsState> {
  await requireCapability("settings");
  setSettings({
    seats: numStr(fd, "seats", "60"),
    tables: numStr(fd, "tables", "20"),
    services_per_day: numStr(fd, "services_per_day", "2"),
    avg_party_size: numStr(fd, "avg_party_size", "3.4"),
    bm_food_cost_pct: numStr(fd, "bm_food_cost_pct", "30"),
    bm_labour_cost_pct: numStr(fd, "bm_labour_cost_pct", "30"),
    bm_prime_cost_pct: numStr(fd, "bm_prime_cost_pct", "60"),
    bm_net_margin_pct: numStr(fd, "bm_net_margin_pct", "12"),
    bm_seat_utilisation_pct: numStr(fd, "bm_seat_utilisation_pct", "60"),
  });
  revalidateAll();
  return { ok: "Capacity and benchmarks saved." };
}

export async function saveAlertsAction(_prev: SettingsState, fd: FormData): Promise<SettingsState> {
  await requireCapability("settings");
  const keys = [
    "alert_below_breakeven", "alert_pace_off", "alert_prime_cost",
    "alert_labour", "alert_avg_check_falling", "alert_unlogged_day",
  ];
  const patch: Record<string, string> = {};
  for (const k of keys) patch[k] = fd.get(k) === "on" ? "1" : "0";
  setSettings(patch);
  revalidateAll();
  return { ok: "Alert rules saved." };
}

/* ────────────────────────────── daily close ────────────────────────────── */

export async function saveDailyFieldsAction(_prev: SettingsState, fd: FormData): Promise<SettingsState> {
  await requireCapability("settings");
  const keys = [
    "field_labour_hours", "field_staff_on_shift", "field_food_waste",
    "field_no_shows", "field_weather", "field_note",
  ];
  const patch: Record<string, string> = {};
  for (const k of keys) patch[k] = fd.get(k) === "on" ? "1" : "0";
  setSettings(patch);
  revalidateAll();
  const on = keys.filter((k) => patch[k] === "1").length;
  return {
    ok: on === 0
      ? "Daily close saved — revenue and covers only. That is the shortest it gets."
      : `Daily close saved — ${on} extra field${on === 1 ? "" : "s"}. Anything switched off keeps whatever was already logged.`,
  };
}

/* ──────────────────────────────── people ───────────────────────────────── */

export async function addUserAction(_prev: SettingsState, fd: FormData): Promise<SettingsState> {
  await requireCapability("settings");
  const roleRaw = String(fd.get("role") ?? "server");
  const role = (ROLES as readonly string[]).includes(roleRaw) ? (roleRaw as Role) : "server";
  const res = createUser({
    name: String(fd.get("name") ?? ""),
    email: String(fd.get("email") ?? ""),
    password: String(fd.get("password") ?? ""),
    role,
  });
  if (!res.ok) return { error: res.error };
  revalidatePath("/settings");
  return { ok: "Account created. Give them the password you just set — they can sign in straight away." };
}

export async function updateUserAction(_prev: SettingsState, fd: FormData): Promise<SettingsState> {
  const me = await requireCapability("settings");
  const id = Number(fd.get("id"));
  if (!id) return { error: "Missing account." };

  const roleRaw = String(fd.get("role") ?? "");
  const role = (ROLES as readonly string[]).includes(roleRaw) ? (roleRaw as Role) : undefined;
  const active = fd.get("active") === "on";
  const password = String(fd.get("password") ?? "");

  // Never allow the last active owner to be demoted or switched off.
  const current = db.prepare(`SELECT role, active FROM users WHERE id = ?`).get(id) as { role: string; active: number } | undefined;
  if (!current) return { error: "That account no longer exists." };
  const losingOwner = current.role === "owner" && current.active === 1 && (role !== "owner" || !active);
  if (losingOwner && activeOwnerCount(id) === 0) {
    return { error: "This is the last active owner. Promote someone else to owner first." };
  }
  if (id === me.id && !active) return { error: "You cannot switch off your own account." };

  updateUser(id, {
    name: String(fd.get("name") ?? "").trim() || undefined,
    role,
    active,
    password: password.length >= 8 ? password : undefined,
  });
  if (password && password.length < 8) return { error: "Password must be at least 8 characters — nothing else was changed." };

  revalidatePath("/settings");
  return { ok: "Account updated." };
}

/* ─────────────────────────────── channels ──────────────────────────────── */

export async function saveChannelAction(_prev: SettingsState, fd: FormData): Promise<SettingsState> {
  await requireCapability("settings");
  const id = Number(fd.get("id"));
  const name = String(fd.get("name") ?? "").trim();
  const kindRaw = String(fd.get("kind") ?? "dining");
  const kind = ["dining", "delivery", "event"].includes(kindRaw) ? kindRaw : "dining";
  const commission = Number(String(fd.get("commissionPct") ?? "0").replace(/[\s,%]/g, "")) || 0;

  const flags = {
    tracksGuests: fd.get("tracksGuests") === "on",
    tracksOrders: fd.get("tracksOrders") === "on",
    tracksEventCount: fd.get("tracksEventCount") === "on",
    tracksDiscount: fd.get("tracksDiscount") === "on",
    tracksTables: fd.get("tracksTables") === "on",
  };

  if (id) {
    updateChannel(id, { name: name || undefined, ...flags });
    db.prepare(`UPDATE revenue_channels SET kind = ?, commission_pct = ? WHERE id = ?`).run(kind, commission, id);
  } else {
    if (!name) return { error: "Give the channel a name." };
    const color = nextPaletteColor(getAllChannels().map((c) => c.color));
    createChannel({ name, color, ...flags });
    const created = db.prepare(`SELECT id FROM revenue_channels ORDER BY id DESC LIMIT 1`).get() as { id: number };
    db.prepare(`UPDATE revenue_channels SET kind = ?, commission_pct = ? WHERE id = ?`).run(kind, commission, created.id);
  }
  revalidateAll();
  return { ok: id ? "Channel updated." : "Channel added." };
}

export async function toggleChannelAction(fd: FormData): Promise<void> {
  await requireCapability("settings");
  const id = Number(fd.get("id"));
  const active = fd.get("active") === "true";
  if (id) updateChannel(id, { active: !active });
  revalidateAll();
}

export async function moveChannelAction(fd: FormData): Promise<void> {
  await requireCapability("settings");
  const id = Number(fd.get("id"));
  const direction = String(fd.get("direction"));
  const all = getAllChannels();
  const idx = all.findIndex((c) => c.id === id);
  if (idx === -1) return;
  const swap = direction === "up" ? idx - 1 : idx + 1;
  if (swap < 0 || swap >= all.length) return;
  const ids = all.map((c) => c.id);
  [ids[idx], ids[swap]] = [ids[swap], ids[idx]];
  reorderChannels(ids);
  revalidateAll();
}

/* ──────────────────────────────── targets ──────────────────────────────── */

export async function saveTargetsAction(_prev: SettingsState, fd: FormData): Promise<SettingsState> {
  await requireCapability("settings");
  const year = Number(fd.get("year"));
  const month = Number(fd.get("month"));
  if (!year || !month) return { error: "Pick a month first." };

  for (const c of getAllChannels()) {
    const raw = String(fd.get(`target_${c.id}`) ?? "").replace(/[\s,]/g, "");
    if (raw === "") continue;
    const amount = Number(raw);
    if (Number.isFinite(amount)) upsertMonthlyTarget(year, month, c.id, amount);
  }

  const coversRaw = String(fd.get("coversTarget") ?? "").replace(/[\s,]/g, "");
  if (coversRaw !== "") {
    const covers = Number(coversRaw);
    if (Number.isFinite(covers)) {
      db.prepare(
        `INSERT INTO monthly_covers_target (year, month, target) VALUES (?, ?, ?)
         ON CONFLICT(year, month) DO UPDATE SET target = excluded.target`
      ).run(year, month, covers);
    }
  }

  revalidateAll();
  return { ok: "Targets saved." };
}
