import { Input } from "@/components/ui/input";
import { EmojiInput } from "@/components/common/Emoji";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Card, MediaList, MessageField } from "./Fields";
import type { SectionProps } from "./SettingsSections";

function Toggle({ checked, onChange, children }: { checked: boolean; onChange: (c: boolean) => void; children: React.ReactNode }) {
  return <label className="flex items-center gap-2 text-sm"><Switch checked={checked} onCheckedChange={onChange} />{children}</label>;
}

/** Boas-vindas: botão de chamada (CTA) e mensagem secundária com os botões. */
export function WelcomeButtonsCard({ s, set }: SectionProps) {
  const cta = s.welcome_cta ?? {};
  const ctaOn = cta.text !== undefined;
  return (
    <Card title="Como os planos aparecem" description="Escolha se os botões dos planos vêm junto com o texto, numa 2ª mensagem ou atrás de um botão de chamada.">
      <Toggle checked={ctaOn} onChange={(c) => set({ welcome_cta: c ? { text: "🔥 QUERO ENTRAR", url: "" } : undefined })}>
        Botão de chamada (CTA): mostra 1 botão; ao tocar, aparecem os planos
      </Toggle>
      {ctaOn && (
        <div className="grid gap-3 pl-11 sm:grid-cols-2">
          <div className="space-y-1"><Label htmlFor="cta-text">Texto do botão</Label>
            <EmojiInput id="cta-text" value={cta.text ?? ""} maxLength={60} onValue={(v) => set({ welcome_cta: { ...cta, text: v } })} /></div>
          <div className="space-y-1"><Label htmlFor="cta-url">Link (opcional)</Label>
            <Input id="cta-url" value={cta.url ?? ""} placeholder="vazio = abre os planos" onChange={(e) => set({ welcome_cta: { ...cta, url: e.target.value.trim() } })} className="h-9" />
            <p className="text-xs text-muted-foreground">Com link, o botão abre o site em vez dos planos.</p></div>
        </div>
      )}
      <Toggle checked={s.list_plans === true} onChange={(c) => set({ list_plans: c })}>Listar os planos também no texto (desligado = só nos botões, com nome e preço)</Toggle>
      <Toggle checked={!!s.welcome_split} onChange={(c) => set({ welcome_split: c })}>Mensagem secundária: os planos vêm numa 2ª mensagem, logo abaixo</Toggle>
      {(s.welcome_split || ctaOn) && (
        <div className="pl-11">
          <MessageField id="split" label="Texto da mensagem com os planos" value={s.welcome_split_text ?? ""} onChange={(v) => set({ welcome_split_text: v })} vars={["saudacao"]} placeholder="👇 Escolha seu plano:" rows={2} />
        </div>
      )}
    </Card>
  );
}

/** Entrega padrão: vale para planos sem grupo e sem entrega própria. */
export function DefaultDeliveryCard({ s, set, wsId }: SectionProps) {
  const d = s.default_delivery ?? {};
  return (
    <Card title="Entrega padrão" description="Enviada depois do pagamento quando o plano não libera nenhum grupo e não tem entrega própria. Vai protegida (não dá para encaminhar nem salvar).">
      <MediaList wsId={wsId} value={d.media ?? []} onChange={(v) => set({ default_delivery: { ...d, media: v } })} />
      <MessageField id="defdel" label="Mensagem" value={d.text ?? ""} onChange={(v) => set({ default_delivery: { ...d, text: v } })} vars={["nome", "plano", "saudacao"]}
        placeholder="✅ Aqui está seu acesso ao <b>{plano}</b>: https://…" rows={3} />
    </Card>
  );
}

const LAYOUTS = [
  { id: "passos", label: "Passo a passo (QR, como pagar, código e botões)" },
  { id: "padrao", label: "Padrão (QR + mensagem)" },
  { id: "compacto", label: "Compacto (tudo numa mensagem)" },
] as const;

