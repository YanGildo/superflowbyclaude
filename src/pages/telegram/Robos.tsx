import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Bot, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/common/PageHeader";
import { EditableGrid } from "@/components/common/EditableGrid";
import { InlineForm } from "@/components/common/InlineForm";
import { BotCard } from "@/components/telegram/BotCard";
import { useCrmMutations } from "@/hooks/useCrm";
import { botApi, tgAdmin, type BotMode, useBots, useGateways, useSecretStatus } from "@/hooks/useTelegram";
import { useFlows } from "@/hooks/useTgPanel";
import { useScope } from "@/hooks/useScope";
import type { TgBot } from "@/integrations/supabase/types";
import type { Field } from "@/lib/formFields";

const MODE: Field = {
  key: "mode", label: "Como usar este robô", type: "select", initial: "registro",
  options: [{ value: "registro", label: "Só registro — o robô continua em outro sistema (ex.: SharkBot)" }, { value: "ativo", label: "Vender pelo Superflow — o Superflow responde no robô" }, { value: "externo", label: "Robô próprio — feito por mim fora do Superflow, manda os dados por API" }],
  help: "O Telegram só deixa um sistema responder por robô. Em \"Vender pelo Superflow\", o robô sai do outro sistema na hora. Em \"Robô próprio\", seu código continua respondendo e manda leads, cliques e vendas para cá com uma chave.",
};
const SWITCH_WARNING = "Ao vender pelo Superflow, este robô para de funcionar em qualquer outro sistema (SharkBot, etc.) a partir de agora. Continuar?";

const createdMsg = (mode: BotMode, u: string) => ({
  ativo: `@${u} conectado e vendendo pelo Superflow`, externo: `@${u} cadastrado como robô próprio: gere a chave no cartão dele`, registro: `@${u} cadastrado (só registro)`,
})[mode];

/** Robô próprio sem token: só o nome e o @ (os dados chegam pela chave de integração). */
async function createExternal(base: { workspace_id: string; business_id: string | null; name: string }, username: string) {
  const r = await botApi<{ username: string }>({ action: "create_external", ...base, username });
  toast.success(`${r.username} cadastrado como robô próprio: gere a chave no cartão dele`);
}

/** Robô novo: o servidor confere o token, cria o robô e guarda o token no cofre de uma vez. Editar: grava e liga/desliga o webhook se o modo mudou. */
function useSaveBot() {
  const m = useCrmMutations("bots");
  const qc = useQueryClient();
  const scope = useScope();
  const [busy, setBusy] = useState(false);
  const create = async (v: Record<string, unknown>) => {
    const token = String(v.token ?? "").trim();
    const mode = v.mode as BotMode;
    const base = { workspace_id: scope.wsId as string, business_id: scope.businessIdForNew ?? null, name: (v.name as string) ?? "" };
    if (!token && mode !== "externo") throw new Error("Cole o token do BotFather (só o \"Robô próprio\" pode ficar sem token).");
    if (!token) return createExternal(base, (v.username as string) ?? "");
    const r = await tgAdmin<{ id: string; username: string }>({
      action: "create_bot", ...base, token, mode: mode === "ativo" ? "ativo" : "registro",
      default_flow_id: v.default_flow_id as string | null, gateway_id: v.gateway_id as string | null,
    });
    if (mode === "externo") await botApi({ action: "set_external", bot_id: r.id });
    toast.success(createdMsg(mode, r.username));
  };
  const update = async (editing: TgBot, v: Record<string, unknown>) => {
    const { mode, ...rest } = v;
    await m.save.mutateAsync({ id: editing.id, ...rest });
    if (mode === (editing.mode ?? "registro")) return;
    const change = mode === "externo" ? botApi({ action: "set_external", bot_id: editing.id }) : tgAdmin({ action: "set_mode", bot_id: editing.id, mode: mode as "ativo" | "registro" });
    await change.catch((e: Error) => toast.error(e.message));
  };
  const save = async (editing: TgBot | null, v: Record<string, unknown>) => {
    // Robô já cadastrado mudando para "Vender pelo Superflow": confirma (ele sai do outro sistema).
    if (editing && v.mode === "ativo" && (editing.mode ?? "registro") !== "ativo" && !window.confirm(SWITCH_WARNING)) return false;
    setBusy(true);
    try {
      if (editing) await update(editing, v); else await create(v);
    } finally {
      setBusy(false);
    }
    await qc.invalidateQueries({ queryKey: ["crm"] });
  };
  return { save, pending: busy || m.save.isPending };
}

