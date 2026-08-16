import Link from "next/link";
import { requireCapability } from "@/lib/auth";
import { getActiveChannels } from "@/lib/channels";
import { getEntriesForDate } from "@/lib/entries";
import { getChannelBenchmarks, getDailyOps, getDayBenchmark, WEEKDAY_LABEL } from "@/lib/dayclose";
import { getMonthModel } from "@/lib/costs";
import { getMonthLogStatus, getMonthTotals, isoDate, monthBounds } from "@/lib/analytics";
import { getFlag } from "@/lib/settings";
import { TopBar } from "@/components/ui";
import MonthCalendar from "@/components/MonthCalendar";
import EntryClient, { type ChannelForEntry, type EntryValues, type OptionalFields } from "./EntryClient";

export const dynamic = "force-dynamic";

function shift(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d) + days * 864e5);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export default async function EntryPage({
  searchParams,
}: { searchParams: Promise<{ date?: string }> }) {
  const user = await requireCapability("entry");
  const params = await searchParams;
  const today = isoDate(new Date());
  const date = /^\d{4}-\d{2}-\d{2}$/.test(params.date ?? "") ? params.date! : today;

  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const { daysInMonth } = monthBounds(year, month);
  const dayNo = Number(date.slice(8, 10));

  const channels = getActiveChannels();
  const entries = getEntriesForDate(date);
  const byChannel = new Map(entries.map((e) => [e.channelId, e]));
  const benchmarks = getChannelBenchmarks(date);
  const dayBenchmark = getDayBenchmark(date);
  const ops = getDailyOps(date);

  // Month to date *excluding* the day being edited, so the summary can add the
  // in-progress figure live without double counting.
  const priorThrough = shift(date, -1);
  const mtdPrior = priorThrough.slice(0, 7) === date.slice(0, 7)
    ? getMonthTotals(year, month, priorThrough).revenue
    : 0;

  const totals = getMonthTotals(year, month);
  const model = getMonthModel(year, month, date);

  // Which days of this month are done, and which are still missing.
  const calDays = getMonthLogStatus(year, month, today);
  const prevMonth = month === 1 ? { y: year - 1, m: 12 } : { y: year, m: month - 1 };
  const nextMonth = month === 12 ? { y: year + 1, m: 1 } : { y: year, m: month + 1 };
  const firstOf = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}-01`;
  const calPrev = `/entry?date=${firstOf(prevMonth.y, prevMonth.m)}`;
  const calNext = firstOf(nextMonth.y, nextMonth.m) <= today ? `/entry?date=${firstOf(nextMonth.y, nextMonth.m)}` : null;

  const forClient: ChannelForEntry[] = channels.map((c) => {
    const b = benchmarks.get(c.id);
    return {
      id: c.id,
      name: c.name,
      color: c.color,
      kind: "dining",
      tracksGuests: c.tracksGuests,
      tracksOrders: c.tracksOrders,
      tracksEventCount: c.tracksEventCount,
      tracksTables: c.tracksTables,
      tracksDiscount: c.tracksDiscount,
      benchmark: b ? { samples: b.samples, avgRevenue: b.avgRevenue, avgUnits: b.avgUnits } : null,
    };
  });

  const initial: EntryValues = {};
  for (const c of channels) {
    const e = byChannel.get(c.id);
    if (!e) continue;
    if (e.guests !== null) initial[`guests_${c.id}`] = String(e.guests);
    if (e.orders !== null) initial[`orders_${c.id}`] = String(e.orders);
    if (e.eventCount !== null) initial[`eventCount_${c.id}`] = String(e.eventCount);
    if (e.tables !== null) initial[`tables_${c.id}`] = String(e.tables);
    if (e.revenueGross !== null) initial[`gross_${c.id}`] = String(e.revenueGross);
    initial[`net_${c.id}`] = String(e.revenueNet);
  }
  // Which optional fields the owner has switched on. Anything off is not
  // rendered and not submitted, so its stored history is left untouched.
  const fields: OptionalFields = {
    labourHours: getFlag("field_labour_hours"),
    staffOnShift: getFlag("field_staff_on_shift"),
    foodWaste: getFlag("field_food_waste"),
    noShows: getFlag("field_no_shows"),
    weather: getFlag("field_weather"),
    note: getFlag("field_note"),
  };

  if (ops) {
    if (fields.labourHours && ops.labourHours !== null) initial.labourHours = String(ops.labourHours);
    if (fields.staffOnShift && ops.staffOnShift !== null) initial.staffOnShift = String(ops.staffOnShift);
    if (fields.foodWaste && ops.foodWaste !== null) initial.foodWaste = String(ops.foodWaste);
    if (fields.noShows && ops.noShows !== null) initial.noShows = String(ops.noShows);
    if (fields.weather && ops.weather) initial.weather = ops.weather;
    if (fields.note && ops.note) initial.note = ops.note;
  }

  const pretty = new Date(date + "T00:00:00").toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });

  return (
    <>
      <TopBar title="Daily Close" sub={pretty}>
        {entries.length === 0 ? (
          <span className="chip c">Nothing logged for this day</span>
        ) : ops?.closedAt ? (
          <span className="chip g">
            ✓ Closed{ops.closedByName ? ` by ${ops.closedByName}` : ""} · editable
          </span>
        ) : (
          <span className="chip b">Saved · {entries.length} channel{entries.length === 1 ? "" : "s"} · editable</span>
        )}
        <Link className="pill" href={`/entry?date=${shift(date, -1)}`}>← {shift(date, -1).slice(8)}</Link>
        <form action="/entry" style={{ display: "inline-flex" }}>
          <input className="inp" type="date" name="date" defaultValue={date} style={{ width: 150, padding: "4px 8px", fontSize: 12 }} />
        </form>
        {date < today && <Link className="pill" href={`/entry?date=${shift(date, 1)}`}>{shift(date, 1).slice(8)} →</Link>}
        {date !== today && <Link className="pill" href="/entry">Today</Link>}
      </TopBar>

      <div className="page-body">
        {channels.length === 0 ? (
          <div className="card">
            No active revenue channels yet.{" "}
            <Link href="/settings?tab=channels" style={{ color: "var(--accent)" }}>Add one</Link> to start logging.
          </div>
        ) : (
          <div className="stack">
            <MonthCalendar
              days={calDays}
              year={year}
              month={month}
              selected={date}
              prevHref={calPrev}
              nextHref={calNext}
            />
            <EntryClient
            date={date}
            weekday={WEEKDAY_LABEL(date)}
            channels={forClient}
            initial={initial}
            fields={fields}
            canClose={user.role !== "server"}
            closedAt={ops?.closedAt ?? null}
            closedBy={ops?.closedByName ?? null}
            breakEvenPerDay={model.breakEvenPerDay}
            contributionMargin={model.contributionMargin}
            fixedPerDay={model.fixedCosts / daysInMonth}
            dayBenchmark={dayBenchmark}
            mtdRevenue={mtdPrior}
            monthTarget={totals.target}
            dayNo={dayNo}
            daysInMonth={daysInMonth}
          />
          </div>
        )}
      </div>
    </>
  );
}
