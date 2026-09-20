"use client";

import { useEffect, useState } from "react";

export function usePersistedWidth(key: string, fallback: number, min: number, max: number) {
  const [width, setWidth] = useState(fallback);

  useEffect(() => {
    const raw = window.localStorage.getItem(key);
    const n = raw ? Number(raw) : NaN;
    if (Number.isFinite(n)) setWidth(Math.min(max, Math.max(min, n)));
  }, [key, min, max]);

  function commit(next: number) {
    const clamped = Math.min(max, Math.max(min, Math.round(next)));
    setWidth(clamped);
    window.localStorage.setItem(key, String(clamped));
  }

  return [width, commit] as const;
}
