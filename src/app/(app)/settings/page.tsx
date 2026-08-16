import Link from "next/link";
import {
  CAPABILITIES, CAPABILITY_LABELS, PERMISSIONS, ROLES, ROLE_DESCRIPTIONS, ROLE_LABELS,
  listUsers, requireCapability,
} from "@/lib/auth";
import { getAllSettings } from "@/lib/settings";
import { getCostModel, lastCompleteMonth } from "@/lib/costs";
import { getAllChannels } from "@/lib/channels";
import { getAvailableMonths, getChannelSummaries, isoDate, monthBounds } from "@/lib/analytics";
import { db } from "@/lib/db";
import { formatNumber, MONTH_NAMES } from "@/lib/format";
import { Card, Insight, TopBar } from "@/components/ui";
import { ActionForm, Collapsible, NumField, Toggle } from "./SettingsForms";
import {
  addUserAction, moveChannelAction, saveAlertsAction, saveCapacityAction,
  saveChannelAction, saveCostBaseAction, saveDailyFieldsAction, saveTargetsAction,
  toggleChannelAction, updateUserAction,
} from "./actions";

export const dynamic = "force-dynamic";

const TABS = [
  { id: "access", label: "Access & people" },
  { id: "channels", label: "Revenue channels" },
  { id: "dayclose", label: "Daily close" },
  { id: "targets", label: "Targets" },
  { id: "costs", label: "Cost base" },
  { id: "alerts", label: "Alerts & benchmarks" },
];

