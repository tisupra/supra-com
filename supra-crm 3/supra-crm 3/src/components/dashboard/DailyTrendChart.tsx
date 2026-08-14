"use client";

import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";
import { formatCompactRSD, formatRSD } from "@/lib/format";
import type { DailyPoint } from "@/lib/dashboard";

export default function DailyTrendChart({ data }: { data: DailyPoint[] }) {
  const chartData = data.map((d) => ({
    date: d.date.slice(8, 10),
    total: d.total,
    fullDate: d.date,
  }));

  if (chartData.length === 0) {
    return (
      <p className="text-sm" style={{ color: "var(--text-muted)" }}>
        No daily revenue logged for this month yet.
      </p>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--gridline)" />
        <XAxis
          dataKey="date"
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
          formatter={(value) => [formatRSD(Number(value)), "Revenue"]}
          labelFormatter={(_, payload) => payload?.[0]?.payload?.fullDate ?? ""}
          contentStyle={{
            background: "var(--surface-card)",
            border: "1px solid var(--border)",
            borderRadius: 8,
            fontSize: 12,
          }}
        />
        <Line
          type="monotone"
          dataKey="total"
          stroke="#2a78d6"
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