const TOKEN: Field = {
  key: "token", label: "Token do BotFather", placeholder: "123456789:AA...",
  help: "No Telegram: @BotFather › /newbot › copie o token. O Superflow confere o token, pega o @ e o nome do bot sozinho, e guarda o token no cofre. Robô próprio: opcional.",
};
const USERNAME: Field = { key: "username", label: "@ do robô (robô próprio sem token)", placeholder: "@MeuBot", help: "Só se escolher \"Robô próprio\" e não colar o token." };

function BotForm({ editing, onClose }: { editing: TgBot | null; onClose: () => void }) {
  const gateways = useGateways().data ?? [];
  const flows = useFlows().data ?? [];
  const sb = useSaveBot();
  const name: Field = editing
    ? { key: "name", label: "Nome no Superflow", required: true, placeholder: "Bot de vendas VIP" }
    : { key: "name", label: "Nome no Superflow (opcional)", placeholder: "Em branco: usa o nome do bot no Telegram" };
  const fields: Field[] = [
    ...(editing ? [] : [TOKEN]), name, ...(editing ? [] : [USERNAME]),
    MODE,
    { key: "default_flow_id", label: "Fluxo", type: "ref", refs: flows.map((f) => ({ id: f.id, name: f.name })), placeholder: "Escolha o fluxo", help: "Só vale em \"Vender pelo Superflow\". O fluxo define a mensagem de boas-vindas, os planos e a renovação." },
    { key: "gateway_id", label: "Gateway padrão", type: "ref", refs: gateways.map((g) => ({ id: g.id, name: g.name })), placeholder: "O primeiro ativo", help: "A oferta pode usar outro; se nenhuma escolher, vale este." },
  ];
  return (
    <InlineForm open onOpenChange={(o) => !o && onClose()} title={editing ? `Editar ${editing.name}` : "Novo robô"} fields={fields}
      initial={editing ? { ...editing, mode: editing.mode ?? "registro" } : { mode: "ativo" }} pending={sb.pending} className="mb-4"
      onSubmit={(v) => sb.save(editing, v)} />
  );
}

/** Robôs de venda: cadastro, token do BotFather (vai para o cofre) e boas-vindas. */
export default function Robos() {
  const bots = useBots();
  const secrets = useSecretStatus().data;
  const [edit, setEdit] = useState<TgBot | null | "new">(null);
  const editing = edit === "new" ? null : edit;
  const list = bots.data ?? [];
  const form = edit !== null && <BotForm key={editing?.id ?? "new"} editing={editing} onClose={() => setEdit(null)} />;
  return (
    <div>
      <PageHeader eyebrow="Telegram" title="Meus robôs"
        description="Cadastre seus robôs. Em “Vender pelo Superflow” ele mostra os planos do fluxo, gera o PIX e entrega o acesso. Em “Só registro” fica guardado aqui sem mexer no sistema onde roda hoje (ex.: SharkBot). Em “Robô próprio” (feito por você fora do Superflow) ele manda leads, cliques e vendas para cá com uma chave. O token fica no cofre do banco."
        actions={edit === null && <Button onClick={() => setEdit("new")}><Plus className="size-4" />Novo robô</Button>} />
      {edit === "new" && form}
      <EditableGrid items={list} editingId={editing?.id} form={form} loading={bots.isLoading} creating={edit !== null}
        empty={<EmptyState icon={Bot} title="Cadastre o seu robô de vendas" description="Crie um bot novo no @BotFather, cadastre aqui e cole o token."
          action={<Button onClick={() => setEdit("new")}><Plus className="size-4" />Novo robô</Button>} />}
        render={(b) => <BotCard bot={b} hasToken={!!secrets?.bots[b.id]?.token} onEdit={() => setEdit(b)} />} />
    </div>
  );
}
