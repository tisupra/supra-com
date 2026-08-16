"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import {
  SESSION_COOKIE,
  createSession,
  createUser,
  destroySession,
  landingFor,
  userCount,
  verifyPassword,
  type Role,
} from "@/lib/auth";

const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  secure: process.env.NODE_ENV === "production",
  maxAge: 60 * 60 * 24 * 30,
};

export type AuthState = { error?: string } | undefined;

export async function loginAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  const row = db
    .prepare(`SELECT id, password_hash, role, active FROM users WHERE email = ?`)
    .get(email) as { id: number; password_hash: string; role: string; active: number } | undefined;

  // Same message either way — never reveal whether an address has an account.
  if (!row || !row.active || !verifyPassword(password, row.password_hash)) {
    return { error: "That email and password don't match an active account." };
  }

  const token = createSession(row.id);
  (await cookies()).set(SESSION_COOKIE, token, COOKIE_OPTS);
  redirect(landingFor(row.role as Role));
}

/**
 * First-run only: creates the owner account. Guarded by the user count, so it
 * cannot be used to add a second owner once anyone exists.
 */
export async function setupOwnerAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  if (userCount() > 0) return { error: "Setup has already been completed. Please sign in." };

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (password !== confirm) return { error: "The two passwords don't match." };

  const res = createUser({ name, email, password, role: "owner" });
  if (!res.ok) return { error: res.error };

  const token = createSession(res.id);
  (await cookies()).set(SESSION_COOKIE, token, COOKIE_OPTS);
  redirect("/health");
}

export async function logoutAction(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) destroySession(token);
  jar.delete(SESSION_COOKIE);
  redirect("/login");
}
