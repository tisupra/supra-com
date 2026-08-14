"use server";

import { revalidatePath } from "next/cache";
import {
  createChannel,
  getAllChannels,
  nextPaletteColor,
  reorderChannels,
  updateChannel,
} from "@/lib/channels";

export async function createChannelAction(formData: FormData): Promise<void> {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;

  const existing = getAllChannels();
  const color = nextPaletteColor(existing.map((c) => c.color));

  createChannel({
    name,
    color,
    tracksGuests: formData.get("tracksGuests") === "on",
    tracksOrders: formData.get("tracksOrders") === "on",
    tracksEventCount: formData.get("tracksEventCount") === "on",
    tracksDiscount: formData.get("tracksDiscount") === "on",
  });

  revalidatePath("/channels");
  revalidatePath("/entry");
  revalidatePath("/dashboard");
}

export async function updateChannelAction(formData: FormData): Promise<void> {
  const id = Number(formData.get("id"));
  if (!id) return;
  const name = String(formData.get("name") ?? "").trim();

  updateChannel(id, {
    name: name || undefined,
    tracksGuests: formData.get("tracksGuests") === "on",
    tracksOrders: formData.get("tracksOrders") === "on",
    tracksEventCount: formData.get("tracksEventCount") === "on",
    tracksDiscount: formData.get("tracksDiscount") === "on",
  });

  revalidatePath("/channels");
  revalidatePath("/entry");
  revalidatePath("/dashboard");
}

export async function toggleChannelActiveAction(formData: FormData): Promise<void> {
  const id = Number(formData.get("id"));
  const active = formData.get("active") === "true";
  if (!id) return;

  updateChannel(id, { active: !active });

  revalidatePath("/channels");
  revalidatePath("/entry");
  revalidatePath("/dashboard");
}

export async function moveChannelAction(formData: FormData): Promise<void> {
  const id = Number(formData.get("id"));
  const direction = String(formData.get("direction"));
  const all = getAllChannels();
  const idx = all.findIndex((c) => c.id === id);
  if (idx === -1) return;
  const swapWith = direction === "up" ? idx - 1 : idx + 1;
  if (swapWith < 0 || swapWith >= all.length) return;

  const ids = all.map((c) => c.id);
  [ids[idx], ids[swapWith]] = [ids[swapWith], ids[idx]];
  reorderChannels(ids);

  revalidatePath("/channels");
  revalidatePath("/entry");
  revalidatePath("/dashboard");
}
