/**
 * Dependency-free SVG charts, rendered on the server.
 *
 * Conventions held across every chart here:
 *  • thin marks, 4px rounded data-ends anchored to the baseline, 2px lines
 *  • a 2px surface gap between stacked segments and adjacent fills
 *  • recessive grid and axes; selective direct labels, never one per point
 *  • text always wears an ink token, never the series colour
 *  • one y-axis, always — two measures of different scale get two charts
 *  • a <title> on each mark, so hovering gives the exact value with no JS
 */

const INK = "#0b0b0b";
const INK2 = "#52514e";
const INK3 = "#898781";
const GRID = "#e8e7e2";
const BASE = "#c3c2b7";

export const SERIES = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#4a3aa7", "#e34948"];
export const STATUS = { good: "#0ca30c", warn: "#fab219", serious: "#ec835a", crit: "#d03b3b" };

export const fmtK = (v: number) =>
  Math.abs(v) >= 1e6
    ? (v / 1e6).toFixed(Math.abs(v) >= 1e7 ? 0 : 1) + "M"
    : Math.abs(v) >= 1000
      ? Math.round(v / 1000) + "k"
      : String(Math.round(v));
export const fmtN = (v: number) => Math.round(v).toLocaleString("en-US");
const fmtKilo = (v: number) => Math.round(v / 1000).toLocaleString("en-US") + "k";

type Fmt = "k" | "n" | "kilo" | "pct" | "pct1" | "dec1";
function format(v: number, f: Fmt = "k"): string {
  switch (f) {
    case "n": return fmtN(v);
    case "kilo": return fmtKilo(v);
    case "pct": return Math.round(v) + "%";
    case "pct1": return v.toFixed(1) + "%";
    case "dec1": return v.toFixed(1);
    default: return fmtK(v);
  }
}

function barPath(x: number, y: number, w: number, h: number, r = 4) {
  const rr = Math.min(r, w / 2, Math.max(h, 0.01));
  return `M${x},${y + h} L${x},${y + rr} Q${x},${y} ${x + rr},${y} L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} L${x + w},${y + h} Z`;
}
function barPathH(x: number, y: number, w: number, h: number, r = 4) {
  const rr = Math.min(r, h / 2, Math.max(w, 0.01));
  return `M${x},${y} L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} L${x + w},${y + h - rr} Q${x + w},${y + h} ${x + w - rr},${y + h} L${x},${y + h} Z`;
}

type Svg = { w: number; h: number; children: React.ReactNode; label?: string };
function Frame({ w, h, children, label }: Svg) {
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} role="img" aria-label={label} style={{ maxWidth: "100%" }}>
      {children}
    </svg>
  );
}

/* ───────────────────────────── vertical bars ───────────────────────────── */

export type VBarDatum = { k: string; v: number; c?: string; labelColor?: string; keyColor?: string; keyBold?: boolean; title?: string };

export function VBar({
  data, h = 200, w = 700, bw = 40, line, lineColor = STATUS.crit, fmt = "k", axisFmt, m,
  showValues = true, label,
}: {
  data: VBarDatum[]; h?: number; w?: number; bw?: number; line?: number; lineColor?: string;
  fmt?: Fmt; axisFmt?: Fmt; m?: Partial<{ t: number; r: number; b: number; l: number }>;
  showValues?: boolean; label?: string;
}) {
  const mm = { t: 18, r: 10, b: 26, l: 46, ...m };
  const iw = w - mm.l - mm.r;
  const ih = h - mm.t - mm.b;
  const max = Math.max(...data.map((d) => d.v), line ?? 0, 1) * 1.16;
  const y = (v: number) => mm.t + ih - (v / max) * ih;
  const step = iw / Math.max(data.length, 1);
  const bwEff = Math.min(bw, step - 8);
  const af = axisFmt ?? (fmt === "n" || fmt === "dec1" ? fmt : "k");

  return (
    <Frame w={w} h={h} label={label}>
      {[0, 1, 2, 3, 4].map((i) => {
        const v = (max / 4) * i;
        return (
          <g key={i}>
            <line x1={mm.l} x2={mm.l + iw} y1={y(v)} y2={y(v)} stroke={i ? GRID : BASE} strokeWidth={1} />
            <text x={mm.l - 7} y={y(v) + 3.5} fill={INK3} fontSize={9.5} textAnchor="end" style={{ fontVariantNumeric: "tabular-nums" }}>
              {format(v, af)}
            </text>
          </g>
        );
      })}
      {data.map((d, i) => {
        const x = mm.l + step * i + (step - bwEff) / 2;
        const bh = Math.max(2, ih - (y(d.v) - mm.t));
        return (
          <g key={d.k + i}>
            <path d={barPath(x, y(d.v), bwEff, bh)} fill={d.c ?? SERIES[0]}>
              <title>{d.title ?? `${d.k}: ${format(d.v, fmt)}`}</title>
            </path>
            {showValues && (
              <text x={x + bwEff / 2} y={y(d.v) - 6} fill={d.labelColor ?? INK2} fontSize={9.5} fontWeight={620} textAnchor="middle" style={{ fontVariantNumeric: "tabular-nums" }}>
                {format(d.v, fmt)}
              </text>
            )}
            <text x={x + bwEff / 2} y={mm.t + ih + 15} fill={d.keyColor ?? INK3} fontSize={10} fontWeight={d.keyBold ? 700 : 550} textAnchor="middle">
              {d.k}
            </text>
          </g>
        );
      })}
      {line !== undefined && line > 0 && (
        <line x1={mm.l} x2={mm.l + iw} y1={y(line)} y2={y(line)} stroke={lineColor} strokeWidth={1.6} strokeDasharray="5 3" />
      )}
    </Frame>
  );
}

