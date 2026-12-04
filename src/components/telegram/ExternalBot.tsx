import { useState } from "react";
import { BookOpen, KeyRound, Loader2, Unplug } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import type { TgBot } from "@/integrations/supabase/types";
import { tgAdmin } from "@/hooks/useTelegram";
import { useExternalStats, type ExternalStats } from "@/hooks/useTgBots";
import { CopyText, Pill } from "@/components/telegram/Bits";
import { brl } from "@/lib/format";

const ENDPOINT = `${import.meta.env.VITE_SUPABASE_URL as string}/functions/v1/telegram/ingest`;

const EXAMPLE = `POST ${ENDPOINT}
Authorization: Bearer SUA_CHAVE
Content-Type: application/json

{ "eventos": [
  { "tipo": "perfil", "nome": "Meu bot", "versao": "1.0", "recursos": ["leads", "vendas", "cliques"] },
  { "tipo": "lead", "user_id": 123456789, "first_name": "Ana", "username": "ana", "origem": "insta01" },
  { "tipo": "clique", "user_id": 123456789, "botao": "Ver planos", "etapa": "boas-vindas" },
  { "tipo": "venda", "id": "pedido-981", "user_id": 123456789, "valor": 19.90, "status": "gerado", "produto": "VIP Mensal" },
  { "tipo": "venda", "id": "pedido-981", "user_id": 123456789, "valor": 19.90, "status": "pago" },
  { "tipo": "evento", "user_id": 123456789, "nome": "pediu_suporte", "dados": { "assunto": "acesso" } }
] }`;

const PYTHON = `import requests  # chame no seu bot sempre que algo acontecer
def superflow(*eventos):
    requests.post("${ENDPOINT}",
        headers={"Authorization": "Bearer " + SUA_CHAVE},
        json={"eventos": list(eventos)}, timeout=5)

superflow({"tipo": "lead", "user_id": user.id, "first_name": user.first_name, "origem": start_param})`;

const ago = (iso: string | null | undefined) => {
  if (!iso) return "nunca";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "agora";
  if (m < 60) return `há ${m} min`;
  return m < 1440 ? `há ${Math.round(m / 60)} h` : new Date(iso).toLocaleDateString("pt-BR");
};

/** Mostra só o que o robô realmente manda (ou disse que manda no "perfil"). */
function Numbers({ s, recursos }: { s: ExternalStats; recursos: string[] }) {
  const has = (k: string, n: number) => n > 0 || recursos.includes(k);
  const items: [string, string][] = [["Leads", String(s.leads)]];
  if (has("cliques", s.cliques)) items.push(["Cliques", String(s.cliques)]);
  if (has("vendas", s.pix)) items.push(["Pedidos", String(s.pix)], ["Pagos", String(s.pagos)], ["Receita", brl(s.receita)]);
  if (has("eventos", s.eventos)) items.push(["Eventos", String(s.eventos)]);
  return (
    <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
      {items.map(([k, v]) => (
        <div key={k} className="rounded-lg bg-muted/50 px-2 py-1.5">
          <p className="text-[11px] text-muted-foreground">{k}</p>
          <p className="text-sm font-semibold tabular-nums">{v}</p>
        </div>
      ))}
    </div>
  );
}

function KeyBox({ bot }: { bot: TgBot }) {
  const qc = useQueryClient();
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (action: "api_key" | "revoke_api_key") => {
    if (action === "api_key" && bot.api_key_prefix && !window.confirm("A chave atual para de funcionar na hora. Seu robô precisa usar a nova. Gerar outra?")) return;
    setBusy(true);
    try {
      const r = await tgAdmin<{ key?: string }>({ action, bot_id: bot.id });
      setKey(r.key ?? null);
      if (action === "revoke_api_key") toast.success("Chave desligada: o robô não consegue mais mandar dados");
      await qc.invalidateQueries({ queryKey: ["crm"] });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="mt-3 space-y-2">
      {key && (
        <div className="space-y-1 rounded-lg border border-warning/40 bg-warning/5 p-2">
          <p className="text-xs font-medium">Copie agora: esta chave não aparece de novo. Guarde nas variáveis de ambiente do seu robô, nunca no código.</p>
          <CopyText value={key} />
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        {bot.api_key_prefix ? <>Chave ativa ({bot.api_key_prefix}…) · último envio {ago(bot.last_ingest_at)}</> : "Sem chave: gere uma para o seu robô mandar os dados."}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={bot.api_key_prefix ? "outline" : "default"} disabled={busy} onClick={() => run("api_key")}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}{bot.api_key_prefix ? "Gerar nova chave" : "Gerar chave de integração"}
        </Button>
        {bot.api_key_prefix && <Button size="sm" variant="ghost" disabled={busy} onClick={() => run("revoke_api_key")}><Unplug className="size-4" />Desligar chave</Button>}
      </div>
    </div>
  );
}

function HowTo() {
  return (
    <details className="mt-3 rounded-lg border p-2 text-xs">
      <summary className="flex cursor-pointer items-center gap-1.5 font-medium"><BookOpen className="size-3.5" />Como o seu robô manda os dados</summary>
      <div className="mt-2 space-y-2 text-muted-foreground">
        <p>Endereço:</p>
        <CopyText value={ENDPOINT} />
        <p>Mande um evento ou uma lista (até 500 por envio, 120 envios por minuto). Tipos: <b>perfil</b> (o que o robô faz), <b>lead</b>, <b>clique</b>, <b>venda</b> (status gerado, pago, expirado, reembolsado), <b>bloqueou</b> e <b>evento</b> (qualquer nome). A venda com o mesmo <code>id</code> nunca conta duas vezes. O Superflow só registra: quem cobra e entrega o acesso é o seu robô.</p>
        <pre className="overflow-x-auto rounded bg-muted p-2 text-[11px] leading-relaxed text-foreground">{EXAMPLE}</pre>
        <p>Exemplo em Python:</p>
        <pre className="overflow-x-auto rounded bg-muted p-2 text-[11px] leading-relaxed text-foreground">{PYTHON}</pre>
      </div>
    </details>
  );
}

/** Robô próprio (feito fora do Superflow): números que ele mandou, o que ele faz, chave e instruções. */
export function ExternalBot({ bot }: { bot: TgBot }) {
  const stats = useExternalStats(bot.id).data;
  const caps = bot.capabilities ?? {};
  const recursos = caps.recursos ?? [];
  return (
    <div className="mt-2">
      <p className="text-xs text-muted-foreground">
        Robô próprio: roda no seu código, fora do Superflow. O Superflow não responde nele nem mexe no Telegram — só recebe os dados que ele manda e mostra no painel, no dashboard e em Clientes.
      </p>
      {(recursos.length > 0 || caps.versao) && (
        <div className="mt-2 flex flex-wrap items-center gap-1">
          {caps.versao && <Pill tone="muted">v{caps.versao}</Pill>}
          {recursos.map((r) => <Pill key={r} tone="good">{r}</Pill>)}
        </div>
      )}
      {caps.descricao && <p className="mt-1 text-xs">{caps.descricao}</p>}
      {stats && <Numbers s={stats} recursos={recursos} />}
      <KeyBox bot={bot} />
      <HowTo />
    </div>
  );
}
