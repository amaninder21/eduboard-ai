"use client";
import { useState, useCallback } from "react";

interface Toast { id: string; title?: string; description?: string; variant?: "default" | "destructive"; }
let listeners: ((t: Toast[]) => void)[] = [];
let toasts: Toast[] = [];

function dispatch(toast: Toast) {
  toasts = [...toasts, toast];
  listeners.forEach(l => l(toasts));
  setTimeout(() => {
    toasts = toasts.filter(t => t.id !== toast.id);
    listeners.forEach(l => l(toasts));
  }, 4000);
}

export function toast(opts: Omit<Toast, "id">) {
  dispatch({ ...opts, id: Math.random().toString(36).slice(2) });
}

export function useToast() {
  const [list, setList] = useState<Toast[]>(toasts);
  if (!listeners.includes(setList)) listeners.push(setList);
  return { toasts: list, toast };
}
