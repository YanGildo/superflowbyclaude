// Geral › Segundo cérebro: robô de Telegram só seu (anotação, tarefa, lembrete, gasto, agenda, pendentes e resumo diário).
// Tudo na própria página, por abas: colar o token, ligar à sua conta, escolher o resumo e conferir a conexão.
import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { Brain, CheckCircle2, Circle, ExternalLink, Loader2, RefreshCw, Send, Unlink } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  brainAdmin, saveBrainSettings, unlinkBrain, useBrainBot, useBrainBusinesses, useRefreshBrain, type BrainStatus,
} from "@/hooks/useCerebro";
import type { BrainBot } from "@/integrations/supabase/types";

const TABS = ["ligar", "resumo", "como-usar"] as const;
type Tab = (typeof TABS)[number];

/** Roda uma ação mostrando "carregando" e o erro da função, se houver. */
function useRun() {
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (id: string, fn: () => Promise<unknown>, okMsg?: string) => {
    setBusy(id);
    try {
      await fn();
      if (okMsg) toast.success(okMsg);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  return { busy, run };
}

function Step({ done, title, children }: { done: boolean; title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-4">
      <p className="mb-2 flex items-center gap-2 font-medium">
        {done ? <CheckCircle2 className="size-4 text-success" /> : <Circle className="size-4 text-muted-foreground" />}{title}
      </p>
      <div className="space-y-3 text-sm">{children}</div>
    </section>
  );
}

function TokenStep({ bot }: { bot: BrainBot | null }) {
  const [token, setToken] = useState("");
  const [change, setChange] = useState(false);
  const { busy, run } = useRun();
  const refresh = useRefreshBrain();
  const has = !!bot?.username;
  const save = () => run("token", async () => {
    const r = await brainAdmin<{ username: string }>({ action: "save_token", token });
    setToken("");
    setChange(false);
    await refresh();
    toast.success(`@${r.username} ligado ao Segundo cérebro`);
  });
  return (
    <Step done={has} title="1. Criar o bot e colar o token">
      {has && !change ? (
        <div className="flex flex-wrap items-center gap-2">
          <span>Bot: <b>@{bot?.username}</b></span>
          <Button size="sm" variant="ghost" onClick={() => setChange(true)}>Trocar de bot</Button>
        </div>
      ) : (
        <>
          <p className="text-muted-foreground">
            No Telegram, abra o <b>@BotFather</b> → <b>/newbot</b> → escolha um nome → copie o token. Use um bot novo, só para isso
            (não pode ser o mesmo robô de vendas).
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[260px] flex-1 space-y-1">
              <Label htmlFor="cb-token" className="text-xs">Token do BotFather</Label>
              <Input id="cb-token" type="password" autoComplete="off" placeholder="123456789:AA..." value={token} onChange={(e) => setToken(e.target.value)} />
            </div>
            <Button onClick={() => void save()} disabled={!token.trim() || busy === "token"}>
              {busy === "token" && <Loader2 className="size-4 animate-spin" />}Salvar token
            </Button>
            {change && <Button variant="ghost" onClick={() => setChange(false)}>Cancelar</Button>}
          </div>
          <p className="text-xs text-muted-foreground">O token vai direto para o cofre do banco. O Superflow confere o token, pega o @ do bot e liga tudo sozinho.</p>
        </>
      )}
    </Step>
  );
}

function LinkStep({ bot }: { bot: BrainBot | null }) {
  const [link, setLink] = useState<{ url: string; code: string } | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);
  const { busy, run } = useRun();
  const refresh = useRefreshBrain();
  const linked = !!bot?.chat_id;
  // Enquanto o link está aberto, confere a cada 4 s se a pessoa já tocou em Iniciar.
  useEffect(() => {
    if (!link || linked) return;
    const t = setInterval(() => void refresh(), 4000);
    return () => clearInterval(t);
  }, [link, linked, refresh]);
  useEffect(() => { if (linked) setLink(null); }, [linked]);

  if (!bot?.username) {
    return <Step done={false} title="2. Ligar à sua conta do Telegram"><p className="text-muted-foreground">Salve o token primeiro.</p></Step>;
  }
  return (
    <Step done={linked} title="2. Ligar à sua conta do Telegram">
      {linked ? (
        <div className="flex flex-wrap items-center gap-2">
          <span>Ligado à sua conta. O robô só responde a você.</span>
          {confirmOff ? (
            <>
              <Button size="sm" variant="destructive" disabled={busy === "off"}
                onClick={() => void run("off", async () => { await unlinkBrain(); setConfirmOff(false); await refresh(); }, "Conta desligada do robô")}>
                Confirmar: desligar
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmOff(false)}>Cancelar</Button>
            </>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setConfirmOff(true)}><Unlink className="size-4" />Desligar conta</Button>
          )}
        </div>
      ) : (
        <>
          <p className="text-muted-foreground">Gere o link, abra no Telegram do seu celular e toque em <b>Iniciar</b>. O link vale 15 minutos e só a conta que tocar primeiro fica ligada.</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button disabled={busy === "link"} onClick={() => void run("link", async () => setLink(await brainAdmin<{ url: string; code: string }>({ action: "link" })))}>
              {busy === "link" && <Loader2 className="size-4 animate-spin" />}{link ? "Gerar outro link" : "Gerar link"}
            </Button>
            {link && (
              <Button asChild variant="outline">
                <a href={link.url} target="_blank" rel="noreferrer"><ExternalLink className="size-4" />Abrir no Telegram</a>
              </Button>
            )}
          </div>
          {link && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-3 animate-spin" />Esperando você tocar em Iniciar… (código {link.code})
            </p>
          )}
        </>
      )}
    </Step>
  );
}

