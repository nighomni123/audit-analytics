import type { ReactNode } from "react";

/* Dependency-free SVG charts sized for side panels and summary strips. */

export type ChartTone = "indigo" | "danger" | "warning" | "success" | "slate";

const toneColor: Record<ChartTone, string> = {
  indigo: "var(--indigo)",
  danger: "var(--red)",
  warning: "var(--amber)",
  success: "var(--green)",
  slate: "#9ba4ad",
};

export interface ChartDatum {
  label: string;
  value: number;
  tone?: ChartTone;
}

export function Sparkline({
  values,
  width = 120,
  height = 30,
  tone = "indigo",
  label,
}: {
  values: number[];
  width?: number;
  height?: number;
  tone?: "indigo" | "green" | "amber" | "muted";
  label: string;
}) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = width / (values.length - 1);
  const y = (value: number) => height - ((value - min) / span) * (height - 4) - 2;
  const points = values.map((value, index) => `${(index * step).toFixed(1)},${y(value).toFixed(1)}`).join(" ");
  const last = values[values.length - 1];
  return (
    <svg className={`sparkline sparkline-${tone}`} viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={label} preserveAspectRatio="none">
      <polyline points={points} />
      <circle cx={width} cy={y(last).toFixed(1)} r="2.6" />
    </svg>
  );
}

export function BarChart({
  data,
  label,
  format = (value) => value.toLocaleString("en-IN"),
}: {
  data: ChartDatum[];
  label: string;
  format?: (value: number) => string;
}) {
  const max = Math.max(...data.map((item) => item.value), 1);
  return (
    <div className="bar-chart" role="img" aria-label={label}>
      {data.map((item) => (
        <div className="bar-row" key={item.label}>
          <span className="bar-label" title={item.label}>{item.label}</span>
          <div className="bar-track">
            <div className={`bar-fill tone-${item.tone ?? "indigo"}`} style={{ width: `${item.value > 0 ? Math.max(3, (item.value / max) * 100) : 0}%` }} />
          </div>
          <span className="bar-value">{format(item.value)}</span>
        </div>
      ))}
    </div>
  );
}

export function Donut({
  data,
  label,
  size = 128,
  thickness = 13,
  centerValue,
  centerLabel,
}: {
  data: ChartDatum[];
  label: string;
  size?: number;
  thickness?: number;
  centerValue?: ReactNode;
  centerLabel?: string;
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let consumed = 0;
  const segments = data
    .filter((item) => item.value > 0)
    .map((item) => {
      const fraction = item.value / (total || 1);
      const segment = {
        ...item,
        dash: `${(fraction * circumference).toFixed(2)} ${circumference.toFixed(2)}`,
        offset: (-consumed * circumference).toFixed(2),
      };
      consumed += fraction;
      return segment;
    });
  return (
    <div className="donut-wrap">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--line)" strokeWidth={thickness} />
        {segments.map((segment) => (
          <circle
            key={segment.label}
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={toneColor[segment.tone ?? "indigo"]}
            strokeWidth={thickness}
            strokeDasharray={segment.dash}
            strokeDashoffset={segment.offset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ))}
        {centerValue !== undefined && (
          <text className="donut-center-value" x="50%" y={centerLabel ? "47%" : "52%"} textAnchor="middle" dominantBaseline="middle">
            {centerValue}
          </text>
        )}
        {centerLabel && (
          <text className="donut-center-label" x="50%" y="60%" textAnchor="middle">
            {centerLabel}
          </text>
        )}
      </svg>
      <div className="donut-legend">
        {data.map((item) => (
          <div key={item.label}>
            <span className="donut-swatch" style={{ background: toneColor[item.tone ?? "indigo"] }} aria-hidden="true" />
            {item.label}
            <span className="donut-value">{item.value.toLocaleString("en-IN")}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
