import { useEffect, useState, type ReactNode } from "react";
import { ExternalLink, KeyRound, Link2, Loader2, Stethoscope, Unlink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CopyText, Pill, SecretPanel, Steps } from "@/components/telegram/Bits";
import type { BrainBot } from "@/integrations/supabase/types";
import { brainAdmin, useBrain } from "@/hooks/useBrain";

type Status = { ok: boolean; pending?: number; last_error?: string | null; reason?: string };

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-base font-semibold">{n}. {title}</h2>
        <Pill tone={done ? "good" : "warn"}>{done ? "Pronto" : "Falta"}</Pill>
      </div>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

function statusText(s: Status) {
  const base = s.ok ? "Conexão ok: o Telegram está mandando as mensagens para o Superflow." : "O robô não está recebendo as mensagens. Toque em Reconectar.";
  return base + (s.pending ? ` ${s.pending} na fila.` : "") + (s.last_error ? ` Erro do Telegram: ${s.last_error}` : "");
}

function PendingLink({ link }: { link: { code: string; url: string } }) {
  return (
    <div className="space-y-2 rounded-lg border border-primary/30 bg-muted/30 p-3">
      <Button size="sm" asChild><a href={link.url} target="_blank" rel="noreferrer"><ExternalLink className="size-4" />Abrir no Telegram e tocar em Iniciar</a></Button>
      <p className="text-xs text-muted-foreground">Ou mande esta mensagem para o robô (vale 15 minutos):</p>
      <CopyText value={`/start ${link.code}`} />
      <p className="flex items-center gap-1 text-xs text-muted-foreground"><Loader2 className="size-3 animate-spin" />Esperando você no Telegram…</p>
    </div>
  );
}

type LinkProps = { hasToken: boolean; linked: boolean; busy: boolean; link: { code: string; url: string } | null; onLink: () => void };

/** Passo 2: ligar à conta do Telegram (só ela é atendida). */
function LinkStep({ hasToken, linked, busy, link, onLink }: LinkProps) {
  const { unlink } = useBrain();
  return (
    <Step n={2} title="Ligar à sua conta do Telegram" done={linked}>
      <p className="text-sm text-muted-foreground">O robô só responde à conta que abrir o link abaixo. Qualquer outra pessoa é ignorada.</p>
      {link && !linked && <PendingLink link={link} />}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={linked ? "outline" : "default"} disabled={!hasToken || busy}
          onClick={onLink}>
          <Link2 className="size-4" />{linked ? "Ligar outra conta" : "Gerar link"}
        </Button>
        {linked && <Button size="sm" variant="outline" disabled={unlink.isPending} onClick={() => unlink.mutate()}><Unlink className="size-4" />Desligar conta</Button>}
      </div>
      {!hasToken && <p className="text-xs text-muted-foreground">Faça o passo 1 primeiro.</p>}
    </Step>
  );
}

/** Passo 1: token do @BotFather. Passo 2: ligar à sua conta do Telegram (só ela é atendida). */
export function BrainConnect({ bot }: { bot: BrainBot }) {
  const { refresh } = useBrain();
  const [tokenOpen, setTokenOpen] = useState(false);
  const [link, setLink] = useState<{ code: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const hasToken = Boolean(bot.token_secret_id);
  const linked = Boolean(bot.tg_user_id);

  // Enquanto espera o /start com o código, confere a cada 3 s se a conta já foi ligada.
  useEffect(() => {
    if (!link || linked) return;
    const t = setInterval(() => void refresh(), 3000);
    return () => clearInterval(t);
  }, [link, linked, refresh]);
  useEffect(() => { if (linked && link) { setLink(null); toast.success("Robô ligado à sua conta do Telegram"); } }, [linked, link]);

  const run = async <T,>(fn: () => Promise<T>) => {
    setBusy(true);
    try { return await fn(); } catch (e) { toast.error((e as Error).message); return null; } finally { setBusy(false); }
  };

  return (
    <div className="space-y-4">
      <Step n={1} title="Criar o robô no Telegram" done={hasToken}>
        <Steps items={[
          <>No Telegram, abra o <a className="underline" href="https://t.me/BotFather" target="_blank" rel="noreferrer">@BotFather</a> e mande <code>/newbot</code>.</>,
          "Escolha um nome (ex.: Meu cérebro) e um @ que termine em bot.",
          "Copie o token que ele mandar e cole aqui. Use um bot novo, só para isso (não o de vendas).",
        ]} />
        {bot.username && <p className="text-sm">Robô: <a className="inline-flex items-center gap-1 underline" href={`https://t.me/${bot.username}`} target="_blank" rel="noreferrer">@{bot.username}<ExternalLink className="size-3" /></a></p>}
        {bot.last_error && <p className="rounded-md bg-destructive/5 px-2 py-1.5 text-xs text-destructive">Último erro: {bot.last_error}</p>}
        {status && <p className="text-xs text-muted-foreground">{statusText(status)}</p>}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={hasToken ? "outline" : "default"} onClick={() => setTokenOpen(true)}><KeyRound className="size-4" />{hasToken ? "Trocar token" : "Colar token"}</Button>
          {hasToken && <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => setStatus(await brainAdmin<Status>({ action: "status" })))}><Stethoscope className="size-4" />Testar conexão</Button>}
          {status && !status.ok && <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => { await brainAdmin({ action: "reset_webhook" }); setStatus(null); toast.success("Reconectado"); })}>Reconectar</Button>}
        </div>
        <SecretPanel open={tokenOpen} onOpenChange={setTokenOpen} title="Token do @BotFather"
          description={<p className="text-xs text-muted-foreground">Vai direto para o cofre do banco e não aparece mais na tela.</p>}
          fields={[{ key: "token", label: "Token", placeholder: "123456789:AA…", required: true }]}
          onSubmit={async (v) => { const r = await brainAdmin<{ username: string }>({ action: "save_token", token: v.token }); toast.success(`@${r.username} conectado`); await refresh(); }} />
      </Step>

      <LinkStep hasToken={hasToken} linked={linked} busy={busy} link={link}
        onLink={() => void run(async () => setLink(await brainAdmin<{ code: string; url: string }>({ action: "link" })))} />
    </div>
  );
}
