"use server";

import { revalidatePath } from "next/cache";
import { getActiveChannels } from "@/lib/channels";
import { upsertDailyEntry } from "@/lib/entries";
import { upsertDailyOps, type DailyOpsPatch } from "@/lib/dayclose";
import { requireCapability } from "@/lib/auth";

function numOrNull(v: FormDataEntryValue | null): number | null {
  if (v === null) return null;
  const s = String(v).replace(/[\s,]/g, "");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export type SaveState = { ok?: boolean; error?: string; savedAt?: number } | undefined;

export async function saveDayAction(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const user = await requireCapability("entry");
  const date = String(formData.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "That date doesn't look right." };

  const close = formData.get("close") === "1";
  const channels = getActiveChannels();

  try {
    for (const ch of channels) {
      const guests = numOrNull(formData.get(`guests_${ch.id}`));
      const orders = numOrNull(formData.get(`orders_${ch.id}`));
      const eventCount = numOrNull(formData.get(`eventCount_${ch.id}`));
      const tables = numOrNull(formData.get(`tables_${ch.id}`));
      const gross = numOrNull(formData.get(`gross_${ch.id}`));
      const net = numOrNull(formData.get(`net_${ch.id}`));

      // Nothing entered at all for this channel — leave it untouched rather
      // than writing a zero, so "no trade" and "not logged" stay different.
      if (guests === null && orders === null && eventCount === null && tables === null && gross === null && net === null) {
        continue;
      }

      const revenueNet = net ?? gross ?? 0;
      const discount = ch.tracksDiscount && gross !== null && net !== null ? gross - net : null;

      upsertDailyEntry({
        date, channelId: ch.id, guests, orders, eventCount, tables,
        revenueGross: gross, revenueNet, discount,
      });
    }

    // Servers log their section but do not close the day or touch ops data.
    if (user.role !== "server") {
      // Only fields the form actually rendered are written. A field switched
      // off in Settings simply isn't submitted, and its history is left alone.
      const patch: DailyOpsPatch = {};
      const numField = (k: "labourHours" | "staffOnShift" | "foodWaste" | "noShows") => {
        if (formData.has(k)) patch[k] = numOrNull(formData.get(k));
      };
      const textField = (k: "weather" | "note") => {
        if (formData.has(k)) patch[k] = String(formData.get(k) ?? "").trim() || null;
      };
      numField("labourHours");
      numField("staffOnShift");
      numField("foodWaste");
      numField("noShows");
      textField("weather");
      textField("note");

      upsertDailyOps({ date, patch, closedBy: close ? user.id : null, close });
    }
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not save this day." };
  }

  revalidatePath("/entry");
  revalidatePath("/health");
  revalidatePath("/revenue");
  return { ok: true, savedAt: Date.now() };
}
