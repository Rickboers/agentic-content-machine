"use client";
import { useSyncExternalStore } from "react";

/** A value from the address's query string, read in the browser. */
export function useQueryParam(name: string): string | null {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener("popstate", onChange);
      return () => window.removeEventListener("popstate", onChange);
    },
    () => new URLSearchParams(window.location.search).get(name),
    () => null,
  );
}
