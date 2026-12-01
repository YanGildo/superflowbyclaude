import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Plus, Save, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, PageHeader } from "@/components/common/PageHeader";
import { BioView } from "@/components/telegram/BioView";
import { CopyText, Pill } from "@/components/telegram/Bits";
import { useCrmMutations } from "@/hooks/useCrm";
import { useScope } from "@/hooks/useScope";
import { useBioPages } from "@/hooks/useTgGrowth";
import { uploadTgMedia } from "@/hooks/useTgPanel";
import type { BioLink as Link, BioPage } from "@/integrations/supabase/types";

type Draft = Pick<BioPage, "slug" | "title" | "bio" | "avatar_url" | "theme" | "links" | "active">;
const BLANK: Draft = { slug: "", title: "", bio: "", avatar_url: null, theme: { bg: "#0f172a", accent: "#7c3aed", text: "#ffffff" }, links: [{ label: "Entrar no VIP", url: "" }], active: true };
const PRESETS: { name: string; theme: Draft["theme"] }[] = [
  { name: "Noite", theme: { bg: "#0f172a", accent: "#7c3aed", text: "#ffffff" } },
  { name: "Papel", theme: { bg: "#faf7f2", accent: "#1f2937", text: "#111827" } },
  { name: "Mar", theme: { bg: "#06283d", accent: "#47b5ff", text: "#dff6ff" } },
  { name: "Rosa", theme: { bg: "#2b0b1e", accent: "#ff5fa2", text: "#ffe4f1" } },
];
const slugify = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

function LinksEditor({ links, set }: { links: Link[]; set: (l: Link[]) => void }) {
  const upd = (i: number, v: Partial<Link>) => set(links.map((l, k) => (k === i ? { ...l, ...v } : l)));
  const swap = (i: number, j: number) => { const n = [...links]; [n[i], n[j]] = [n[j], n[i]]; set(n); };
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-sm font-medium">Links</legend>
      {links.map((l, i) => (
        <div key={i} className="grid grid-cols-[1fr_1.4fr_auto] items-center gap-1.5">
          <Input aria-label={`Texto do link ${i + 1}`} value={l.label} placeholder="Texto do botão" onChange={(e) => upd(i, { label: e.target.value })} className="h-9" />
          <Input aria-label={`Endereço do link ${i + 1}`} value={l.url} placeholder="https://" onChange={(e) => upd(i, { url: e.target.value.trim() })} className="h-9" />
          <span className="flex">
            <Button type="button" size="icon" variant="ghost" className="size-8" aria-label="Subir" disabled={!i} onClick={() => swap(i, i - 1)}><ArrowUp className="size-4" /></Button>
            <Button type="button" size="icon" variant="ghost" className="size-8" aria-label="Descer" disabled={i === links.length - 1} onClick={() => swap(i, i + 1)}><ArrowDown className="size-4" /></Button>
            <Button type="button" size="icon" variant="ghost" className="size-8" aria-label={`Remover ${l.label || "link"}`} onClick={() => set(links.filter((_, k) => k !== i))}><Trash2 className="size-4" /></Button>
          </span>
          {l.url && !/^https?:\/\//.test(l.url) && <p className="col-span-3 text-xs text-destructive">O endereço precisa começar com https://</p>}
        </div>
      ))}
      {links.length < 12 && <Button type="button" size="sm" variant="outline" onClick={() => set([...links, { label: "", url: "" }])}><Plus className="size-4" />Adicionar link</Button>}
    </fieldset>
  );
}

