import { redirect } from "next/navigation";
import { hasOwner, signedIn } from "@/lib/server/auth";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  const setup = !hasOwner();
  if (!setup && (await signedIn())) redirect("/");
  return <LoginForm setup={setup} needsCode={setup && !!process.env.SETUP_CODE?.trim()} />;
}
