// Aviso nas abas do formulário quando o robô segue o Quadro: estas abas não são usadas.
import { Link } from "react-router-dom";
import { LayoutGrid } from "lucide-react";
import type { TgFlow } from "@/integrations/supabase/types";

/** Abas que o Quadro substitui (o resto — PIX, entrega, renovação, canal, robôs — continua valendo). */
const REPLACED = new Set(["boas-vindas", "planos", "upsell", "downsell", "bump", "previas", "packs", "botoes"]);

export function BoardNotice({ flow, tab }: { flow: TgFlow; tab: string }) {
  if ((flow.settings as { engine?: string })?.engine !== "quadro" || !REPLACED.has(tab)) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
      <LayoutGrid className="size-5 shrink-0 text-primary" />
      <p className="min-w-0 flex-1">
        <b>O robô deste fluxo segue o Quadro.</b> O que está nesta aba não é enviado: as boas-vindas, planos, upsells e downsells saem do Quadro.
        Textos do PIX, entrega, renovação e canal de notificações continuam valendo para os dois.
      </p>
      <Link to={`/telegram/quadro?f=${flow.id}`} className="rounded-md bg-primary px-3 py-1.5 text-primary-foreground hover:bg-primary/90">Abrir o Quadro</Link>
    </div>
  );
}
