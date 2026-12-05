import { AppShell } from "@/components/shell/app-shell";

// A static shell: sign-in is checked by proxy.ts and by every API call.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
