/** Etiqueta interna do plano (só no painel; o Telegram nunca vê). Serve para diferenciar planos com o mesmo texto. */
export function OfferTag({ tag, className = "" }: { tag?: string | null; className?: string }) {
  if (!tag) return null;
  return <span className={`inline-flex shrink-0 items-center rounded bg-amber-400/90 px-1.5 py-px text-[10px] font-semibold leading-4 text-black ${className}`}>{tag}</span>;
}
