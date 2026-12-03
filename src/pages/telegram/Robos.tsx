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
import { tgAdmin, useBots, useGateways, useSecretStatus } from "@/hooks/useTelegram";
import { useFlows } from "@/hooks/useTgPanel";
import type { TgBot } from "@/integrations/supabase/types";
import type { Field } from "@/lib/formFields";

const MODE: Field = {
  key: "mode", label: "Como usar este robô", type: "select", initial: "registro",
  options: [{ value: "registro", label: "Só registro — o robô continua em outro sistema (ex.: SharkBot)" }, { value: "ativo", label: "Vender pelo Superflow — o Superflow responde no robô" }],
  help: "O Telegram só deixa um sistema responder por robô. Em \"Vender pelo Superflow\", o robô sai do outro sistema na hora.",
};
const SWITCH_WARNING = "Ao vender pelo Superflow, este robô para de funcionar em qualquer outro sistema (SharkBot, etc.) a partir de agora. Continuar?";

/** Grava o robô e, se o modo mudou, liga/desliga o webhook pelo servidor. */
function useSaveBot() {
  const m = useCrmMutations("bots");
  const qc = useQueryClient();
  const save = async (editing: TgBot | null, v: Record<string, unknown>) => {
    const { mode, ...rest } = v;
    const before = editing?.mode ?? "registro";
    if (mode === "ativo" && before !== "ativo" && !window.confirm(SWITCH_WARNING)) return false;
    const id = await m.save.mutateAsync(editing ? { id: editing.id, ...rest } : { ...rest, mode: "registro" });
    if (mode !== before) {
      await tgAdmin({ action: "set_mode", bot_id: editing?.id ?? id, mode: mode as "ativo" | "registro" }).catch((e: Error) => toast.error(e.message));
    }
    await qc.invalidateQueries({ queryKey: ["crm"] });
  };
  return { save, pending: m.save.isPending, remove: (id: string) => m.remove.mutate(id) };
}

function BotForm({ editing, onClose }: { editing: TgBot | null; onClose: () => void }) {
  const gateways = useGateways().data ?? [];
  const flows = useFlows().data ?? [];
  const sb = useSaveBot();
  const fields: Field[] = [
    { key: "name", label: "Nome interno", required: true, placeholder: "Bot de vendas VIP" },
    MODE,
    { key: "default_flow_id", label: "Fluxo", type: "ref", refs: flows.map((f) => ({ id: f.id, name: f.name })), placeholder: "Escolha o fluxo", help: "Só vale em \"Vender pelo Superflow\". O fluxo define a mensagem de boas-vindas, os planos e a renovação." },
    { key: "gateway_id", label: "Gateway padrão", type: "ref", refs: gateways.map((g) => ({ id: g.id, name: g.name })), placeholder: "O primeiro ativo", help: "A oferta pode usar outro; se nenhuma escolher, vale este." },
  ];
  return (
    <InlineForm open onOpenChange={(o) => !o && onClose()} title={editing ? `Editar ${editing.name}` : "Novo robô"} fields={fields}
      initial={editing && { ...editing, mode: editing.mode ?? "registro" }} pending={sb.pending} className="mb-4"
      onSubmit={(v) => sb.save(editing, v)} onDelete={editing ? () => sb.remove(editing.id) : undefined} />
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
        description="Cadastre seus robôs. Em \"Vender pelo Superflow\" ele mostra os planos do fluxo, gera o PIX e entrega o acesso. Em \"Só registro\" fica guardado aqui sem mexer no sistema onde roda hoje (ex.: SharkBot). O token fica no cofre do banco."
        actions={edit === null && <Button onClick={() => setEdit("new")}><Plus className="size-4" />Novo robô</Button>} />
      {edit === "new" && form}
      <EditableGrid items={list} editingId={editing?.id} form={form} loading={bots.isLoading} creating={edit !== null}
        empty={<EmptyState icon={Bot} title="Cadastre o seu robô de vendas" description="Crie um bot novo no @BotFather, cadastre aqui e cole o token."
          action={<Button onClick={() => setEdit("new")}><Plus className="size-4" />Novo robô</Button>} />}
        render={(b) => <BotCard bot={b} hasToken={!!secrets?.bots[b.id]?.token} onEdit={() => setEdit(b)} />} />
    </div>
  );
}
