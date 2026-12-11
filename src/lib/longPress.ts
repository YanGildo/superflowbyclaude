// Segurar o dedo ~0,6 s = clique com o botão direito (para menus que só abriam no botão direito).
// No Android o navegador já manda o "botão direito" ao segurar; no iPhone não. Aqui cobrimos os dois sem abrir duas vezes.
import { useRef, type TouchEvent as ReactTouchEvent } from "react";

const HOLD_MS = 600;
const MOVE_CANCEL = 10;

export function useLongPress(onLongPress: (p: { x: number; y: number; target: HTMLElement }) => void) {
  const nativeAt = useRef(0);
  const cb = useRef(onLongPress);
  cb.current = onLongPress;
  return {
    onContextMenuCapture: () => { nativeAt.current = Date.now(); },
    onTouchStart: (e: ReactTouchEvent<HTMLElement>) => {
      if (e.touches.length !== 1) return;
      const t0 = e.touches[0];
      const target = e.target as HTMLElement;
      const started = Date.now();
      const timer = window.setTimeout(() => {
        cleanup();
        if (nativeAt.current >= started) return; // o navegador já abriu pelo "botão direito"
        navigator.vibrate?.(10);
        cb.current({ x: t0.clientX, y: t0.clientY, target });
      }, HOLD_MS);
      const move = (ev: TouchEvent) => {
        const t = ev.touches[0];
        if (!t || ev.touches.length > 1 || Math.hypot(t.clientX - t0.clientX, t.clientY - t0.clientY) > MOVE_CANCEL) cleanup();
      };
      const cleanup = () => {
        window.clearTimeout(timer);
        document.removeEventListener("touchmove", move);
        document.removeEventListener("touchend", cleanup);
        document.removeEventListener("touchcancel", cleanup);
      };
      document.addEventListener("touchmove", move, { passive: true });
      document.addEventListener("touchend", cleanup);
      document.addEventListener("touchcancel", cleanup);
    },
  };
}
