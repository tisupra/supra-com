export default function StatTile({
  label,
  value,
  sub,
  delta,
}: {
  label: string;
  value: string;
  sub?: string;
  delta?: { value: string; positive: boolean } | null;
}) {
  return (
    <div className="card p-4">
      <div className="text-xs font-medium uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
        {label}
      </div>
      <div className="mt-1.5 flex items-baseline gap-2">
        <span className="tabular text-2xl font-semibold">{value}</span>
        {delta && (
          <span
            className="text-sm font-medium"
            style={{ color: delta.positive ? "var(--success)" : "var(--danger)" }}
          >
            {delta.positive ? "↑" : "↓"} {delta.value}
          </span>
        )}
      </div>
      {sub && (
        <div className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>
          {sub}
        </div>
      )}
    </div>
  );
}
