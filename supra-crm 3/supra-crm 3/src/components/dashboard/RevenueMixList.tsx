import { formatPct, formatRSD } from "@/lib/format";
import type { ChannelMix } from "@/lib/dashboard";

export default function RevenueMixList({ mix }: { mix: ChannelMix[] }) {
  const sorted = [...mix].sort((a, b) => b.revenue - a.revenue);
  const max = Math.max(1, ...sorted.map((m) => m.revenue));

  if (sorted.length === 0) {
    return (
      <p className="text-sm" style={{ color: "var(--text-muted)" }}>
        No revenue logged for this month yet.
      </p>
    );
  }

  return (
    <ul className="space-y-3">
      {sorted.map((m) => (
        <li key={m.channelId}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
            <span className="flex items-center gap-2 font-medium">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: m.color }} />
              {m.name}
            </span>
            <span className="tabular" style={{ color: "var(--text-secondary)" }}>
              {formatRSD(m.revenue)} · {formatPct(m.share)}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: "var(--gridline)" }}>
            <div
              className="h-full rounded-full"
              style={{ width: `${(m.revenue / max) * 100}%`, background: m.color }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
