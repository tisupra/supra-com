"use client";

import { useState } from "react";
import type { RevenueChannel } from "@/lib/types";
import {
  createChannelAction,
  moveChannelAction,
  toggleChannelActiveAction,
  updateChannelAction,
} from "./actions";

const TRACK_FIELDS: { key: keyof Pick<RevenueChannel, "tracksGuests" | "tracksOrders" | "tracksEventCount" | "tracksDiscount">; label: string; hint: string }[] = [
  { key: "tracksGuests", label: "Guests / covers", hint: "e.g. dine-in, private events" },
  { key: "tracksOrders", label: "Orders", hint: "e.g. delivery platforms" },
  { key: "tracksEventCount", label: "# of events", hint: "e.g. private events, catering" },
  { key: "tracksDiscount", label: "Discounts", hint: "before/after discount revenue" },
];

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span
      className="rounded-full px-2 py-0.5 text-xs font-medium"
      style={{ background: "var(--gridline)", color: "var(--text-secondary)" }}
    >
      {children}
    </span>
  );
}

function EditForm({ channel, onDone }: { channel: RevenueChannel; onDone: () => void }) {
  return (
    <form
      action={async (fd) => {
        await updateChannelAction(fd);
        onDone();
      }}
      className="mt-3 space-y-3 rounded-lg border p-4"
      style={{ borderColor: "var(--border)" }}
    >
      <input type="hidden" name="id" value={channel.id} />
      <div>
        <label className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
          Name
        </label>
        <input
          name="name"
          defaultValue={channel.name}
          className="mt-1 w-full rounded-md border px-3 py-1.5 text-sm"
          style={{ borderColor: "var(--border)" }}
          required
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        {TRACK_FIELDS.map((f) => (
          <label key={f.key} className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name={f.key}
              defaultChecked={channel[f.key]}
              className="mt-0.5"
            />
            <span>
              {f.label}
              <span className="block text-xs" style={{ color: "var(--text-muted)" }}>
                {f.hint}
              </span>
            </span>
          </label>
        ))}
      </div>
      <div className="flex gap-2">
        <button
          type="submit"
          className="rounded-md px-3 py-1.5 text-sm font-medium text-white"
          style={{ background: "var(--text-primary)" }}
        >
          Save changes
        </button>
        <button
          type="button"
          onClick={onDone}
          className="rounded-md px-3 py-1.5 text-sm"
          style={{ color: "var(--text-secondary)" }}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function ChannelRow({
  channel,
  isFirst,
  isLast,
}: {
  channel: RevenueChannel;
  isFirst: boolean;
  isLast: boolean;
}) {
  const [editing, setEditing] = useState(false);

  return (
    <li className="card p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span
            className="h-3 w-3 shrink-0 rounded-full"
            style={{ background: channel.color }}
            aria-hidden
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-medium">{channel.name}</span>
              {!channel.active && <Badge>Archived</Badge>}
            </div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {channel.tracksGuests && <Badge>Guests</Badge>}
              {channel.tracksOrders && <Badge>Orders</Badge>}
              {channel.tracksEventCount && <Badge># Events</Badge>}
              {channel.tracksDiscount && <Badge>Discounts</Badge>}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <form action={moveChannelAction}>
            <input type="hidden" name="id" value={channel.id} />
            <input type="hidden" name="direction" value="up" />
            <button
              type="submit"
              disabled={isFirst}
              className="rounded-md px-2 py-1 text-sm disabled:opacity-30"
              style={{ color: "var(--text-secondary)" }}
              title="Move up"
            >
              ↑
            </button>
          </form>
          <form action={moveChannelAction}>
            <input type="hidden" name="id" value={channel.id} />
            <input type="hidden" name="direction" value="down" />
            <button
              type="submit"
              disabled={isLast}
              className="rounded-md px-2 py-1 text-sm disabled:opacity-30"
              style={{ color: "var(--text-secondary)" }}
              title="Move down"
            >
              ↓
            </button>
          </form>
          <button
            onClick={() => setEditing((v) => !v)}
            className="rounded-md px-3 py-1.5 text-sm font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            Edit
          </button>
          <form action={toggleChannelActiveAction}>
            <input type="hidden" name="id" value={channel.id} />
            <input type="hidden" name="active" value={String(channel.active)} />
            <button
              type="submit"
              className="rounded-md px-3 py-1.5 text-sm font-medium"
              style={{ color: channel.active ? "var(--danger)" : "var(--success)" }}
            >
              {channel.active ? "Archive" : "Restore"}
            </button>
          </form>
        </div>
      </div>

      {editing && <EditForm channel={channel} onDone={() => setEditing(false)} />}
    </li>
  );
}

function AddChannelForm() {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full rounded-lg border border-dashed px-4 py-3 text-sm font-medium"
        style={{ borderColor: "var(--baseline)", color: "var(--text-secondary)" }}
      >
        + Add a new revenue channel
      </button>
    );
  }

  return (
    <form
      action={async (fd) => {
        await createChannelAction(fd);
        setOpen(false);
      }}
      className="card space-y-3 p-4"
    >
      <div>
        <label className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
          Channel name
        </label>
        <input
          name="name"
          placeholder="e.g. Catering, Bolt Food, Loyalty Program"
          className="mt-1 w-full rounded-md border px-3 py-1.5 text-sm"
          style={{ borderColor: "var(--border)" }}
          required
          autoFocus
        />
      </div>
      <div>
        <p className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
          What does this channel track?
        </p>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {TRACK_FIELDS.map((f) => (
            <label key={f.key} className="flex items-start gap-2 text-sm">
              <input type="checkbox" name={f.key} className="mt-0.5" />
              <span>
                {f.label}
                <span className="block text-xs" style={{ color: "var(--text-muted)" }}>
                  {f.hint}
                </span>
              </span>
            </label>
          ))}
        </div>
      </div>
      <div className="flex gap-2">
        <button
          type="submit"
          className="rounded-md px-3 py-1.5 text-sm font-medium text-white"
          style={{ background: "var(--text-primary)" }}
        >
          Create channel
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-md px-3 py-1.5 text-sm"
          style={{ color: "var(--text-secondary)" }}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function ChannelsClient({ channels }: { channels: RevenueChannel[] }) {
  const active = channels.filter((c) => c.active);
  const archived = channels.filter((c) => !c.active);

  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
          Active channels
        </h2>
        <ul className="space-y-3">
          {active.map((c, i) => (
            <ChannelRow key={c.id} channel={c} isFirst={i === 0} isLast={i === active.length - 1} />
          ))}
        </ul>
        <div className="mt-3">
          <AddChannelForm />
        </div>
      </section>

      {archived.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
            Archived channels
          </h2>
          <ul className="space-y-3">
            {archived.map((c, i) => (
              <ChannelRow key={c.id} channel={c} isFirst={i === 0} isLast={i === archived.length - 1} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
