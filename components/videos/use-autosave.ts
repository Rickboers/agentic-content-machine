"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { request } from "@/lib/client";

/** Saves a video's fields a moment after typing stops, and before leaving. */
export function useAutosave(videoId: string) {
  const pending = useRef<Record<string, unknown>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [state, setState] = useState<"saved" | "saving" | "error" | "idle">("idle");

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const patch = pending.current;
    if (!Object.keys(patch).length) return;
    pending.current = {};
    setState("saving");
    try {
      await request(`/api/videos/${videoId}`, { method: "PATCH", body: patch });
      setState("saved");
    } catch {
      pending.current = { ...patch, ...pending.current };
      setState("error");
    }
  }, [videoId]);

  const save = useCallback(
    (patch: Record<string, unknown>) => {
      pending.current = { ...pending.current, ...patch };
      setState("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 700);
    },
    [flush],
  );

  useEffect(() => {
    const beforeUnload = () => {
      if (Object.keys(pending.current).length)
        navigator.sendBeacon?.(`/api/videos/${videoId}/beacon`, JSON.stringify(pending.current));
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      void flush();
    };
  }, [flush, videoId]);

  return { save, flush, state };
}
