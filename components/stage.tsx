import { stageInfo, type Stage } from "@/lib/types";
import { cn } from "@/lib/utils";

export function StageDot({ stage, className }: { stage: Stage; className?: string }) {
  return <span className={cn("inline-block size-2 shrink-0 rounded-full", className)} style={{ background: stageInfo(stage).color }} />;
}

export function StagePill({ stage, className }: { stage: Stage; className?: string }) {
  const s = stageInfo(stage);
  return (
    <span
      className={cn("inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold", className)}
      style={{ background: `color-mix(in srgb, ${s.color} 14%, transparent)` }}
    >
      <StageDot stage={stage} />
      {s.name}
    </span>
  );
}
