import type { TgMedia } from "@/integrations/supabase/types";

/** Limpa destinos de mídias que saíram do bloco. */
export const cleanFor = (map: Record<string, string[]>, media: TgMedia[]) =>
  Object.fromEntries(Object.entries(map).filter(([u, v]) => v.length && media.some((m) => m.url === u)));

/** Mídias em envios (g igual = mesmo envio; sem g = o envio antigo, único). Mantém a ordem. */
export function groupsOf(media: TgMedia[]) {
  const out = new Map<string, { m: TgMedia; i: number }[]>();
  media.forEach((m, i) => { const g = m.g ?? ""; out.set(g, [...(out.get(g) ?? []), { m, i }]); });
  return [...out.entries()];
}

export const newGroup = () => Math.random().toString(36).slice(2, 8);
