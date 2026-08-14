"use client";

import { useState, useTransition } from "react";
import type { DailyEntry, RevenueChannel } from "@/lib/types";
import { saveDailyEntriesAction } from "./actions";

function Field({
  label,
  name,
  defaultValue,
  step = "1",
}: {
  label: string;
  name: string;
  defaultValue: number | null | undefined;
  step?: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs" style={{ color: "var(--text-muted)" }}>
        {label}
      </span>
      <input
        type="number"
        step={step}
        name={name}
        defaultValue={defaultValue ?? ""}
        className="w-28 rounded-md border px-2 py-1 text-sm tabular"
        style={{ borderColor: "var(--border)" }}
      />
    </label>
  );
}

export default function EntryClient({
  date,
  channels,
  entriesByChannel,
}: {
  date: string;
  channels: RevenueChannel[];
  entriesByChannel: Record<number, DailyEntry | undefined>;
}) {
  const [pending, startTransition] = useTransition();
  const [savedAt, setSavedAt] = useState<number | null>(null);

  return (
    <form
      action={(fd) => {
        startTransition(async () => {
          await saveDailyEntriesAction(fd);
          setSavedAt(Date.now());
        });
      }}
      className="space-y-4"
    >
      <input type="hidden" name="date" value={date} />

      <div className="space-y-3">
        {channels.map((ch) => {
          const entry = entriesByChannel[ch.id];
          return (
            <div key={ch.id} className="card p-4">
              <div className="mb-3 flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: ch.color }} />
                <span className="font-medium">{ch.name}</span>
              </div>
              <div className="flex flex-wrap gap-4">
                {ch.tracksGuests && (
                  <Field label="Guests / covers" name={`guests_${ch.id}`} defaultValue={entry?.guests} />
                )}
                {ch.tracksOrders && (
                  <Field label="Orders" name={`orders_${ch.id}`} defaultValue={entry?.orders} />
                )}
                {ch.tracksEventCount && (
                  <Field label="# Events" name={`eventCount_${ch.id}`} defaultValue={entry?.eventCount} />
                )}
                {ch.tracksDiscount && (
                  <Field
                    label="Revenue before discount (RSD)"
                    name={`gross_${ch.id}`}
                    defaultValue={entry?.revenueGross}
                    step="0.01"
                  />
                )}
                <Field
                  label={ch.tracksDiscount ? "Revenue after discount (RSD)" : "Revenue (RSD)"}
                  name={`net_${ch.id}`}
                  defaultValue={entry?.revenueNet}
                  step="0.01"
                />
              </div>
            </div>
          );
        })}
      </div>

      {channels.length === 0 && (
        <p className="text-sm" style={{ color: "var(--text-muted)" }}>
          No active revenue channels yet.{" "}
          <a href="/channels" className="underline">
            Add one
          </a>{" "}
          to start logging sales.
        </p>
      )}

      <div className="flex items-center gap-3 pt-2">
        <button
          type="submit"
          disabled={pending || channels.length === 0}
          className="rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          style={{ background: "var(--text-primary)" }}
        >
          {pending ? "Saving…" : "Save day"}
        </button>
        {savedAt && !pending && (
          <span className="text-sm" style={{ color: "var(--success)" }}>
            Saved
          </span>
        )}
      </div>
    </form>
  );
}
