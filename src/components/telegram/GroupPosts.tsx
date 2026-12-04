import { useEffect, useState } from "react";
import { Loader2, Plus, Send, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmojiInput } from "@/components/common/Emoji";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Pill } from "@/components/telegram/Bits";
import { Card, MediaList, MessageField } from "@/components/telegram/flow/Fields";
import { useCrmMutations } from "@/hooks/useCrm";
import { useGroupPosts } from "@/hooks/useTgCampaigns";
import type { TgGroupPost, TgMedia, VipGroup } from "@/integrations/supabase/types";

const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function LinkButtons({ value, onChange }: { value: { text: string; url: string }[]; onChange: (v: { text: string; url: string }[]) => void }) {
  return (
    <div className="space-y-2">
      <Label>Botões de link (até 3)</Label>
      {value.map((b, i) => (
        <div key={i} className="flex flex-wrap gap-2">
          <EmojiInput value={b.text} onValue={(v) => onChange(value.map((x, j) => (j === i ? { ...x, text: v } : x)))} placeholder="Texto" className="w-52" aria-label="Texto do botão" />
          <Input value={b.url} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} placeholder="https://…" className="h-9 min-w-[200px] flex-1" aria-label="Link do botão" />
          <Button type="button" size="sm" variant="ghost" aria-label="Remover botão" onClick={() => onChange(value.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>
        </div>
      ))}
      {value.length < 3 && <Button type="button" size="sm" variant="outline" onClick={() => onChange([...value, { text: "", url: "" }])}><Plus className="size-4" />Adicionar botão</Button>}
    </div>
  );
}

/** Enviar agora ou agendar um post num grupo/canal. */
export function PostForm({ groups, wsId }: { groups: VipGroup[]; wsId: string }) {
  const ready = groups.filter((g) => g.bot_is_admin);
  const [group, setGroup] = useState("");
  const [text, setText] = useState("");
  const [media, setMedia] = useState<TgMedia[]>([]);
  const [buttons, setButtons] = useState<{ text: string; url: string }[]>([]);
  const [pin, setPin] = useState(false);
  const [at, setAt] = useState("");
  const m = useCrmMutations("group_posts");
  useEffect(() => { if (!group && ready[0]) setGroup(ready[0].id); }, [ready.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async () => {
    if (!group) return toast.error("Escolha o grupo.");
    if (!text.trim() && !media.length) return toast.error("Escreva a mensagem ou adicione uma mídia.");
    await m.save.mutateAsync({ vip_group_id: group, text: text.trim() || null, media, buttons: buttons.filter((b) => b.text.trim() && /^https?:\/\//.test(b.url)), pin,
      scheduled_at: at ? new Date(at).toISOString() : new Date().toISOString() });
    toast.success(at ? "Post agendado" : "Enviando — chega no grupo em até 1 minuto");
    setText(""); setMedia([]); setButtons([]); setPin(false); setAt("");
  };
  if (!ready.length) return <p className="text-sm text-muted-foreground">Coloque o robô como administrador em um grupo ou canal para poder postar.</p>;
  return (
    <Card title="Nova postagem" description="O robô posta no grupo/canal. Deixe a data vazia para enviar agora.">
      <div className="space-y-1.5"><Label htmlFor="p-group">Grupo ou canal</Label>
        <select id="p-group" value={group} onChange={(e) => setGroup(e.target.value)} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
          {ready.map((g) => <option key={g.id} value={g.id}>{g.title} ({g.kind})</option>)}
        </select></div>
      <MediaList wsId={wsId} value={media} onChange={setMedia} />
      <MessageField id="p-text" label="Mensagem" value={text} onChange={setText} vars={[]} placeholder="🔥 Conteúdo novo no ar!" rows={5} />
      <LinkButtons value={buttons} onChange={setButtons} />
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex items-center gap-2 text-sm"><Switch checked={pin} onCheckedChange={setPin} />Fixar no grupo</label>
        <div className="space-y-1.5"><Label htmlFor="p-at">Agendar para (opcional)</Label><Input id="p-at" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} className="h-9" /></div>
        <Button onClick={send} disabled={m.save.isPending} className="ml-auto">{m.save.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}{at ? "Agendar" : "Enviar agora"}</Button>
      </div>
    </Card>
  );
}

const ST: Record<TgGroupPost["status"], { label: string; tone: "good" | "warn" | "bad" | "muted" }> = {
  agendado: { label: "Agendado", tone: "warn" }, enviando: { label: "Enviando", tone: "warn" }, enviado: { label: "Enviado", tone: "good" },
  erro: { label: "Erro", tone: "bad" }, cancelado: { label: "Cancelado", tone: "muted" },
};

/** Histórico e agendados. */
export function PostList({ groups }: { groups: VipGroup[] }) {
  const posts = useGroupPosts().data ?? [];
  const m = useCrmMutations("group_posts");
  if (!posts.length) return <p className="text-sm text-muted-foreground">Nenhuma postagem ainda.</p>;
  return (
    <div className="overflow-hidden rounded-xl border bg-card text-sm">
      {posts.map((p) => (
        <div key={p.id} className="flex flex-wrap items-center gap-3 border-b px-4 py-2.5 last:border-0">
          <span className="w-24 shrink-0 text-xs text-muted-foreground">{when(p.sent_at ?? p.scheduled_at)}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate">{p.text?.replace(/<[^>]+>/g, "") || `[${p.media.length} mídia(s)]`}</p>
            <p className="truncate text-xs text-muted-foreground">{groups.find((g) => g.id === p.vip_group_id)?.title ?? "—"}{p.pin ? " · fixado" : ""}{p.error ? ` · ${p.error}` : ""}</p>
          </div>
          <Pill tone={ST[p.status].tone}>{ST[p.status].label}</Pill>
          {p.status === "agendado" && <Button size="sm" variant="ghost" aria-label="Cancelar" onClick={() => m.patch.mutate({ id: p.id, values: { status: "cancelado" } })}><X className="size-4" /></Button>}
        </div>
      ))}
    </div>
  );
}

function WelcomeRow({ g }: { g: VipGroup }) {
  const [v, setV] = useState(g.welcome_text ?? "");
  const m = useCrmMutations("vip_groups");
  const dirty = v !== (g.welcome_text ?? "");
  return (
    <Card title={g.title} description={g.kind === "canal" ? "Em canais o Telegram não avisa quem entra, então a boas-vindas só funciona em grupos." : undefined}>
      <MessageField id={`w-${g.id}`} label="Mensagem para quem entra" value={v} onChange={setV} vars={["nome"]} placeholder="Bem-vindo(a), {nome}! 👋 Leia as regras fixadas." rows={3} />
      <Button size="sm" disabled={!dirty || m.patch.isPending} onClick={() => m.patch.mutate({ id: g.id, values: { welcome_text: v.trim() || null } }, { onSuccess: () => toast.success("Salvo") })}>{dirty ? "Salvar" : "Salvo"}</Button>
    </Card>
  );
}

/** Boas-vindas dentro de cada grupo. */
export function WelcomeEditor({ groups }: { groups: VipGroup[] }) {
  const list = groups.filter((g) => g.kind === "grupo");
  if (!list.length) return <p className="text-sm text-muted-foreground">Nenhum grupo ainda.</p>;
  return <div className="space-y-3"><p className="text-sm text-muted-foreground">Depois de salvar, toque em <b>Reconectar</b> no card do robô (Meus robôs) uma vez, para o Telegram passar a avisar quem entra.</p>{list.map((g) => <WelcomeRow key={g.id} g={g} />)}</div>;
}
