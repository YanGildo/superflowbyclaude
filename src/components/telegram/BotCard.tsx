import { useState } from "react";
import { ExternalLink, KeyRound, Loader2, Pencil, RefreshCw, Stethoscope } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { TgBot } from "@/integrations/supabase/types";
import { tgAdmin, useTgAdmin } from "@/hooks/useTelegram";
import { Pill, SecretPanel, Steps } from "@/components/telegram/Bits";
import { RemoveBot } from "@/components/telegram/RemoveBot";
import { ExternalBot } from "@/components/telegram/ExternalBot";
import { TestCharge } from "@/components/telegram/TestCharge";

type Status = { connected: boolean; pending: number; last_error: string | null; last_error_at: string | null; mode?: string; elsewhere?: string | null };

function StatusLine({ bot, hasToken }: { bot: TgBot; hasToken: boolean }) {
  if (bot.mode === "externo") return <Pill tone={bot.last_ingest_at ? "good" : "muted"}>Robô próprio · API</Pill>;
  if (bot.mode !== "ativo") return <Pill tone="muted">Só registro</Pill>;
  if (!hasToken) return <Pill tone="warn">Falta o token</Pill>;
  if (bot.status === "erro") return <Pill tone="bad">Com erro</Pill>;
  if (bot.webhook_set_at) return <Pill tone="good">Conectado</Pill>;
  return <Pill tone="muted">Desconectado</Pill>;
}

function StatusText({ s }: { s: Status }) {
  const where = s.connected ? "O Telegram está mandando as mensagens para o Superflow."
    : s.elsewhere ? `Hoje este robô está ligado em outro sistema (${s.elsewhere}).` : "Este robô não está ligado em nenhum sistema agora.";
  return (
    <p className="mt-2 text-xs text-muted-foreground">
      {where}{s.pending ? ` ${s.pending} mensagem(ns) na fila.` : ""}{s.last_error ? ` Erro do Telegram: ${s.last_error}` : ""}
    </p>
  );
}

const TOKEN_NOTE = {
  externo: "Robô próprio: o token é opcional. Com ele, o Superflow consegue mandar mensagens (remarketing, conversa em Clientes) sem tirar o robô do seu código.",
  ativo: "Atenção: este robô está em \"Vender pelo Superflow\" — ao salvar, ele passa a responder por aqui e sai de outro sistema.",
  registro: "Este robô está como \"Só registro\": salvar o token não mexe no sistema onde ele roda hoje.",
};

function Handle({ bot }: { bot: TgBot }) {
  if (!bot.username) return <p className="text-sm text-muted-foreground">{bot.mode === "externo" ? "Sem @ cadastrado" : "Ainda sem @ (conecte o token)"}</p>;
  return (
    <p className="text-sm text-muted-foreground">
      <a className="inline-flex items-center gap-1 hover:underline" href={`https://t.me/${bot.username}`} target="_blank" rel="noreferrer">@{bot.username}<ExternalLink className="size-3" /></a>
    </p>
  );
}

function TokenButton({ bot, hasToken, onClick }: { bot: TgBot; hasToken: boolean; onClick: () => void }) {
  const ext = bot.mode === "externo";
  const label = hasToken ? "Trocar token" : ext ? "Token (opcional)" : "Conectar token";
  return <Button size="sm" variant={hasToken || ext ? "outline" : "default"} onClick={onClick}><KeyRound className="size-4" />{label}</Button>;
}

/** Um robô: conectar o token do BotFather, testar a conexão e ver o último erro. */
export function BotCard({ bot, hasToken, onEdit }: { bot: TgBot; hasToken: boolean; onEdit: () => void }) {
  const [tokenOpen, setTokenOpen] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const admin = useTgAdmin();
  const qc = useQueryClient();
  const check = async () => {
    try { setStatus(await tgAdmin<Status>({ action: "bot_status", bot_id: bot.id })); } catch (e) { toast.error((e as Error).message); }
  };
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-heading text-base font-semibold">{bot.name}</p>
          <Handle bot={bot} />
        </div>
        <StatusLine bot={bot} hasToken={hasToken} />
      </div>
      {bot.last_error && <p className="mt-2 rounded-md bg-destructive/5 px-2 py-1.5 text-xs text-destructive">Último erro: {bot.last_error}</p>}
      {bot.mode === "externo" && <ExternalBot bot={bot} />}
      {bot.mode === "registro" && <p className="mt-2 text-xs text-muted-foreground">Guardado só como registro: o Superflow não responde neste robô e não mexe no sistema onde ele roda. Para vender por aqui, toque em Editar → "Vender pelo Superflow".</p>}
      {status && <StatusText s={status} />}
      <div className="mt-3 flex flex-wrap gap-2">
        <TokenButton bot={bot} hasToken={hasToken} onClick={() => setTokenOpen(true)} />
        {hasToken && <Button size="sm" variant="outline" onClick={check}><Stethoscope className="size-4" />Testar conexão</Button>}
        {hasToken && bot.mode === "ativo" && (
          <Button size="sm" variant="outline" disabled={admin.isPending}
            onClick={() => admin.mutate({ action: "reset_webhook", bot_id: bot.id }, { onSuccess: () => { toast.success("Reconectado"); setStatus(null); } })}>
            {admin.isPending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}Reconectar
          </Button>
        )}
        {hasToken && bot.mode === "ativo" && <TestCharge botId={bot.id} />}
        <Button size="sm" variant="ghost" onClick={onEdit}><Pencil className="size-4" />Editar</Button>
        <RemoveBot bot={bot} />
      </div>
      <SecretPanel open={tokenOpen} onOpenChange={setTokenOpen} title={`Token do ${bot.name}`}
        description={<Steps items={[
          <>No Telegram, abra o <b>@BotFather</b> e mande <code>/newbot</code> (use um bot novo, só para vendas).</>,
          "Escolha o nome e o @ do bot. O BotFather responde com o token.",
          "Copie o token e cole abaixo. Ele vai direto para o cofre do banco: ninguém consegue ler depois, nem aqui.",
          TOKEN_NOTE[bot.mode ?? "registro"],
        ]} />}
        fields={[{ key: "token", label: "Token do BotFather", placeholder: "123456789:AA...", required: true }]}
        onSubmit={async (v) => {
          const r = await tgAdmin<{ username: string; mode?: string }>({ action: "save_bot_token", bot_id: bot.id, token: v.token.trim() });
          toast.success(r.mode === "ativo" ? `Conectado como @${r.username}` : `Token guardado (@${r.username}) — só registro`);
          await qc.invalidateQueries({ queryKey: ["crm"] });
        }} />
    </div>
  );
}
