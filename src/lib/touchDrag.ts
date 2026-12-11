// Arrastar com o dedo (celular/tablet) nos quadros: CRM, Tarefas e Conteúdo.
// O arrastar do navegador (draggable) só funciona com mouse. No toque: segurar o cartão ~0,3 s,
// arrastar e soltar na coluna. Perto da borda da tela, a fileira de colunas rola sozinha.
import { useEffect, useRef, type TouchEvent as ReactTouchEvent } from "react";

/** Aparelho cujo apontador principal é o dedo (celular/tablet). */
export const isTouchDevice = () => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

type Zone = { type: string; drop: (id: string) => void; over: (on: boolean) => void };
const zones = new Map<HTMLElement, Zone>();

/** Coluna que recebe cartões soltos com o dedo. Use o ref no mesmo elemento que tem o onDrop do mouse. */
export function useTouchDrop<T extends HTMLElement>(type: string, onDrop: (id: string) => void, onOver?: (on: boolean) => void) {
  const ref = useRef<T | null>(null);
  const cb = useRef({ onDrop, onOver });
  cb.current = { onDrop, onOver };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    zones.set(el, { type, drop: (id) => cb.current.onDrop(id), over: (on) => cb.current.onOver?.(on) });
    return () => { zones.delete(el); };
  }, [type]);
  return ref;
}

const HOLD_MS = 280;
const MOVE_CANCEL = 10;
const EDGE = 48;

function zoneAt(x: number, y: number, type: string): Zone | null {
  let el = document.elementFromPoint(x, y) as HTMLElement | null;
  while (el) {
    const z = zones.get(el);
    if (z && z.type === type) return z;
    el = el.parentElement;
  }
  return null;
}

/** Rola a fileira de colunas (ou a página) quando o dedo chega perto da borda. */
function autoScroll(x: number, y: number, from: HTMLElement) {
  let el: HTMLElement | null = from.parentElement;
  while (el) {
    const s = getComputedStyle(el);
    if (/(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth) {
      if (x < EDGE) el.scrollLeft -= 12; else if (x > window.innerWidth - EDGE) el.scrollLeft += 12;
      break;
    }
    el = el.parentElement;
  }
  if (y < EDGE + 56) window.scrollBy(0, -12); else if (y > window.innerHeight - EDGE) window.scrollBy(0, 12);
}

/** Evita que soltar o cartão também "clique" nele e abra a ficha. */
function swallowNextClick() {
  const stop = (e: Event) => { e.stopPropagation(); e.preventDefault(); };
  window.addEventListener("click", stop, { capture: true, once: true });
  window.setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 450);
}

/** Props para o cartão arrastável: segurar e arrastar com o dedo. */
export function touchDragProps(type: string, id: string) {
  return {
    onTouchStart: (e: ReactTouchEvent<HTMLElement>) => {
      if (e.touches.length !== 1) return;
      const card = e.currentTarget;
      const t0 = e.touches[0];
      let x = t0.clientX, y = t0.clientY;
      let dragging = false;
      let ghost: HTMLElement | null = null;
      let current: Zone | null = null;
      let dx = 0, dy = 0;

      const setOver = (z: Zone | null) => {
        if (z === current) return;
        current?.over(false);
        current = z;
        current?.over(true);
      };
      const begin = () => {
        dragging = true;
        navigator.vibrate?.(10);
        const r = card.getBoundingClientRect();
        dx = x - r.left; dy = y - r.top;
        ghost = card.cloneNode(true) as HTMLElement;
        Object.assign(ghost.style, {
          position: "fixed", left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, margin: "0",
          zIndex: "9999", pointerEvents: "none", opacity: "0.9", transform: "rotate(2deg) scale(1.03)",
          boxShadow: "0 12px 28px rgba(0,0,0,.25)", transition: "none",
        });
        document.body.appendChild(ghost);
        card.style.opacity = "0.4";
        setOver(zoneAt(x, y, type));
      };
      const timer = window.setTimeout(begin, HOLD_MS);

      const move = (ev: TouchEvent) => {
        const t = ev.touches[0];
        if (!t) return;
        if (!dragging) {
          // Mexeu antes de segurar: é rolagem normal da tela.
          if (Math.hypot(t.clientX - t0.clientX, t.clientY - t0.clientY) > MOVE_CANCEL) end(false);
          return;
        }
        ev.preventDefault();
        x = t.clientX; y = t.clientY;
        if (ghost) { ghost.style.left = `${x - dx}px`; ghost.style.top = `${y - dy}px`; }
        setOver(zoneAt(x, y, type));
        autoScroll(x, y, card);
      };
      const finish = () => end(true);
      const end = (drop: boolean) => {
        window.clearTimeout(timer);
        document.removeEventListener("touchmove", move);
        document.removeEventListener("touchend", finish);
        document.removeEventListener("touchcancel", cancel);
        if (!dragging) return;
        ghost?.remove();
        card.style.opacity = "";
        const z = current;
        setOver(null);
        swallowNextClick();
        if (drop && z) z.drop(id);
      };
      const cancel = () => end(false);
      document.addEventListener("touchmove", move, { passive: false });
      document.addEventListener("touchend", finish);
      document.addEventListener("touchcancel", cancel);
    },
    // Segurar o dedo não abre o menu do navegador nem seleciona texto.
    onContextMenu: (e: { preventDefault: () => void }) => { if (isTouchDevice()) e.preventDefault(); },
    style: { WebkitTouchCallout: "none" } as const,
    className: "select-none md:select-auto",
  };
}
