# Georgian Supra — Operations Intelligence

A decision system for the restaurant. Revenue, costs, break-even, and a record of
every decision taken and whether it worked — all built from one short form at the
end of each service.

## Phase 1 (this build)

| Screen | Route | What it does |
|---|---|---|
| **Health Score** | `/health` | A 0–100 score from five pillars, plus alerts that each name a number, the money at stake, and the decision being asked for. |
| **Revenue & Growth** | `/revenue` | Revenue by channel, pace against target, mix shift, daily trend against break-even. |
| **Daily Close** | `/entry` | The two-minute form everything is built from. Flags anomalies against the last four of the same weekday, live, as you type. |
| **Decision Log** | `/decisions` | Log a change with its expected effect and the metric that would prove it; record the outcome and get a verdict. |
| **Settings & Access** | `/settings` | People and roles, revenue channels, targets, the cost base, alert rules and benchmarks. |

Coming next: Guests & Capacity, Profitability, Menu Engineering, Delivery
Economics, Team & Labour. Cash Flow and Marketing are deliberately later.

## How the numbers work

Everything derives from two places:

- **`daily_entries`** — what was logged per channel per day (already had 424 rows
  of real trading when this was built).
- **`settings`** — the cost base, capacity and benchmarks, all editable in the app.

From those, `src/lib/costs.ts` produces the single cost model every page reads,
so no two screens can disagree:

```
variable   = food + the flexing half of labour + commission + packaging + metered utilities
fixed      = rent + standing utilities + marketing + other opex + the standing half of labour
contribution margin = 1 − variable ÷ revenue
break-even          = fixed ÷ contribution margin
```

Two deliberate choices worth knowing about:

1. **Labour is semi-fixed.** Its fixed half is sized from a trailing three-month
   reference month, so break-even stays a stable number instead of drifting down
   in a quiet month. Effective labour % therefore lands below the figure entered
   in a strong month and above it in a weak one — that is operating leverage, and
   it is the point.
2. **A month in progress is evaluated at its forecast**, never at revenue-to-date.
   A partial month has all of its fixed costs and only part of its revenue, so
   reading it raw shows a fake loss. See `getMonthModel()`.

Unlogged days are shown as missing and excluded from the forecast — never
averaged over.

## Access

Five roles (owner, manager, head chef, server, accountant) with a capability
matrix in `src/lib/auth.ts`, enforced server-side in every page via
`requireCapability()`. A role that cannot see a page is redirected, not merely
hidden from the nav.

On first run, `/login` offers a one-time owner-account setup. After that,
everyone else is added from Settings → Access.

## Running it

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

SQLite lives at `data/supra.db` (WAL mode). Schema changes go in `runMigrations()`
in `src/lib/db.ts` — it uses `PRAGMA table_info` + `ALTER TABLE`, so it is safe to
run on every boot against a live database that already holds real data.
One-time data backfills are guarded by a flag in `settings` so they never
overwrite the owner's own edits.