/* ──────────────────────────── stacked bars ─────────────────────────────── */

export function SBar({
  data, colors, h = 230, w = 700, bw = 50, fmt = "k", axisFmt, line, lineColor = STATUS.crit, segLabels = false, label,
}: {
  data: { k: string; vals: number[]; totalColor?: string }[]; colors: string[];
  h?: number; w?: number; bw?: number; fmt?: Fmt; axisFmt?: Fmt; line?: number; lineColor?: string;
  segLabels?: boolean; label?: string;
}) {
  const m = { t: 18, r: 10, b: 26, l: 48 };
  const iw = w - m.l - m.r;
  const ih = h - m.t - m.b;
  const totals = data.map((d) => d.vals.reduce((a, b) => a + b, 0));
  const max = Math.max(...totals, line ?? 0, 1) * 1.18;
  const y = (v: number) => m.t + ih - (v / max) * ih;
  const step = iw / Math.max(data.length, 1);
  const bwEff = Math.min(bw, step - 10);
  const af = axisFmt ?? "k";

  return (
    <Frame w={w} h={h} label={label}>
      {[0, 1, 2, 3, 4].map((i) => {
        const v = (max / 4) * i;
        return (
          <g key={i}>
            <line x1={m.l} x2={m.l + iw} y1={y(v)} y2={y(v)} stroke={i ? GRID : BASE} strokeWidth={1} />
            <text x={m.l - 7} y={y(v) + 3.5} fill={INK3} fontSize={9.5} textAnchor="end" style={{ fontVariantNumeric: "tabular-nums" }}>
              {format(v, af)}
            </text>
          </g>
        );
      })}
      {data.map((d, i) => {
        const x = m.l + step * i + (step - bwEff) / 2;
        let acc = 0;
        const segs = d.vals.map((v, j) => {
          if (v <= 0) return null;
          const y0 = y(acc + v);
          const segH = Math.max(1.5, y(acc) - y(acc + v) - 2);
          const isTop = acc + v >= totals[i] - 0.01;
          const below = acc;
          acc += v;
          return (
            <g key={j}>
              <path
                d={isTop ? barPath(x, y0, bwEff, segH) : `M${x},${y0} h${bwEff} v${segH} h${-bwEff} Z`}
                fill={colors[j % colors.length]}
              >
                <title>{`${d.k}: ${format(v, fmt)}`}</title>
              </path>
              {segLabels && y(below) - y(below + v) > 15 && (
                <text x={x + bwEff / 2} y={(y(below) + y(below + v)) / 2 + 3.5} fill="#fff" fontSize={9.5} fontWeight={680} textAnchor="middle" style={{ fontVariantNumeric: "tabular-nums" }}>
                  {format(v, fmt)}
                </text>
              )}
            </g>
          );
        });
        return (
          <g key={d.k + i}>
            {segs}
            <text x={x + bwEff / 2} y={y(totals[i]) - 7} fill={d.totalColor ?? INK} fontSize={10} fontWeight={660} textAnchor="middle" style={{ fontVariantNumeric: "tabular-nums" }}>
              {format(totals[i], fmt)}
            </text>
            <text x={x + bwEff / 2} y={m.t + ih + 15} fill={INK3} fontSize={10} fontWeight={550} textAnchor="middle">
              {d.k}
            </text>
          </g>
        );
      })}
      {line !== undefined && line > 0 && (
        <line x1={m.l} x2={m.l + iw} y1={y(line)} y2={y(line)} stroke={lineColor} strokeWidth={1.6} strokeDasharray="5 3" />
      )}
    </Frame>
  );
}

