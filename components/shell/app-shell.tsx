"use client";
import { BarChart3, Clapperboard, Home, Settings, Sparkles } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useApi, usePrefetch } from "@/lib/client";
import type { PostingStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Bell } from "./bell";
import { StatusPill } from "./status-pill";

export const NAV = [
  { href: "/", name: "Home", icon: Home, color: "#007aff" },
  { href: "/videos", name: "Videos", icon: Clapperboard, color: "#ff9500" },
  { href: "/feed", name: "Feed", icon: Sparkles, color: "#ff2d55" },
  { href: "/growth", name: "Growth", icon: BarChart3, color: "#34c759" },
  { href: "/settings", name: "Settings", icon: Settings, color: "#8e8e93" },
];
const active = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { data, mutate } = useApi<{ posting: PostingStatus; unread: number }>("/api/status", { refreshInterval: 60_000 });
  const [scrolled, setScrolled] = useState(false);
  // The tapped item lights up at once, before the page has changed.
  const [tapped, setTapped] = useState<{ href: string; from: string } | null>(null);
  const shownPath = tapped && tapped.from === path ? tapped.href : path;
  const current = NAV.find((n) => active(path, n.href));

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [path]);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => null);
  }, []);

  // Once the first page is up, quietly load every section so switching is instant.
  const prefetch = usePrefetch();
  useEffect(() => {
    const run = () => ["/api/overview", "/api/videos", "/api/feed?days=30&platform=all&sort=latest&q=", "/api/growth?days=30", "/api/settings"].forEach(prefetch);
    const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 800));
    const id = idle(run);
    return () => (window.cancelIdleCallback ?? clearTimeout)(id as number);
    // Once per visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const n = data?.unread ?? 0;
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    if (n) nav.setAppBadge?.(n).catch(() => null);
    else nav.clearAppBadge?.().catch(() => null);
  }, [data?.unread]);

  return (
    <div className="min-h-dvh">
      {/* Sidebar, wide screens */}
      <aside className="glass fixed inset-y-0 left-0 z-30 hidden w-[232px] flex-col border-r border-sidebar-border px-3 pt-5 pb-4 md:flex">
        <Link href="/" className="mb-6 flex items-center gap-2.5 px-2">
          <Logo />
          <span className="text-[15px] font-semibold tracking-tight">Content Machine</span>
        </Link>
        <nav className="flex flex-1 flex-col gap-0.5">
          {NAV.slice(0, 4).map((n) => (
            <NavRow key={n.href} item={n} on={active(shownPath, n.href)} onTap={() => setTapped({ href: n.href, from: path })} />
          ))}
          <div className="flex-1" />
          <NavRow item={NAV[4]} on={active(shownPath, NAV[4].href)} onTap={() => setTapped({ href: NAV[4].href, from: path })} />
        </nav>
      </aside>

      <div className="md:pl-[232px]">
        {/* Toolbar */}
        <header
          className={cn(
            "sticky top-0 z-20 flex h-[52px] items-center gap-2 px-4 transition-[background,box-shadow] duration-200 md:px-6",
            scrolled ? "glass shadow-[0_0.5px_0_var(--border)]" : "bg-transparent",
          )}
          style={{ paddingTop: "env(safe-area-inset-top)" }}
        >
          <span className={cn("min-w-0 truncate text-[17px] font-semibold transition-opacity duration-200", scrolled ? "opacity-100" : "opacity-0")}>
            {current?.name}
          </span>
          <div className="flex-1" />
          <StatusPill status={data?.posting} />
          <Bell unread={data?.unread ?? 0} onSeen={() => mutate()} />
        </header>
        <main className="pb-tabbar mx-auto w-full max-w-[1200px] px-4 md:px-8">{children}</main>
      </div>

      {/* Tab bar, phones */}
      <nav
        className="glass fixed inset-x-3 bottom-3 z-30 flex h-[62px] items-stretch justify-around rounded-[28px] px-1 shadow-[var(--shadow-float)] md:hidden"
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      >
        {NAV.map((n) => {
          const on = active(shownPath, n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              onClick={() => (active(path, n.href) ? window.scrollTo({ top: 0, behavior: "smooth" }) : setTapped({ href: n.href, from: path }))}
              className={cn(
                "flex flex-1 flex-col items-center justify-center gap-0.5 rounded-[22px] text-[10px] font-medium transition-transform active:scale-90",
                on ? "text-primary" : "text-muted-foreground",
              )}
            >
              <n.icon className="size-[22px]" strokeWidth={on ? 2.3 : 1.8} />
              {n.name}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

function NavRow({ item, on, onTap }: { item: (typeof NAV)[number]; on: boolean; onTap: () => void }) {
  return (
    <Link
      href={item.href}
      onClick={onTap}
      className={cn("flex h-9 items-center gap-2.5 rounded-lg px-2 text-[14px] font-medium transition-colors active:bg-sidebar-accent", on ? "bg-sidebar-accent" : "hover:bg-sidebar-accent/60")}
    >
      <span className="flex size-6 items-center justify-center rounded-[7px] text-white" style={{ background: item.color }}>
        <item.icon className="size-[15px]" strokeWidth={2.2} />
      </span>
      {item.name}
    </Link>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span
      className="flex items-center justify-center bg-[linear-gradient(135deg,#ff2d55,#ff9500)] text-white shadow-sm"
      style={{ width: size, height: size, borderRadius: size * 0.27 }}
    >
      <svg viewBox="0 0 24 24" width={size * 0.6} height={size * 0.6} fill="currentColor" aria-hidden>
        <path d="M8 5.5v13l10.5-6.5z" />
      </svg>
    </span>
  );
}

/** A page's large title, as on iOS. */
export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 pt-1 pb-5 md:pt-3">
      <div className="min-w-0">
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="mt-1 text-[15px] text-muted-foreground">{subtitle}</p>}
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  );
}
