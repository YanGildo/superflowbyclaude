import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, KeyRound, Landmark, Pencil, Plus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/common/PageHeader";
import { EditableGrid } from "@/components/common/EditableGrid";
import { InlineForm } from "@/components/common/InlineForm";
import { CopyText, Pill, SecretPanel, Steps, type SecretField } from "@/components/telegram/Bits";
import { useCrmMutations } from "@/hooks/useCrm";
import { gatewayWebhookUrl, tgAdmin, useGateways, useSecretStatus } from "@/hooks/useTelegram";
import type { TgGateway } from "@/integrations/supabase/types";
import type { Field } from "@/lib/formFields";

const PROVIDERS: Record<string, { label: string; beta?: boolean }> = {
  nxgate: { label: "NXGate · PIX" },
  syncpay: { label: "SyncPay · PIX", beta: true },
  pushinpay: { label: "PushinPay · PIX" },
  wiinpay: { label: "WiinPay · PIX", beta: true },
};
const SANDBOX = new Set(["nxgate", "pushinpay"]);

const FIELDS: Field[] = [
  { key: "name", label: "Nome", required: true, initial: "NXGate" },
  { key: "provider", label: "Empresa", type: "select", options: [
    { value: "nxgate", label: "NXGate (PIX)" }, { value: "pushinpay", label: "PushinPay (PIX)" },
    { value: "syncpay", label: "SyncPay (PIX) — beta" }, { value: "wiinpay", label: "WiinPay (PIX) — beta" },
  ], initial: "nxgate", half: true },
  { key: "sandbox", label: "Ambiente", type: "select", options: [{ value: "false", label: "Produção (dinheiro real)" }, { value: "true", label: "Teste (sandbox: NXGate e PushinPay)" }], initial: "false", half: true },
  { key: "fee_fixed", label: "Taxa fixa por venda (R$)", type: "number", half: true, initial: "0" },
  { key: "fee_percent", label: "Taxa (%)", type: "number", half: true, initial: "0", help: "Só para calcular o lucro líquido." },
];
const ACTIVE: Field = { key: "active", label: "Situação", type: "select", options: [{ value: "true", label: "Ligado" }, { value: "false", label: "Desligado" }] };
const fieldsFor = (editing: TgGateway | null): Field[] => (editing ? [...FIELDS, ACTIVE] : FIELDS);
const rowOf = (v: Record<string, unknown>) => ({
  ...v, sandbox: v.sandbox === "true" && SANDBOX.has(String(v.provider)), ...(v.active != null ? { active: v.active === "true" } : {}), fee_fixed: v.fee_fixed ?? 0, fee_percent: v.fee_percent ?? 0,
});

const initialOf = (g: TgGateway | null) => (g ? { ...g, sandbox: String(g.sandbox), active: String(g.active) } : null);

type Keys = { key: boolean; hmac: boolean } | undefined;
type Tone = "good" | "warn" | "bad" | "muted";
const ago = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");

function pillsOf(g: TgGateway, keys: Keys, first: boolean): [Tone, string][] {
  const out: [Tone, string][] = [];
  if (first) out.push(["good", "Principal"]);
  if (!g.active) out.push(["muted", "Desligado"]);
  if (PROVIDERS[g.provider]?.beta) out.push(["warn", "Beta"]);
  out.push(keys?.key ? ["good", "Chave salva"] : ["warn", "Falta a chave"]);
  if (g.provider === "nxgate") out.push(keys?.hmac ? ["good", "Assinatura ligada"] : ["muted", "Sem assinatura"]);
  return out;
}

const TOKEN_ONLY: Record<string, { where: React.ReactNode; label: string; extra?: React.ReactNode }> = {
  pushinpay: { label: "Token de API", where: <>Entre no painel da PushinPay → <b>Configurações → API</b> → gere o token.</>,
    extra: <>Se você liberou IPs para o token, libere também o servidor do Superflow (Supabase) ou deixe sem restrição.</> },
  wiinpay: { label: "Chave de API (api_key)", where: <>Entre no painel da WiinPay → <b>Integrações / API</b> → copie a chave de API.</>,
    extra: <>Integração em beta: a WiinPay não publica a documentação completa. Faça um PIX de teste antes de vender. Valor mínimo R$ 3.</> },
};