/* ─────────────────────────────── lines ─────────────────────────────────── */

export type LineSeries = { name: string; v: (number | null)[]; c: string; dash?: string; area?: boolean };

export function Lines({
  labels, series, h = 230, w = 700, min, max, fmt = "k", band, bandColor = STATUS.good, hline, hlineColor = STATUS.crit, m, label,
}: {
  labels: string[]; series: LineSeries[]; h?: number; w?: number; min?: number; max?: number;
  fmt?: Fmt; band?: [number, number]; bandColor?: string; hline?: number; hlineColor?: string;
  m?: Partial<{ t: number; r: number; b: number; l: number }>; label?: string;
}) {
  const mm = { t: 20, r: 62, b: 26, l: 46, ...m };
  const iw = w - mm.l - mm.r;
  const ih = h - mm.t - mm.b;
  const all = series.flatMap((s) => s.v).filter((v): v is number => v !== null);
  const hi = max ?? (all.length ? Math.max(...all, hline ?? -Infinity) * 1.08 : 1);
  const lo = min ?? (all.length ? Math.min(...all, hline ?? Infinity) * 0.92 : 0);
  const span = hi - lo || 1;
  const x = (i: number) => mm.l + (iw / Math.max(labels.length - 1, 1)) * i;
  const y = (v: number) => mm.t + ih - ((v - lo) / span) * ih;

  return (
    <Frame w={w} h={h} label={label}>
      {band && (
        <rect x={mm.l} y={y(band[1])} width={iw} height={Math.abs(y(band[0]) - y(band[1]))} fill={bandColor} opacity={0.07} />
      )}
      {[0, 1, 2, 3, 4].map((i) => {
        const v = lo + (span / 4) * i;
        return (
          <g key={i}>
            <line x1={mm.l} x2={mm.l + iw} y1={y(v)} y2={y(v)} stroke={GRID} strokeWidth={1} />
            <text x={mm.l - 7} y={y(v) + 3.5} fill={INK3} fontSize={9.5} textAnchor="end" style={{ fontVariantNumeric: "tabular-nums" }}>
              {format(v, fmt)}
            </text>
          </g>
        );
      })}
      {hline !== undefined && (
        <line x1={mm.l} x2={mm.l + iw} y1={y(hline)} y2={y(hline)} stroke={hlineColor} strokeWidth={1.6} strokeDasharray="5 3" />
      )}
      {labels.map((l, i) => (
        <text key={l + i} x={x(i)} y={mm.t + ih + 15} fill={INK3} fontSize={10} fontWeight={550} textAnchor="middle">
          {l}
        </text>
      ))}
      {series.map((s) => {
        const pts = s.v.map((v, i) => (v === null ? null : { x: x(i), y: y(v), v, i })).filter(Boolean) as { x: number; y: number; v: number; i: number }[];
        if (!pts.length) return null;
        const d = pts.map((p, i) => `${i ? "L" : "M"}${p.x},${p.y}`).join(" ");
        const last = pts[pts.length - 1];
        return (
          <g key={s.name}>
            {s.area && <path d={`${d} L${last.x},${mm.t + ih} L${pts[0].x},${mm.t + ih} Z`} fill={s.c} opacity={0.09} />}
            <path d={d} fill="none" stroke={s.c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={s.dash} />
            {pts.map((p) => (
              <circle key={p.i} cx={p.x} cy={p.y} r={4} fill={s.c} stroke="#fff" strokeWidth={2}>
                <title>{`${s.name || "value"} — ${labels[p.i]}: ${format(p.v, fmt)}`}</title>
              </circle>
            ))}
            {s.name && (
              <text x={last.x + 9} y={last.y + 3.5} fill={s.c} fontSize={10.5} fontWeight={660}>
                {s.name}
              </text>
            )}
          </g>
        );
      })}
    </Frame>
  );
}

/* ──────────────────────── bullets (actual vs target) ───────────────────── */

export function Bullets({
  data, w = 560, rowH = 40, label,
}: {
  data: { k: string; v: number; t: number; c: string }[]; w?: number; rowH?: number; label?: string;
}) {
  const lw = 112;
  const vw = 84;
  const tw = Math.max(w - lw - vw - 8, 40);
  const max = Math.max(...data.flatMap((d) => [d.v, d.t]), 1) * 1.05;
  return (
    <Frame w={w} h={data.length * rowH + 6} label={label}>
      {data.map((d, i) => {
        const yy = i * rowH + 6;
        const bw = Math.max(3, (d.v / max) * tw);
        const tx = lw + (d.t / max) * tw;
        const pct = d.t > 0 ? d.v / d.t : 0;
        const okc = pct >= 1 ? "#046b04" : pct >= 0.92 ? "#8a6000" : "#a52a2a";
        return (
          <g key={d.k}>
            <text x={0} y={yy + 12} fill={INK} fontSize={11.5} fontWeight={600}>{d.k}</text>
            <rect x={lw} y={yy + 4} width={tw} height={14} rx={4} fill="#edecea" />
            <path d={barPathH(lw, yy + 4, bw, 14, 4)} fill={d.c}>
              <title>{`${d.k}: ${fmtN(d.v)} of ${fmtN(d.t)}`}</title>
            </path>
            <line x1={tx} x2={tx} y1={yy} y2={yy + 22} stroke={INK} strokeWidth={2} />
            <text x={w} y={yy + 13} fill={okc} fontSize={12} fontWeight={700} textAnchor="end" style={{ fontVariantNumeric: "tabular-nums" }}>
              {Math.round(pct * 100)}%
            </text>
            <text x={w - 46} y={yy + 13} fill={INK2} fontSize={11} fontWeight={560} textAnchor="end" style={{ fontVariantNumeric: "tabular-nums" }}>
              {fmtK(d.v)}
            </text>
            <text x={lw} y={yy + 32} fill={INK3} fontSize={9.5}>target {fmtK(d.t)}</text>
          </g>
        );
      })}
    </Frame>
  );
}

/* ─────────────────────────────── donut ─────────────────────────────────── */

export function Donut({
  data, size = 150, center, sub, label,
}: {
  data: { k: string; v: number; c: string }[]; size?: number; center?: string; sub?: string; label?: string;
}) {
  const R = size / 2;
  const r0 = R * 0.62;
  const tot = data.reduce((a, b) => a + b.v, 0) || 1;
  let a0 = -Math.PI / 2;
  const arcs = data.map((d) => {
    const a1 = a0 + (d.v / tot) * Math.PI * 2;
    const gap = 0.016;
    const s0 = a0 + gap;
    const s1 = a1 - gap;
    a0 = a1;
    if (s1 <= s0) return null;
    const p = (a: number, rr: number) => [R + rr * Math.cos(a), R + rr * Math.sin(a)];
    const [x1, y1] = p(s0, R);
    const [x2, y2] = p(s1, R);
    const [x3, y3] = p(s1, r0);
    const [x4, y4] = p(s0, r0);
    const la = s1 - s0 > Math.PI ? 1 : 0;
    return (
      <path key={d.k} d={`M${x1},${y1} A${R},${R} 0 ${la} 1 ${x2},${y2} L${x3},${y3} A${r0},${r0} 0 ${la} 0 ${x4},${y4} Z`} fill={d.c}>
        <title>{`${d.k}: ${fmtN(d.v)} (${((d.v / tot) * 100).toFixed(1)}%)`}</title>
      </path>
    );
  });
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={label}>
      {arcs}
      <text x={R} y={R - 2} fill={INK} fontSize={19} fontWeight={680} textAnchor="middle" style={{ fontVariantNumeric: "tabular-nums" }}>
        {center ?? fmtK(tot)}
      </text>
      {sub && <text x={R} y={R + 13} fill={INK3} fontSize={9.5} fontWeight={560} textAnchor="middle">{sub}</text>}
    </svg>
  );
}

