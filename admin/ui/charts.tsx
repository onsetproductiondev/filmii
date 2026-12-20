/* =============================================================
 * Lightweight SVG charts (no chart library):
 *   BarChart  → one value per day, with a hover / tap tooltip
 *   HBars     → labelled horizontal bars (status, category …)
 * Drawn at the card's real pixel width, so text never stretches.
 * ============================================================= */

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry?.contentRect.width ?? 0)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, width };
}

/** Rounds the axis maximum up to a friendly number (1, 2, 2.5, 5 × 10ⁿ). */
function niceMax(value: number): number {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  const n = value / power;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * power;
}

type BarChartProps<T> = {
  data: T[];
  value: (d: T) => number;
  label: (d: T) => string;
  formatValue: (n: number) => string;
  color?: string;
  height?: number;
  /** Rows shown in the tooltip */
  tooltip: (d: T) => { label: string; value: string; color?: string }[];
};

export function BarChart<T>({ data, value, label, formatValue, color = "var(--chart-1)", height = 240, tooltip }: BarChartProps<T>) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const left = 44;
  const right = 8;
  const top = 12;
  const bottom = 26;
  const plotW = Math.max(0, width - left - right);
  const plotH = height - top - bottom;

  const max = useMemo(() => niceMax(Math.max(0, ...data.map(value))), [data, value]);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const slot = data.length > 0 ? plotW / data.length : 0;
  const barW = Math.max(2, Math.min(28, slot * 0.62));

  // Show ~6 date labels whatever the range
  const labelEvery = Math.max(1, Math.ceil(data.length / (width < 480 ? 4 : 7)));

  const pickIndex = (clientX: number) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || slot === 0) return null;
    const i = Math.floor((clientX - rect.left - left) / slot);
    return i >= 0 && i < data.length ? i : null;
  };

  const hovered = hover !== null ? data[hover] : undefined;
  const tipLeft = hover !== null ? left + hover * slot + slot / 2 : 0;

  return (
    <div
      ref={ref}
      className="chart"
      style={{ height }}
      onPointerMove={(e) => setHover(pickIndex(e.clientX))}
      onPointerDown={(e) => setHover(pickIndex(e.clientX))}
      onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
    >
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label="Chart">
          {ticks.map((t) => {
            const y = top + plotH - (t / max) * plotH;
            return (
              <g key={t}>
                <line className="grid-line" x1={left} x2={width - right} y1={y} y2={y} />
                <text className="axis-text" x={left - 8} y={y + 4} textAnchor="end">
                  {formatValue(t)}
                </text>
              </g>
            );
          })}
          {data.map((d, i) => {
            const v = value(d);
            const h = max > 0 ? (v / max) * plotH : 0;
            const x = left + i * slot + (slot - barW) / 2;
            return (
              <g key={i}>
                {hover === i && <rect x={left + i * slot} y={top} width={slot} height={plotH} fill="var(--accent-soft)" />}
                <rect
                  x={x}
                  y={top + plotH - Math.max(h, v > 0 ? 2 : 0)}
                  width={barW}
                  height={Math.max(h, v > 0 ? 2 : 0)}
                  rx={2}
                  fill={color}
                  opacity={hover === null || hover === i ? 1 : 0.45}
                />
                {i % labelEvery === 0 && (
                  <text className="axis-text" x={left + i * slot + slot / 2} y={height - 6} textAnchor="middle">
                    {label(d)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
      {hovered && (
        <div
          className="chart-tip"
          style={{
            left: Math.min(Math.max(tipLeft - 80, 0), Math.max(0, width - 170)),
            top: 0,
          }}
        >
          <div className="tip-day">{label(hovered)}</div>
          {tooltip(hovered).map((row) => (
            <div key={row.label} className="tip-row">
              <span>
                <i style={{ background: row.color ?? "var(--muted)" }} />
                {row.label}
              </span>
              <strong>{row.value}</strong>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function HBars({ rows, format }: { rows: { label: ReactNode; value: number; color?: string; key: string }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="hbars">
      {rows.map((r) => (
        <div key={r.key} className="hbar-row">
          <div className="hbar-meta">
            <span>{r.label}</span>
            <span>{format ? format(r.value) : r.value}</span>
          </div>
          <div className="hbar-track">
            <div className="hbar-fill" style={{ width: `${(r.value / max) * 100}%`, background: r.color }} />
          </div>
        </div>
      ))}
    </div>
  );
}
