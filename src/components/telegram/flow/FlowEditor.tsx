import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, Check, EyeOff, Loader2, Pencil, Smartphone } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCrmMutations } from "@/hooks/useCrm";
import { tgAdmin, useOffers } from "@/hooks/useTelegram";
import { useFlowSteps } from "@/hooks/useTgPanel";
import type { TgFlow, TgFlowSettings } from "@/integrations/supabase/types";
import { BotsSection, PlansSection } from "./DataSections";
import { ComboCard } from "./ComboCard";
import { MenuCard } from "./MenuCard";
import { NotifyCard } from "./NotifySection";
import { CommandsCard } from "./CommandsCard";
import { PaymentPreview, PricingCard, WelcomeDeleteCard, WelcomePreview } from "./ExtraSections";
import { ConversionsSection, FlowSummary, StageStrip } from "./Overview";
import { DefaultDeliveryCard, PixOptionsCard, RenewMediaCard, SocialProofCard, WelcomeButtonsCard } from "./MoreSections";
import { PaymentSection, RenewSection, WelcomeSection, type SectionProps } from "./SettingsSections";
import { DownsellSection, StepsSection } from "./StepSections";
import { TopSection } from "./TopSection";
import { BoardNotice } from "./BoardNotice";
import { AlertsCard, ButtonsSection, IntlSection } from "./StyleIntl";

const GROUPS: { title: string; items: { id: string; label: string }[] }[] = [
  { title: "Começo", items: [{ id: "robos", label: "Robôs" }, { id: "boas-vindas", label: "Boas-vindas" }, { id: "previas", label: "Prévias" }] },
  { title: "Vendas", items: [{ id: "planos", label: "Planos" }, { id: "bump", label: "Order bump" }, { id: "upsell", label: "Upsell" }, { id: "downsell", label: "Downsell" }, { id: "packs", label: "Packs" }, { id: "internacional", label: "Fora do Brasil" }] },
  { title: "Mensagens", items: [{ id: "pagamentos", label: "Pagamentos" }, { id: "assinatura", label: "Assinatura" }] },
  { title: "Resultado", items: [{ id: "conversoes", label: "Conversões" }, { id: "top", label: "Top assinantes" }] },
  { title: "Ajustes", items: [{ id: "botoes", label: "Cor dos botões" }] },
];
const STEP_OF: Record<string, string> = { previas: "preview", bump: "bump", upsell: "upsell", downsell: "downsell" };

/** Quantos itens tem cada seção (aparece ao lado do nome no menu). */
function useCounts(flow: TgFlow): Record<string, number> {
  const offers = (useOffers().data ?? []).filter((o) => o.flow_id === flow.id);
  const steps = (useFlowSteps().data ?? []).filter((x) => x.flow_id === flow.id && x.enabled !== false);
  const out: Record<string, number> = { planos: offers.filter((o) => (o.role ?? "plano") === "plano").length, packs: offers.filter((o) => o.role === "pack").length };
  for (const [tab, kind] of Object.entries(STEP_OF)) out[tab] = steps.filter((x) => x.kind === kind).length;
  return out;
}

/** Menu das seções do fluxo, em coluna à esquerda (vira uma lista rolável no celular). */
function FlowNav({ flow, tab, go }: { flow: TgFlow; tab: string; go: (t: string) => void }) {
  const counts = useCounts(flow);
  return (
    <nav aria-label="Seções do fluxo" className="lg:sticky lg:top-4 lg:self-start">
      <div className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:gap-4 lg:overflow-visible lg:pb-0">
        {GROUPS.map((g) => (
          <div key={g.title} className="flex shrink-0 gap-1 lg:flex-col">
            <p className="hidden px-3 text-[11px] font-medium text-muted-foreground lg:block">{g.title}</p>
            {g.items.map((it) => (
              <button key={it.id} type="button" onClick={() => go(it.id)} aria-current={tab === it.id ? "page" : undefined}
                className={cn("flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-left text-sm transition-colors",
                  tab === it.id ? "bg-primary text-primary-foreground" : "hover:bg-muted")}>
                <span className="flex-1">{it.label}</span>
                {counts[it.id] ? <span className={cn("rounded-full px-1.5 text-[11px]", tab === it.id ? "bg-primary-foreground/20" : "bg-muted text-muted-foreground")}>{counts[it.id]}</span> : null}
              </button>
            ))}
          </div>
        ))}
      </div>
    </nav>
  );
}

const SETTINGS_TABS = new Set(["robos", "boas-vindas", "planos", "pagamentos", "assinatura", "internacional", "botoes"]);
/** Seções com prévia do Telegram ao lado (conteúdo mais largo). */
const WIDE = new Set(["boas-vindas", "pagamentos"]);
/** Etapa de venda mostrada na faixa de números no topo de cada seção. */
const STAGE_OF: Record<string, string> = { planos: "inicial", upsell: "upsell", downsell: "downsell", packs: "pack", assinatura: "renovacao" };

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

const PREVIEW_KEY = "sf-tg-preview";
const readPref = () => { try { return localStorage.getItem(PREVIEW_KEY) !== "0"; } catch { return true; } };

