// Activity-style rings: each closes as its goal is reached.
export function Rings({
  rings,
  size = 96,
  stroke = 11,
}: {
  rings: { value: number; goal: number; color: string; label: string }[];
  size?: number;
  stroke?: number;
}) {
  const gap = 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={rings.map((r) => `${r.label} ${r.value} of ${r.goal}`).join(", ")}>
      {rings.map((r, i) => {
        const radius = size / 2 - stroke / 2 - i * (stroke + gap);
        if (radius <= stroke / 2) return null;
        const c = 2 * Math.PI * radius;
        const share = r.goal > 0 ? Math.min(r.value / r.goal, 1) : 0;
        return (
          <g key={r.label} transform={`rotate(-90 ${size / 2} ${size / 2})`}>
            <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={r.color} strokeOpacity={0.2} strokeWidth={stroke} />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={r.color}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={`${Math.max(share * c, share > 0 ? 0.01 : 0)} ${c}`}
              style={{ transition: "stroke-dasharray 600ms cubic-bezier(.2,.8,.2,1)" }}
            />
          </g>
        );
      })}
    </svg>
  );
}