/** Textos do PIX em passo a passo (igual à SharkBot). Vazio = texto padrão. */
function PixStepsFields({ s, set }: Pick<SectionProps, "s" | "set">) {
  const f = (key: keyof SectionProps["s"], label: string, ph: string) => (
    <div key={key as string} className="space-y-1">
      <Label htmlFor={`pix-${key as string}`}>{label}</Label>
      <EmojiInput id={`pix-${key as string}`} value={String(s[key] ?? "")} onValue={(v) => set({ [key]: v || undefined })} placeholder={ph} />
    </div>
  );
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {f("pix_qr_caption", "Legenda do QR Code", "Escaneie o QR Code para pagar")}
      {f("pix_copy_label", "Antes do código", "Copie o código abaixo:")}
      {f("pix_cta", "Acima dos botões", "Após efetuar o pagamento, clique no botão abaixo ⤵️")}
      {f("pix_check_text", "Botão de conferir", "✅ Verificar status")}
      {f("pix_copy_text", "Botão de copiar (copia o código na hora)", "📋 Copiar código")}
      {f("pix_help_text", "Botão de ajuda (escreva - para esconder)", "❓ Problemas com o PIX? Fale com o suporte")}
      <div className="space-y-1 sm:col-span-2">
        <Label htmlFor="pix-help-url">Link do botão de ajuda (vazio = @ de suporte do fluxo)</Label>
        <Input id="pix-help-url" value={s.pix_help_url ?? ""} onChange={(e) => set({ pix_help_url: e.target.value.trim() || undefined })} placeholder="https://t.me/seu_suporte" className="h-9" />
      </div>
    </div>
  );
}

/** Opções do PIX: layout, QR, código separado, confirmação e mídias. */
export function PixOptionsCard({ s, set, wsId }: SectionProps) {
  const layout = s.pix_layout ?? "passos";
  return (
    <Card title="Como o PIX aparece" description="Ajuste a mensagem do PIX. A prévia ao lado mostra o resultado.">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>Layout</span>
        {LAYOUTS.map((l) => (
          <button key={l.id} type="button" aria-pressed={layout === l.id} onClick={() => set({ pix_layout: l.id })}
            className={`rounded-full border px-3 py-1 ${layout === l.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}>{l.label}</button>
        ))}
      </div>
      {layout === "passos" && <PixStepsFields s={s} set={set} />}
      <Toggle checked={s.pix_show_qr !== false} onChange={(c) => set({ pix_show_qr: c })}>Mostrar a imagem do QR Code</Toggle>
      {layout === "padrao" && <Toggle checked={!!s.pix_code_separate} onChange={(c) => set({ pix_code_separate: c })}>Código copia e cola numa mensagem separada (mais fácil de copiar no celular)</Toggle>}
      <Toggle checked={!!s.pix_confirm} onChange={(c) => set({ pix_confirm: c })}>Confirmar o plano antes de gerar o PIX</Toggle>
      <div className="pt-1"><MediaList wsId={wsId} value={s.pix_media ?? []} onChange={(v) => set({ pix_media: v })} /></div>
    </Card>
  );
}

/** Prova social: mensagem sorteada depois do PIX. */
export function SocialProofCard({ s, set }: SectionProps) {
  const sp = s.social_proof ?? {};
  const text = (sp.messages ?? []).join("\n");
  return (
    <Card title="Prova social" description="Depois do PIX, o robô manda uma destas mensagens, sorteada. {nome} vira um nome qualquer. Uma mensagem por linha.">
      <Toggle checked={!!sp.enabled} onChange={(c) => set({ social_proof: { ...sp, enabled: c } })}>{sp.enabled ? "Ligada" : "Desligada"}</Toggle>
      {sp.enabled && (
        <Textarea rows={4} value={text} aria-label="Mensagens de prova social" onChange={(e) => set({ social_proof: { ...sp, messages: e.target.value.split("\n").slice(0, 20) } })}
          placeholder={"🔥 {nome} acabou de entrar no {plano}\n✅ Mais 3 pessoas compraram na última hora"} />
      )}
    </Card>
  );
}

/** Assinatura: mídias que vão junto com o aviso de renovação. */
export function RenewMediaCard({ s, set, wsId }: SectionProps) {
  return (
    <Card title="Mídias do aviso de renovação" description="Vão antes da mensagem de renovação (até 3).">
      <MediaList wsId={wsId} value={s.renew_media ?? []} onChange={(v) => set({ renew_media: v })} />
    </Card>
  );
}