/* ─────────────────────────────── ring ──────────────────────────────────── */

export function Ring({
  value, color, size = 128, stroke = 11, text, sub, textColor, fontSize = 36,
}: {
  value: number; color: string; size?: number; stroke?: number; text?: string; sub?: string; textColor?: string; fontSize?: number;
}) {
  const R = size / 2;
  const r = R - stroke / 2;
  const C = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={`${text ?? value}`}>
      <circle cx={R} cy={R} r={r} fill="none" stroke="#ecebe8" strokeWidth={stroke} />
      <circle
        cx={R} cy={R} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={`${(C * pct) / 100} ${C}`} transform={`rotate(-90 ${R} ${R})`}
      />
      <text x={R} y={R + 4} fill={textColor ?? INK} fontSize={fontSize} fontWeight={700} textAnchor="middle" style={{ fontVariantNumeric: "tabular-nums" }}>
        {text ?? String(Math.round(value))}
      </text>
      {sub && <text x={R} y={R + 21} fill={INK3} fontSize={10} fontWeight={600} textAnchor="middle">{sub}</text>}
    </svg>
  );
}

/* ───────────────────────────── sparkline ───────────────────────────────── */

export function Spark({ v, c, w = 76, h = 24 }: { v: number[]; c: string; w?: number; h?: number }) {
  if (v.length < 2) return <svg width={w} height={h} />;
  const max = Math.max(...v);
  const min = Math.min(...v);
  const x = (i: number) => (w / (v.length - 1)) * i;
  const y = (val: number) => h - 3 - ((val - min) / (max - min || 1)) * (h - 6);
  const d = v.map((val, i) => `${i ? "L" : "M"}${x(i)},${y(val)}`).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-hidden="true">
      <path d={`${d} L${x(v.length - 1)},${h} L0,${h} Z`} fill={c} opacity={0.1} />
      <path d={d} fill="none" stroke={c} strokeWidth={1.8} strokeLinejoin="round" />
      <circle cx={x(v.length - 1)} cy={y(v[v.length - 1])} r={3} fill={c} stroke="#fff" strokeWidth={1.5} />
    </svg>
  );
}

