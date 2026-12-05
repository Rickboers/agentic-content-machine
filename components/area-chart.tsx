"use client";
import { useId, useRef, useState } from "react";
import { compact } from "@/lib/format";

/** One series over days: a 2px line with a soft area, a crosshair and a tooltip on hover. */
export function AreaChart({
  points,
  height = 180,
  color = "var(--primary)",
  label,
}: {
  points: { day: string; value: number | null }[];
  height?: number;
  color?: string;
  label: string;
}) {
  const id = useId().replace(/:/g, "");
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const known = points.map((p, i) => ({ ...p, i })).filter((p) => p.value != null) as { day: string; value: number; i: number }[];
  if (known.length < 2)
    return (
      <div className="flex items-center justify-center rounded-xl bg-raised text-[13px] text-muted-foreground" style={{ height }}>
        The chart fills in after a couple of daily checks.
      </div>
    );
  const W = 600;
  const H = height;
  const pad = { t: 10, b: 22, l: 4, r: 4 };
  const values = known.map((p) => p.value);
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  min -= span * 0.1;
  max += span * 0.05;
  const x = (i: number) => pad.l + (i / Math.max(1, points.length - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - min) / (max - min)) * (H - pad.t - pad.b);
  const line = known.map((p, k) => `${k ? "L" : "M"}${x(p.i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const area = `${line} L${x(known.at(-1)!.i).toFixed(1)},${H - pad.b} L${x(known[0].i).toFixed(1)},${H - pad.b} Z`;
  const active = hover != null ? known.reduce((a, b) => (Math.abs(b.i - hover) < Math.abs(a.i - hover) ? b : a)) : null;
  const fmt = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });

  return (
    <div
      ref={box}
      className="relative select-none"
      onPointerMove={(e) => {
        const r = box.current!.getBoundingClientRect();
        const share = (e.clientX - r.left) / r.width;
        setHover(Math.round(share * (points.length - 1)));
      }}
      onPointerLeave={() => setHover(null)}
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block w-full" style={{ height }} role="img" aria-label={`${label}: ${compact(known[0].value)} to ${compact(known.at(-1)!.value)}`}>
        <defs>
          <linearGradient id={`g${id}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.22" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="var(--border)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <path d={area} fill={`url(#g${id})`} />
        <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {active && <line x1={x(active.i)} x2={x(active.i)} y1={pad.t} y2={H - pad.b} stroke="var(--muted-foreground)" strokeOpacity="0.5" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
      </svg>
      {active && (
        <>
          <span
            className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card"
            style={{ left: `${(x(active.i) / W) * 100}%`, top: y(active.value), background: color }}
          />
          <div
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg bg-popover px-2.5 py-1.5 text-[12px] whitespace-nowrap shadow-[var(--shadow-float)] backdrop-blur-xl"
            style={{ left: `clamp(60px, ${(x(active.i) / W) * 100}%, calc(100% - 60px))` }}
          >
            <span className="text-muted-foreground">{fmt(active.day)}</span> <span className="font-semibold tabular">{active.value.toLocaleString("en")}</span>
          </div>
        </>
      )}
      <div className="flex justify-between px-1 text-[11px] text-muted-foreground">
        <span>{fmt(points[0].day)}</span>
        <span>{fmt(points.at(-1)!.day)}</span>
      </div>
    </div>
  );
}
