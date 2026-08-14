"use client";

import { useRouter } from "next/navigation";
import { MONTH_NAMES } from "@/lib/format";

export default function MonthSelector({
  year,
  month,
  availableMonths,
}: {
  year: number;
  month: number;
  availableMonths: { year: number; month: number }[];
}) {
  const router = useRouter();
  const years = Array.from(new Set(availableMonths.map((m) => m.year))).sort((a, b) => b - a);
  if (!years.includes(year)) years.unshift(year);

  function go(y: number, m: number) {
    router.push(`/dashboard?year=${y}&month=${m}`);
  }

  return (
    <div className="flex items-center gap-2">
      <select
        value={month}
        onChange={(e) => go(year, Number(e.target.value))}
        className="rounded-md border px-2 py-1.5 text-sm"
        style={{ borderColor: "var(--border)" }}
      >
        {MONTH_NAMES.map((name, idx) => (
          <option key={name} value={idx + 1}>
            {name}
          </option>
        ))}
      </select>
      <select
        value={year}
        onChange={(e) => go(Number(e.target.value), month)}
        className="rounded-md border px-2 py-1.5 text-sm"
        style={{ borderColor: "var(--border)" }}
      >
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </div>
  );
}
