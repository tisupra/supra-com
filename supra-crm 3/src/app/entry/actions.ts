"use server";

import { revalidatePath } from "next/cache";
import { getAllChannels } from "@/lib/channels";
import { upsertDailyEntry } from "@/lib/entries";

function numOrNull(v: FormDataEntryValue | null): number | null {
  if (v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function saveDailyEntriesAction(formData: FormData): Promise<void> {
  const date = String(formData.get("date") ?? "");
  if (!date) return;

  const channels = getAllChannels().filter((c) => c.active);

  for (const ch of channels) {
    const guests = numOrNull(formData.get(`guests_${ch.id}`));
    const orders = numOrNull(formData.get(`orders_${ch.id}`));
    const eventCount = numOrNull(formData.get(`eventCount_${ch.id}`));
    const gross = numOrNull(formData.get(`gross_${ch.id}`));
    const net = numOrNull(formData.get(`net_${ch.id}`));

    // Skip channels with nothing entered for this day at all.
    if (guests === null && orders === null && eventCount === null && gross === null && net === null) {
      continue;
    }

    const revenueNet = net ?? gross ?? 0;
    const discount = ch.tracksDiscount && gross !== null && net !== null ? gross - net : null;

    upsertDailyEntry({
      date,
      channelId: ch.id,
      guests,
      orders,
      eventCount,
      revenueGross: gross,
      revenueNet,
      discount,
    });
  }

  revalidatePath("/entry");
  revalidatePath("/dashboard");
}