/* ────────────────────── 100% stacked horizontal bar ────────────────────── */

export function Pct100({
  data, w = 330, h = 26,
}: {
  data: { k: string; v: number; c: string; textColor?: string }[]; w?: number; h?: number;
}) {
  const tot = data.reduce((a, b) => a + b.v, 0) || 1;
  let x = 0;
  return (
    <Frame w={w} h={h}>
      {data.map((d, i) => {
        const segW = (d.v / tot) * w - (i < data.length - 1 ? 2 : 0);
        if (segW <= 0) return null;
        const first = i === 0;
        const last = i === data.length - 1;
        const path = first
          ? `M${x + 4},0 h${segW - 4} v${h} h${-(segW - 4)} a4,4 0 0 1 -4,-4 v${-(h - 8)} a4,4 0 0 1 4,-4 Z`
          : last
            ? barPathH(x, 0, segW, h, 4)
            : `M${x},0 h${segW} v${h} h${-segW} Z`;
        const cx = x + segW / 2;
        x += segW + 2;
        return (
          <g key={d.k + i}>
            <path d={path} fill={d.c}>
              <title>{`${d.k}: ${((d.v / tot) * 100).toFixed(1)}%`}</title>
            </path>
            {segW > 23 && (
              <text x={cx} y={h / 2 + 3.5} fill={d.textColor ?? "#fff"} fontSize={10} fontWeight={680} textAnchor="middle">
                {Math.round((d.v / tot) * 100)}%
              </text>
            )}
          </g>
        );
      })}
    </Frame>
  );
}

/* ───────────────────────────── waterfall ───────────────────────────────── */

