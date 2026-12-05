import type { Platform } from "@/lib/types";
import { cn } from "@/lib/utils";

const COLORS: Record<Platform, string> = {
  instagram: "bg-[linear-gradient(45deg,#f9ce34,#ee2a7b_55%,#6228d7)] text-white",
  tiktok: "bg-black text-white dark:bg-white dark:text-black",
  youtube: "bg-[#ff0000] text-white",
  x: "bg-black text-white dark:bg-white dark:text-black",
};
export const PLATFORM_NAMES: Record<Platform, string> = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", x: "X" };

export function PlatformGlyph({ platform, className }: { platform: Platform; className?: string }) {
  const c = cn("size-full", className);
  if (platform === "instagram")
    return (
      <svg viewBox="0 0 24 24" className={c} fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none" />
      </svg>
    );
  if (platform === "youtube")
    return (
      <svg viewBox="0 0 24 24" className={c} fill="currentColor">
        <path d="M8.5 7.2v9.6l8-4.8z" />
      </svg>
    );
  if (platform === "tiktok")
    return (
      <svg viewBox="0 0 24 24" className={c} fill="currentColor">
        <path d="M12.53.02C13.84 0 15.14.01 16.44 0c.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" className={c} fill="currentColor">
      <path d="M18.9 1.15h3.68l-8.04 9.19L24 22.85h-7.41l-5.8-7.58-6.64 7.58H.47l8.6-9.83L0 1.15h7.59l5.24 6.93zM17.61 20.64h2.04L6.49 3.24H4.3z" />
    </svg>
  );
}

/** A platform's logo on its own colored tile, like an app icon. */
export function PlatformIcon({ platform, size = 20, className }: { platform: Platform; size?: number; className?: string }) {
  return (
    <span
      title={PLATFORM_NAMES[platform]}
      aria-label={PLATFORM_NAMES[platform]}
      className={cn("inline-flex shrink-0 items-center justify-center", COLORS[platform], className)}
      style={{ width: size, height: size, borderRadius: size * 0.28, padding: size * (platform === "youtube" ? 0.12 : 0.2) }}
    >
      <PlatformGlyph platform={platform} />
    </span>
  );
}
