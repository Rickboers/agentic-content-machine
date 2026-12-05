"use client";
import { Check, Flame, MonitorPlay, Smartphone } from "lucide-react";
import Link from "next/link";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Rings } from "@/components/rings";
import { cn } from "@/lib/utils";
import { useNow } from "@/lib/use-now";
import type { PostingStatus } from "@/lib/types";

const weekday = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en", { weekday: "narrow", timeZone: "UTC" });

/** Posting against the goal, on every screen, so you stay honest. */
export function StatusPill({ status }: { status: PostingStatus | undefined }) {
  const now = useNow();
  if (!status) return <div className="h-8 w-24" />;
  const { today, week } = status;
  if (!today.goal && !week.longGoal) return null;
  const hoursLeft = Math.max(0, Math.round((today.resetsAt - now) / 3600e3));
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          className={cn(
            "flex h-8 items-center gap-2.5 rounded-full px-3 text-[13px] font-semibold tabular transition-colors",
            status.onTrack ? "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-success" : "bg-secondary text-foreground",
          )}
          aria-label={`Posting: ${today.shorts} of ${today.goal} shorts today, ${week.long} of ${week.longGoal} long videos this week`}
        >
          {status.onTrack && <Check className="size-3.5" strokeWidth={3} />}
          {today.goal > 0 && (
            <span className="flex items-center gap-1">
              <Smartphone className="size-3.5" />
              {today.shorts}/{today.goal}
            </span>
          )}
          {week.longGoal > 0 && (
            <span className="flex items-center gap-1">
              <MonitorPlay className="size-3.5" />
              {week.long}/{week.longGoal}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 rounded-2xl p-4">
        <div className="flex items-center gap-4">
          <Rings
            size={84}
            stroke={10}
            rings={[
              { label: "Shorts today", value: today.shorts, goal: today.goal, color: "var(--ring-shorts)" },
              { label: "Long this week", value: week.long, goal: week.longGoal, color: "var(--ring-long)" },
            ]}
          />
          <div className="space-y-1.5 text-[13px]">
            <div className="flex items-center gap-2">
              <span className="size-2 rounded-full bg-[var(--ring-shorts)]" />
              <span className="font-semibold tabular">{today.shorts}/{today.goal}</span>
              <span className="text-muted-foreground">shorts today</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="size-2 rounded-full bg-[var(--ring-long)]" />
              <span className="font-semibold tabular">{week.long}/{week.longGoal}</span>
              <span className="text-muted-foreground">long this week</span>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Flame className="size-3.5 text-[var(--stage-film)]" />
              {status.streak ? `${status.streak}-day streak` : "No streak yet"}
            </div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-7 gap-1.5">
          {week.days.map((d) => (
            <div key={d.day} className="flex flex-col items-center gap-1">
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-full text-[12px] font-semibold tabular",
                  d.hit === true && "bg-[var(--ring-shorts)] text-white",
                  d.hit === false && "bg-[color-mix(in_srgb,var(--destructive)_14%,transparent)] text-destructive",
                  d.hit === null && "bg-secondary text-muted-foreground",
                  d.day === today.day && "ring-2 ring-foreground/70 ring-offset-2 ring-offset-popover",
                )}
                title={`${d.day}: ${d.shorts} short, ${d.long} long`}
              >
                {d.shorts + d.long || ""}
              </span>
              <span className="text-[11px] text-muted-foreground">{weekday(d.day)}</span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[12px] text-muted-foreground">
          Today ends in {hoursLeft}h.{" "}
          <Link href="/settings#goals" className="text-primary">
            Change goal
          </Link>
        </p>
      </PopoverContent>
    </Popover>
  );
}
