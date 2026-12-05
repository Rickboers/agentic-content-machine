import { redirect } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { hasOwner, signedIn } from "@/lib/server/auth";
import { ensureJobs } from "@/lib/server/jobs";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  ensureJobs();
  if (!hasOwner() || !(await signedIn())) redirect("/login");
  return <AppShell>{children}</AppShell>;
}
