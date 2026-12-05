"use client";
import { useSyncExternalStore } from "react";
import useSWR, { useSWRConfig, type Cache, type SWRConfiguration } from "swr";
import { toast } from "sonner";

export async function request<T = unknown>(url: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(url, {
    method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
    headers: opts.body !== undefined ? { "content-type": "application/json" } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  if (res.status === 401 && !url.startsWith("/api/auth")) {
    clearSavedData();
    window.location.href = "/login";
    throw Error("Signed out");
  }
  const data = res.headers.get("content-type")?.includes("json") ? await res.json() : null;
  if (!res.ok) throw Error((data as { error?: string } | null)?.error ?? `Request failed (${res.status})`);
  return data as T;
}

/** Run a change and show its error as a toast instead of throwing. */
export async function act<T>(fn: () => Promise<T>, success?: string): Promise<T | undefined> {
  try {
    const out = await fn();
    if (success) toast.success(success);
    return out;
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "Something went wrong");
    return undefined;
  }
}

const noop = () => () => {};
/** False while the page hydrates (the server had no saved data), true after. */
export const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);

/**
 * Read from the API. Answers are kept on this device, so a page opens at once
 * with what it showed last time and refreshes in the background.
 */
export function useApi<T>(url: string | null, config?: SWRConfiguration<T>) {
  const hydrated = useHydrated();
  const swr = useSWR<T>(url, (u: string) => request<T>(u), { revalidateOnFocus: true, keepPreviousData: true, ...config });
  return hydrated ? swr : { ...swr, data: undefined };
}

/** Load an answer into the cache ahead of time, unless it's already there. */
export function usePrefetch() {
  const { cache, mutate } = useSWRConfig();
  return (url: string) => {
    if (cache.get(url)?.data !== undefined) return;
    void mutate(url, request(url), { revalidate: false }).catch(() => null);
  };
}

// --- Saved answers ---

const STORE = "acm-cache-v1";
// A video's own page is never shown from a saved copy: typing into an old
// script would overwrite newer text when it autosaves.
const SKIP = /^\/api\/(notifications|auth|videos\/[^/?]+$)/;
const MAX_CHARS = 3_000_000;

/** An SWR cache that is saved to this device when the page is hidden. */
export function savedCache(): Cache {
  const map = new Map<string, unknown>();
  if (typeof window === "undefined") return map as Cache;
  try {
    for (const [k, v] of JSON.parse(localStorage.getItem(STORE) || "[]") as [string, { data?: unknown }][])
      if (v && v.data !== undefined) map.set(k, { data: v.data });
  } catch {}
  const save = () => {
    try {
      const entries = [...map.entries()]
        .filter(([k, v]) => k.startsWith("/api/") && !SKIP.test(k) && (v as { data?: unknown })?.data !== undefined)
        .map(([k, v]) => [k, { data: (v as { data: unknown }).data }] as const);
      let json = JSON.stringify(entries);
      // Too big: keep the smaller answers, which are most of the pages.
      if (json.length > MAX_CHARS) {
        const sized = entries.map((e) => [e, JSON.stringify(e).length] as const).sort((a, b) => a[1] - b[1]);
        let total = 0;
        json = JSON.stringify(sized.filter(([, n]) => (total += n) < MAX_CHARS).map(([e]) => e));
      }
      localStorage.setItem(STORE, json);
    } catch {}
  };
  window.addEventListener("pagehide", save);
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && save());
  return map as Cache;
}

export function clearSavedData() {
  try {
    localStorage.removeItem(STORE);
  } catch {}
}

/** Upload a file through the app, with progress. Returns the finished upload. */
export async function uploadFile(
  videoId: string,
  kind: "edit" | "thumbnail",
  file: File,
  meta: Record<string, unknown>,
  onProgress?: (share: number) => void,
) {
  const start = await request<{ uploadId: string; url: string; headers: Record<string, string> }>(`/api/videos/${videoId}/uploads`, {
    body: { kind, name: file.name, contentType: file.type || undefined, viaApp: true },
  });
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    // Same-origin path, so the address the browser used always works.
    xhr.open("PUT", new URL(start.url).pathname);
    for (const [k, v] of Object.entries(start.headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(Error(JSON.parse(xhr.responseText || "{}").error ?? `Upload failed (${xhr.status})`)));
    xhr.onerror = () => reject(Error("Upload failed. Check your connection."));
    xhr.send(file);
  });
  return request(`/api/videos/${videoId}/uploads`, { body: { finish: start.uploadId, name: file.name, ...meta } });
}

/** Length and size of a video file, read in the browser before uploading. */
export function readVideoMeta(file: File): Promise<{ duration: number | null; width: number | null; height: number | null }> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    const url = URL.createObjectURL(file);
    const done = (m: { duration: number | null; width: number | null; height: number | null }) => {
      URL.revokeObjectURL(url);
      resolve(m);
    };
    v.preload = "metadata";
    v.onloadedmetadata = () => done({ duration: Number.isFinite(v.duration) ? v.duration : null, width: v.videoWidth || null, height: v.videoHeight || null });
    v.onerror = () => done({ duration: null, width: null, height: null });
    setTimeout(() => done({ duration: null, width: null, height: null }), 8000);
    v.src = url;
  });
}
