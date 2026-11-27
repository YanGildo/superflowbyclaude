import { useState } from "react";
import { ExternalLink, KeyRound, Loader2, Pencil, RefreshCw, Stethoscope } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { TgBot } from "@/integrations/supabase/types";
import { tgAdmin, useTgAdmin } from "@/hooks/useTelegram";
import { Pill, SecretDialog, Steps } from "@/components/telegram/Bits";

type Status = { connected: boolean; pending: number; last_error: string | null; last_error_at: string | null };

function StatusLine({ bot, hasToken }: { bot: TgBot; hasToken: boolean }) {
  if (!hasToken) return <Pill tone="warn">Falta o token</Pill>;
  if (bot.status === "erro") return <Pill tone="bad">Com erro</Pill>;
  if (bot.webhook_set_at) return <Pill tone="good">Conectado</Pill>;
  return <Pill tone="muted">Desconectado</Pill>;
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
          <p className="text-sm text-muted-foreground">
            {bot.username ? <a className="inline-flex items-center gap-1 hover:underline" href={`https://t.me/${bot.username}`} target="_blank" rel="noreferrer">@{bot.username}<ExternalLink className="size-3" /></a> : "Ainda sem @ (conecte o token)"}
          </p>
        </div>
        <StatusLine bot={bot} hasToken={hasToken} />
      </div>
      {bot.last_error && <p className="mt-2 rounded-md bg-destructive/5 px-2 py-1.5 text-xs text-destructive">Último erro: {bot.last_error}</p>}
      {status && (
        <p className="mt-2 text-xs text-muted-foreground">
          {status.connected ? "O Telegram está mandando as mensagens para o Superflow." : "O Telegram NÃO está apontando para o Superflow — use Reconectar."}
          {status.pending ? ` ${status.pending} mensagem(ns) na fila.` : ""}
          {status.last_error ? ` Erro do Telegram: ${status.last_error}` : ""}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant={hasToken ? "outline" : "default"} onClick={() => setTokenOpen(true)}><KeyRound className="size-4" />{hasToken ? "Trocar token" : "Conectar token"}</Button>
        {hasToken && <Button size="sm" variant="outline" onClick={check}><Stethoscope className="size-4" />Testar conexão</Button>}
        {hasToken && (
          <Button size="sm" variant="outline" disabled={admin.isPending}
            onClick={() => admin.mutate({ action: "reset_webhook", bot_id: bot.id }, { onSuccess: () => { toast.success("Reconectado"); setStatus(null); } })}>
            {admin.isPending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}Reconectar
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onEdit}><Pencil className="size-4" />Editar</Button>
      </div>
      <SecretDialog open={tokenOpen} onOpenChange={setTokenOpen} title={`Token do ${bot.name}`}
        description={<Steps items={[
          <>No Telegram, abra o <b>@BotFather</b> e mande <code>/newbot</code> (use um bot novo, só para vendas).</>,
          "Escolha o nome e o @ do bot. O BotFather responde com o token.",
          "Copie o token e cole abaixo. Ele vai direto para o cofre do banco: ninguém consegue ler depois, nem aqui.",
        ]} />}
        fields={[{ key: "token", label: "Token do BotFather", placeholder: "123456789:AA...", required: true }]}
        onSubmit={async (v) => {
          const r = await tgAdmin<{ username: string }>({ action: "save_bot_token", bot_id: bot.id, token: v.token.trim() });
          toast.success(`Conectado como @${r.username}`);
          await qc.invalidateQueries({ queryKey: ["crm"] });
        }} />
    </div>
  );
}
