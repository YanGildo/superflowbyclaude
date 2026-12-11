import { useEffect, useState } from "react";

/** Tela cheia: esconde o menu do Superflow e tenta o modo tela cheia do navegador (no celular deitado). */
export function useBoardFullscreen() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const out = () => { if (!document.fullscreenElement) setOn(false); };
    document.addEventListener("fullscreenchange", out);
    return () => document.removeEventListener("fullscreenchange", out);
  }, []);
  const toggle = async () => {
    if (on) { setOn(false); if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined); return; }
    setOn(true);
    await document.documentElement.requestFullscreen?.().catch(() => undefined);
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    await o?.lock?.("landscape").catch(() => undefined);
  };
  return { on, toggle };
}
