import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { EmojiInput } from "@/components/common/Emoji";
import { useOffers } from "@/hooks/useTelegram";
import type { TgFlow, TgMenuItem } from "@/integrations/supabase/types";
import { brl } from "@/lib/format";
import { shortId } from "@/lib/tgBoard";
import { Card, MediaList, MessageField } from "./Fields";
import { OfferTag } from "@/components/telegram/OfferTag";
import type { SectionProps } from "./SettingsSections";

type ItemProps = { item: TgMenuItem; i: number; total: number; wsId: string; flow: TgFlow; put: (p: Partial<TgMenuItem>) => void; move: (d: -1 | 1) => void; remove: () => void; comboOn: boolean };

function PlanChecks({ item, flow, put }: Pick<ItemProps, "item" | "flow" | "put">) {
  const offers = (useOffers().data ?? []).filter((o) => o.flow_id === flow.id && ["plano", "pack"].includes(o.role ?? "plano") && o.active);
  const ids = item.offer_ids ?? [];
  return (
    <fieldset className="space-y-1 rounded-md border p-2">
      <legend className="px-1 text-xs font-medium">Planos desta tela (aqui aparece o preço)</legend>
      {offers.map((o) => (
        <label key={o.id} className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-primary" checked={ids.includes(o.id)} onChange={() => put({ offer_ids: ids.includes(o.id) ? ids.filter((x) => x !== o.id) : [...ids, o.id] })} />
          <OfferTag tag={o.tag} />{o.name} · {brl(Number(o.price))}
        </label>
      ))}
      {!offers.length && <p className="text-xs text-muted-foreground">Crie os planos na aba Planos.</p>}
      <p className="text-[11px] text-muted-foreground">Sem plano marcado, a tela só mostra o texto e a mídia (bom para avisos ou suporte).</p>
    </fieldset>
  );
}

function MenuItemCard(p: ItemProps) {
  const { item, i, total, wsId, put } = p;
  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="flex items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground">Botão {i + 1}</span>
        <div className="ml-auto flex gap-1">
          <Button type="button" size="icon" variant="ghost" className="size-7" aria-label="Subir" disabled={i === 0} onClick={() => p.move(-1)}><ArrowUp className="size-3.5" /></Button>
          <Button type="button" size="icon" variant="ghost" className="size-7" aria-label="Descer" disabled={i === total - 1} onClick={() => p.move(1)}><ArrowDown className="size-3.5" /></Button>
          <Button type="button" size="icon" variant="ghost" className="size-7" aria-label="Remover botão" onClick={p.remove}><Trash2 className="size-3.5" /></Button>
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor={`mn-${item.id}`}>Texto do botão (sem preço)</Label>
        <EmojiInput id={`mn-${item.id}`} value={item.text} onValue={(v) => put({ text: v })} placeholder="💎 Acervo VIP" />
      </div>
      <div className="space-y-1">
        <Label>Criativo da tela</Label>
        <MediaList wsId={wsId} value={item.media ?? []} onChange={(m) => put({ media: m })} />
      </div>
      <MessageField id={`mn-msg-${item.id}`} label="Copy da tela" value={item.message ?? ""} onChange={(v) => put({ message: v })} vars={["nome", "saudacao"]}
        placeholder="🔥 Acesso único e vitalício ao VIP… Escolha abaixo 👇" rows={4} />
      <PlanChecks {...p} />
      <label className="flex items-center gap-2 text-sm"><Switch checked={item.list_plans === true} onCheckedChange={(v) => put({ list_plans: v })} />Listar os planos também no texto (além dos botões)</label>
      <label className="flex items-center gap-2 text-sm">
        <Switch checked={item.combo !== false} onCheckedChange={(v) => put({ combo: v })} disabled={!p.comboOn} />
        Mostrar o botão de combo nesta tela {!p.comboOn && <span className="text-xs text-muted-foreground">(ligue o combo na aba Planos)</span>}
      </label>
    </div>
  );
}

/** Menu de botões do /start: só os nomes (sem preço); cada botão abre a sua tela com criativo, copy e os planos dele. */
export function MenuCard({ s, set, wsId, flow }: SectionProps & { flow: TgFlow }) {
  const menu = s.menu ?? {};
  const items = menu.items ?? [];
  const save = (next: TgMenuItem[]) => set({ menu: { ...menu, items: next } });
  const put = (i: number) => (p: Partial<TgMenuItem>) => save(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const move = (i: number) => (d: -1 | 1) => { const n = [...items]; [n[i], n[i + d]] = [n[i + d], n[i]]; save(n); };
  return (
    <Card title="Menu de botões" description="No /start aparecem só os nomes (ex.: 💎 Acervo VIP, 🔥 VIP2), sem preço. Ao tocar, o robô manda a tela daquele item: criativo, copy e os planos dele com preço, mais o botão de combo. Só os botões de plano geram PIX.">
      <label className="flex items-center gap-2 text-sm"><Switch checked={!!menu.enabled} onCheckedChange={(v) => set({ menu: { ...menu, enabled: v } })} />Usar menu de botões no lugar da lista de planos</label>
      {menu.enabled && (
        <div className="space-y-3">
          {items.map((it, i) => <MenuItemCard key={it.id} item={it} i={i} total={items.length} wsId={wsId} flow={flow} put={put(i)} move={move(i)} remove={() => save(items.filter((_, j) => j !== i))} comboOn={!!s.combo?.enabled} />)}
          <Button type="button" size="sm" variant="outline" onClick={() => save([...items, { id: shortId(), text: `🔥 VIP ${items.length + 1}`, offer_ids: [], combo: true }])}><Plus className="size-4" />Adicionar botão</Button>
          <p className="text-xs text-muted-foreground">Na tela de cada item já vai um botão &quot;↩️ Voltar&quot; para o menu. O combo também continua no /start se estiver ligado na aba Planos.</p>
        </div>
      )}
    </Card>
  );
}
