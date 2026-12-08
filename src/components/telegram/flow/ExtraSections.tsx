import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useOffers, brl } from "@/hooks/useTelegram";
import { fillSample } from "@/lib/tgPreview";
import type { TgFlow } from "@/integrations/supabase/types";
import { Card } from "./Fields";
import { Bubble, Buttons, MediaBubble, TelegramPreview, TgText } from "./Preview";
import type { SectionProps } from "./SettingsSections";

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

/** Botões do /start na prévia: menu (só nomes) ou planos com preço, mais o combo. */
function welcomeRows(s: SectionProps["s"], found: string[]) {
  const menu = s.menu?.enabled ? (s.menu.items ?? []).filter((i) => i.text).map((i) => i.text) : [];
  const combo = s.combo?.enabled ? [s.combo.button_text || "🎁 Monte seu combo"] : [];
  if (menu.length) return [...menu, ...combo];
  return [...combo, ...(found.length ? found : ["(seus planos aparecem aqui)"])];
}

/** Prévia ao vivo do /start (normal, com CTA ou com os planos numa 2ª mensagem). */
export function WelcomePreview({ s, flow }: SectionProps & { flow: TgFlow }) {
  const offers = useOffers().data;
  const plans = welcomeRows(s, planButtons(flow, offers));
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
const STEPS_DEFAULT = "✅ <b>Como realizar o pagamento:</b>\n\n1. Abra o aplicativo do seu banco.\n2. Selecione a opção \"Pagar\" ou \"PIX\".\n3. Escolha \"PIX Copia e Cola\".\n4. Cole o código abaixo e finalize o pagamento com segurança.";
const PixText = ({ s }: { s: SectionProps["s"] }) => <TgText text={fillSample(s.pix_text || ((s.pix_layout ?? "passos") === "passos" ? STEPS_DEFAULT : PIX_DEFAULT))} />;

/** PIX em passo a passo: QR com legenda, como pagar, "copie o código", código e botões. */
function PixSteps({ s }: { s: SectionProps["s"] }) {
  const help = s.pix_help_text !== "-" && (s.support || s.pix_help_url);
  return (<>
    {s.pix_show_qr !== false && <div className="flex w-40 shrink-0 flex-col overflow-hidden rounded-xl bg-[#182533]"><div className="grid h-36 w-40 shrink-0 place-items-center bg-white text-[10px] text-black">QR Code</div><p className="px-2 py-1 text-[11px] text-white">{s.pix_qr_caption || "Escaneie o QR Code para pagar"}</p></div>}
    <Bubble><PixText s={s} /></Bubble>
    <Bubble>{s.pix_copy_label || "Copie o código abaixo:"}</Bubble>
    <Bubble className="font-mono text-[11px] text-sky-300">{CODE}</Bubble>
    <Bubble><TgText text={fillSample(s.pix_cta || "Após efetuar o pagamento, clique no botão abaixo ⤵️")} /></Bubble>
    <Buttons rows={[s.pix_check_text || "✅ Verificar status", s.pix_copy_text || "📋 Copiar código", ...(help ? [s.pix_help_text || "❓ Problemas com o PIX? Fale com o suporte"] : [])]} />
  </>);
}
const CODE = "00020126...5204000053039865802BR";

/** Prévia ao vivo do PIX (padrão ou compacto) e do pagamento aprovado. */
export function PaymentPreview({ s }: SectionProps) {
  const qr = s.pix_show_qr !== false;
  const steps = (s.pix_layout ?? "passos") === "passos";
  const compact = s.pix_layout === "compacto" && qr;
  const proof = proofOf(s);
  return (
    <TelegramPreview>
      <MediaBubble media={s.pix_media ?? []} />
      {qr && !steps && <div className="grid aspect-square w-32 place-items-center rounded-xl bg-white text-[10px] text-black">QR Code</div>}
      {steps ? <PixSteps s={s} /> : compact ? (<>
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
