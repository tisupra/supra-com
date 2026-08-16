import "server-only";
import crypto from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";

export const SESSION_COOKIE = "supra_session";
const SESSION_DAYS = 30;

/* ────────────────────────── roles & permissions ────────────────────────── */

export const ROLES = ["owner", "manager", "chef", "server", "accountant"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  manager: "Manager",
  chef: "Head chef",
  server: "Server",
  accountant: "Accountant",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  owner: "Everything, including profit, cash, salaries and settings.",
  manager: "Runs the floor: revenue, guests, menu, delivery, rota, daily close. No financial detail.",
  chef: "Kitchen focus: menu engineering, guests, own rota. No revenue detail or costs.",
  server: "Enters their own section of the daily close. Sees no totals, targets or costs.",
  accountant: "Financial only: revenue, profitability, cash and payroll. No operations.",
};

/** Every gated area of the app. */
export const CAPABILITIES = [
  "health",
  "revenue",
  "guests",
  "profit",
  "menu",
  "delivery",
  "team_rota",
  "team_pay",
  "cash",
  "marketing",
  "entry",
  "decisions",
  "settings",
] as const;
export type Capability = (typeof CAPABILITIES)[number];

export const CAPABILITY_LABELS: Record<Capability, string> = {
  health: "Health Score & alerts",
  revenue: "Revenue & growth",
  guests: "Guests & capacity",
  profit: "Profitability & P&L",
  menu: "Menu engineering",
  delivery: "Delivery economics",
  team_rota: "Team — rota & hours",
  team_pay: "Team — salaries",
  cash: "Cash flow",
  marketing: "Marketing",
  entry: "Daily close — enter",
  decisions: "Decision log",
  settings: "Settings & access",
};

export type Access = "full" | "partial" | "none";

/**
 * The role matrix, enforced server-side on every page. "partial" means the
 * page renders but financial figures inside it are withheld — it is not a
 * cosmetic difference; the queries themselves are narrowed.
 */
export const PERMISSIONS: Record<Role, Record<Capability, Access>> = {
  owner: {
    health: "full", revenue: "full", guests: "full", profit: "full", menu: "full",
    delivery: "full", team_rota: "full", team_pay: "full", cash: "full",
    marketing: "full", entry: "full", decisions: "full", settings: "full",
  },
  manager: {
    health: "full", revenue: "full", guests: "full", profit: "none", menu: "full",
    delivery: "full", team_rota: "full", team_pay: "none", cash: "none",
    marketing: "full", entry: "full", decisions: "full", settings: "none",
  },
  chef: {
    health: "partial", revenue: "partial", guests: "full", profit: "none", menu: "full",
    delivery: "partial", team_rota: "partial", team_pay: "none", cash: "none",
    marketing: "none", entry: "partial", decisions: "partial", settings: "none",
  },
  server: {
    health: "none", revenue: "none", guests: "partial", profit: "none", menu: "none",
    delivery: "none", team_rota: "partial", team_pay: "none", cash: "none",
    marketing: "none", entry: "partial", decisions: "none", settings: "none",
  },
  accountant: {
    health: "none", revenue: "full", guests: "none", profit: "full", menu: "none",
    delivery: "none", team_rota: "none", team_pay: "full", cash: "full",
    marketing: "none", entry: "none", decisions: "none", settings: "none",
  },
};

export function can(role: Role, cap: Capability): Access {
  return PERMISSIONS[role]?.[cap] ?? "none";
}
export function allows(role: Role, cap: Capability): boolean {
  return can(role, cap) !== "none";
}

/* ────────────────────────────── passwords ──────────────────────────────── */

/**
 * scrypt from Node's own crypto — no extra dependency, no native build step
 * beyond the one better-sqlite3 already requires. Stored as `salt:hash`.
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

/* ──────────────────────────────── users ────────────────────────────────── */

export type User = {
  id: number;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
};

type UserRow = {
  id: number;
  name: string;
  email: string;
  role: string;
  active: number;
  created_at: string;
  last_login_at: string | null;
};

function mapUser(r: UserRow): User {
  return {
    id: r.id,
    name: r.name,
    email: r.email,
    role: (ROLES as readonly string[]).includes(r.role) ? (r.role as Role) : "server",
    active: !!r.active,
    createdAt: r.created_at,
    lastLoginAt: r.last_login_at,
  };
}

