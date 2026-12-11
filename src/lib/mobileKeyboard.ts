// Celular: quando o teclado abre, leva o campo tocado para o meio da área visível,
// para ele não ficar escondido atrás do teclado (vale para telas, folhas e janelas).
const FIELD = "input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]), textarea, select, [contenteditable=true]";

function reveal(el: Element | null) {
  if (!(el instanceof HTMLElement) || !el.matches(FIELD)) return;
  const vv = window.visualViewport;
  const r = el.getBoundingClientRect();
  const visibleBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
  // Só rola se o campo estiver coberto (ou quase) pelo teclado ou acima da tela.
  if (r.bottom > visibleBottom - 16 || r.top < (vv?.offsetTop ?? 0) + 56) el.scrollIntoView({ block: "center", behavior: "smooth" });
}

export function installMobileKeyboardFix() {
  if (typeof window === "undefined" || !window.matchMedia?.("(pointer: coarse)").matches) return;
  // O teclado leva ~300 ms para subir; confere de novo quando a área visível muda de tamanho.
  document.addEventListener("focusin", (e) => { window.setTimeout(() => reveal(e.target as Element), 320); });
  window.visualViewport?.addEventListener("resize", () => reveal(document.activeElement));
}
