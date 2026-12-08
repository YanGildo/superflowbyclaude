import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { TgFlowSettings } from "@/integrations/supabase/types";
import { Card, MediaList, MessageField } from "./Fields";

export interface SectionProps { s: TgFlowSettings; set: (p: Partial<TgFlowSettings>) => void; wsId: string }

export function WelcomeSection({ s, set, wsId }: SectionProps) {
  const links = s.welcome_links ?? [];
  return (
    <div className="space-y-4">
      <Card title="Mídias" description="Aparecem antes do texto (até 3: imagem, vídeo ou áudio). Duas ou mais imagens/vídeos viram um álbum.">
        <MediaList wsId={wsId} value={s.welcome_media ?? []} onChange={(v) => set({ welcome_media: v })} />
      </Card>
      <Card title="Mensagem de boas-vindas" description="Enviada no /start. Os botões dos planos aparecem logo abaixo.">
        <MessageField id="welcome" label="Texto" value={s.welcome_text ?? ""} onChange={(v) => set({ welcome_text: v })}
          vars={["nome", "saudacao", "bot.nome", "bot.username"]} placeholder={"Olá, {nome}! 👋\nEscolha uma opção abaixo para liberar seu acesso:"} rows={10} />
      </Card>
      <Card title="Botões de link" description="Até 3 botões que abrem um link (prévia, canal, suporte), abaixo dos planos.">
        {links.map((l, i) => (
          <div key={i} className="flex flex-wrap gap-2">
            <Input value={l.text} onChange={(e) => set({ welcome_links: links.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} placeholder="Texto do botão" className="h-9 w-48" aria-label="Texto do botão" />
            <Input value={l.url} onChange={(e) => set({ welcome_links: links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })} placeholder="https://t.me/…" className="h-9 min-w-[200px] flex-1" aria-label="Link do botão" />
            <Button type="button" size="sm" variant="ghost" aria-label="Remover botão" onClick={() => set({ welcome_links: links.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></Button>
          </div>
        ))}
        {links.length < 3 && <Button type="button" size="sm" variant="outline" onClick={() => set({ welcome_links: [...links, { text: "", url: "" }] })}><Plus className="size-4" />Adicionar botão</Button>}
      </Card>
    </div>
  );
}

export function PaymentSection({ s, set }: SectionProps) {
  return (
    <div className="space-y-4">
      <Card title="PIX gerado" description="A mensagem de &quot;como pagar&quot;. No passo a passo, o QR Code vem antes e o código (toque para copiar) e os botões Verificar status, Copiar código e Suporte vêm depois. Vazio = texto padrão.">
        <MessageField id="pix" label="Como pagar" value={s.pix_text ?? ""} onChange={(v) => set({ pix_text: v })}
          vars={["nome", "plano", "valor", "saudacao"]} placeholder={"✅ <b>Como realizar o pagamento:</b>\n\n1. Abra o aplicativo do seu banco.\n2. Selecione \"Pagar\" ou \"PIX\".\n3. Escolha \"PIX Copia e Cola\".\n4. Cole o código abaixo."} rows={6} />
      </Card>
      <Card title="Pagamento aprovado" description="Enviado quando o gateway confirma. Os botões de convite de cada grupo vêm logo abaixo.">
        <MessageField id="paid" label="Texto" value={s.paid_text ?? ""} onChange={(v) => set({ paid_text: v })}
          vars={["nome", "plano", "valor", "saudacao"]} placeholder="✅ <b>Pagamento confirmado!</b> {plano}" rows={4} />
      </Card>
    </div>
  );
}

const DAYS = [14, 7, 5, 3, 2, 1, 0];

export function RenewSection({ s, set }: SectionProps) {
  const days = s.renew_days ?? [3, 1, 0];
  return (
    <div className="space-y-4">
      <Card title="Avisos antes de vencer" description="O robô manda a mensagem com os planos de renovação nos dias marcados (uma vez por dia).">
        <div className="flex flex-wrap gap-3">
          {DAYS.map((d) => (
            <label key={d} className="flex items-center gap-1.5 text-sm">
              <Checkbox checked={days.includes(d)} onCheckedChange={(c) => set({ renew_days: c ? [...days, d].sort((a, b) => b - a) : days.filter((x) => x !== d) })} />
              {d === 0 ? "No dia" : d === 1 ? "1 dia antes" : `${d} dias antes`}
            </label>
          ))}
        </div>
        <MessageField id="renew" label="Mensagem de renovação" value={s.renew_text ?? ""} onChange={(v) => set({ renew_text: v })}
          vars={["nome", "plano", "dias", "data_expiracao", "saudacao"]} placeholder="⏰ {nome}, seu acesso ao <b>{plano}</b> vence em {dias} dia(s) ({data_expiracao}). Renove agora para não perder:" rows={4} />
        <div className="flex items-center gap-2">
          <Label htmlFor="disc">Desconto na renovação (%)</Label>
          <Input id="disc" type="number" min={0} max={90} value={s.renew_discount ?? 0} onChange={(e) => set({ renew_discount: Math.min(90, Math.max(0, Number(e.target.value) || 0)) })} className="h-9 w-24" />
        </div>
      </Card>
      <Card title="Quando vencer">
        <MessageField id="expire" label="Mensagem quando vencer" value={s.expire_text ?? ""} onChange={(v) => set({ expire_text: v })}
          vars={["nome", "plano", "saudacao"]} placeholder="Seu acesso ao <b>{plano}</b> venceu. Quando quiser voltar, é só escolher um plano:" rows={3} />
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={s.kick_on_expire !== false} onCheckedChange={(c) => set({ kick_on_expire: c })} />
          Tirar do grupo/canal quando vencer (pode entrar de novo se pagar)
        </label>
      </Card>
    </div>
  );
}
