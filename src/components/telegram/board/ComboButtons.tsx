// Combo / order bump: texto do botão de cada item (o preço continua vindo da etiqueta/plano: use {valor}).
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmojiInput } from "@/components/common/Emoji";
import { useOffers } from "@/hooks/useTelegram";
import type { TgBoardData } from "@/lib/tgBoard";

type P = { data: TgBoardData; set: (p: Partial<TgBoardData>) => void };

export function ComboButtons({ data, set }: P) {
  const offers = useOffers().data ?? [];
  const items = (data.offer_ids ?? []).map((id) => offers.find((o) => o.id === id)).filter(Boolean) as typeof offers;
  if (!items.length) return null;
  const pb = data.plan_buttons ?? {};
  const put = (id: string, text: string) => set({ plan_buttons: { ...pb, [id]: { ...pb[id], text: text || undefined } } });
  return (
    <fieldset className="space-y-2 rounded-md border p-2">
      <legend className="px-1 text-xs font-medium">Texto dos botões</legend>
      <p className="text-[11px] text-muted-foreground">Use {"{valor}"} para o preço (vem do plano, você não precisa mudar). Vazio = nome do plano · preço.</p>
      {items.map((o) => (
        <div key={o.id} className="space-y-1">
          <Label htmlFor={`cb-${o.id}`} className="text-xs text-muted-foreground">{o.name}</Label>
          <EmojiInput id={`cb-${o.id}`} value={pb[o.id]?.text ?? ""} onValue={(v) => put(o.id, v)} placeholder={`${o.name} · {valor}`} />
        </div>
      ))}
      {data.preview_eye && (
        <div className="space-y-1">
          <Label htmlFor="cb-btn" className="text-xs">Botão da prévia 👁</Label>
          <Input id="cb-btn" value={data.preview_btn ?? ""} onChange={(e) => set({ preview_btn: e.target.value || undefined })} placeholder="👁 Toque aqui para ver a prévia" className="h-9" />
          <Label htmlFor="cb-ask" className="text-xs">Pergunta</Label>
          <Input id="cb-ask" value={data.preview_ask ?? ""} onChange={(e) => set({ preview_ask: e.target.value || undefined })} placeholder="Qual prévia você quer ver?" className="h-9" />
          <Label htmlFor="cb-back" className="text-xs">Botão de voltar</Label>
          <Input id="cb-back" value={data.preview_back ?? ""} onChange={(e) => set({ preview_back: e.target.value || undefined })} placeholder="↩️ Voltar" className="h-9" />
        </div>
      )}
    </fieldset>
  );
}
