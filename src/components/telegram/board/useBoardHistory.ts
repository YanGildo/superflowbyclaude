// Desfazer/refazer do quadro (Ctrl+Z / Ctrl+Shift+Z ou Ctrl+Y). Guarda até 60 versões.
import { useCallback, useEffect, useRef, useState } from "react";

const LIMIT = 60;

export function useBoardHistory<T>(current: T, apply: (v: T) => void, key: (v: T) => string) {
  const past = useRef<T[]>([]);
  const future = useRef<T[]>([]);
  const last = useRef<{ v: T; k: string } | null>(null);
  const skip = useRef(false);
  const [, force] = useState(0);

  useEffect(() => {
    const k = key(current);
    if (skip.current) { skip.current = false; last.current = { v: current, k }; return; }
    const t = setTimeout(() => {
      if (last.current && last.current.k === k) return;
      if (last.current) { past.current = [...past.current, last.current.v].slice(-LIMIT); future.current = []; }
      last.current = { v: current, k };
      force((n) => n + 1);
    }, 350);
    return () => clearTimeout(t);
  }, [current]); // eslint-disable-line react-hooks/exhaustive-deps

  const move = useCallback((from: React.MutableRefObject<T[]>, to: React.MutableRefObject<T[]>) => {
    const prev = from.current.at(-1);
    if (prev === undefined || !last.current) return;
    from.current = from.current.slice(0, -1);
    to.current = [...to.current, last.current.v];
    skip.current = true;
    last.current = { v: prev, k: key(prev) };
    apply(prev);
    force((n) => n + 1);
  }, [apply, key]);
  const undo = useCallback(() => move(past, future), [move]);
  const redo = useCallback(() => move(future, past), [move]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); redo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  return { undo, redo, canUndo: past.current.length > 0, canRedo: future.current.length > 0 };
}
