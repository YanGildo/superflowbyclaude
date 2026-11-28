import { useState } from "react";
import { Crown, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, PageHeader } from "@/components/common/PageHeader";
import { Pill, Steps } from "@/components/telegram/Bits";
import { SectionTabs } from "@/components/personal/Bits";
import { PostForm, PostList, WelcomeEditor } from "@/components/telegram/GroupPosts";
import { useScope } from "@/hooks/useScope";
import { useActiveSubs, useBots, useTgAdmin, useVipGroups } from "@/hooks/useTelegram";
import type { VipGroup } from "@/integrations/supabase/types";

function GroupsTabInner({ loading, list, bots, subs }: { loading: boolean; list: VipGroup[]; bots: { id: string; name: string; username: string | null }[]; subs: { vip_group_id: string | null }[] }) {
  return (
    <>
      <div className="mb-5 rounded-xl border bg-card p-4">
        <p className="mb-2 text-sm font-medium">Como adicionar um grupo ou canal</p>
        <Steps items={[
          "Abra o grupo (ou canal) VIP no Telegram → Administradores → Adicionar administrador.",
          <>Procure o @ do seu robô e marque <b>Convidar usuários via link</b> e <b>Banir usuários</b> (para a remoção automática, que vem na próxima etapa).</>,
          "Salve. Em alguns segundos ele aparece nesta lista. Depois, escolha em Ofertas quais grupos cada oferta libera.",
        ]} />
      </div>
      {loading ? <Skeleton className="h-32 rounded-xl" /> : !list.length ? (
        <EmptyState icon={Crown} title="Nenhum grupo ainda" description="Adicione o robô como administrador no grupo/canal VIP." />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          {list.map((g) => {
            const bot = bots.find((b) => b.id === g.bot_id);
            const n = subs.filter((s) => s.vip_group_id === g.id).length;
            return (
              <div key={g.id} className="flex flex-wrap items-center gap-3 border-b px-4 py-3 last:border-0">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{g.title}</p>
                  <p className="text-xs text-muted-foreground">{g.kind === "canal" ? "Canal" : "Grupo"} · {bot ? `@${bot.username ?? bot.name}` : "—"} · {n} {n === 1 ? "acesso ativo" : "acessos ativos"}</p>
                </div>
                <Rights g={g} />
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

function Rights({ g }: { g: VipGroup }) {
  if (!g.bot_is_admin) return <Pill tone="bad">Bot não é admin</Pill>;
  if (!g.can_invite) return <Pill tone="warn">Sem permissão de convidar</Pill>;
  return <Pill tone="good">Pronto para vender</Pill>;
}

/** Grupos e canais VIP: aparecem sozinhos quando o robô vira admin. */
export default function GruposVip() {
  const gq = useVipGroups();
  const bots = useBots().data ?? [];
  const subs = useActiveSubs().data ?? [];
  const admin = useTgAdmin();
  const list = gq.data ?? [];
  const scope = useScope();
  const [tab, setTab] = useState("grupos");
  const refresh = async () => {
    for (const b of bots.filter((x) => x.telegram_bot_id)) await admin.mutateAsync({ action: "refresh_groups", bot_id: b.id });
    toast.success("Permissões conferidas no Telegram");
  };
  return (
    <div>
      <PageHeader eyebrow="Telegram" title="Meus grupos"
        description="Onde o cliente entra depois de pagar. Cada convite vale para 1 pessoa e expira em 24 horas."
        actions={<Button variant="outline" onClick={refresh} disabled={admin.isPending || !bots.length}>{admin.isPending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}Conferir permissões</Button>} />
      <SectionTabs label="Meus grupos" tab={tab} go={setTab} tabs={[{ id: "grupos", label: "Grupos" }, { id: "postar", label: "Enviar / agendar" }, { id: "posts", label: "Postagens" }, { id: "boas-vindas", label: "Boas-vindas" }]} />
      {tab === "postar" && <PostForm groups={list} wsId={scope.wsId as string} />}
      {tab === "posts" && <PostList groups={list} />}
      {tab === "boas-vindas" && <WelcomeEditor groups={list} />}
      {tab === "grupos" && <GroupsTabInner loading={gq.isLoading} list={list} bots={bots} subs={subs} />}
    </div>
  );
}
