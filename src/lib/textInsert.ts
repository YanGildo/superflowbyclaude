// Coloca um pedaço de texto (emoji, variável) onde está o cursor do campo.
export function insertAt(el: HTMLInputElement | HTMLTextAreaElement | null, value: string, piece: string) {
  const a = el?.selectionStart ?? value.length, b = el?.selectionEnd ?? value.length;
  requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(a + piece.length, a + piece.length); });
  return value.slice(0, a) + piece + value.slice(b);
}
