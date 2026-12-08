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

/** Opções do PIX: layout, QR, código separado, confirmação e mídias. */
export function PixOptionsCard({ s, set, wsId }: SectionProps) {
  return (
    <Card title="Como o PIX aparece" description="Ajuste a mensagem do PIX. A prévia ao lado mostra o resultado.">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>Layout</span>
        {(["padrao", "compacto"] as const).map((l) => (
          <button key={l} type="button" aria-pressed={(s.pix_layout ?? "padrao") === l} onClick={() => set({ pix_layout: l })}
            className={`rounded-full border px-3 py-1 ${(s.pix_layout ?? "padrao") === l ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
            {l === "padrao" ? "Padrão (QR + mensagem)" : "Compacto (tudo numa mensagem)"}
          </button>
        ))}
      </div>
      <Toggle checked={s.pix_show_qr !== false} onChange={(c) => set({ pix_show_qr: c })}>Mostrar a imagem do QR Code</Toggle>
      <Toggle checked={!!s.pix_code_separate} onChange={(c) => set({ pix_code_separate: c })}>Código copia e cola numa mensagem separada (mais fácil de copiar no celular)</Toggle>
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