export function Waterfall({
  data, w = 1080, h = 240, label,
}: {
  data: { k: string; v: number; c: string; total?: boolean }[]; w?: number; h?: number; label?: string;
}) {
  const m = { t: 24, r: 8, b: 44, l: 50 };
  const iw = w - m.l - m.r;
  const ih = h - m.t - m.b;
  let run = 0;
  const pts = data.map((d) => {
    if (d.total) { run = d.v; return { ...d, from: 0, to: d.v }; }
    const p = { ...d, from: run, to: run + d.v };
    run += d.v;
    return p;
  });
  const max = Math.max(...pts.map((p) => Math.max(p.from, p.to)), 1) * 1.12;
  const y = (v: number) => m.t + ih - (v / max) * ih;
  const step = iw / Math.max(pts.length, 1);
  const bw = Math.min(46, step - 9);

  return (
    <Frame w={w} h={h} label={label}>
      {[0, 1, 2, 3, 4].map((i) => {
        const v = (max / 4) * i;
        return (
          <g key={i}>
            <line x1={m.l} x2={m.l + iw} y1={y(v)} y2={y(v)} stroke={i ? GRID : BASE} strokeWidth={1} />
            <text x={m.l - 7} y={y(v) + 3.5} fill={INK3} fontSize={9.5} textAnchor="end" style={{ fontVariantNumeric: "tabular-nums" }}>{fmtK(v)}</text>
          </g>
        );
      })}
      {pts.map((p, i) => {
        const x = m.l + step * i + (step - bw) / 2;
        const y0 = y(Math.max(p.from, p.to));
        const bh = Math.max(2, Math.abs(y(p.from) - y(p.to)));
        const lines = p.k.split("\n");
        return (
          <g key={p.k + i}>
            <path d={barPath(x, y0, bw, bh, 3)} fill={p.c}>
              <title>{`${p.k.replace("\n", " ")}: ${fmtN(Math.abs(p.v))}`}</title>
            </path>
            <text x={x + bw / 2} y={y0 - 6} fill={p.total ? INK : INK2} fontSize={9.5} fontWeight={640} textAnchor="middle" style={{ fontVariantNumeric: "tabular-nums" }}>
              {(p.total ? "" : p.v < 0 ? "−" : "+") + fmtKilo(Math.abs(p.v))}
            </text>
            {lines.map((ln, li) => (
              <text key={li} x={x + bw / 2} y={m.t + ih + 15 + li * 11} fill={p.total ? INK : INK3} fontSize={9.6} fontWeight={p.total ? 660 : 520} textAnchor="middle">
                {ln}
              </text>
            ))}
            {i < pts.length - 1 && !pts[i + 1].total && (
              <line x1={x + bw} x2={m.l + step * (i + 1) + (step - bw) / 2} y1={y(p.to)} y2={y(p.to)} stroke={BASE} strokeWidth={1} strokeDasharray="2 2" />
            )}
          </g>
        );
      })}
    </Frame>
  );
}

/* ─────────────────────────────── heatmap ───────────────────────────────── */

const RAMP = ["#eef4fd", "#cde2fb", "#9ec5f4", "#6da7ec", "#3987e5", "#256abf", "#184f95"];

export function Heatmap({
  rows, cols, data, labelW = 84, cw = 70, ch = 32, label,
}: {
  rows: string[]; cols: string[]; data: (number | null)[][]; labelW?: number; cw?: number; ch?: number; label?: string;
}) {
  const gap = 3;
  const w = labelW + cols.length * (cw + gap);
  const h = 20 + rows.length * (ch + gap);
  const flat = data.flat().filter((v): v is number => v !== null);
  const max = flat.length ? Math.max(...flat) : 1;
  return (
    <Frame w={w} h={h} label={label}>
      {cols.map((c, j) => (
        <text key={c} x={labelW + j * (cw + gap) + cw / 2} y={12} fill={INK3} fontSize={9.5} fontWeight={600} textAnchor="middle">{c}</text>
      ))}
      {rows.map((r, i) => (
        <g key={r}>
          <text x={0} y={20 + i * (ch + gap) + ch / 2 + 4} fill={INK2} fontSize={10.2} fontWeight={580}>{r}</text>
          {data[i]?.map((v, j) => {
            const t = v === null || max === 0 ? 0 : v / max;
            const c = v === null ? "#f5f5f3" : RAMP[Math.min(RAMP.length - 1, Math.round(t * (RAMP.length - 1)))];
            return (
              <g key={j}>
                <rect x={labelW + j * (cw + gap)} y={20 + i * (ch + gap)} width={cw} height={ch} rx={3.5} fill={c}>
                  <title>{`${r} · ${cols[j]}: ${v === null ? "no data" : fmtN(v)}`}</title>
                </rect>
                <text x={labelW + j * (cw + gap) + cw / 2} y={20 + i * (ch + gap) + ch / 2 + 3.5} fill={t > 0.55 ? "#fff" : INK2} fontSize={9.6} fontWeight={620} textAnchor="middle" style={{ fontVariantNumeric: "tabular-nums" }}>
                  {v === null ? "·" : Math.round(v)}
                </text>
              </g>
            );
          })}
        </g>
      ))}
    </Frame>
  );
}

