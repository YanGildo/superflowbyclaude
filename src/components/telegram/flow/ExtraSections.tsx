import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useOffers, useVipGroups, brl } from "@/hooks/useTelegram";
import { fillSample } from "@/lib/tgPreview";
import type { TgFlow } from "@/integrations/supabase/types";
import { Card } from "./Fields";
import { Bubble, Buttons, MediaBubble, TelegramPreview, TgText } from "./Preview";
import type { SectionProps } from "./SettingsSections";

/** Canal de notificações (aviso de cada venda) e @ do suporte. */
export function NotifyCard({ s, set }: SectionProps) {
  const groups = useVipGroups().data ?? [];
  return (
    <Card title="Avisos e suporte" description="Escolha um grupo ou canal seu para receber um aviso a cada venda aprovada (o robô precisa ser admin lá).">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="notify">Canal de notificações</Label>
          <select id="notify" value={s.notify_group_id ?? ""} onChange={(e) => set({ notify_group_id: e.target.value || null })} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
            <option value="">Não avisar</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.title} ({g.kind})</option>)}
          </select>
          {!groups.length && <p className="text-xs text-muted-foreground">Cadastre um grupo em Meus grupos primeiro.</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor="support">Suporte (@ do Telegram)</Label>
          <Input id="support" value={s.support ?? ""} onChange={(e) => set({ support: e.target.value.replace(/[^\w@]/g, "").slice(0, 33) })} placeholder="@seu_suporte" className="h-9" />
          <p className="text-xs text-muted-foreground">Vira o botão 💬 Suporte no /start.</p>
        </div>
      </div>
    </Card>
  );
}

/** Preço único por cliente: soma alguns centavos para cada lead ter um valor diferente. */
export function PricingCard({ s, set }: SectionProps) {
  return (
    <Card title="Preço único por cliente" description="Soma de 1 a 9 centavos ao preço, sempre o mesmo para a mesma pessoa. Ajuda a identificar comprovante falso ou repetido.">
      <label className="flex items-center gap-2 text-sm">
        <Switch checked={!!s.price_variation} onCheckedChange={(c) => set({ price_variation: c })} />
        {s.price_variation ? "Ligado (ex.: R$ 29,90 vira R$ 29,93)" : "Desligado"}
      </label>
    </Card>
  );
}

/** Apagar a mensagem de boas-vindas depois de um tempo. */
export function WelcomeDeleteCard({ s, set }: SectionProps) {
  const h = s.welcome_delete_hours ?? 0;
  return (
    <Card title="Apagar depois de um tempo" description="Apaga do chat as boas-vindas (mídias, texto e botões). O Telegram só deixa apagar até 48 horas depois.">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Switch checked={h > 0} onCheckedChange={(c) => set({ welcome_delete_hours: c ? 24 : 0 })} aria-label="Apagar boas-vindas" />
        {h > 0 ? (<>
          <span>Apagar depois de</span>
          <Input type="number" min={1} max={47} value={h} onChange={(e) => set({ welcome_delete_hours: Math.min(47, Math.max(1, Number(e.target.value) || 1)) })} className="h-9 w-20" aria-label="Horas" />
          <span>horas</span>
        </>) : <span className="text-muted-foreground">Não apaga</span>}
      </div>
    </Card>
  );
}

const planButtons = (flow: TgFlow, offers: ReturnType<typeof useOffers>["data"]) =>
  (offers ?? []).filter((o) => o.flow_id === flow.id && (o.role ?? "plano") === "plano" && o.active).map((o) => `${o.name} — ${brl(o.price)}`);

const extraButtons = (s: SectionProps["s"]) => [...(s.welcome_links ?? []).filter((l) => l.text).map((l) => `🔗 ${l.text}`), ...(s.support ? ["💬 Suporte"] : [])];
const Muted = ({ children }: { children: string }) => <span className="text-white/50">{children}</span>;
const Txt = ({ v, empty }: { v?: string; empty: string }) => (v ? <TgText text={fillSample(v)} /> : <Muted>{empty}</Muted>);

/** Prévia ao vivo do /start (normal, com CTA ou com os planos numa 2ª mensagem). */
export function WelcomePreview({ s, flow }: SectionProps & { flow: TgFlow }) {
  const offers = useOffers().data;
  const found = planButtons(flow, offers);
  const plans = found.length ? found : ["(seus planos aparecem aqui)"];
  const extra = extraButtons(s);
  const cta = s.welcome_cta?.text;
  const split = s.welcome_split && !cta;
  return (
    <TelegramPreview>
      <div className="self-end rounded-2xl rounded-br-md bg-[#2b5278] px-3 py-1.5 text-[13px] text-white">/start</div>
      <MediaBubble media={s.welcome_media ?? []} />
      <Bubble><Txt v={s.welcome_text} empty="Escreva a mensagem de boas-vindas…" /></Bubble>
      {cta ? <Buttons rows={[cta, ...extra]} /> : !split && <Buttons rows={[...plans, ...extra]} />}
      {(split || cta) && <>
        {cta && <div className="self-center py-1 text-[10px] text-white/40">depois de tocar no botão</div>}
        <Bubble><Txt v={s.welcome_split_text} empty="👇 Escolha seu plano:" /></Bubble>
        <Buttons rows={[...plans, ...extra]} />
      </>}
    </TelegramPreview>
  );
}

const PIX_DEFAULT = "💸 <b>{plano}</b> — {valor}\n\nCopie o código abaixo e pague no app do seu banco (PIX copia e cola):";
const PAID_DEFAULT = "✅ <b>Pagamento confirmado!</b> {plano}";
const proofOf = (s: SectionProps["s"]) => (s.social_proof?.enabled ? (s.social_proof.messages ?? []).find((m) => m.trim()) : undefined);
const PixText = ({ s }: { s: SectionProps["s"] }) => <TgText text={fillSample(s.pix_text || PIX_DEFAULT)} />;
const CODE = "00020126...5204000053039865802BR";

/** Prévia ao vivo do PIX (padrão ou compacto) e do pagamento aprovado. */
export function PaymentPreview({ s }: SectionProps) {
  const qr = s.pix_show_qr !== false;
  const compact = s.pix_layout === "compacto" && qr;
  const proof = proofOf(s);
  return (
    <TelegramPreview>
      <MediaBubble media={s.pix_media ?? []} />
      {qr && <div className="grid aspect-square w-32 place-items-center rounded-xl bg-white text-[10px] text-black">QR Code</div>}
      {compact ? (<>
        <Bubble><PixText s={s} />{"\n\n"}<span className="font-mono text-[11px]">{CODE}</span></Bubble>
        <Buttons rows={["✅ Já paguei"]} />
      </>) : (<>
        <Bubble><PixText s={s} />{!s.pix_code_separate && <>{"\n\n"}<span className="font-mono text-[11px]">{CODE}</span></>}</Bubble>
        {s.pix_code_separate && <Bubble className="font-mono text-[11px]">{CODE}</Bubble>}
        <Buttons rows={["✅ Já paguei"]} />
      </>)}
      {proof && <Bubble><TgText text={fillSample(proof)} /></Bubble>}
      <Bubble className="mt-3"><TgText text={fillSample(s.paid_text || PAID_DEFAULT)} /></Bubble>
      <Buttons rows={["🔓 Entrar no VIP Mensal"]} />
    </TelegramPreview>
  );
}
