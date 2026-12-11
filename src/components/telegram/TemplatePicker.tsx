import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CAMPAIGN_TEMPLATES, QUICK_REPLIES, fillName, type CampaignTemplate } from "@/lib/tgTemplates";
import type { TgAudienceType } from "@/integrations/supabase/types";

/** Modelos prontos para o público escolhido em "Para quem": um clique preenche mensagem e desconto. */
export function CampaignTemplates({ audience = "nao_pagaram", onPick }: { audience?: TgAudienceType; onPick: (t: CampaignTemplate) => void }) {
  const list = CAMPAIGN_TEMPLATES[audience] ?? [];
  if (!list.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="flex items-center gap-1 text-xs text-muted-foreground"><Sparkles className="size-3.5" />Modelos prontos:</span>
      {list.map((t) => (
        <Button key={t.title} type="button" size="sm" variant="outline" className="h-7 text-xs" title={t.text} onClick={() => onPick(t)}>
          {t.title}{t.discount ? ` · ${t.discount}% off` : ""}
        </Button>
      ))}
    </div>
  );
}

/** Respostas rápidas na conversa com o lead: um clique coloca o texto na caixa (dá para editar antes de enviar). */
export function QuickReplies({ name, onPick }: { name: string | null; onPick: (text: string) => void }) {
  return (
    <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Mensagens prontas">
      {QUICK_REPLIES.map((r) => (
        <Button key={r.title} type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => onPick(fillName(r.text, name))}>{r.title}</Button>
      ))}
    </div>
  );
}
