import Link from "next/link";
import { getActiveChannels } from "@/lib/channels";
import { getEntriesForDate } from "@/lib/entries";
import EntryClient from "./EntryClient";
import DateJumpForm from "./DateJumpForm";

function shiftDate(date: string, days: number): string {
  const d = new Date(date + "T00:00:00");
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export default async function EntryPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const params = await searchParams;
  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : todayStr();

  const channels = getActiveChannels();
  const entries = getEntriesForDate(date);
  const entriesByChannel = Object.fromEntries(entries.map((e) => [e.channelId, e]));

  const dayLabel = new Date(date + "T00:00:00").toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Daily Sales Entry</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--text-secondary)" }}>
            {dayLabel}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={`/entry?date=${shiftDate(date, -1)}`}
            className="rounded-md border px-3 py-1.5 text-sm"
            style={{ borderColor: "var(--border)" }}
          >
            ← Prev day
          </Link>
          <DateJumpForm date={date} />
          <Link
            href={`/entry?date=${shiftDate(date, 1)}`}
            className="rounded-md border px-3 py-1.5 text-sm"
            style={{ borderColor: "var(--border)" }}
          >
            Next day →
          </Link>
        </div>
      </div>

      <EntryClient date={date} channels={channels} entriesByChannel={entriesByChannel} />
    </div>
  );
}
