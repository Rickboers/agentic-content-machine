"use client";
import { ThemeProvider } from "next-themes";
import { SWRConfig } from "swr";
import { savedCache } from "@/lib/client";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <SWRConfig value={{ errorRetryCount: 2, provider: savedCache, dedupingInterval: 4000 }}>
        <TooltipProvider delayDuration={400}>
          {children}
          <Toaster position="top-center" />
        </TooltipProvider>
      </SWRConfig>
    </ThemeProvider>
  );
}
