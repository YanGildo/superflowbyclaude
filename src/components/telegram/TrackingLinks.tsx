import { useState } from "react";
import { Link2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/common/PageHeader";
import { InlineForm } from "@/components/common/InlineForm";
import { CopyText } from "@/components/telegram/Bits";
import { useCrmMutations } from "@/hooks/useCrm";
import { brl, useBots } from "@/hooks/useTelegram";
import { useLinkStats, useTrackingLinks } from "@/hooks/useTgGrowth";
import type { TgLinkStats, TgTrackingLink } from "@/integrations/supabase/types";
import type { Field } from "@/lib/formFields";

const UTM = ["utm_source", "utm_medium", "utm_campaign", "utm_content"] as const;
const slugify = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

function Numbers({ l, s }: { l: TgTrackingLink; s?: TgLinkStats }) {
  const cells = [["Cliques", s?.cliques ?? l.clicks], ["Leads", s?.leads ?? 0], ["Vendas", s?.vendas ?? 0], ["Receita", brl(Number(s?.receita ?? 0))]];
  return (
    <dl className="mt-3 grid grid-cols-4 gap-2 text-center text-sm">
      {cells.map(([k, v]) => <div key={k} className="rounded-md bg-muted/50 p-2"><dt className="text-[11px] text-muted-foreground">{k}</dt><dd className="font-heading">{v}</dd></div>)}
    </dl>
  );
}

function LinkCard({ l, s, bot }: { l: TgTrackingLink; s?: TgLinkStats; bot?: string | null }) {
  const m = useCrmMutations("tracking_links");
  const utm = Object.entries(l.utm ?? {}).map(([k, v]) => `${k.replace("utm_", "")}: ${v}`).join(" · ");
  return (
    <article className="rounded-xl border bg-card p-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-heading text-base font-semibold">{l.name || l.slug}</h3>
          <p className="text-xs text-muted-foreground">{bot ? `@${bot}` : "robô sem @"}{utm ? ` · ${utm}` : ""}</p>
        </div>
        <Button size="sm" variant="ghost" aria-label={`Apagar ${l.name || l.slug}`} onClick={() => { if (window.confirm("Apagar este link? Os números dele somem.")) m.remove.mutate(l.id); }}><Trash2 className="size-4" /></Button>
      </div>
      <div className="mt-3 space-y-1.5">
        <p className="text-xs text-muted-foreground">Para anúncios (passa pelos pixels e guarda a origem do clique):</p>
        <CopyText value={`${window.location.origin}/r/${l.slug}`} label="Copiar link rastreado" />
        {bot && <><p className="text-xs text-muted-foreground">Direto no Telegram (só marca a origem, sem pixel):</p><CopyText value={`https://t.me/${bot}?start=${l.slug}`} label="Copiar link direto" /></>}
      </div>
      <Numbers l={l} s={s} />
    </article>
  );
}

/** Links rastreados: cada anúncio/perfil com o seu link, para saber de onde vêm os leads e as vendas. */
export function TrackingLinks() {
  const links = useTrackingLinks().data ?? [];
  const stats = useLinkStats().data ?? {};
  const bots = useBots().data ?? [];
  const m = useCrmMutations("tracking_links");
  const [open, setOpen] = useState(false);
  const fields: Field[] = [
    { key: "name", label: "Nome", required: true, placeholder: "Ex.: Reels de março" },
    { key: "bot_id", label: "Robô", type: "select", required: true, options: bots.map((b) => ({ value: b.id, label: b.username ? `@${b.username}` : b.name })), initial: bots[0]?.id, half: true },
    { key: "slug", label: "Código do link", placeholder: "gerado do nome", half: true, help: "Letras, números, - e _. Aparece no fim do link." },
    { key: "utm_source", label: "Origem (utm_source)", placeholder: "instagram", half: true },
    { key: "utm_medium", label: "Meio (utm_medium)", placeholder: "reels", half: true },
    { key: "utm_campaign", label: "Campanha (utm_campaign)", half: true },
    { key: "utm_content", label: "Criativo (utm_content)", half: true },
  ];
  const byId = Object.fromEntries(bots.map((b) => [b.id, b.username]));
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-2xl text-sm text-muted-foreground">Use um link por anúncio ou perfil. O sistema conta cliques, leads, vendas e receita de cada um, e manda a origem para a Meta, o TikTok e a UTMify.</p>
        {!open && <Button onClick={() => setOpen(true)} disabled={!bots.length}><Plus className="size-4" />Novo link</Button>}
      </div>
      <InlineForm open={open} onOpenChange={setOpen} title="Novo link rastreado" fields={fields} pending={m.save.isPending} className="mb-4" submitLabel="Criar link"
        onSubmit={async (v) => {
          const slug = slugify(String(v.slug || v.name || ""));
          if (slug.length < 3) { toast.error("O código precisa ter pelo menos 3 letras ou números."); return false; }
          const utm = Object.fromEntries(UTM.map((k) => [k, String(v[k] ?? "").trim()]).filter(([, x]) => x));
          return await m.save.mutateAsync({ name: v.name, bot_id: v.bot_id, slug, start_param: slug, utm }).then(() => true, () => false);
        }} />
      {!links.length ? (
        !open && <EmptyState icon={Link2} title="Nenhum link ainda" description="Crie um link para cada anúncio ou perfil e descubra o que vende." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">{links.map((l) => <LinkCard key={l.id} l={l} s={stats[l.id]} bot={l.bot_id ? byId[l.bot_id] : null} />)}</div>
      )}
    </div>
  );
}
