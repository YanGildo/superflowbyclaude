// Bloco "Gerar PIX" no quadro: os mesmos textos de Fluxo › Pagamentos, com prévia. Vale para todos os PIX do fluxo.
import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TgFlow, TgFlowSettings } from "@/integrations/supabase/types";
import { useMergeFlowSettings } from "@/hooks/useFlowSettings";
import { PaymentSection } from "../flow/SettingsSections";
import { PixOptionsCard } from "../flow/MoreSections";
import { PaymentPreview } from "../flow/ExtraSections";

const KEYS = ["pix_text", "paid_text", "pix_layout", "pix_qr_caption", "pix_copy_label", "pix_cta", "pix_check_text", "pix_copy_text", "pix_help_text", "pix_help_url", "pix_show_qr", "pix_code_separate", "pix_confirm", "pix_media"] as const;
const pick = (s: TgFlowSettings) => Object.fromEntries(KEYS.map((k) => [k, s[k]])) as Partial<TgFlowSettings>;

export function PixBlockSettings({ flow, wsId }: { flow: TgFlow; wsId: string }) {
  const [draft, setDraft] = useState<Partial<TgFlowSettings>>(() => pick(flow.settings ?? {}));
  const [dirty, setDirty] = useState(false);
  const m = useMergeFlowSettings(flow.id);
  useEffect(() => { if (!dirty) setDraft(pick(flow.settings ?? {})); }, [flow.settings]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<TgFlowSettings>) => { setDraft((d) => ({ ...d, ...p })); setDirty(true); };
  const s = draft as TgFlowSettings;
  const save = async () => { await m.mutateAsync(draft); setDirty(false); };
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Estes textos valem para todos os PIX deste fluxo (são os mesmos de Fluxo › Pagamentos).</p>
      <Button size="sm" onClick={() => void save()} disabled={!dirty || m.isPending} className="w-full">
        {m.isPending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}{dirty ? "Salvar textos do PIX" : "Textos do PIX salvos"}
      </Button>
      <PaymentPreview s={s} set={set} wsId={wsId} />
      <PixOptionsCard s={s} set={set} wsId={wsId} />
      <PaymentSection s={s} set={set} wsId={wsId} />
    </div>
  );
}
