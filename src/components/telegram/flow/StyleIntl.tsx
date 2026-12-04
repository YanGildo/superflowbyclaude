import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmojiInput } from "@/components/common/Emoji";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { useOffers, useVipGroups } from "@/hooks/useTelegram";
import type { TgButtonStyle, TgColorKey, TgFlow, TgIntlPlan } from "@/integrations/supabase/types";
import { Card, MediaList, MessageField } from "./Fields";
import type { SectionProps } from "./SettingsSections";

const STYLES: { id: TgButtonStyle | ""; label: string; cls: string }[] = [
  { id: "", label: "Padrão", cls: "bg-[#2b5278] text-white" },
  { id: "primary", label: "Azul", cls: "bg-[#3b82f6] text-white" },
  { id: "success", label: "Verde", cls: "bg-[#22c55e] text-white" },
  { id: "danger", label: "Vermelho", cls: "bg-[#ef4444] text-white" },
];

function ColorPick({ label, value, onChange }: { label: string; value?: TgButtonStyle; onChange: (v?: TgButtonStyle) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 py-1.5">
      <span className="min-w-[180px] flex-1 text-sm">{label}</span>
      <div className="flex gap-1" role="radiogroup" aria-label={label}>
        {STYLES.map((s) => (
          <button key={s.id || "def"} type="button" role="radio" aria-checked={(value ?? "") === s.id} onClick={() => onChange(s.id || undefined)}
            className={cn("rounded-md px-2.5 py-1 text-xs font-medium ring-offset-2 ring-offset-card", s.cls, (value ?? "") === s.id ? "ring-2 ring-foreground" : "opacity-60 hover:opacity-100")}>
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const KEYS: { id: TgColorKey; label: string }[] = [
  { id: "plans", label: "Botões dos planos (todos)" }, { id: "cta", label: "Botão de chamada (CTA)" },
  { id: "links", label: "Botões de link e Suporte" }, { id: "confirm", label: "Confirmar o PIX" },
  { id: "pay", label: "Já paguei / pagar (internacional)" }, { id: "accept", label: "Aceitar (order bump e upsell)" },
  { id: "decline", label: "Recusar (order bump e upsell)" }, { id: "intl", label: "Botão \"fora do Brasil\"" },
];

/** Cores dos botões no Telegram. */
export function ButtonsSection({ s, set, flow }: SectionProps & { flow: TgFlow }) {
  const c = s.button_colors ?? {};
  const plans = (useOffers().data ?? []).filter((o) => o.flow_id === flow.id && (o.role ?? "plano") === "plano");
  const setKey = (k: TgColorKey, v?: TgButtonStyle) => set({ button_colors: { ...c, [k]: v } });
  const setPlan = (id: string, v?: TgButtonStyle) => set({ button_colors: { ...c, plan: { ...(c.plan ?? {}), [id]: v } as Record<string, TgButtonStyle> } });
  return (
    <div className="space-y-4">
      <Card title="Cor dos botões" description="O Telegram tem 3 cores: azul, verde e vermelho. Quem usa um Telegram desatualizado vê o botão na cor normal.">
        <div className="divide-y">{KEYS.map((k) => <ColorPick key={k.id} label={k.label} value={c[k.id]} onChange={(v) => setKey(k.id, v)} />)}</div>
      </Card>
      {plans.length > 0 && (
        <Card title="Cor de cada plano" description="Vale mais que a cor de &quot;todos os planos&quot;. Bom para destacar o plano que você quer vender mais.">
          <div className="divide-y">{plans.map((o) => <ColorPick key={o.id} label={o.name} value={c.plan?.[o.id]} onChange={(v) => setPlan(o.id, v)} />)}</div>
        </Card>
      )}
    </div>
  );
}

const CURRENCIES = ["USD", "EUR", "GBP", "BRL"];
const EMPTY: TgIntlPlan = { name: "", price: 9.9, currency: "USD", url: "" };

function IntlPlanRow({ p, onChange, onRemove }: { p: TgIntlPlan; onChange: (p: TgIntlPlan) => void; onRemove: () => void }) {
  return (
    <div className="grid gap-2 rounded-md border p-2 sm:grid-cols-[1fr_90px_80px_1.4fr_auto]">
      <EmojiInput value={p.name} onValue={(v) => onChange({ ...p, name: v })} placeholder="VIP Monthly" aria-label="Nome do plano" />
      <Input type="number" min={0} step="0.01" value={p.price} onChange={(e) => onChange({ ...p, price: Number(e.target.value) || 0 })} aria-label="Preço" className="h-9" />
      <select value={p.currency} onChange={(e) => onChange({ ...p, currency: e.target.value })} aria-label="Moeda" className="h-9 rounded-md border bg-background px-2 text-sm">
        {CURRENCIES.map((x) => <option key={x}>{x}</option>)}
      </select>
      <Input value={p.url} onChange={(e) => onChange({ ...p, url: e.target.value.trim() })} placeholder="https://link de pagamento (Stripe, PayPal…)" aria-label="Link de pagamento" className="h-9" />
      <Button type="button" size="sm" variant="ghost" aria-label="Remover plano" onClick={onRemove}><Trash2 className="size-4" /></Button>
    </div>
  );
}

/** Oferta internacional: botão "fora do Brasil", texto em outro idioma, preço em outra moeda e link de pagamento. */
export function IntlSection({ s, set, wsId }: SectionProps) {
  const o = s.intl ?? {};
  const up = (p: Partial<NonNullable<typeof s.intl>>) => set({ intl: { ...o, ...p } });
  const plans = o.plans ?? [];
  return (
    <div className="space-y-4">
      <Card title="Para quem está fora do Brasil" description="Aparece um botão no /start. Ao tocar, a pessoa recebe a oferta no idioma que você escrever, com preço em dólar ou euro e um link de pagamento (cartão). A liberação desses pagamentos é manual.">
        <label className="flex items-center gap-2 text-sm"><Switch checked={!!o.enabled} onCheckedChange={(c) => up({ enabled: c })} />{o.enabled ? "Ligado" : "Desligado"}</label>
        {o.enabled && <>
          <div className="space-y-1"><Label htmlFor="intl-btn">Texto do botão no /start</Label>
            <EmojiInput id="intl-btn" value={o.button_text ?? ""} maxLength={60} onValue={(v) => up({ button_text: v })} placeholder="🌎 Outside Brazil? Tap here" /></div>
          <label className="flex items-center gap-2 text-sm"><Switch checked={!!o.auto} onCheckedChange={(c) => up({ auto: c })} />Mandar sozinho para quem usa o Telegram em outro idioma (não português)</label>
        </>}
      </Card>
      {o.enabled && <>
        <Card title="Mensagem da oferta" description="Escreva no idioma do público de fora (inglês, espanhol…). Diga como a pessoa recebe o acesso depois de pagar (ex.: mandar o comprovante para o suporte).">
          <MediaList wsId={wsId} value={o.media ?? []} onChange={(v) => up({ media: v })} />
          <MessageField id="intl-text" label="Texto" value={o.text ?? ""} onChange={(v) => up({ text: v })} vars={[]} rows={5}
            placeholder={"🌎 <b>International access</b>\nPay by card below. After paying, send your receipt to @support to get access."} />
        </Card>
        <Card title="Planos internacionais" description="Cada plano vira um botão que abre o link de pagamento.">
          {plans.map((p, i) => <IntlPlanRow key={i} p={p} onChange={(np) => up({ plans: plans.map((x, j) => (j === i ? np : x)) })} onRemove={() => up({ plans: plans.filter((_, j) => j !== i) })} />)}
          {plans.length < 10 && <Button type="button" size="sm" variant="outline" onClick={() => up({ plans: [...plans, EMPTY] })}><Plus className="size-4" />Adicionar plano</Button>}
        </Card>
      </>}
    </div>
  );
}

/** Grupo que recebe os avisos de erro do robô. */
export function AlertsCard({ s, set }: SectionProps) {
  const groups = useVipGroups().data ?? [];
  return (
    <Card title="Avisos de erro" description="Se o robô falhar (PIX não gerou, convite não saiu, erro ao responder), ele avisa neste grupo. O mesmo erro só repete a cada 15 minutos.">
      <select aria-label="Grupo de avisos de erro" value={s.alert_group_id ?? ""} onChange={(e) => set({ alert_group_id: e.target.value || null })} className="h-9 w-full max-w-sm rounded-md border bg-background px-2 text-sm">
        <option value="">Não avisar</option>
        {groups.map((g) => <option key={g.id} value={g.id}>{g.title} ({g.kind})</option>)}
      </select>
      <p className="text-xs text-muted-foreground">Dica: crie um grupo só seu, coloque o robô como admin e escolha aqui. Pode ser o mesmo do aviso de vendas.</p>
    </Card>
  );
}