function CheckStep({ bot }: { bot: BrainBot | null }) {
  const [st, setSt] = useState<BrainStatus | null>(null);
  const { busy, run } = useRun();
  if (!bot?.username) return null;
  return (
    <Step done={!!st?.ok} title="3. Conferir a conexão">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" disabled={busy === "st"} onClick={() => void run("st", async () => setSt(await brainAdmin<BrainStatus>({ action: "status" })))}>
          {busy === "st" ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}Conferir agora
        </Button>
        {st && !st.ok && (
          <Button variant="outline" disabled={busy === "wh"}
            onClick={() => void run("wh", async () => { await brainAdmin({ action: "reset_webhook" }); setSt(await brainAdmin<BrainStatus>({ action: "status" })); }, "Conexão refeita")}>
            Refazer a conexão
          </Button>
        )}
      </div>
      {st && (
        <p className={st.ok ? "text-success" : "text-destructive"}>
          {st.ok ? "Tudo certo: o Telegram está mandando as mensagens para o Superflow." : "O Telegram não está apontando para o Superflow. Toque em Refazer a conexão."}
          {st.last_error && <span className="block text-xs text-muted-foreground">Último erro do Telegram: {st.last_error}</span>}
        </p>
      )}
      {bot.last_error && <p className="text-xs text-destructive">Último erro do robô: {bot.last_error}</p>}
    </Step>
  );
}

const HOURS = Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: `${String(h).padStart(2, "0")}:00` }));

function SummaryTab({ bot }: { bot: BrainBot | null }) {
  if (!bot) return <p className="text-sm text-muted-foreground">Salve o token na aba Ligar primeiro.</p>;
  return <SummaryForm bot={bot} />;
}

