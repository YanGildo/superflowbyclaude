import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Bot, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/common/PageHeader";
import { EditableGrid } from "@/components/common/EditableGrid";
import { InlineForm } from "@/components/common/InlineForm";
import { BotCard } from "@/components/telegram/BotCard";
import { useCrmMutations } from "@/hooks/useCrm";
import { useBots, useGateways, useSecretStatus } from "@/hooks/useTelegram";
import { useFlows } from "@/hooks/useTgPanel";
import type { TgBot } from "@/integrations/supabase/types";
import type { Field } from "@/lib/formFields";

/** Robôs de venda: cadastro, token do BotFather (vai para o cofre) e boas-vindas. */
export default function Robos() {
  const bots = useBots();
  const gateways = useGateways().data ?? [];
  const secrets = useSecretStatus().data;
  const flows = useFlows().data ?? [];
  const m = useCrmMutations("bots");
  const qc = useQueryClient();
  const [edit, setEdit] = useState<TgBot | null | "new">(null);
  const editing = edit === "new" ? null : edit;
  const fields: Field[] = [
    { key: "name", label: "Nome interno", required: true, placeholder: "Bot de vendas VIP" },
    { key: "default_flow_id", label: "Fluxo", type: "ref", refs: flows.map((f) => ({ id: f.id, name: f.name })), placeholder: "Escolha o fluxo", help: "O fluxo define a mensagem de boas-vindas, os planos e a renovação. Crie em Fluxos." },
    { key: "gateway_id", label: "Gateway padrão", type: "ref", refs: gateways.map((g) => ({ id: g.id, name: g.name })), placeholder: "O primeiro ativo", help: "A oferta pode usar outro; se nenhuma escolher, vale este." },
  ];
  const list = bots.data ?? [];
  const form = (
    <InlineForm key={editing?.id ?? "new"} open={edit !== null} onOpenChange={(o) => !o && setEdit(null)} title={editing ? `Editar ${editing.name}` : "Novo robô"} fields={fields}
      initial={editing} pending={m.save.isPending} className="mb-4"
      onSubmit={async (v) => { await m.save.mutateAsync(editing ? { id: editing.id, ...v } : v); await qc.invalidateQueries({ queryKey: ["crm", "tg-secrets"] }); }}
      onDelete={editing ? () => m.remove.mutate(editing.id) : undefined} />
  );
  return (
    <div>
      <PageHeader eyebrow="Telegram" title="Meus robôs"
        description="O bot que conversa com o cliente, mostra os planos do fluxo, gera o PIX e entrega o acesso. O token fica guardado no cofre do banco."
        actions={edit === null && <Button onClick={() => setEdit("new")}><Plus className="size-4" />Novo robô</Button>} />
      {edit === "new" && form}
      <EditableGrid items={list} editingId={editing?.id} form={form} loading={bots.isLoading} creating={edit !== null}
        empty={<EmptyState icon={Bot} title="Cadastre o seu robô de vendas" description="Crie um bot novo no @BotFather, cadastre aqui e cole o token."
          action={<Button onClick={() => setEdit("new")}><Plus className="size-4" />Novo robô</Button>} />}
        render={(b) => <BotCard bot={b} hasToken={!!secrets?.bots[b.id]?.token} onEdit={() => setEdit(b)} />} />
    </div>
  );
}