/* ──────────────────── quadrant scatter (menu matrix) ───────────────────── */

export function Quad({
  data, xMid, yMid, xLabel, w = 700, h = 420, quadLabels = ["STARS", "PUZZLES", "PLOWHORSES", "DOGS"], label,
}: {
  data: { k: string; x: number; y: number; c: string; r?: number; lx?: number; ly?: number }[];
  xMid: number; yMid: number; xLabel: string; w?: number; h?: number; quadLabels?: string[]; label?: string;
}) {
  const m = { t: 16, r: 16, b: 34, l: 46 };
  const iw = w - m.l - m.r;
  const ih = h - m.t - m.b;
  const xs = data.map((d) => d.x);
  const ys = data.map((d) => d.y);
  const xmax = Math.max(...xs, xMid, 1) * 1.14;
  const ymax = Math.max(...ys, yMid, 1) * 1.1;
  const ymin = Math.min(...ys, yMid) * 0.8;
  const X = (v: number) => m.l + (v / xmax) * iw;
  const Y = (v: number) => m.t + ih - ((v - ymin) / (ymax - ymin || 1)) * ih;
  const mx = X(xMid);
  const my = Y(yMid);

  return (
    <Frame w={w} h={h} label={label}>
      <rect x={mx} y={m.t} width={m.l + iw - mx} height={my - m.t} fill="#0ca30c" opacity={0.06} />
      <rect x={m.l} y={m.t} width={mx - m.l} height={my - m.t} fill="#2a78d6" opacity={0.05} />
      <rect x={mx} y={my} width={m.l + iw - mx} height={m.t + ih - my} fill="#fab219" opacity={0.09} />
      <rect x={m.l} y={my} width={mx - m.l} height={m.t + ih - my} fill="#d03b3b" opacity={0.06} />
      <line x1={mx} x2={mx} y1={m.t} y2={m.t + ih} stroke={BASE} strokeWidth={1} strokeDasharray="4 3" />
      <line x1={m.l} x2={m.l + iw} y1={my} y2={my} stroke={BASE} strokeWidth={1} strokeDasharray="4 3" />
      <text x={mx + 10} y={m.t + 14} fill="#046b04" fontSize={9.5} fontWeight={720}>{quadLabels[0]}</text>
      <text x={m.l + 10} y={m.t + 14} fill="#1c5cab" fontSize={9.5} fontWeight={720}>{quadLabels[1]}</text>
      <text x={mx + 10} y={m.t + ih - 8} fill="#8a6000" fontSize={9.5} fontWeight={720}>{quadLabels[2]}</text>
      <text x={m.l + 10} y={m.t + ih - 8} fill="#a52a2a" fontSize={9.5} fontWeight={720}>{quadLabels[3]}</text>
      {[0, 1, 2, 3, 4].map((i) => {
        const v = ymin + ((ymax - ymin) / 4) * i;
        return <text key={i} x={m.l - 7} y={Y(v) + 3.5} fill={INK3} fontSize={9.5} textAnchor="end">{Math.round(v)}%</text>;
      })}
      <line x1={m.l} x2={m.l + iw} y1={m.t + ih} y2={m.t + ih} stroke={BASE} />
      <text x={m.l + iw / 2} y={h - 4} fill={INK3} fontSize={10} fontWeight={600} textAnchor="middle">{xLabel}</text>
      <text x={m.l} y={m.t + ih + 15} fill={INK3} fontSize={9.5} textAnchor="middle">0</text>
      <text x={m.l + iw} y={m.t + ih + 15} fill={INK3} fontSize={9.5} textAnchor="middle">{Math.round(xmax)}</text>
      {data.map((d) => (
        <g key={d.k}>
          <circle cx={X(d.x)} cy={Y(d.y)} r={d.r ?? 6} fill={d.c} stroke="#fff" strokeWidth={2}>
            <title>{`${d.k} — ${Math.round(d.x)} sold, ${d.y.toFixed(1)}% margin`}</title>
          </circle>
          <text x={X(d.x) + (d.lx ?? 10)} y={Y(d.y) + (d.ly ?? 3.5)} fill={INK2} fontSize={10} fontWeight={600}>{d.k}</text>
        </g>
      ))}
    </Frame>
  );
}
