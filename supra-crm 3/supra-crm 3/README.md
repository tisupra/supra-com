# Georgian Supra — Sales & Revenue CRM

A working prototype of the sales/revenue app, seeded with your real data from
`GeorgianSupra Revenue 20262.xlsx` (March–August 2026). This is Phase 0 + Phase 1
of the roadmap: revenue tracking with a fully editable set of **Revenue Channels**,
daily entry, and a KPI dashboard.

## Running it

```bash
npm install
npm run dev
```

Open http://localhost:3000 — it redirects to the dashboard.

The database is a local SQLite file at `data/supra.db`, already seeded with your
historical data. If you ever want to reset and re-import from scratch, delete
`data/supra.db*` and run `npm run seed` (it reads `data/import.json`, which was
generated from your spreadsheet).

## What's here

- **Dashboard** (`/dashboard`) — total revenue, target achievement, pace, covers,
  delivery orders, revenue mix by channel, daily trend, day-of-week performance,
  and the monthly trend for the year. Switch months/years with the picker top right.
- **Daily Entry** (`/entry`) — the replacement for the "Daily Log" tab in your
  spreadsheet. One card per active revenue channel, showing only the fields that
  channel actually tracks.
- **Revenue Channels** (`/channels`) — this is the piece you specifically asked
  for: add, rename, reorder, or archive a revenue channel at any time, and choose
  what it tracks (guests/covers, orders, event count, discounts). Add "Catering"
  or a new delivery app the same way you added Wolt, then Glovo, then split out
  Private Events and Events from In-Dining — no code changes, no developer needed.
  Archiving (rather than deleting) keeps historical numbers intact even after a
  channel is retired.

## How "Revenue Channels" work

Each channel is a row you fully control: a name, a color (auto-assigned from a
fixed, colorblind-safe palette so a 6th, 7th, 8th channel is still readable), and
four toggles for which fields it tracks:

- **Guests / covers** — dine-in, private events, anything with a headcount
- **Orders** — delivery platforms
- **# of events** — private events, catering bookings
- **Discounts** — tracks revenue before *and* after discount, like your Private
  Events / Events columns did in the spreadsheet

The Daily Entry form and the Dashboard both read this list live — add a channel
and it immediately shows up as a new card on the entry form and a new row in the
revenue mix, in the position you put it.

## Current state vs. the full roadmap

This build covers Phase 0 (basic structure) and Phase 1 (revenue tracking +
dashboard) from the plan. Not yet built, in order:

1. **Login & role-based access** (owner / manager / staff) — right now the app has
   no authentication, so treat this as a single-user prototype until that's added.
2. **Expenses + cash flow / profitability** (Phase 2)
3. **Cost & margin metrics** — food cost %, labor cost %, prime cost (Phase 3)
4. **Operational metrics** — table turnover, peak hours, waste (Phase 4)
5. **Marketing metrics** (Phase 5)

## Moving to production

This prototype uses SQLite so it runs anywhere with zero setup. For real
day-to-day use with multiple staff logging in from their phones, the next step is
swapping the database layer (`src/lib/db.ts` and friends) for hosted Postgres —
Supabase is the recommended path from the original plan, since its row-level
security is what makes the owner/manager/staff access split actually secure
rather than just hidden in the UI. The schema (`revenue_channels`,
`daily_entries`, `monthly_targets`) carries over as-is; only the connection layer
changes.

## Tech stack

Next.js 16 (App Router, Server Actions) · TypeScript · Tailwind CSS · SQLite
(via `better-sqlite3`) · Recharts for charts.