export default async function SettingsPage({
  searchParams,
}: { searchParams: Promise<{ tab?: string; year?: string; month?: string }> }) {
  const me = await requireCapability("settings");
  const params = await searchParams;
  const tab = TABS.some((t) => t.id === params.tab) ? params.tab! : "access";

  const s = getAllSettings();
  const now = new Date();
  const year = Number(params.year) || now.getFullYear();
  const month = Number(params.month) || now.getMonth() + 1;
  const { daysInMonth } = monthBounds(year, month);

  // Preview the model against a month that actually ran to its end — a partial
  // month carries a full month of fixed costs and would show a fake loss.
  const today = isoDate(now);
  const ref = lastCompleteMonth(today) ?? { year, month };
  const model = getCostModel(ref.year, ref.month);
  const channels = getAllChannels();
  const users = listUsers();

  return (
    <>
      <TopBar title="Settings & Access" sub="Roles, channels, targets and the cost base the whole app reasons from" />
      <div className="page-body">
        <div className="tabs">
          {TABS.map((t) => (
            <Link key={t.id} href={`/settings?tab=${t.id}`} className={t.id === tab ? "on" : ""}>{t.label}</Link>
          ))}
        </div>

        {/* ══════════════════════════ ACCESS ══════════════════════════ */}
        {tab === "access" && (
          <div className="stack">
            <div className="r-23">
              <Card title="People" subtitle="Every account, its role, and whether it can sign in.">
                <div className="scroll-x">
                  <table className="data" style={{ minWidth: 640 }}>
                    <thead>
                      <tr><th>Name</th><th>Email</th><th>Role</th><th>Last signed in</th><th>Status</th><th /></tr>
                    </thead>
                    <tbody>
                      {users.map((u) => (
                        <tr key={u.id}>
                          <td className="b">{u.name}{u.id === me.id && <span className="chip n" style={{ marginLeft: 6 }}>you</span>}</td>
                          <td>{u.email}</td>
                          <td>{ROLE_LABELS[u.role]}</td>
                          <td>{u.lastLoginAt ? new Date(u.lastLoginAt + "Z").toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "never"}</td>
                          <td>{u.active ? <span className="chip g">active</span> : <span className="chip n">switched off</span>}</td>
                          <td>
                            <Collapsible label="Edit">
                              <ActionForm action={updateUserAction} submitLabel="Save account" compact>
                                <input type="hidden" name="id" value={u.id} />
                                <div className="rowform">
                                  <div>
                                    <span className="fl">Name</span>
                                    <input className="inp" name="name" defaultValue={u.name} />
                                  </div>
                                  <div>
                                    <span className="fl">Role</span>
                                    <select className="inp" name="role" defaultValue={u.role}>
                                      {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                                    </select>
                                  </div>
                                  <div>
                                    <span className="fl">New password (optional)</span>
                                    <input className="inp" name="password" type="password" placeholder="leave blank to keep" />
                                  </div>
                                </div>
                                <Toggle name="active" on={u.active} label="Can sign in"
                                  hint="Switching this off ends their sessions immediately." />
                              </ActionForm>
                            </Collapsible>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div style={{ marginTop: 14 }}>
                  <Collapsible label="+ Add someone">
                    <ActionForm action={addUserAction} submitLabel="Create account" compact>
                      <div className="rowform">
                        <div><span className="fl">Name</span><input className="inp" name="name" required /></div>
                        <div><span className="fl">Email</span><input className="inp" name="email" type="email" required /></div>
                        <div><span className="fl">Password</span><input className="inp" name="password" type="password" minLength={8} required /></div>
                        <div>
                          <span className="fl">Role</span>
                          <select className="inp" name="role" defaultValue="server">
                            {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                          </select>
                        </div>
                      </div>
                      <div style={{ fontSize: 10.5, color: "var(--ink-3)", lineHeight: 1.5 }}>
                        {ROLES.map((r) => <div key={r}><b style={{ color: "var(--ink-2)" }}>{ROLE_LABELS[r]}</b> — {ROLE_DESCRIPTIONS[r]}</div>)}
                      </div>
                    </ActionForm>
                  </Collapsible>
                </div>
              </Card>

              <Card title="Who can see what"
                subtitle="Enforced on the server, not hidden in the interface — a manager cannot reach a salary figure by changing the address bar.">
                <div className="scroll-x">
                  <table className="data rm" style={{ minWidth: 420 }}>
                    <thead>
                      <tr><th>Page</th>{ROLES.map((r) => <th key={r}>{ROLE_LABELS[r].split(" ")[0]}</th>)}</tr>
                    </thead>
                    <tbody>
                      {CAPABILITIES.map((cap) => (
                        <tr key={cap}>
                          <td className="b">{CAPABILITY_LABELS[cap]}</td>
                          {ROLES.map((r) => {
                            const a = PERMISSIONS[r][cap];
                            return (
                              <td key={r} className={a === "full" ? "yes" : a === "partial" ? "part" : "no"}
                                title={a === "full" ? "Full access" : a === "partial" ? "Partial — own area or non-financial figures only" : "No access"}>
                                {a === "full" ? "●" : a === "partial" ? "◐" : "—"}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="lg">
                  <span><i style={{ background: "var(--good)", borderRadius: "50%" }} />Full access</span>
                  <span><i style={{ background: "var(--warn)", borderRadius: "50%" }} />Partial</span>
                  <span><i style={{ background: "#d9d8d4", borderRadius: "50%" }} />No access</span>
                </div>
              </Card>
            </div>
          </div>
        )}

        {/* ══════════════════════════ CHANNELS ══════════════════════════ */}
        {tab === "channels" && (
          <div className="r-23">
            <Card title="Revenue channels"
              subtitle="Add a channel any time — no developer, no redeploy. The fields you tick here are the only fields that appear on the daily close.">
              <div className="scroll-x">
                <table className="data" style={{ minWidth: 720 }}>
                  <thead>
                    <tr><th>Channel</th><th>Type</th><th>Tracks</th><th className="n">Commission</th><th>On</th><th>Order</th><th /></tr>
                  </thead>
                  <tbody>
                    {channels.map((c, i) => (
                      <tr key={c.id}>
                        <td className="b"><span className="dot" style={{ background: c.color }} />{c.name}</td>
                        <td>{(db.prepare(`SELECT kind FROM revenue_channels WHERE id = ?`).get(c.id) as { kind: string }).kind}</td>
                        <td style={{ fontSize: 10.5 }}>
                          {[c.tracksGuests && "guests", c.tracksOrders && "orders", c.tracksEventCount && "events",
                            c.tracksTables && "tables", c.tracksDiscount && "discount"].filter(Boolean).join(" · ") || "revenue only"}
                        </td>
                        <td className="n">
                          {(() => {
                            const p = (db.prepare(`SELECT commission_pct as p FROM revenue_channels WHERE id = ?`).get(c.id) as { p: number }).p;
                            return p > 0 ? `${p}%` : "—";
                          })()}
                        </td>
                        <td>
                          <form action={toggleChannelAction}>
                            <input type="hidden" name="id" value={c.id} />
                            <input type="hidden" name="active" value={String(c.active)} />
                            <button className={`tog${c.active ? "" : " off"}`} type="submit" title={c.active ? "Switch off" : "Switch on"} />
                          </form>
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          <form action={moveChannelAction} style={{ display: "inline" }}>
                            <input type="hidden" name="id" value={c.id} /><input type="hidden" name="direction" value="up" />
                            <button className="btn ghost sm" type="submit" disabled={i === 0}>↑</button>
                          </form>
                          <form action={moveChannelAction} style={{ display: "inline", marginLeft: 4 }}>
                            <input type="hidden" name="id" value={c.id} /><input type="hidden" name="direction" value="down" />
                            <button className="btn ghost sm" type="submit" disabled={i === channels.length - 1}>↓</button>
                          </form>
                        </td>
                        <td>
                          <Collapsible label="Edit">
                            <ActionForm action={saveChannelAction} submitLabel="Save channel" compact>
                              <input type="hidden" name="id" value={c.id} />
                              <ChannelFields channel={c} />
                            </ActionForm>
                          </Collapsible>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div style={{ marginTop: 14 }}>
                <Collapsible label="+ Add a channel">
                  <ActionForm action={saveChannelAction} submitLabel="Add channel" compact>
                    <ChannelFields />
                  </ActionForm>
                </Collapsible>
              </div>
            </Card>

            <Card title="Why this matters most">
              <Insight heading="Configuration, never code">
                Your revenue mix has changed several times already. Everything in this app assumes that will keep happening —
                channels, the fields they track, their commission rate and their targets are all settings.
              </Insight>
              <div className="note">
                <b>Type</b> decides how a channel is treated in the maths: <b>dining</b> counts toward covers and average check,
                <b> delivery</b> carries commission and packaging, <b>event</b> counts guests but is kept out of the average-check trend
                so a single large booking cannot distort it.
              </div>
            </Card>
          </div>
        )}

        {/* ══════════════════════════ DAILY CLOSE ══════════════════════════ */}
        {tab === "dayclose" && (
          <div className="r-23">
            <Card title="What gets asked at the end of the night"
              subtitle="Revenue and guest counts are always asked, per channel. Everything below is optional — switch on only what someone will actually fill in every single day.">
              <ActionForm action={saveDailyFieldsAction} submitLabel="Save daily close">
                <div className="sec-t">Labour</div>
                <Toggle name="field_labour_hours" on={s.field_labour_hours === "1"}
                  label="Labour hours"
                  hint="Leave this off once the scheduling page is live — hours will come from the rota instead of being typed in twice." />
                <Toggle name="field_staff_on_shift" on={s.field_staff_on_shift === "1"}
                  label="Staff on shift" hint="Headcount rather than hours. Same reasoning." />

                <div className="sec-t" style={{ marginTop: 10 }}>Kitchen</div>
                <Toggle name="field_food_waste" on={s.field_food_waste === "1"}
                  label="Food waste (RSD)"
                  hint="Only worth asking if someone weighs and prices the bin properly. A guessed number is worse than no number." />

                <div className="sec-t" style={{ marginTop: 10 }}>Service</div>
                <Toggle name="field_no_shows" on={s.field_no_shows === "1"}
                  label="No-shows"
                  hint="Booked tables that never turned up. Switch on if you start holding tables for reservations." />
                <Toggle name="field_weather" on={s.field_weather === "1"}
                  label="Weather / event nearby"
                  hint="The single cheapest field here — it explains half of your odd days a month later." />
                <Toggle name="field_note" on={s.field_note === "1"}
                  label="Note for the day"
                  hint="Where an anomaly gets explained while the reason is still fresh." />
              </ActionForm>
            </Card>

            <Card title="Why this is a setting">
              <Insight heading="The close has to stay under two minutes">
                A form that takes ten minutes stops being filled in, and then every figure on every other page is built on gaps.
                Ask for less than you would like and you will get all of it.
              </Insight>
              <div className="note">
                <b>Switching a field off never deletes anything.</b> Days already logged keep their values, and turning the field
                back on shows them again exactly as they were.
              </div>
              <div className="note" style={{ marginTop: 8 }}>
                <b>What a field off costs you.</b> No labour hours means no sales-per-labour-hour and no roster-vs-demand view —
                until the scheduling page fills that in from the rota. No food waste means the gap between your theoretical and actual
                food cost stays unexplained; the food cost percentage itself is unaffected, since it comes from supplier invoices.
                No no-shows means lost covers look like a quiet night rather than empty held tables.
              </div>
            </Card>
          </div>
        )}

        {/* ══════════════════════════ TARGETS ══════════════════════════ */}
        {tab === "targets" && (
          <div className="r-23">
            <Card title={`Targets for ${MONTH_NAMES[month - 1]} ${year}`}
              subtitle="Leave a field blank to keep whatever is already set.">
              <div style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
                {getAvailableMonths().slice(0, 8).map((m) => (
                  <Link key={`${m.year}-${m.month}`} href={`/settings?tab=targets&year=${m.year}&month=${m.month}`}
                    className={`pill${m.year === year && m.month === month ? " on" : ""}`}>
                    {MONTH_NAMES[m.month - 1].slice(0, 3)} {String(m.year).slice(2)}
                  </Link>
                ))}
              </div>
              <ActionForm action={saveTargetsAction} submitLabel="Save targets">
                <input type="hidden" name="year" value={year} />
                <input type="hidden" name="month" value={month} />
                <div className="rowform">
                  {getChannelSummaries(year, month).map((c) => (
                    <div key={c.id}>
                      <span className="fl"><span className="dot" style={{ background: c.color }} />{c.name}</span>
                      <input className="inp" type="number" name={`target_${c.id}`} defaultValue={c.target || ""} placeholder="0" />
                    </div>
                  ))}
                  <div>
                    <span className="fl">Covers target (guests)</span>
                    <input className="inp" type="number" name="coversTarget"
                      defaultValue={(db.prepare(`SELECT target FROM monthly_covers_target WHERE year = ? AND month = ?`).get(year, month) as { target: number } | undefined)?.target ?? ""}
                      placeholder="0" />
                  </div>
                </div>
              </ActionForm>
            </Card>

            <Card title="A note on targets">
              <Insight heading="Make them reachable" tone="warn">
                A target nobody can hit stops changing behaviour and starts being ignored — and it drags the Health Score down
                for a reason that is not about the restaurant. If a month is clearly out of reach, reforecast it and log that as a decision.
              </Insight>
              <div className="note">
                Pace on every page is measured against these numbers, pro-rated by how far through the month you are.
                {" "}{daysInMonth} days in {MONTH_NAMES[month - 1]}.
              </div>
            </Card>
          </div>
        )}

        {/* ══════════════════════════ COST BASE ══════════════════════════ */}
        {tab === "costs" && (
          <div className="r-23">
            <Card title="Cost base"
              subtitle="The numbers behind break-even, net margin and every contribution figure in the app. Enter them once, review them quarterly.">
              {s.cost_base_confirmed !== "1" && (
                <div className="ins warn" style={{ marginBottom: 14 }}>
                  <div className="h">Not confirmed yet</div>
                  These are <b>starting estimates</b>, not your numbers. Until you save this form once, treat every profit figure in the app as indicative.
                </div>
              )}
              <ActionForm action={saveCostBaseAction} submitLabel="Save cost base">
                <div className="sec-t">Costs that move with revenue</div>
                <div className="rowform">
                  <NumField label="Food & beverage cost" name="food_cost_pct" value={s.food_cost_pct} unit="% of revenue"
                    hint="What you pay suppliers, as a share of sales." />
                  <NumField label="Labour cost" name="labour_cost_pct" value={s.labour_cost_pct} unit="% of revenue"
                    hint="Total payroll including taxes." />
                  <NumField label="Of labour, the part that flexes" name="labour_variable_share" value={s.labour_variable_share} unit="%"
                    hint="Hourly staff you can roster up and down. The rest is treated as fixed." />
                  <NumField label="Delivery packaging" name="packaging_pct_delivery" value={s.packaging_pct_delivery} unit="% of delivery"
                    hint="Boxes, bags, cutlery." />
                </div>
                <div className="sec-t" style={{ marginTop: 6 }}>Costs you pay whatever happens</div>
                <div className="rowform">
                  <NumField label="Rent" name="rent_monthly" value={s.rent_monthly} unit="RSD / month" />
                  <NumField label="Utilities" name="utilities_monthly" value={s.utilities_monthly} unit="RSD / month" />
                  <NumField label="Of utilities, the standing part" name="utilities_fixed_share" value={s.utilities_fixed_share} unit="%"
                    hint="Standing charges vs metered use." />
                  <NumField label="Marketing" name="marketing_monthly" value={s.marketing_monthly} unit="RSD / month" />
                  <NumField label="Everything else" name="other_opex_monthly" value={s.other_opex_monthly} unit="RSD / month"
                    hint="Cleaning, repairs, licences, insurance, POS, accountancy." />
                </div>
                <div className="note">
                  Platform commission is set per channel on the <Link href="/settings?tab=channels" style={{ color: "var(--accent)" }}>Channels</Link> tab,
                  so each platform can carry its own rate.
                </div>
              </ActionForm>
            </Card>

            <Card title="What this produces" subtitle={`Based on ${MONTH_NAMES[ref.month - 1]} ${ref.year} — the last complete month — with revenue of ${formatNumber(model.revenue)} RSD`}>
              <KV label="Fixed costs / month" value={formatNumber(model.fixedCosts)} />
              <KV label="Variable cost rate" value={`${(model.variableRate * 100).toFixed(1)}%`} />
              <KV label="Contribution margin" value={`${(model.contributionMargin * 100).toFixed(1)}%`} />
              <KV label="Break-even revenue" value={formatNumber(model.breakEvenRevenue)} />
              <KV label="Break-even / trading day" value={formatNumber(model.breakEvenPerDay)} />
              <KV label="Labour, effective" value={model.labourCostPct !== null ? `${(model.labourCostPct * 100).toFixed(1)}%` : "—"} />
              <KV label="Prime cost" value={model.primeCostPct !== null ? `${(model.primeCostPct * 100).toFixed(1)}%` : "—"} />
              <KV label="Net profit" value={formatNumber(model.netProfit)} />
              <KV label="Net margin" value={model.netMargin !== null ? `${(model.netMargin * 100).toFixed(1)}%` : "—"} />
              <Insight heading="How break-even is worked out" >
                Contribution margin is <b>1 − the variable cost rate</b>. Break-even is <b>fixed costs ÷ contribution margin</b>.
                Everything else on every page follows from those two numbers, which is why this form is worth an hour of care.
              </Insight>
              <div className="note">
                Effective labour lands below the {s.labour_cost_pct}% you entered in a strong month and above it in a weak one — that is
                operating leverage, and it is the whole point of splitting labour into a fixed and a flexing half.
              </div>
            </Card>
          </div>
        )}

        {/* ══════════════════════════ ALERTS ══════════════════════════ */}
        {tab === "alerts" && (
          <div className="r-23">
            <Card title="Alert rules" subtitle="What the app watches for you. Anything that is not actionable is not an alert.">
              <ActionForm action={saveAlertsAction} submitLabel="Save alert rules">
                <Toggle name="alert_below_breakeven" on={s.alert_below_breakeven === "1"}
                  label="A trading day that averages below break-even" hint="The most expensive structural problem a restaurant can have." />
                <Toggle name="alert_pace_off" on={s.alert_pace_off === "1"}
                  label="A channel more than 10% off its monthly pace" hint="Flagged in time to still do something about it." />
                <Toggle name="alert_prime_cost" on={s.alert_prime_cost === "1"}
                  label="Prime cost above your ceiling" hint="Food plus labour — the single most-watched number in restaurant finance." />
                <Toggle name="alert_labour" on={s.alert_labour === "1"}
                  label="Labour above your ceiling" hint="Usually a rota problem rather than a wage problem." />
                <Toggle name="alert_avg_check_falling" on={s.alert_avg_check_falling === "1"}
                  label="Average check falling two months running" />
                <Toggle name="alert_unlogged_day" on={s.alert_unlogged_day === "1"}
                  label="A day left unlogged" hint="Missing data is shown as missing, never averaged over." />
              </ActionForm>
            </Card>

            <Card title="Capacity & benchmarks" subtitle="Used for utilisation, revenue per table and the scoring bands.">
              <ActionForm action={saveCapacityAction} submitLabel="Save benchmarks">
                <div className="rowform">
                  <NumField label="Seats" name="seats" value={s.seats} />
                  <NumField label="Tables" name="tables" value={s.tables} />
                  <NumField label="Services per day" name="services_per_day" value={s.services_per_day} hint="e.g. lunch and dinner = 2" />
                  <NumField label="Average party size" name="avg_party_size" value={s.avg_party_size} />
                </div>
                <div className="sec-t" style={{ marginTop: 6 }}>Ceilings the Health Score scores against</div>
                <div className="rowform">
                  <NumField label="Food cost ceiling" name="bm_food_cost_pct" value={s.bm_food_cost_pct} unit="%" />
                  <NumField label="Labour ceiling" name="bm_labour_cost_pct" value={s.bm_labour_cost_pct} unit="%" />
                  <NumField label="Prime cost ceiling" name="bm_prime_cost_pct" value={s.bm_prime_cost_pct} unit="%" />
                  <NumField label="Target net margin" name="bm_net_margin_pct" value={s.bm_net_margin_pct} unit="%" />
                  <NumField label="Target seat utilisation" name="bm_seat_utilisation_pct" value={s.bm_seat_utilisation_pct} unit="%" />
                </div>
              </ActionForm>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}

function ChannelFields({ channel }: { channel?: ReturnType<typeof getAllChannels>[number] }) {
  const kind = channel
    ? (db.prepare(`SELECT kind FROM revenue_channels WHERE id = ?`).get(channel.id) as { kind: string }).kind
    : "dining";
  const commission = channel
    ? (db.prepare(`SELECT commission_pct as p FROM revenue_channels WHERE id = ?`).get(channel.id) as { p: number }).p
    : 0;
  return (
    <>
      <div className="rowform">
        <div><span className="fl">Name</span><input className="inp" name="name" defaultValue={channel?.name ?? ""} required /></div>
        <div>
          <span className="fl">Type</span>
          <select className="inp" name="kind" defaultValue={kind}>
            <option value="dining">Dining — counts toward covers</option>
            <option value="delivery">Delivery — carries commission</option>
            <option value="event">Event — guests, kept out of avg check</option>
          </select>
        </div>
        <div>
          <span className="fl">Commission (%)</span>
          <input className="inp" type="number" step="0.1" name="commissionPct" defaultValue={commission} />
        </div>
      </div>
      <div className="sec-t" style={{ marginTop: 4 }}>Fields to show on the daily close</div>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        <Toggle name="tracksGuests" on={channel?.tracksGuests ?? false} label="Guests" />
        <Toggle name="tracksOrders" on={channel?.tracksOrders ?? false} label="Orders" />
        <Toggle name="tracksEventCount" on={channel?.tracksEventCount ?? false} label="# Events" />
        <Toggle name="tracksTables" on={channel?.tracksTables ?? false} label="Tables used" />
        <Toggle name="tracksDiscount" on={channel?.tracksDiscount ?? false} label="Discount" />
      </div>
    </>
  );
}

function KV({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, padding: "5.5px 0", borderBottom: "1px solid var(--grid)", color: "var(--ink-2)" }}>
      <span>{label}</span>
      <b className="tabular" style={{ color: "var(--ink)", fontWeight: 640 }}>{value}</b>
    </div>
  );
}
