import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { KeyRound, Landmark, Pencil, Plus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, PageHeader } from "@/components/common/PageHeader";
import { FormDialog } from "@/components/personal/FormDialog";
import { Pill, SecretDialog, Steps } from "@/components/telegram/Bits";
import { useCrmMutations } from "@/hooks/useCrm";
import { tgAdmin, useGateways, useSecretStatus } from "@/hooks/useTelegram";
import type { TgGateway } from "@/integrations/supabase/types";
import type { Field } from "@/lib/formFields";

const FIELDS: Field[] = [
  { key: "name", label: "Nome", required: true, initial: "NXGate" },
  { key: "provider", label: "Empresa", type: "select", options: [{ value: "nxgate", label: "NXGate (PIX)" }], initial: "nxgate", half: true },
  { key: "sandbox", label: "Ambiente", type: "select", options: [{ value: "false", label: "Produção (dinheiro real)" }, { value: "true", label: "Teste (sandbox)" }], initial: "false", half: true },
  { key: "fee_fixed", label: "Taxa fixa por venda (R$)", type: "number", half: true, initial: "0" },
  { key: "fee_percent", label: "Taxa (%)", type: "number", half: true, initial: "0", help: "Só para calcular o lucro líquido." },
];

type Keys = { key: boolean; hmac: boolean } | undefined;

function KeyPills({ g, keys }: { g: TgGateway; keys: Keys }) {
  return (
    <div className="flex flex-wrap gap-1">
      {!g.active && <Pill tone="muted">Desligado</Pill>}
      <Pill tone={keys?.key ? "good" : "warn"}>{keys?.key ? "Chave salva" : "Falta a chave"}</Pill>
      <Pill tone={keys?.hmac ? "good" : "muted"}>{keys?.hmac ? "Assinatura ligada" : "Sem assinatura"}</Pill>
    </div>
  );
}

function KeysDialog({ g, keys, open, setOpen }: { g: TgGateway; keys: Keys; open: boolean; setOpen: (o: boolean) => void }) {
  const qc = useQueryClient();
  const saved = !!keys?.key;
  return (
    <SecretDialog open={open} onOpenChange={setOpen} title={`Chaves da ${g.name}`}
      description={<Steps items={[
        <>Entre no painel da NXGate → <b>API</b>.</>,
        <>Copie a <b>chave de API</b> (começa com <code>nx_live_</code>; no ambiente de teste, <code>nxg_test_</code>).</>,
        <>Copie também o <b>Segredo de assinatura de webhook (HMAC)</b>.</>,
        "Cole abaixo. As chaves vão para o cofre do banco e não aparecem mais em lugar nenhum. Deixe em branco o que não quiser trocar.",
      ]} />}
      fields={[
        { key: "api_key", label: "Chave de API", placeholder: saved ? "(salva — cole só para trocar)" : "nx_live_...", required: !saved },
        { key: "hmac", label: "Segredo de assinatura do webhook (HMAC)", placeholder: keys?.hmac ? "(salvo — cole só para trocar)" : "opcional, recomendado" },
      ]}
      onSubmit={async (v) => {
        await tgAdmin({ action: "save_gateway_keys", gateway_id: g.id, api_key: v.api_key?.trim() || undefined, hmac: v.hmac?.trim() || undefined });
        toast.success("Chaves guardadas no cofre");
        await qc.invalidateQueries({ queryKey: ["crm", "tg-secrets"] });
      }} />
  );
}

function GatewayCard({ g, keys, onEdit }: { g: TgGateway; keys: Keys; onEdit: () => void }) {
  const [open, setOpen] = useState(false);
  const [testing, setTesting] = useState(false);
  const saved = !!keys?.key;
  const test = async () => {
    setTesting(true);
    try {
      const r = await tgAdmin<{ ok: boolean; message: string }>({ action: "test_gateway", gateway_id: g.id });
      if (r.ok) toast.success(r.message); else toast.error(r.message);
    } catch (e) { toast.error((e as Error).message); } finally { setTesting(false); }
  };
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-heading text-base font-semibold">{g.name}</p>
          <p className="text-sm text-muted-foreground">{g.provider === "nxgate" ? "NXGate · PIX" : g.provider}{g.sandbox ? " · ambiente de teste" : ""}</p>
        </div>
        <KeyPills g={g} keys={keys} />
      </div>
      {saved && !keys?.hmac && (
        <p className="mt-2 text-xs text-muted-foreground">Sem o segredo de assinatura o sistema ainda confere cada pagamento direto na NXGate antes de liberar, mas é mais seguro salvar o segredo também.</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant={saved ? "outline" : "default"} onClick={() => setOpen(true)}><KeyRound className="size-4" />{saved ? "Trocar chaves" : "Colar chaves"}</Button>
        {saved && <Button size="sm" variant="outline" onClick={test} disabled={testing}><ShieldCheck className="size-4" />Testar chave</Button>}
        <Button size="sm" variant="ghost" onClick={onEdit}><Pencil className="size-4" />Editar</Button>
      </div>
      <KeysDialog g={g} keys={keys} open={open} setOpen={setOpen} />
    </div>
  );
}

/** Gateways de pagamento (PIX). As chaves ficam no cofre do banco. */
export default function Gateways() {
  const gq = useGateways();
  const keys = useSecretStatus().data?.gateways ?? {};
  const m = useCrmMutations("gateways");
  const [edit, setEdit] = useState<TgGateway | null | "new">(null);
  const editing = edit === "new" ? null : edit;
  const fields: Field[] = editing ? [...FIELDS, { key: "active", label: "Situação", type: "select", options: [{ value: "true", label: "Ligado" }, { value: "false", label: "Desligado" }] }] : FIELDS;
  const list = gq.data ?? [];
  return (
    <div>
      <PageHeader eyebrow="Vendas Telegram" title="Gateways"
        description="Quem gera o PIX e avisa quando foi pago. O acesso só é liberado depois que o próprio gateway confirma o pagamento."
        actions={<Button onClick={() => setEdit("new")}><Plus className="size-4" />Novo gateway</Button>} />
      {gq.isLoading ? <Skeleton className="h-40 rounded-xl" /> : !list.length ? (
        <EmptyState icon={Landmark} title="Conecte a NXGate" description="Cadastre o gateway e cole a chave de API do painel da NXGate."
          action={<Button onClick={() => setEdit("new")}><Plus className="size-4" />Novo gateway</Button>} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">{list.map((g) => <GatewayCard key={g.id} g={g} keys={keys[g.id]} onEdit={() => setEdit(g)} />)}</div>
      )}
      <FormDialog open={edit !== null} onOpenChange={(o) => !o && setEdit(null)} title={editing ? "Editar gateway" : "Novo gateway"} fields={fields}
        initial={editing ? { ...editing, sandbox: String(editing.sandbox), active: String(editing.active) } : null} pending={m.save.isPending}
        onSubmit={async (v) => {
          const row = { ...v, sandbox: v.sandbox === "true", ...(v.active != null ? { active: v.active === "true" } : {}), fee_fixed: v.fee_fixed ?? 0, fee_percent: v.fee_percent ?? 0 };
          await m.save.mutateAsync(editing ? { id: editing.id, ...row } : row);
        }}
        onDelete={editing ? () => m.remove.mutate(editing.id) : undefined} />
    </div>
  );
}