export function userCount(): number {
  return (db.prepare(`SELECT COUNT(*) as c FROM users`).get() as { c: number }).c;
}

export function listUsers(): User[] {
  return (
    db
      .prepare(`SELECT * FROM users ORDER BY CASE role WHEN 'owner' THEN 0 ELSE 1 END, name`)
      .all() as UserRow[]
  ).map(mapUser);
}

export function createUser(input: {
  name: string;
  email: string;
  password: string;
  role: Role;
}): { ok: true; id: number } | { ok: false; error: string } {
  const email = input.email.trim().toLowerCase();
  if (!input.name.trim()) return { ok: false, error: "Name is required." };
  if (!email.includes("@")) return { ok: false, error: "That doesn't look like an email address." };
  if (input.password.length < 8) return { ok: false, error: "Password must be at least 8 characters." };

  const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
  if (existing) return { ok: false, error: "Someone already uses that email address." };

  const info = db
    .prepare(`INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)`)
    .run(input.name.trim(), email, hashPassword(input.password), input.role);
  return { ok: true, id: Number(info.lastInsertRowid) };
}

export function updateUser(
  id: number,
  patch: { name?: string; role?: Role; active?: boolean; password?: string }
): void {
  const sets: string[] = [];
  const vals: unknown[] = [];
  if (patch.name !== undefined) { sets.push("name = ?"); vals.push(patch.name.trim()); }
  if (patch.role !== undefined) { sets.push("role = ?"); vals.push(patch.role); }
  if (patch.active !== undefined) { sets.push("active = ?"); vals.push(patch.active ? 1 : 0); }
  if (patch.password) { sets.push("password_hash = ?"); vals.push(hashPassword(patch.password)); }
  if (!sets.length) return;
  vals.push(id);
  db.prepare(`UPDATE users SET ${sets.join(", ")} WHERE id = ?`).run(...vals);
  // Changing a password or deactivating an account ends that person's sessions.
  if (patch.password || patch.active === false) {
    db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(id);
  }
}

/** The last active owner can never be removed or demoted — it would lock everyone out. */
export function activeOwnerCount(excludingId?: number): number {
  const row = excludingId
    ? db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'owner' AND active = 1 AND id != ?`).get(excludingId)
    : db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'owner' AND active = 1`).get();
  return (row as { c: number }).c;
}

/* ─────────────────────────────── sessions ──────────────────────────────── */

export function createSession(userId: number): string {
  const token = crypto.randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  db.prepare(`INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)`).run(token, userId, expires);
  db.prepare(`UPDATE users SET last_login_at = datetime('now') WHERE id = ?`).run(userId);
  // Opportunistic cleanup — cheap, and keeps the table from growing forever.
  db.prepare(`DELETE FROM sessions WHERE expires_at < datetime('now')`).run();
  return token;
}

export function destroySession(token: string): void {
  db.prepare(`DELETE FROM sessions WHERE token = ?`).run(token);
}

export function userForToken(token: string): User | null {
  const row = db
    .prepare(
      `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > datetime('now') AND u.active = 1`
    )
    .get(token) as UserRow | undefined;
  return row ? mapUser(row) : null;
}

/** Current user, or null. Safe to call anywhere on the server. */
export async function currentUser(): Promise<User | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return userForToken(token);
}

/** Current user, or redirect to /login. */
export async function requireUser(): Promise<User> {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}

/**
 * Current user, or redirect — and additionally send them somewhere they *can*
 * see if they lack the capability. Never renders a page a role cannot access.
 */
export async function requireCapability(cap: Capability): Promise<User> {
  const user = await requireUser();
  if (!allows(user.role, cap)) redirect(landingFor(user.role));
  return user;
}

/**
 * The first page in the nav this role is actually allowed to open.
 *
 * Only routes that exist today are listed — a role must never be sent to a
 * page that has not been built yet. Add entries here as each screen ships.
 */
export function landingFor(role: Role): string {
  const order: [Capability, string][] = [
    ["health", "/health"],
    ["revenue", "/revenue"],
    ["entry", "/entry"],
    ["decisions", "/decisions"],
    ["settings", "/settings"],
  ];
  for (const [cap, href] of order) if (allows(role, cap)) return href;
  return "/entry";
}
