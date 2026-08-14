"use client";

import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";
import { formatCompactRSD, formatNumber, formatRSD } from "@/lib/format";

type Row = { day: string; avgRevenue: number; avgCovers: number; days: number };

export default function DayOfWeekChart({ data }: { data: Row[] }) {
  if (data.length === 0) {
    return (
      <p className="text-sm" style={{ color: "var(--text-muted)" }}>
        Not enough data logged yet.
      </p>
    );
  }

  const chartData = data.map((d) => ({ ...d, label: d.day.slice(0, 3) }));

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--gridline)" />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 11, fill: "var(--text-muted)" }}
          axisLine={{ stroke: "var(--baseline)" }}
          tickLine={false}
        />
        <YAxis
          tickFormatter={(v) => formatCompactRSD(v)}
          tick={{ fontSize: 11, fill: "var(--text-muted)" }}
          axisLine={false}
          tickLine={false}
          width={48}
        />
        <Tooltip
          formatter={(value, name) =>
            name === "avgRevenue"
              ? [formatRSD(Number(value)), "Avg revenue"]
              : [formatNumber(Number(value)), "Avg covers"]
          }
          contentStyle={{
            background: "var(--surface-card)",
            border: "1px solid var(--border)",
            borderRadius: 8,
            fontSize: 12,
          }}
        />
        <Bar dataKey="avgRevenue" fill="#2a78d6" radius={[4, 4, 0, 0]} maxBarSize={36} />
      </BarChart>
    </ResponsiveContainer>
  );
}
