import { getAvailableMonths, getDashboardData } from "@/lib/dashboard";
import { formatNumber, formatPct, formatRSD, MONTH_NAMES } from "@/lib/format";
import StatTile from "@/components/dashboard/StatTile";
import RevenueMixList from "@/components/dashboard/RevenueMixList";
import DailyTrendChart from "@/components/dashboard/DailyTrendChart";
import DayOfWeekChart from "@/components/dashboard/DayOfWeekChart";
import MonthlyTrendChart from "@/components/dashboard/MonthlyTrendChart";
import MonthSelector from "./MonthSelector";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; month?: string }>;
}) {
  const params = await searchParams;
  const now = new Date();
  const year = params.year ? Number(params.year) : now.getFullYear();
  const month = params.month ? Number(params.month) : now.getMonth() + 1;

  const data = getDashboardData(year, month);
  const availableMonths = getAvailableMonths();

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Revenue Dashboard</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--text-secondary)" }}>
            {MONTH_NAMES[month - 1]} {year} · {data.daysLogged} of {data.daysInMonth} days logged
          </p>
        </div>
        <MonthSelector year={year} month={month} availableMonths={availableMonths} />
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile
          label="Total revenue"
          value={formatRSD(data.totalRevenue)}
          delta={
            data.vsLastMonthPct !== null
              ? { value: formatPct(Math.abs(data.vsLastMonthPct)), positive: data.vsLastMonthPct >= 0 }
              : null
          }
          sub="vs previous month"
        />
        <StatTile
          label="Target achieved"
          value={formatPct(data.achievedPct)}
          sub={data.target > 0 ? `Target: ${formatRSD(data.target)}` : "No target set"}
        />
        <StatTile
          label="Pace vs target"
          value={formatPct(data.pacePct)}
          sub="time-adjusted for days logged"
        />
        <StatTile label="Covers" value={formatNumber(data.totalCovers)} sub="in-house guests" />
        <StatTile
          label="Avg / cover"
          value={data.avgPerCover !== null ? formatRSD(data.avgPerCover) : "—"}
          sub="in-house revenue ÷ covers"
        />
        <StatTile label="Delivery orders" value={formatNumber(data.totalOrders)} sub="all delivery channels" />
        <StatTile
          label="Avg / order"
          value={data.avgPerOrder !== null ? formatRSD(data.avgPerOrder) : "—"}
          sub="delivery revenue ÷ orders"
        />
        <StatTile label="Days logged" value={`${data.daysLogged}/${data.daysInMonth}`} sub="this month" />
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <h2 className="mb-4 text-sm font-semibold" style={{ color: "var(--text-secondary)" }}>
            Daily revenue — {MONTH_NAMES[month - 1]} {year}
          </h2>
          <DailyTrendChart data={data.dailySeries} />
        </div>
        <div className="card p-5">
          <h2 className="mb-4 text-sm font-semibold" style={{ color: "var(--text-secondary)" }}>
            Revenue mix
          </h2>
          <RevenueMixList mix={data.revenueMix} />
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-4 text-sm font-semibold" style={{ color: "var(--text-secondary)" }}>
            Day-of-week performance
          </h2>
          <DayOfWeekChart data={data.dayOfWeekPerf} />
        </div>
        <div className="card p-5">
          <h2 className="mb-4 text-sm font-semibold" style={{ color: "var(--text-secondary)" }}>
            Monthly trend — {year}
          </h2>
          <MonthlyTrendChart data={data.monthlyTrend} />
        </div>
      </section>
    </div>
  );
}
