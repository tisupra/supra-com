"use client";

import { useActionState, useState } from "react";
import { createDecisionAction, recordOutcomeAction, type DecisionState } from "./actions";
import { VERDICT_LABELS, VERDICTS, type Verdict } from "@/lib/decision-types";

export function NewDecisionForm({ today, prefill }: { today: string; prefill?: { title?: string; trigger?: string; expected?: string; metric?: string; baseline?: string } }) {
  const [state, action, pending] = useActionState<DecisionState, FormData>(createDecisionAction, undefined);
  const [open, setOpen] = useState(!!prefill);

  if (!open) {
    return (
      <button className="btn" onClick={() => setOpen(true)} type="button">+ Log a decision</button>
    );
  }

  return (
    <form action={action} className="stack" style={{ gap: 10 }}>
      {state?.error && <div className="err">{state.error}</div>}
      {state?.ok && <div className="ok">Logged. The app will ask you for the outcome when the review date arrives.</div>}
      <div>
        <span className="fl">What are you changing?</span>
        <input className="inp" name="title" defaultValue={prefill?.title} required
          placeholder="e.g. Cut two Monday shifts from 1 September" />
      </div>
      <div>
        <span className="fl">Why now — what triggered it?</span>
        <input className="inp" name="trigger" defaultValue={prefill?.trigger}
          placeholder="e.g. Monday returns 1,949 RSD per labour hour against a 3,240 average" />
      </div>
      <div className="g-2" style={{ gap: 10 }}>
        <div>
          <span className="fl">What do you expect to happen?</span>
          <input className="inp" name="expected" defaultValue={prefill?.expected} placeholder="e.g. +106,000 RSD/month" />
        </div>
        <div>
          <span className="fl">Measured on which number?</span>
          <input className="inp" name="metric" defaultValue={prefill?.metric} placeholder="e.g. Labour % and Monday revenue" />
        </div>
      </div>
      <div className="g-3" style={{ gap: 10 }}>
        <div>
          <span className="fl">Baseline today</span>
          <input className="inp" name="baseline" defaultValue={prefill?.baseline} placeholder="e.g. 30.0% labour" />
        </div>
        <div>
          <span className="fl">Decided on</span>
          <input className="inp" type="date" name="decidedOn" defaultValue={today} />
        </div>
        <div>
          <span className="fl">Review after (days)</span>
          <input className="inp" type="number" name="reviewDays" defaultValue={30} min={1} max={365} />
        </div>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn" type="submit" disabled={pending}>{pending ? "Saving…" : "Log decision"}</button>
        <button className="btn ghost" type="button" onClick={() => setOpen(false)}>Cancel</button>
      </div>
      <p className="note" style={{ margin: 0 }}>
        Writing the expected effect down before you act is half the value — it turns an opinion into something that can be checked.
      </p>
    </form>
  );
}

export function OutcomeForm({
  id, verdict, result, monthlyImpact,
}: { id: number; verdict: Verdict; result: string | null; monthlyImpact: number | null }) {
  const [state, action, pending] = useActionState<DecisionState, FormData>(recordOutcomeAction, undefined);
  const [open, setOpen] = useState(false);

  if (!open) {
    return <button className="btn ghost sm" type="button" onClick={() => setOpen(true)}>Record outcome</button>;
  }

  return (
    <form action={action} className="stack" style={{ gap: 8, marginTop: 8 }}>
      <input type="hidden" name="id" value={id} />
      {state?.error && <div className="err">{state.error}</div>}
      <div className="g-3" style={{ gap: 8 }}>
        <div>
          <span className="fl">Verdict</span>
          <select className="inp" name="verdict" defaultValue={verdict}>
            {VERDICTS.map((v) => <option key={v} value={v}>{VERDICT_LABELS[v]}</option>)}
          </select>
        </div>
        <div>
          <span className="fl">What actually happened</span>
          <input className="inp" name="result" defaultValue={result ?? ""} placeholder="e.g. 41 covers, margin −9pts" />
        </div>
        <div>
          <span className="fl">Monthly effect (RSD)</span>
          <input className="inp" name="monthlyImpact" defaultValue={monthlyImpact ?? ""} placeholder="e.g. 106400" />
        </div>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn sm" type="submit" disabled={pending}>{pending ? "Saving…" : "Save outcome"}</button>
        <button className="btn ghost sm" type="button" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}