function ThemeEditor({ theme, set }: { theme: Draft["theme"]; set: (t: Draft["theme"]) => void }) {
  const colors: [keyof Draft["theme"], string][] = [["bg", "Fundo"], ["accent", "Destaque"], ["text", "Texto"]];
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">Cores</legend>
      <div className="flex flex-wrap items-center gap-2">
        {PRESETS.map((p) => (
          <button key={p.name} type="button" onClick={() => set(p.theme)} className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs hover:bg-muted">
            <span className="size-3 rounded-full" style={{ background: p.theme.bg, boxShadow: `inset 0 0 0 3px ${p.theme.accent}` }} aria-hidden />{p.name}
          </button>
        ))}
        {colors.map(([k, label]) => (
          <label key={k} className="flex items-center gap-1 text-xs">
            <input type="color" value={theme[k]} onChange={(e) => set({ ...theme, [k]: e.target.value })} className="size-7 cursor-pointer rounded border-0 bg-transparent p-0" />{label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function AvatarField({ url, set }: { url: string | null; set: (u: string | null) => void }) {
  const scope = useScope();
  const [uploading, setUploading] = useState(false);
  const upload = async (f?: File) => {
    if (!f) return;
    setUploading(true);
    try { set(await uploadTgMedia(scope.wsId as string, f)); } catch (e) { toast.error((e as Error).message); } finally { setUploading(false); }
  };
  return (
    <div className="flex items-center gap-3">
      {url ? <img src={url} alt="" className="size-14 rounded-full object-cover" /> : <span className="grid size-14 place-items-center rounded-full bg-muted"><UserRound className="size-6 text-muted-foreground" /></span>}
      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm hover:bg-muted">
        {uploading ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}Foto
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
      </label>
      {url && <Button size="sm" variant="ghost" onClick={() => set(null)}>Tirar foto</Button>}
    </div>
  );
}

function Editor({ page, onDone }: { page: BioPage | null; onDone: () => void }) {
  const m = useCrmMutations("bio_pages");
  const [d, setD] = useState<Draft>(page ?? BLANK);
  useEffect(() => setD(page ?? BLANK), [page]);
  const set = (v: Partial<Draft>) => setD((p) => ({ ...p, ...v }));
  const slug = d.slug || slugify(d.title);
  const valid = d.links.filter((l) => l.label.trim() && /^https?:\/\//.test(l.url));
  const save = async () => {
    if (!d.title.trim()) return toast.error("Dê um nome para a página.");
    if (slug.length < 3) return toast.error("O endereço precisa ter pelo menos 3 letras.");
    const row = { ...d, slug, title: d.title.trim(), links: d.links.filter((l) => l.label.trim() || l.url), updated_at: new Date().toISOString() };
    const ok = await m.save.mutateAsync(page ? { id: page.id, ...row } : row).then(() => true, () => false);
    if (ok) { toast.success("Página salva"); onDone(); }
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-4 rounded-xl border bg-card p-4">
        <AvatarField url={d.avatar_url} set={(avatar_url) => set({ avatar_url })} />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="bio-title">Nome</Label><Input id="bio-title" value={d.title} onChange={(e) => set({ title: e.target.value })} placeholder="Sua marca" /></div>
          <div className="space-y-1.5"><Label htmlFor="bio-slug">Endereço</Label><Input id="bio-slug" value={d.slug} onChange={(e) => set({ slug: slugify(e.target.value) })} placeholder={slugify(d.title) || "minha-loja"} /></div>
        </div>
        <div className="space-y-1.5"><Label htmlFor="bio-text">Descrição</Label><Textarea id="bio-text" rows={2} value={d.bio ?? ""} onChange={(e) => set({ bio: e.target.value })} placeholder="Uma frase sobre você" /></div>
        <LinksEditor links={d.links} set={(links) => set({ links })} />
        <ThemeEditor theme={d.theme} set={(theme) => set({ theme })} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={d.active} onChange={(e) => set({ active: e.target.checked })} />Página no ar</label>
        <div className="flex gap-2">
          <Button onClick={save} disabled={m.save.isPending}><Save className="size-4" />Salvar</Button>
          <Button variant="ghost" onClick={onDone}>Cancelar</Button>
        </div>
      </div>
      <div>
        <p className="mb-2 text-xs text-muted-foreground">Prévia</p>
        <div className="h-[560px] overflow-y-auto rounded-xl border lg:sticky lg:top-4">
          <BioView compact data={{ title: d.title || "Sua marca", bio: d.bio, avatar_url: d.avatar_url, theme: d.theme, links: valid.map((l, i) => ({ i, label: l.label, url: l.url })) }} />
        </div>
      </div>
    </div>
  );
}

function PageCard({ p, onEdit }: { p: BioPage; onEdit: () => void }) {
  const m = useCrmMutations("bio_pages");
  const clicks = p.links.reduce((s, l) => s + (l.clicks ?? 0), 0);
  return (
    <article className="rounded-xl border bg-card p-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1"><h3 className="font-heading text-base font-semibold">{p.title}</h3><p className="text-xs text-muted-foreground">{p.views} visitas · {clicks} cliques</p></div>
        {!p.active && <Pill tone="muted">Fora do ar</Pill>}
      </div>
      <div className="mt-3"><CopyText value={`${window.location.origin}/l/${p.slug}`} label="Copiar endereço da página" /></div>
      {p.links.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm">{p.links.map((l, i) => <li key={i} className="flex justify-between gap-2"><span className="truncate">{l.label}</span><span className="text-muted-foreground">{l.clicks ?? 0}</span></li>)}</ul>
      )}
      <div className="mt-3 flex gap-2">
        <Button size="sm" variant="outline" onClick={onEdit}>Editar</Button>
        <Button size="sm" variant="ghost" aria-label={`Apagar ${p.title}`} onClick={() => { if (window.confirm("Apagar esta página?")) m.remove.mutate(p.id); }}><Trash2 className="size-4" /></Button>
      </div>
    </article>
  );
}

/** Bio link: uma página pública com seus links (robô, grupo, Instagram...), com visitas e cliques. */
export default function BioLink() {
  const list = useBioPages().data ?? [];
  const [edit, setEdit] = useState<BioPage | null | "new">(null);
  return (
    <div>
      <PageHeader eyebrow="Telegram" title="Bio link" description="Uma página com todos os seus links para colocar na bio do Instagram, TikTok ou X. Mostra quantas pessoas visitaram e em qual link clicaram."
        actions={edit === null && <Button onClick={() => setEdit("new")}><Plus className="size-4" />Nova página</Button>} />
      {edit !== null ? <Editor key={edit === "new" ? "new" : edit.id} page={edit === "new" ? null : edit} onDone={() => setEdit(null)} /> : !list.length ? (
        <EmptyState icon={UserRound} title="Nenhuma página ainda" description="Crie sua página de links em um minuto." action={<Button onClick={() => setEdit("new")}><Plus className="size-4" />Nova página</Button>} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{list.map((p) => <PageCard key={p.id} p={p} onEdit={() => setEdit(p)} />)}</div>
      )}
    </div>
  );
}