function keyForm(g: TgGateway, keys: Keys): { steps: React.ReactNode[]; fields: SecretField[] } {
  const saved = !!keys?.key;
  const keep = "(salva — cole só para trocar)";
  const simple = TOKEN_ONLY[g.provider];
  if (simple) {
    return {
      steps: [simple.where, simple.extra, "Cole abaixo. A chave vai para o cofre do banco e não aparece mais em lugar nenhum."].filter(Boolean),
      fields: [{ key: "api_key", label: simple.label, placeholder: saved ? keep : "", required: !saved }],
    };
  }
  if (g.provider === "syncpay") {
    return {
      steps: [
        <>Entre no painel da SyncPay → <b>Credenciais de API</b>.</>,
        <>Copie o <b>Client ID</b> e o <b>Client Secret</b>.</>,
        <>A SyncPay só aceita chamadas de IPs liberados. Se o teste der erro de IP, peça ao suporte deles para liberar chamadas do Supabase (servidor do Superflow).</>,
        "Cole abaixo. As chaves vão para o cofre do banco e não aparecem mais em lugar nenhum.",
      ],
      fields: [
        { key: "client_id", label: "Client ID", placeholder: saved ? keep : "", required: !saved },
        { key: "client_secret", label: "Client Secret", placeholder: saved ? keep : "", required: !saved, help: "Para trocar, cole os dois juntos." },
      ],
    };
  }
  return {
    steps: [
      <>Entre no painel da NXGate → <b>API</b>.</>,
      <>Copie a <b>chave de API</b> (começa com <code>nx_live_</code>; no ambiente de teste, <code>nxg_test_</code>).</>,
      <>Copie também o <b>Segredo de assinatura de webhook (HMAC)</b>.</>,
      "Cole abaixo. As chaves vão para o cofre do banco e não aparecem mais em lugar nenhum. Deixe em branco o que não quiser trocar.",
    ],
    fields: [
      { key: "api_key", label: "Chave de API", placeholder: saved ? keep : "nx_live_...", required: !saved },
      { key: "hmac", label: "Segredo de assinatura do webhook (HMAC)", placeholder: keys?.hmac ? "(salvo — cole só para trocar)" : "opcional, recomendado" },
    ],
  };
}

function KeysPanel({ g, keys, open, setOpen }: { g: TgGateway; keys: Keys; open: boolean; setOpen: (o: boolean) => void }) {
  const qc = useQueryClient();
  const f = keyForm(g, keys);
  const clean = (v?: string) => v?.trim() || undefined;
  return (
    <SecretPanel open={open} onOpenChange={setOpen} title={`Chaves da ${g.name}`} description={<Steps items={f.steps} />} fields={f.fields}
      onSubmit={async (v) => {
        await tgAdmin({ action: "save_gateway_keys", gateway_id: g.id, api_key: clean(v.api_key), hmac: clean(v.hmac), client_id: clean(v.client_id), client_secret: clean(v.client_secret) });
        toast.success("Chaves guardadas no cofre");
        await qc.invalidateQueries({ queryKey: ["crm", "tg-secrets"] });
      }} />
  );
}

function LastError({ g }: { g: TgGateway }) {
  if (!g.fail_count || !g.last_error) return null;
  return (
    <p className="mt-2 rounded-md bg-destructive/10 px-2 py-1.5 text-xs text-destructive">
      Falhou {g.fail_count}× seguidas (última em {ago(g.last_error_at)}): {g.last_error}. Enquanto isso, os PIX vão para o próximo gateway da lista.
    </p>
  );
}

function NotifyUrl({ id }: { id: string }) {
  return (
    <div className="mt-3 space-y-1">
      <p className="text-xs text-muted-foreground">Endereço de aviso (webhook) — o sistema já manda em cada cobrança; cole no painel do gateway se ele pedir:</p>
      <CopyText value={gatewayWebhookUrl(id)} label="Copiar endereço de aviso" />
    </div>
  );
}

type Move = { up?: () => void; down?: () => void };
function MoveButtons({ name, onMove }: { name: string; onMove?: Move }) {
  return (
    <span className="ml-auto flex gap-1">
      <Button size="sm" variant="ghost" aria-label={`Subir ${name} na ordem`} disabled={!onMove?.up} onClick={onMove?.up}><ArrowUp className="size-4" /></Button>
      <Button size="sm" variant="ghost" aria-label={`Descer ${name} na ordem`} disabled={!onMove?.down} onClick={onMove?.down}><ArrowDown className="size-4" /></Button>
    </span>
  );
}

