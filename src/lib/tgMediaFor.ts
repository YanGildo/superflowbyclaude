import type { TgMedia } from "@/integrations/supabase/types";

/** Limpa destinos de mídias que saíram do bloco. */
export const cleanFor = (map: Record<string, string[]>, media: TgMedia[]) =>
  Object.fromEntries(Object.entries(map).filter(([u, v]) => v.length && media.some((m) => m.url === u)));
