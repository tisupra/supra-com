"use client";

import { useActionState } from "react";
import { loginAction, setupOwnerAction, type AuthState } from "./actions";

function Submit({ label, pending }: { label: string; pending: boolean }) {
  return (
    <button type="submit" className="btn" disabled={pending} style={{ width: "100%", padding: "10px 15px" }}>
      {pending ? "Please wait…" : label}
    </button>
  );
}

export function LoginForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(loginAction, undefined);
  return (
    <form action={action} className="stack" style={{ gap: 12 }}>
      {state?.error && <div className="err">{state.error}</div>}
      <div>
        <span className="fl">Email</span>
        <input className="inp" name="email" type="email" autoComplete="username" autoFocus required />
      </div>
      <div>
        <span className="fl">Password</span>
        <input className="inp" name="password" type="password" autoComplete="current-password" required />
      </div>
      <Submit label="Sign in" pending={pending} />
    </form>
  );
}

export function SetupForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(setupOwnerAction, undefined);
  return (
    <form action={action} className="stack" style={{ gap: 12 }}>
      {state?.error && <div className="err">{state.error}</div>}
      <div>
        <span className="fl">Your name</span>
        <input className="inp" name="name" autoFocus required placeholder="Tornike Iremadze" />
      </div>
      <div>
        <span className="fl">Email</span>
        <input className="inp" name="email" type="email" autoComplete="username" required />
      </div>
      <div className="g-2" style={{ gap: 10 }}>
        <div>
          <span className="fl">Password</span>
          <input className="inp" name="password" type="password" autoComplete="new-password" minLength={8} required />
        </div>
        <div>
          <span className="fl">Confirm</span>
          <input className="inp" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
        </div>
      </div>
      <p style={{ fontSize: 11, color: "var(--ink-3)", lineHeight: 1.5 }}>
        At least 8 characters. This account is the owner — full access to profit, cash, salaries and settings.
        You can add everyone else afterwards from Settings.
      </p>
      <Submit label="Create owner account" pending={pending} />
    </form>
  );
}
