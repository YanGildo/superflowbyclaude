import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCircle2, CloudUpload, HelpCircle, Loader2, RefreshCw, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { tgAdmin, useBots, useVipGroups } from "@/hooks/useTelegram";
import { useCacheStatus, useImportCache, type CacheResult } from "@/hooks/useTgCache";
import type { TgBot, TgFlow, VipGroup } from "@/integrations/supabase/types";
import { Card } from "./Fields";
import type { SectionProps } from "./SettingsSections";

const canPost = (g?: VipGroup) => !!g && (g.can_post || (g.kind === "grupo" && g.bot_is_admin));
const botName = (b: TgBot) => (b.username ? `@${b.username}` : b.name);

/** Um grupo/canal por chat (o mesmo grupo aparece uma vez por robô). Pode postar = algum robô do fluxo pode. */
function useChats(flow: TgFlow) {
  const groups = useVipGroups().data ?? [];
  const bots = (useBots().data ?? []).filter((b) => b.default_flow_id === flow.id);
  const ids = new Set(bots.map((b) => b.id));
  const byChat = new Map<number, VipGroup[]>();
  for (const g of groups) byChat.set(g.chat_id, [...(byChat.get(g.chat_id) ?? []), g]);
  const chats = [...byChat.values()].map((rows) => {
    const mine = rows.filter((r) => ids.has(r.bot_id));
    return { rep: mine[0] ?? rows[0], rows, ok: mine.some(canPost) };
  });
  return { chats, bots };
}

function BotStatus({ bots, rows }: { bots: TgBot[]; rows: VipGroup[] }) {
  if (!bots.length) return <p className="text-xs text-muted-foreground">Nenhum robô ligado a este fluxo ainda.</p>;
  return (
    <ul className="space-y-0.5 text-xs">
      {bots.map((b) => {
        const ok = canPost(rows.find((r) => r.bot_id === b.id));
        return (
          <li key={b.id} className={ok ? "flex items-center gap-1 text-success" : "flex items-center gap-1 text-warning"}>
            {ok ? <CheckCircle2 className="size-3.5" /> : <TriangleAlert className="size-3.5" />}
            {botName(b)} {ok ? "pode postar" : "não é admin aqui (coloque como admin com permissão de postar)"}
          </li>
        );
      })}
    </ul>
  );
}

function CacheLine({ st }: { st: CacheResult }) {
  if (!st.robos) return <p className="text-warning">O robô ainda não pode postar neste canal. Coloque-o como administrador com permissão de postar e toque em atualizar (↻).</p>;
  return (
    <p className="flex items-center gap-1 font-medium text-success">
      <CheckCircle2 className="size-3.5" />Canal de cache identificado. {st.faltam ? <>Faltam <b>{st.faltam}</b> de {st.total * st.robos} mídias lá.</> : <>Todas as {st.total} mídias já estão lá.</>}
    </p>
  );
}

function CacheBox({ flow }: { flow: TgFlow }) {
  const status = useCacheStatus(flow.id, true);
  const imp = useImportCache(flow.id);
  const st = status.data;
  const ready = (st?.robos ?? 0) > 0;
  const left = st?.faltam ?? 0;
  return (
    <div className="space-y-1.5 rounded-md border bg-muted/30 p-2.5 text-xs">
      {st && <CacheLine st={st} />}
      {ready && left > 0 && (
        <Button type="button" size="sm" disabled={imp.busy} onClick={() => void imp.run()}>
          {imp.busy ? <Loader2 className="size-4 animate-spin" /> : <CloudUpload className="size-4" />}{imp.busy ? `Importando… ${imp.done} enviadas` : `Importar as ${left} mídias agora`}
        </Button>
      )}
      {!imp.busy && imp.done > 0 && <p className="text-success">{imp.done} mídias enviadas para o canal.</p>}
      {imp.errors.map((f) => <p key={f} className="text-destructive">{f}</p>)}
      <p className="text-muted-foreground">Vai como arquivo de verdade: vídeo sem recompressão (até 50 MB) e foto na maior qualidade que o Telegram aceita para foto. Depois disso, toda mídia nova que você salvar no fluxo ou no quadro vai sozinha em até 1 minuto.</p>
    </div>
  );
}

/** Canal de notificações (aviso de cada venda + cache das mídias) e @ do suporte — igual ao topo da aba Bots da SharkBot. */
export function NotifyCard({ s, set, flow }: SectionProps & { flow: TgFlow }) {
  const { chats, bots } = useChats(flow);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const current = chats.find((c) => c.rows.some((r) => r.id === s.notify_group_id));
  const refresh = async () => {
    setBusy(true);
    await Promise.all(bots.map((b) => tgAdmin({ action: "refresh_groups", bot_id: b.id }).catch((e: Error) => toast.error(`${botName(b)}: ${e.message}`))));
    await qc.invalidateQueries({ queryKey: ["crm"] });
    setBusy(false);
  };
  return (
    <Card title="Canal de notificações e cache + suporte" description="É o mesmo canal para as duas coisas: recebe o aviso completo de cada venda e guarda as mídias do fluxo (grupo de cache). Com ele, fotos e vídeos saem direto do Telegram, na hora, em vez de baixar do Superflow.">
      <div className="space-y-1.5">
        <Label htmlFor="notify" className="flex items-center gap-1.5"><Bell className="size-4 text-warning" />Canal de notificações e cache <span className="text-xs font-normal text-muted-foreground">(recomendado)</span></Label>
        <div className="flex gap-2">
          <select id="notify" value={current?.rows.find((r) => r.id === s.notify_group_id)?.id ?? ""} onChange={(e) => set({ notify_group_id: e.target.value || null })} className="h-9 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm">
            <option value="">Não usar</option>
            {chats.map((c) => <option key={c.rep.chat_id} value={c.rep.id}>{c.rep.title} {c.ok ? "— ✓ pode postar" : "— ⚠ robô sem permissão"}</option>)}
          </select>
          <Button type="button" size="icon" variant="outline" className="size-9 shrink-0" aria-label="Atualizar permissões dos grupos" title="Atualizar permissões" disabled={busy} onClick={refresh}>
            <RefreshCw className={busy ? "size-4 animate-spin" : "size-4"} />
          </Button>
        </div>
        {!chats.length && <p className="text-xs text-muted-foreground">Coloque o robô como administrador num grupo ou canal seu: ele aparece aqui sozinho.</p>}
        {current && <BotStatus bots={bots} rows={current.rows} />}
        {current && <CacheBox flow={flow} />}
      </div>
      <div className="space-y-1 border-t pt-3">
        <Label htmlFor="support" className="flex items-center gap-1.5"><HelpCircle className="size-4 text-primary" />@ Suporte <span className="text-xs font-normal text-muted-foreground">(opcional)</span></Label>
        <Input id="support" value={s.support ?? ""} onChange={(e) => set({ support: e.target.value.replace(/[^\w@]/g, "").slice(0, 33) })} placeholder="@seu_suporte" className="h-9" />
        <p className="text-xs text-muted-foreground">Vira o botão 💬 Suporte no /start.</p>
      </div>
    </Card>
  );
}