function SummaryForm({ bot }: { bot: BrainBot }) {
  const businesses = useBrainBusinesses(bot.workspace_id).data ?? [];
  const [on, setOn] = useState(bot.summary_on);
  const [hour, setHour] = useState(String(bot.summary_hour));
  const [biz, setBiz] = useState(bot.business_id ?? "none");
  const { busy, run } = useRun();
  const refresh = useRefreshBrain();
  const bizId = biz === "none" ? null : biz;
  const dirty = on !== bot.summary_on || Number(hour) !== bot.summary_hour || bizId !== bot.business_id;
  return (
    <div className="space-y-4">
      <section className="space-y-4 rounded-xl border bg-card p-4 text-sm">
        <div className="flex items-center gap-3">
          <Switch id="cb-on" checked={on} onCheckedChange={setOn} />
          <Label htmlFor="cb-on">Mandar o resumo do dia no Telegram</Label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="cb-hour" className="text-xs">Hora do resumo (horário de Brasília)</Label>
            <Select value={hour} onValueChange={setHour}>
              <SelectTrigger id="cb-hour" className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>{HOURS.map((h) => <SelectItem key={h.value} value={h.value}>{h.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="cb-biz" className="text-xs">Negócio padrão (onde entram tarefas e gastos)</Label>
            <Select value={biz} onValueChange={setBiz}>
              <SelectTrigger id="cb-biz" className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Nenhum (só o espaço pessoal)</SelectItem>
                {businesses.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">O resumo traz a agenda de hoje, os lembretes, as tarefas do dia, as contas que vencem, os pendentes (com botão ✅) e quanto você gastou ontem.</p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={!dirty || busy === "save"}
            onClick={() => void run("save", async () => { await saveBrainSettings({ summary_on: on, summary_hour: Number(hour), business_id: bizId }); await refresh(); }, "Resumo salvo")}>
            {busy === "save" && <Loader2 className="size-4 animate-spin" />}Salvar
          </Button>
          <Button variant="outline" disabled={!bot.chat_id || busy === "test"}
            onClick={() => void run("test", () => brainAdmin({ action: "test_summary" }), "Resumo enviado no Telegram")}>
            {busy === "test" ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Mandar resumo agora
          </Button>
        </div>
        {!bot.chat_id && <p className="text-xs text-muted-foreground">Para testar, ligue o robô à sua conta na aba Ligar.</p>}
      </section>
    </div>
  );
}

const USES: [string, string][] = [
  ["📝 Anotação", "Manda o texto e ele vai para as Notas rápidas do Superflow."],
  ["✅ Tarefa", "Manda o título e escolhe Hoje, Amanhã ou Sem data. Entra em Tarefas."],
  ["⏰ Lembrete", "Manda o que lembrar e quando (botões ou \"amanhã 10h\", \"sexta 9h\", \"em 20 min\"). Na hora, chega com ✅ Feito, +1 h e Amanhã 9h."],
  ["💸 Gasto", "Manda \"35,90 almoço\" e escolhe a categoria. Entra em Financeiro › Lançamentos como saída paga."],
  ["📅 Agenda de hoje", "Compromissos, lembretes, tarefas do dia e contas que vencem hoje."],
  ["📋 Pendentes", "Atrasadas, de hoje e sem prazo, com botão para marcar como feita."],
];

function HowTab() {
  return (
    <div className="space-y-3 text-sm">
      <ul className="divide-y rounded-xl border bg-card">
        {USES.map(([b, t]) => <li key={b} className="flex flex-col gap-1 p-3 sm:flex-row sm:gap-4"><b className="w-40 shrink-0">{b}</b><span className="text-muted-foreground">{t}</span></li>)}
      </ul>
      <p className="text-muted-foreground">Tudo que você salvar tem o botão ↩️ Desfazer. Lembretes criados em Tarefas no painel também chegam no Telegram. Comandos: /agenda, /pendentes e /cancelar.</p>
      <p className="text-muted-foreground">Fase 2 (ainda não começou): escrever do jeito que fala e mandar áudio, com a IA do Claude escolhendo a ação.</p>
    </div>
  );
}

export default function Cerebro() {
  const q = useBrainBot();
  const bot = q.data ?? null;
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.includes(params.get("aba") as Tab) ? (params.get("aba") as Tab) : "ligar";
  return (
    <div>
      <PageHeader eyebrow="Geral" title="Segundo cérebro"
        description="Um robô de Telegram só seu para anotar, criar tarefas e lembretes, lançar gastos e ver a agenda e os pendentes, com um resumo do dia na hora que você escolher. Tudo cai direto no Superflow." />
      {q.isLoading ? (
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      ) : (
        <Tabs value={tab} onValueChange={(v) => setParams((p) => { p.set("aba", v); return p; }, { replace: true })}>
          <TabsList>
            <TabsTrigger value="ligar">Ligar</TabsTrigger>
            <TabsTrigger value="resumo">Resumo diário</TabsTrigger>
            <TabsTrigger value="como-usar">Como usar</TabsTrigger>
          </TabsList>
          <TabsContent value="ligar" className="mt-4 space-y-4">
            <TokenStep bot={bot} />
            <LinkStep bot={bot} />
            <CheckStep bot={bot} />
          </TabsContent>
          <TabsContent value="resumo" className="mt-4">
            <SummaryTab key={bot?.id ?? "sem"} bot={bot} />
          </TabsContent>
          <TabsContent value="como-usar" className="mt-4"><HowTab /></TabsContent>
        </Tabs>
      )}
      {!bot && !q.isLoading && (
        <p className="mt-6 flex items-center gap-2 text-xs text-muted-foreground"><Brain className="size-4" />Ainda não tem robô: comece pelo passo 1.</p>
      )}
    </div>
  );
}
