"use client";

import { useActionState, useState } from "react";
import type { SettingsState } from "./actions";

type Action = (prev: SettingsState, fd: FormData) => Promise<SettingsState>;

/** Wraps any settings form with pending state and an inline result message. */
export function ActionForm({
  action, submitLabel = "Save", children, compact,
}: { action: Action; submitLabel?: string; children: React.ReactNode; compact?: boolean }) {
  const [state, formAction, pending] = useActionState<SettingsState, FormData>(action, undefined);
  return (
    <form action={formAction} className="stack" style={{ gap: 11 }}>
      {state?.error && <div className="err">{state.error}</div>}
      {state?.ok && <div className="ok">{state.ok}</div>}
      {children}
      <div>
        <button className={`btn${compact ? " sm" : ""}`} type="submit" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}

export function NumField({
  label, name, value, unit, hint, step = "any",
}: { label: string; name: string; value: string | number; unit?: string; hint?: string; step?: string }) {
  return (
    <div>
      <span className="fl">{label}{unit ? ` (${unit})` : ""}</span>
      <input className="inp" type="number" step={step} name={name} defaultValue={String(value)} />
      {hint && <div style={{ fontSize: 10, color: "var(--ink-3)", marginTop: 3, lineHeight: 1.4 }}>{hint}</div>}
    </div>
  );
}

export function Toggle({ name, on, label, hint }: { name: string; on: boolean; label: string; hint?: string }) {
  const [checked, setChecked] = useState(on);
  return (
    <label style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "8px 0", borderBottom: "1px solid var(--grid)", cursor: "pointer" }}>
      <input type="checkbox" name={name} checked={checked} onChange={(e) => setChecked(e.target.checked)} style={{ marginTop: 2 }} />
      <span>
        <span style={{ fontSize: 12, fontWeight: 560, color: "var(--ink)" }}>{label}</span>
        {hint && <span style={{ display: "block", fontSize: 10.5, color: "var(--ink-3)", marginTop: 2, lineHeight: 1.4 }}>{hint}</span>}
      </span>
    </label>
  );
}

export function Collapsible({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn ghost sm" type="button" onClick={() => setOpen((o) => !o)}>
        {open ? "Cancel" : label}
      </button>
      {open && <div style={{ marginTop: 10 }}>{children}</div>}
    </>
  );
}
