"use client";
import { ArrowRight, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Logo } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { request } from "@/lib/client";

export function LoginForm({ setup, needsCode, canSkip, passwordless }: { setup: boolean; needsCode: boolean; canSkip: boolean; passwordless: boolean }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // No password: go straight in.
  useEffect(() => {
    if (!passwordless) return;
    request("/api/auth/enter", { method: "POST" })
      .then(() => (window.location.href = "/"))
      .catch((err: Error) => setError(err.message));
  }, [passwordless]);

  async function skip() {
    setBusy(true);
    try {
      await request("/api/auth/setup", { body: { skip: true } });
      window.location.href = "/";
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  if (passwordless)
    return (
      <div className="flex min-h-dvh items-center justify-center">
        {error ? <p className="text-[14px] text-destructive">{error}</p> : <Loader2 className="size-6 animate-spin text-muted-foreground" />}
      </div>
    );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (setup && password !== confirm) return setError("The two passwords don't match.");
    setBusy(true);
    try {
      await request(setup ? "/api/auth/setup" : "/api/auth/login", { body: { password, setupCode: code } });
      window.location.href = "/";
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-5 py-10">
      <form onSubmit={submit} className="w-full max-w-[360px] text-center">
        <div className="mb-6 flex justify-center">
          <Logo size={64} />
        </div>
        <h1 className="text-[26px] font-bold tracking-tight">{setup ? "Welcome" : "Content Machine"}</h1>
        <p className="mt-1.5 mb-7 text-[15px] text-muted-foreground">
          {setup ? "Choose a password. You're the only account on this machine." : "Sign in to continue."}
        </p>
        <div className="group-list text-left">
          {needsCode && (
            <Input
              className="h-12 rounded-none bg-transparent px-4"
              placeholder="Setup code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="off"
              aria-label="Setup code"
            />
          )}
          <Input
            className="h-12 rounded-none bg-transparent px-4"
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
            autoComplete={setup ? "new-password" : "current-password"}
            aria-label="Password"
          />
          {setup && (
            <Input
              className="h-12 rounded-none bg-transparent px-4"
              type="password"
              placeholder="Repeat password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              aria-label="Repeat password"
            />
          )}
        </div>
        {error && <p className="mt-3 text-[13px] text-destructive">{error}</p>}
        <Button type="submit" size="lg" className="mt-5 w-full" disabled={busy || password.length < (setup ? 8 : 1)}>
          {busy ? <Loader2 className="animate-spin" /> : <ArrowRight />}
          {setup ? "Create password" : "Sign in"}
        </Button>
        {setup && <p className="mt-4 text-[12px] text-muted-foreground">At least 8 characters. You can change it later in Settings.</p>}
        {canSkip && (
          <div className="mt-6 border-t border-border pt-5">
            <Button type="button" variant="ghost" className="w-full" disabled={busy} onClick={skip}>
              Skip, no password
            </Button>
            <p className="mt-1.5 text-[12px] text-muted-foreground">Fine when it only runs on your own computer. If others can reach it, choose a password. You can add one later in Settings.</p>
          </div>
        )}
      </form>
    </div>
  );
}
