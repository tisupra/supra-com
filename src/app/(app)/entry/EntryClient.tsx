"use client";

import { useActionState, useMemo, useState } from "react";
import { saveDayAction, type SaveState } from "./actions";

export type ChannelForEntry = {
  id: number;
  name: string;
  color: string;
  kind: "dining" | "delivery" | "event";
  tracksGuests: boolean;
  tracksOrders: boolean;
  tracksEventCount: boolean;
  tracksTables: boolean;
  tracksDiscount: boolean;
  benchmark: { samples: number; avgRevenue: number; avgUnits: number | null } | null;
};

export type EntryValues = Record<string, string>;

/**
 * The optional end-of-shift fields, each switchable in Settings. A field that
 * is off is never rendered and never submitted — the close stays short, and
 * whatever was logged before the switch is preserved.
 */
export type OptionalFields = {
  labourHours: boolean;
  staffOnShift: boolean;
  foodWaste: boolean;
  noShows: boolean;
  weather: boolean;
  note: boolean;
};

const num = (s: string | undefined): number | null => {
  if (!s) return null;
  const v = Number(String(s).replace(/[\s,]/g, ""));
  return Number.isFinite(v) ? v : null;
};
const fmt = (n: number | null, digits = 0) =>
  n === null || !Number.isFinite(n) ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: digits });