function GatewayCard({ g, keys, first, onEdit, onMove }: { g: TgGateway; keys: Keys; first: boolean; onEdit: () => void; onMove?: Move }) {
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
          <p className="text-sm text-muted-foreground">{PROVIDERS[g.provider]?.label ?? g.provider}{g.sandbox ? " · ambiente de teste" : ""}</p>
        </div>
        <div className="flex flex-wrap gap-1">{pillsOf(g, keys, first).map(([t, l]) => <Pill key={l} tone={t}>{l}</Pill>)}</div>
      </div>
      <LastError g={g} />
      {saved && <NotifyUrl id={g.id} />}
      <div className="mt-3 flex flex-wrap gap-2">
        {!open && <Button size="sm" variant={saved ? "outline" : "default"} onClick={() => setOpen(true)}><KeyRound className="size-4" />{saved ? "Trocar chaves" : "Colar chaves"}</Button>}
        {saved && <Button size="sm" variant="outline" onClick={test} disabled={testing}><ShieldCheck className="size-4" />Testar chave</Button>}
        <Button size="sm" variant="ghost" onClick={onEdit}><Pencil className="size-4" />Editar</Button>
        <MoveButtons name={g.name} onMove={onMove} />
      </div>
      <KeysPanel g={g} keys={keys} open={open} setOpen={setOpen} />
    </div>
  );
}

function useReorder(list: TgGateway[]) {
  const m = useCrmMutations("gateways");
  const move = (i: number, j: number) => {
    const order = [...list];
    [order[i], order[j]] = [order[j], order[i]];
    order.forEach((g, k) => { if (g.priority !== k + 1) m.patch.mutate({ id: g.id, values: { priority: k + 1 } }); });
  };
  /** Botões de subir/descer de um gateway. */
  return (id: string): Move => {
    const i = list.findIndex((g) => g.id === id);
    return { up: i > 0 ? () => move(i, i - 1) : undefined, down: i < list.length - 1 ? () => move(i, i + 1) : undefined };
  };
}

const firstReadyOf = (list: TgGateway[], keys: Record<string, Keys>) => list.find((g) => g.active && keys[g.id]?.key)?.id;
const OrderHint = ({ count }: { count: number }) =>
  (count > 1 ? <p className="mb-3 text-sm text-muted-foreground">Ordem de uso: de cima para baixo. Um produto ou robô com gateway escolhido usa esse primeiro.</p> : null);

function GatewayForm({ editing, next, onClose }: { editing: TgGateway | null; next: number; onClose: () => void }) {
  const m = useCrmMutations("gateways");
  return (
    <InlineForm open onOpenChange={(o) => !o && onClose()} title={editing ? `Editar ${editing.name}` : "Novo gateway"}
      fields={fieldsFor(editing)} initial={initialOf(editing)} pending={m.save.isPending} className="mb-4"
      onSubmit={async (v) => { await m.save.mutateAsync(editing ? { id: editing.id, ...rowOf(v) } : { ...rowOf(v), priority: next }); }}
      onDelete={editing ? () => m.remove.mutate(editing.id) : undefined} />
  );
}

/** Gateways de pagamento (PIX). As chaves ficam no cofre do banco. Se o primeiro falhar, o PIX sai pelo próximo. */
export default function Gateways() {
  const gq = useGateways();
  const keys = useSecretStatus().data?.gateways ?? {};
  const [edit, setEdit] = useState<TgGateway | null | "new">(null);
  const editing = edit === "new" ? null : edit;
  const list = gq.data ?? [];
  const moves = useReorder(list);
  const firstReady = firstReadyOf(list, keys);
  const form = edit !== null && <GatewayForm key={editing?.id ?? "new"} editing={editing} next={list.length + 1} onClose={() => setEdit(null)} />;
  return (
    <div>
      <PageHeader eyebrow="Telegram" title="Gateways"
        description="Quem gera o PIX e avisa quando foi pago. O acesso só é liberado depois que o próprio gateway confirma. Com mais de um ligado, se o primeiro falhar o PIX sai automaticamente pelo próximo da lista."
        actions={edit === null && <Button onClick={() => setEdit("new")}><Plus className="size-4" />Novo gateway</Button>} />
      {edit === "new" && form}
      <OrderHint count={list.length} />
      <EditableGrid items={list} editingId={editing?.id} form={form} loading={gq.isLoading} creating={edit !== null}
        empty={<EmptyState icon={Landmark} title="Conecte um gateway" description="Cadastre a NXGate ou a SyncPay e cole as chaves de API do painel delas."
          action={<Button onClick={() => setEdit("new")}><Plus className="size-4" />Novo gateway</Button>} />}
        render={(g) => <GatewayCard g={g} keys={keys[g.id]} first={g.id === firstReady} onEdit={() => setEdit(g)} onMove={moves(g.id)} />} />
    </div>
  );
}
