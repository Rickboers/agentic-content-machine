"use client";
import { useEffect, useState } from "react";

/** The current time, refreshed every so often, so "3h ago" stays true. */
export function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/** For event handlers: the moment something happened. */
export const timestamp = () => Date.now();
