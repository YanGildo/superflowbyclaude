import { useEffect, useState } from "react";
import { ArrowLeft, Check, Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SectionTabs } from "@/components/personal/Bits";
import { useCrmMutations } from "@/hooks/useCrm";
import type { TgFlow, TgFlowSettings } from "@/integrations/supabase/types";
import { BotsSection, ConversionsSection, PlansSection } from "./DataSections";
import { PaymentSection, RenewSection, WelcomeSection, type SectionProps } from "./SettingsSections";
import { StepsSection } from "./StepSections";

const SECTIONS = [
  { id: "robos", label: "Robôs" }, { id: "boas-vindas", label: "Boas-vindas" }, { id: "planos", label: "Planos" },
  { id: "upsell", label: "Upsell" }, { id: "downsell", label: "Downsell" }, { id: "bump", label: "Order bump" },
  { id: "packs", label: "Packs" }, { id: "previas", label: "Prévias" },
  { id: "pagamentos", label: "Pagamentos" }, { id: "assinatura", label: "Assinatura" }, { id: "conversoes", label: "Conversões" },
];
const SETTINGS_TABS = new Set(["boas-vindas", "pagamentos", "assinatura"]);

function Title({ flow }: { flow: TgFlow }) {
  const [editing, setEditing] = useState(false);
  const m = useCrmMutations("bot_flows");
  if (!editing) return (
    <button type="button" onClick={() => setEditing(true)} className="group inline-flex items-center gap-2 text-left">
      <h1 className="font-heading text-2xl font-semibold">{flow.name}</h1><Pencil className="size-4 text-muted-foreground opacity-0 group-hover:opacity-100" />
    </button>
  );
  const save = (v: string) => { setEditing(false); if (v.trim() && v.trim() !== flow.name) m.patch.mutate({ id: flow.id, values: { name: v.trim() } }); };
  return <Input autoFocus defaultValue={flow.name} aria-label="Nome do fluxo" className="h-10 max-w-sm text-lg" onBlur={(e) => save(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save((e.target as HTMLInputElement).value)} />;
}

function SaveButton({ dirty, busy, onSave }: { dirty: boolean; busy: boolean; onSave: () => void }) {
  return (
    <Button onClick={onSave} disabled={!dirty || busy}>
      {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}{dirty ? "Salvar alterações" : "Tudo salvo"}
    </Button>
  );
}

function Section({ tab, flow, props }: { tab: string; flow: TgFlow; props: SectionProps }) {
  if (tab === "robos") return <BotsSection flow={flow} />;
  if (tab === "upsell" || tab === "downsell" || tab === "bump") return <StepsSection flow={flow} kind={tab} wsId={props.wsId} />;
  if (tab === "previas") return <StepsSection flow={flow} kind="preview" wsId={props.wsId} />;
  if (tab === "packs") return <PlansSection flow={flow} role="pack" />;
  if (tab === "planos") return <PlansSection flow={flow} />;
  if (tab === "pagamentos") return <PaymentSection {...props} />;
  if (tab === "assinatura") return <RenewSection {...props} />;
  if (tab === "conversoes") return <ConversionsSection flow={flow} />;
  return <WelcomeSection {...props} />;
}

/** Editor do fluxo, por seções (como na SharkBot), com o visual do Superflow. */
export function FlowEditor({ flow, wsId, tab, setTab, onBack }: { flow: TgFlow; wsId: string; tab: string; setTab: (t: string) => void; onBack: () => void }) {
  const [draft, setDraft] = useState<TgFlowSettings>(flow.settings ?? {});
  const [dirty, setDirty] = useState(false);
  const m = useCrmMutations("bot_flows");
  useEffect(() => { setDraft(flow.settings ?? {}); setDirty(false); }, [flow.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<TgFlowSettings>) => { setDraft((d) => ({ ...d, ...p })); setDirty(true); };
  const save = async () => {
    const links = (draft.welcome_links ?? []).filter((l) => l.text.trim() && /^https?:\/\//.test(l.url));
    await m.patch.mutateAsync({ id: flow.id, values: { settings: { ...draft, welcome_links: links }, updated_at: new Date().toISOString() } });
    setDirty(false); toast.success("Fluxo salvo");
  };
  const props = { s: draft, set, wsId };
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft className="size-4" />Fluxos</Button>
        <div className="min-w-0 flex-1"><Title flow={flow} /></div>
        {SETTINGS_TABS.has(tab) && <SaveButton dirty={dirty} busy={m.patch.isPending} onSave={save} />}
      </div>
      <SectionTabs label="Seções do fluxo" tab={tab} go={setTab} tabs={SECTIONS} />
      <Section tab={tab} flow={flow} props={props} />
      {dirty && !SETTINGS_TABS.has(tab) && <p className="mt-3 text-sm text-warning">Você tem alterações não salvas em outra seção. Volte nela e toque em Salvar alterações.</p>}
    </div>
  );
}