/** Formulário + prévia do Telegram ao lado (dá para esconder; a escolha fica salva neste navegador). */
function WithPreview({ form, preview }: { form: ReactNode; preview: ReactNode }) {
  const [show, setShow] = useState(readPref);
  const toggle = () => { setShow(!show); try { localStorage.setItem(PREVIEW_KEY, show ? "0" : "1"); } catch { /* sem armazenamento */ } };
  return (
    <div>
      <div className="mb-3 flex justify-end">
        <Button type="button" size="sm" variant="outline" onClick={toggle} aria-pressed={show}>
          {show ? <EyeOff className="size-4" /> : <Smartphone className="size-4" />}{show ? "Esconder prévia" : "Ver prévia no Telegram"}
        </Button>
      </div>
      <div className={cn("grid gap-6", show && "xl:grid-cols-[minmax(0,1fr)_300px]")}>{form}{show && preview}</div>
    </div>
  );
}
const withPreview = (form: ReactNode, preview: ReactNode) => <WithPreview form={form} preview={preview} />;

type SectionArgs = { flow: TgFlow; props: SectionProps; go: (t: string) => void };
const stack = (...nodes: ReactNode[]) => <div className="space-y-4">{nodes}</div>;

/** O que cada seção mostra (a chave é o id do menu). */
const SECTIONS: Record<string, (a: SectionArgs) => ReactNode> = {
  robos: ({ flow, props }) => stack(<FlowSummary key="s" flow={flow} />, <BotsSection key="b" flow={flow} />, <NotifyCard key="n" flow={flow} {...props} />, <CommandsCard key="c" {...props} />, <AlertsCard key="a" {...props} />),
  upsell: ({ flow, props }) => <StepsSection flow={flow} kind="upsell" wsId={props.wsId} />,
  downsell: ({ flow, props }) => <DownsellSection flow={flow} wsId={props.wsId} />,
  bump: ({ flow, props }) => <StepsSection flow={flow} kind="bump" wsId={props.wsId} />,
  previas: ({ flow, props }) => <StepsSection flow={flow} kind="preview" wsId={props.wsId} />,
  packs: ({ flow }) => <PlansSection flow={flow} role="pack" />,
  planos: ({ flow, props }) => stack(<PlansSection key="p" flow={flow} />, <ComboCard key="c" flow={flow} {...props} />, <DefaultDeliveryCard key="d" {...props} />, <PricingCard key="v" {...props} />),
  pagamentos: ({ props }) => withPreview(stack(<PaymentSection key="p" {...props} />, <PixOptionsCard key="o" {...props} />, <SocialProofCard key="s" {...props} />), <PaymentPreview {...props} />),
  assinatura: ({ props }) => stack(<RenewSection key="r" {...props} />, <RenewMediaCard key="m" {...props} />),
  top: ({ flow }) => <TopSection flow={flow} />,
  internacional: ({ props }) => <IntlSection {...props} />,
  botoes: ({ flow, props }) => <ButtonsSection {...props} flow={flow} />,
  conversoes: ({ flow, go }) => <ConversionsSection flow={flow} go={go} />,
  "boas-vindas": ({ flow, props }) => withPreview(stack(<WelcomeSection key="w" {...props} />, <MenuCard key="m" flow={flow} {...props} />, <WelcomeButtonsCard key="b" {...props} />, <WelcomeDeleteCard key="d" {...props} />), <WelcomePreview {...props} flow={flow} />),
};

function Section({ tab, ...a }: SectionArgs & { tab: string }) {
  return <>{(SECTIONS[tab] ?? SECTIONS["boas-vindas"])(a)}</>;
}

/** Editor do fluxo: menu das seções à esquerda e o conteúdo em coluna à direita (como na SharkBot), com o visual do Superflow. */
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
    // Mídias novas vão já para o canal de cache (sem esperar o agendador).
    if (draft.notify_group_id) void tgAdmin({ action: "cache_media", flow_id: flow.id }).catch(() => undefined);
    void tgAdmin({ action: "set_commands", flow_id: flow.id }).catch(() => undefined);
  };
  const props = { s: draft, set, wsId };
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft className="size-4" />Fluxos</Button>
        <div className="min-w-0 flex-1"><Title flow={flow} /></div>
        {SETTINGS_TABS.has(tab) && <SaveButton dirty={dirty} busy={m.patch.isPending} onSave={save} />}
      </div>
      <div className="grid gap-4 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
        <FlowNav flow={flow} tab={tab} go={setTab} />
        <div className={cn("min-w-0", WIDE.has(tab) ? "max-w-6xl" : "max-w-3xl")}>
          <BoardNotice flow={flow} tab={tab} />
          {STAGE_OF[tab] && <StageStrip flow={flow} stage={STAGE_OF[tab]} />}
          <Section tab={tab} flow={flow} props={props} go={setTab} />
          {dirty && !SETTINGS_TABS.has(tab) && <p className="mt-3 text-sm text-warning">Você tem alterações não salvas em outra seção. Volte nela e toque em Salvar alterações.</p>}
        </div>
      </div>
    </div>
  );
}