export default function EntryClient({
  date, weekday, channels, initial, fields, canClose, closedAt, closedBy,
  breakEvenPerDay, contributionMargin, fixedPerDay,
  dayBenchmark, mtdRevenue, monthTarget, dayNo, daysInMonth,
}: {
  date: string;
  weekday: string;
  channels: ChannelForEntry[];
  initial: EntryValues;
  fields: OptionalFields;
  canClose: boolean;
  closedAt: string | null;
  closedBy: string | null;
  breakEvenPerDay: number;
  contributionMargin: number;
  fixedPerDay: number;
  dayBenchmark: { avgRevenue: number; avgCovers: number; samples: number };
  mtdRevenue: number;
  monthTarget: number;
  dayNo: number;
  daysInMonth: number;
}) {
  const [v, setV] = useState<EntryValues>(initial);
  const [state, action, pending] = useActionState<SaveState, FormData>(saveDayAction, undefined);
  const set = (k: string, val: string) => setV((p) => ({ ...p, [k]: val }));

  const perChannel = useMemo(
    () =>
      channels.map((c) => {
        const net = num(v[`net_${c.id}`]);
        const gross = num(v[`gross_${c.id}`]);
        const guests = num(v[`guests_${c.id}`]);
        const orders = num(v[`orders_${c.id}`]);
        const tables = num(v[`tables_${c.id}`]);
        const revenue = net ?? gross;
        const units = c.tracksOrders ? orders : guests;
        const touched = [net, gross, guests, orders, tables, num(v[`eventCount_${c.id}`])].some((x) => x !== null);

        const flags: { tone: "w" | "g"; text: string }[] = [];
        const b = c.benchmark;
        if (touched && b && b.samples >= 2) {
          if (revenue !== null && b.avgRevenue > 0) {
            const delta = revenue / b.avgRevenue - 1;
            if (Math.abs(delta) >= 0.25) {
              flags.push({
                tone: "w",
                text: `${fmt(revenue)} RSD is ${Math.abs(delta * 100).toFixed(0)}% ${delta > 0 ? "above" : "below"} your last ${b.samples} ${weekday}s (avg ${fmt(b.avgRevenue)}). Worth a note if there's a reason.`,
              });
            }
          }
          if (units !== null && b.avgUnits && b.avgUnits > 0) {
            const delta = units / b.avgUnits - 1;
            if (Math.abs(delta) >= 0.3) {
              flags.push({
                tone: "w",
                text: `${fmt(units)} ${c.tracksOrders ? "orders" : "guests"} is ${Math.abs(delta * 100).toFixed(0)}% ${delta > 0 ? "above" : "below"} the ${weekday} average of ${fmt(b.avgUnits)}.`,
              });
            }
          }
          if (!flags.length && revenue !== null) {
            flags.push({ tone: "g", text: `In line with your last ${b.samples} ${weekday}s (avg ${fmt(b.avgRevenue)} RSD).` });
          }
        }
        if (touched && c.tracksDiscount && gross !== null && net !== null && gross < net) {
          flags.push({ tone: "w", text: "Revenue after discount is higher than before discount — check those two figures." });
        }

        return { c, net, gross, guests, orders, tables, revenue, units, touched, flags };
      }),
    [channels, v, weekday]
  );

  const dayTotal = perChannel.reduce((a, p) => a + (p.revenue ?? 0), 0);
  const dayCovers = perChannel.reduce((a, p) => a + (p.c.tracksGuests ? p.guests ?? 0 : 0), 0);
  const labourHours = num(v.labourHours);
  const contribution = dayTotal * contributionMargin - fixedPerDay;
  const vsWeekday = dayBenchmark.avgRevenue > 0 ? dayTotal / dayBenchmark.avgRevenue - 1 : null;
  const anyFlagged = perChannel.some((p) => p.flags.some((f) => f.tone === "w"));
  const noteFilled = (v.note ?? "").trim().length > 0;
  const anyOptionalInputs =
    fields.labourHours || fields.staffOnShift || fields.foodWaste || fields.noShows || fields.weather;
  const anyOptional = anyOptionalInputs || fields.note;
  const optionalCount = canClose ? Object.values(fields).filter(Boolean).length : 0;

  const checklist: { done: boolean; label: string; hint?: string }[] = [
    { done: perChannel.some((p) => p.touched) && perChannel.every((p) => !p.c.tracksGuests || !p.touched || p.guests !== null), label: "Guest counts entered where the channel tracks them" },
    { done: perChannel.some((p) => p.touched), label: "At least one channel has a figure" },
  ];
  if (canClose && fields.labourHours) {
    checklist.push({ done: labourHours !== null, label: "Labour hours entered for the shift", hint: "unlocks the labour and capacity pages" });
  }
  if (canClose && fields.foodWaste) {
    checklist.push({ done: num(v.foodWaste) !== null, label: "Food waste logged" });
  }
  if (canClose && fields.note) {
    checklist.push({ done: perChannel.some((p) => p.touched) && (!anyFlagged || noteFilled), label: anyFlagged ? "Explain the flagged figures in the note below" : "No anomalies to explain", hint: anyFlagged ? "so a one-off isn't read as a trend" : undefined });
  }
  const doneCount = checklist.filter((c) => c.done).length;

  const mtdWithToday = mtdRevenue + (Number.isFinite(dayTotal) ? dayTotal : 0);
  const pace = monthTarget > 0 && dayNo > 0 ? mtdWithToday / (monthTarget * (dayNo / daysInMonth)) : null;

  return (
    <form action={action} className="stack" style={{ gap: 0 }}>
      <input type="hidden" name="date" value={date} />

      <div className="r-23">
        {/* ── left: the form ── */}
        <div className="stack">
          <div className="card">
            <h3>Log the day</h3>
            <div className="cs">
              Only the fields each channel actually needs. Anything unusual is flagged as you type, while you can still check it.
            </div>

            {channels.map((c) => {
              const p = perChannel.find((x) => x.c.id === c.id)!;
              return (
                <div className="ch" key={c.id} style={{ opacity: p.touched ? 1 : 0.92 }}>
                  <div className="chh">
                    <span className="dot" style={{ background: c.color, width: 10, height: 10, marginRight: 0 }} />
                    <span className="nm">{c.name}</span>
                    <span className="st">
                      {!p.touched ? <span className="chip n">not entered</span>
                        : p.flags.some((f) => f.tone === "w") ? <span className="chip w">check this</span>
                          : <span className="chip g">✓ looks right</span>}
                    </span>
                  </div>
                  <div className="flds">
                    {c.tracksGuests && <Field label="Guests" name={`guests_${c.id}`} v={v} set={set} />}
                    {c.tracksOrders && <Field label="Orders" name={`orders_${c.id}`} v={v} set={set} />}
                    {c.tracksEventCount && <Field label="# Events" name={`eventCount_${c.id}`} v={v} set={set} />}
                    {c.tracksTables && <Field label="Tables used" name={`tables_${c.id}`} v={v} set={set} />}
                    {c.tracksDiscount && (
                      <Field label="Revenue before discount" name={`gross_${c.id}`} v={v} set={set} wide step="0.01" />
                    )}
                    <Field
                      label={c.tracksDiscount ? "Revenue after discount (RSD)" : "Revenue (RSD)"}
                      name={`net_${c.id}`} v={v} set={set} wide step="0.01"
                    />
                    {/* derived, never typed */}
                    {c.tracksGuests && (
                      <Derived label="Avg check" value={p.guests && p.revenue ? fmt(p.revenue / p.guests) : "—"} />
                    )}
                    {c.tracksOrders && (
                      <Derived label="Avg order" value={p.orders && p.revenue ? fmt(p.revenue / p.orders) : "—"} />
                    )}
                    {c.tracksTables && (
                      <Derived label="Rev / table" value={p.tables && p.revenue ? fmt(p.revenue / p.tables) : "—"} />
                    )}
                    {c.tracksDiscount && (
                      <Derived label="Discount" value={p.gross !== null && p.net !== null ? fmt(p.gross - p.net) : "—"} />
                    )}
                  </div>
                  {p.flags.map((f, i) => (
                    <div key={i} className={`flg ${f.tone}`}>
                      <span>{f.tone === "w" ? "⚠" : "✓"}</span>
                      <span>{f.text}</span>
                    </div>
                  ))}
                </div>
              );
            })}

            {canClose && anyOptional && (
              <>
                <div className="sec-t" style={{ marginTop: 14 }}>
                  Also log — context that explains the numbers later
                </div>
                {anyOptionalInputs && (
                  <div className="flds">
                    {fields.labourHours && <Field label="Labour hours" name="labourHours" v={v} set={set} step="0.5" />}
                    {fields.staffOnShift && <Field label="Staff on shift" name="staffOnShift" v={v} set={set} />}
                    {fields.foodWaste && <Field label="Food waste (RSD)" name="foodWaste" v={v} set={set} />}
                    {fields.noShows && <Field label="No-shows" name="noShows" v={v} set={set} />}
                    {fields.weather && <Field label="Weather / event nearby" name="weather" v={v} set={set} xwide text />}
                  </div>
                )}
                {fields.note && (
                  <div style={{ marginTop: 11 }}>
                    <span className="fl">Note for the day {anyFlagged && <span style={{ color: "var(--warn-ink)" }}>· something is flagged above</span>}</span>
                    <textarea
                      className="inp" name="note" rows={2}
                      placeholder="Why was tonight different? One line is enough — next month's analysis will thank you."
                      value={v.note ?? ""} onChange={(e) => set("note", e.target.value)}
                    />
                  </div>
                )}
              </>
            )}

            <div style={{ display: "flex", gap: 9, alignItems: "center", marginTop: 14, flexWrap: "wrap" }}>
              <button className="btn" type="submit" disabled={pending}>
                {pending ? "Saving…" : "Save day"}
              </button>
              {canClose && (
                <button className="btn ghost" type="submit" name="close" value="1" disabled={pending}>
                  Save &amp; close the day
                </button>
              )}
              {state?.ok && !pending && <span className="chip g">Saved</span>}
              {state?.error && <span className="chip c">{state.error}</span>}
              {closedAt && (
                <span style={{ fontSize: 11, color: "var(--ink-3)" }}>
                  Closed{closedBy ? ` by ${closedBy}` : ""} at {closedAt.slice(11, 16)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ── right: live summary ── */}
        <div className="stack" style={{ gap: 12 }}>
          <div className="card">
            <h3>Day summary</h3>
            <div className="cs">Updates as you type</div>
            <div className="tabular" style={{ fontSize: 31, fontWeight: 680, letterSpacing: "-1.3px", margin: "2px 0 3px" }}>
              {fmt(dayTotal)}
            </div>
            <div style={{ fontSize: 11.5, color: "var(--ink-2)", marginBottom: 11 }}>
              RSD total
              {vsWeekday !== null && (
                <> · <span className={vsWeekday >= 0 ? "up" : "dn"}>{vsWeekday >= 0 ? "▲" : "▼"} {Math.abs(vsWeekday * 100).toFixed(0)}%</span> vs the average {weekday}</>
              )}
            </div>

            {dayTotal > 0 && (
              <>
                <div style={{ display: "flex", height: 26, gap: 2, borderRadius: 6, overflow: "hidden", marginBottom: 9 }}>
                  {perChannel.filter((p) => (p.revenue ?? 0) > 0).map((p) => (
                    <div key={p.c.id}
                      title={`${p.c.name}: ${fmt(p.revenue)} RSD`}
                      style={{
                        width: `${((p.revenue ?? 0) / dayTotal) * 100}%`, background: p.c.color,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        color: "#fff", fontSize: 10, fontWeight: 680,
                      }}>
                      {((p.revenue ?? 0) / dayTotal) > 0.12 ? `${Math.round(((p.revenue ?? 0) / dayTotal) * 100)}%` : ""}
                    </div>
                  ))}
                </div>
                <div className="lg" style={{ marginTop: 0, marginBottom: 4 }}>
                  {perChannel.filter((p) => (p.revenue ?? 0) > 0).map((p) => (
                    <span key={p.c.id}><i style={{ background: p.c.color }} />{p.c.name}</span>
                  ))}
                </div>
              </>
            )}

            <div style={{ height: 1, background: "var(--grid)", margin: "12px 0" }} />
            <KV label="Break-even for the day" value={breakEvenPerDay > 0 ? fmt(breakEvenPerDay) : "set your cost base"} />
            {breakEvenPerDay > 0 && (
              <KV label="Contribution earned" value={`${contribution >= 0 ? "+" : "−"}${fmt(Math.abs(contribution))}`}
                color={contribution >= 0 ? "var(--good-ink)" : "var(--crit-ink)"} />
            )}
            <KV label="Covers" value={fmt(dayCovers)} />
            {fields.labourHours && (
              <KV label="Sales per labour hour" value={labourHours && labourHours > 0 ? fmt(dayTotal / labourHours) : "—"} />
            )}
            <KV label="Month to date" value={fmt(mtdWithToday)} />
            {pace !== null && (
              <KV label="Pace vs monthly target" value={`${Math.round(pace * 100)}%`}
                color={pace >= 1 ? "var(--good-ink)" : pace >= 0.92 ? "var(--warn-ink)" : "var(--crit-ink)"} />
            )}
          </div>

          <div className="card">
            <h3>Before you close the day</h3>
            <div className="cs">{doneCount} of {checklist.length} done · about {30 + optionalCount * 15} seconds</div>
            {checklist.map((c, i) => (
              <div key={i} style={{ display: "flex", gap: 9, fontSize: 11.4, padding: "7px 0", color: "var(--ink-2)", alignItems: "flex-start" }}>
                <span style={{
                  width: 15, height: 15, flex: "0 0 15px", borderRadius: 4, marginTop: 1,
                  border: `1.5px solid ${c.done ? "var(--good)" : "var(--rule)"}`,
                  background: c.done ? "var(--good)" : "transparent",
                  color: "#fff", fontSize: 9.5, display: "flex", alignItems: "center", justifyContent: "center",
                }}>{c.done ? "✓" : ""}</span>
                <span>
                  <span style={{ color: c.done ? "var(--ink-2)" : "var(--ink)", fontWeight: c.done ? 400 : 600 }}>{c.label}</span>
                  {c.hint && <span style={{ color: "var(--ink-3)" }}> — {c.hint}</span>}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </form>
  );
}

function Field({
  label, name, v, set, wide, xwide, step = "1", text,
}: {
  label: string; name: string; v: EntryValues; set: (k: string, val: string) => void;
  wide?: boolean; xwide?: boolean; step?: string; text?: boolean;
}) {
  return (
    <div className={`fld${xwide ? " xw" : wide ? " w" : ""}`}>
      <span className="fl">{label}</span>
      <input
        className="inp"
        type={text ? "text" : "number"}
        step={text ? undefined : step}
        name={name}
        value={v[name] ?? ""}
        onChange={(e) => set(name, e.target.value)}
        inputMode={text ? undefined : "decimal"}
      />
    </div>
  );
}

function Derived({ label, value }: { label: string; value: string }) {
  return (
    <div className="fld">
      <span className="fl">{label}</span>
      <input className="inp" value={value} readOnly tabIndex={-1} />
    </div>
  );
}

function KV({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, padding: "5.5px 0", borderBottom: "1px solid var(--grid)", color: "var(--ink-2)", gap: 10 }}>
      <span>{label}</span>
      <b className="tabular" style={{ color: color ?? "var(--ink)", fontWeight: 640 }}>{value}</b>
    </div>
  );
}
