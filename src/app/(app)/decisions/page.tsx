import { requireCapability } from "@/lib/auth";
import { decisionStats, listDecisions, VERDICT_CHIP, VERDICT_LABELS } from "@/lib/decisions";
import { buildHealth } from "@/lib/health";
import { isoDate, monthBounds } from "@/lib/analytics";
import { formatNumber } from "@/lib/format";
import { Card, Empty, Insight, Tile, TopBar } from "@/components/ui";
import { NewDecisionForm, OutcomeForm } from "./DecisionForms";
import { deleteDecisionAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function DecisionsPage() {
  await requireCapability("decisions");
  const now = new Date();
  const today = isoDate(now);
  const decisions = listDecisions(today);
  const stats = decisionStats(decisions);

  // The most expensive open question, offered as a starting point.
  let openAlert: { title: string; detail: string; action: string; worth?: number } | null = null;
  try {
    const { end } = monthBounds(now.getFullYear(), now.getMonth() + 1);
    const through = today < end ? today : end;
    const health = buildHealth(now.getFullYear(), now.getMonth() + 1, through);
    openAlert = health.alerts.find((a) => a.severity === "critical" || a.severity === "serious") ?? null;
  } catch {
    openAlert = null;
  }
  const alreadyLogged = openAlert
    ? decisions.some((d) => d.title.toLowerCase().includes(openAlert!.title.toLowerCase().slice(0, 14)))
    : false;

  const strip = (s: string) => s.replace(/<[^>]+>/g, "");

  return (
    <>
      <TopBar title="Decision Log" sub="Every change you made, and what it actually did" />

      <div className="page-body stack">
        <div className="g-5">
          <Tile label="Decisions logged" value={stats.total} sub={stats.total ? "since you started" : "none yet"} />
          <Tile label="Worked" value={stats.worked} tone={stats.worked > 0 ? "good" : undefined} sub="kept and still running" />
          <Tile label="Did not work" value={stats.failed} tone={stats.failed > 0 ? "bad" : undefined} sub="reversed or stopped" />
          <Tile label="Still measuring" value={stats.measuring}
            tone={stats.dueForReview > 0 ? "warn" : undefined}
            sub={stats.dueForReview > 0 ? `${stats.dueForReview} due for review now` : "verdict due later"} />
          <Tile label="Net effect of kept decisions"
            value={stats.netMonthlyImpact ? `${stats.netMonthlyImpact > 0 ? "+" : ""}${formatNumber(stats.netMonthlyImpact)}` : "—"}
            tone={stats.netMonthlyImpact > 0 ? "good" : undefined}
            sub="RSD / month, measured not estimated" />
        </div>

        <div className="r-23">
          <Card title="Decision history"
            subtitle="Each decision is logged with the number that triggered it, what you expected, and the metric that would prove it. Recording the outcome is what turns a guess into evidence.">
            {decisions.length === 0 ? (
              <Empty title="Nothing logged yet">
                The next time you change something because of a number on the Health Score, log it here.
                In thirty days the app will ask you whether it worked.
              </Empty>
            ) : (
              <div className="scroll-x">
                <table className="data" style={{ minWidth: 880 }}>
                  <thead>
                    <tr>
                      <th style={{ width: 74 }}>Date</th>
                      <th>Decision</th>
                      <th>Triggered by</th>
                      <th>Expected</th>
                      <th>Measured on</th>
                      <th>Baseline</th>
                      <th>Result</th>
                      <th>Verdict</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {decisions.map((d) => (
                      <tr key={d.id} style={d.dueForReview ? { background: "#fffdf6" } : undefined}>
                        <td className="b">{new Date(d.decidedOn + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}</td>
                        <td className="b" style={{ maxWidth: 220 }}>
                          {d.title}
                          {d.createdByName && <div style={{ fontSize: 10, color: "var(--ink-3)", fontWeight: 400 }}>{d.createdByName}</div>}
                        </td>
                        <td style={{ maxWidth: 180 }}>{d.trigger ?? "—"}</td>
                        <td style={{ maxWidth: 140 }}>{d.expected ?? "—"}</td>
                        <td style={{ maxWidth: 140 }}>{d.metric ?? "—"}</td>
                        <td className="n">{d.baseline ?? "—"}</td>
                        <td className="b" style={{ maxWidth: 160 }}>
                          {d.result ?? (d.verdict === "measuring" ? <span style={{ color: "var(--ink-3)", fontWeight: 400 }}>measuring</span> : "—")}
                          {d.monthlyImpact ? (
                            <div className="tabular" style={{ fontSize: 10.5, color: d.monthlyImpact > 0 ? "var(--good-ink)" : "var(--crit-ink)" }}>
                              {d.monthlyImpact > 0 ? "+" : ""}{formatNumber(d.monthlyImpact)} RSD/mo
                            </div>
                          ) : null}
                        </td>
                        <td>
                          <span className={`chip ${VERDICT_CHIP[d.verdict]}`}>{VERDICT_LABELS[d.verdict]}</span>
                          {d.dueForReview && <div style={{ marginTop: 4 }}><span className="chip w">review due</span></div>}
                          {d.verdict === "measuring" && !d.dueForReview && (
                            <div style={{ fontSize: 10, color: "var(--ink-3)", marginTop: 3 }}>
                              review {new Date(d.reviewOn + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                            </div>
                          )}
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          <OutcomeForm id={d.id} verdict={d.verdict} result={d.result} monthlyImpact={d.monthlyImpact} />
                          <form action={deleteDecisionAction} style={{ display: "inline" }}>
                            <input type="hidden" name="id" value={d.id} />
                            <button className="btn danger sm" style={{ marginLeft: 6 }} type="submit">Delete</button>
                          </form>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="stack" style={{ gap: 13 }}>
            <Card title="Log a new decision" subtitle="Takes about a minute">
              <NewDecisionForm
                today={today}
                prefill={
                  openAlert && !alreadyLogged
                    ? {
                        title: "",
                        trigger: strip(openAlert.title),
                        expected: openAlert.worth ? `${openAlert.worth > 0 ? "+" : ""}${formatNumber(openAlert.worth)} RSD/month` : "",
                      }
                    : undefined
                }
              />
            </Card>

            {openAlert && !alreadyLogged && (
              <Card title="Open question — awaiting your call" subtitle="Raised by the Health Score">
                <div style={{ fontSize: 13, fontWeight: 660, marginBottom: 6 }}>{strip(openAlert.title)}</div>
                <div style={{ fontSize: 11.4, color: "var(--ink-2)", lineHeight: 1.55 }}
                  dangerouslySetInnerHTML={{ __html: openAlert.detail }} />
                <div style={{ fontSize: 11.4, color: "var(--ink-2)", lineHeight: 1.5, marginTop: 8, paddingTop: 8, borderTop: "1px dashed var(--rule)" }}
                  dangerouslySetInnerHTML={{ __html: openAlert.action }} />
              </Card>
            )}

            <Card title="Why a decision log">
              <Insight heading="The point">
                A dashboard tells you what happened. A log tells you whether what you <b>did about it</b> worked.
                It forces a number before you act, it makes failure cheap, and it survives staff turnover —
                when a manager leaves, the reasoning behind every change stays in the business.
              </Insight>
              {stats.hitRate !== null && (
                <div className="note">
                  So far <b>{Math.round(stats.hitRate * 100)}%</b> of your resolved decisions met their expectation.
                  A rate near 100% usually means the expectations were too modest.
                </div>
              )}
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}
