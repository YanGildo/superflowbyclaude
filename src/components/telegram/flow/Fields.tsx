import { useRef, useState, type ReactNode } from "react";
import { CopyPlus, ImagePlus, Link2, Loader2, Maximize2, Minimize2, Music, Play, Trash2, Video } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { uploadTgMedia } from "@/hooks/useTgPanel";
import { EmojiToggle } from "@/components/common/Emoji";
import type { TgMedia } from "@/integrations/supabase/types";

export function Card({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-4">
      <h3 className="font-heading text-base font-semibold">{title}</h3>
      {description && <p className="mb-3 text-sm text-muted-foreground">{description}</p>}
      <div className="space-y-3">{children}</div>
    </section>
  );
}

const FORMATS: { tag: string; label: string; title: string; cls?: string }[] = [
  { tag: "b", label: "B", title: "Negrito", cls: "font-bold" }, { tag: "i", label: "I", title: "Itálico", cls: "italic" },
  { tag: "u", label: "U", title: "Sublinhado", cls: "underline" }, { tag: "s", label: "S", title: "Riscado", cls: "line-through" },
  { tag: "code", label: "</>", title: "Código (copia ao tocar)", cls: "font-mono" }, { tag: "tg-spoiler", label: "▒", title: "Spoiler (escondido até tocar)" },
  { tag: "pre", label: "{ }", title: "Bloco de código (várias linhas, copia ao tocar)", cls: "font-mono" },
  { tag: "blockquote", label: "❝", title: "Citação" },
  { tag: "blockquote expandable", label: "❝+", title: "Citação recolhida (abre ao tocar)" },
];

/** Texto da mensagem com barra de formatação (negrito, itálico...) e atalhos de variáveis (inserem onde está o cursor). */
export function MessageField({ id, label, value, onChange, vars, placeholder, rows = 6 }: {
  id: string; label: string; value: string; onChange: (v: string) => void; vars: string[]; placeholder?: string; rows?: number;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const edit = (before: string, after = "") => {
    const el = ref.current;
    const a = el?.selectionStart ?? value.length, b = el?.selectionEnd ?? value.length;
    onChange((value.slice(0, a) + before + value.slice(a, b) + after + value.slice(b)).slice(0, 4000));
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(a + before.length, b + before.length); });
  };
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="overflow-hidden rounded-md border focus-within:ring-2 focus-within:ring-ring">
        <div className="flex flex-wrap gap-0.5 border-b bg-muted/40 px-1.5 py-1" role="toolbar" aria-label="Formatação">
          {FORMATS.map((f) => (
            <button key={f.tag} type="button" title={f.title} aria-label={f.title} onClick={() => edit(`<${f.tag}>`, `</${f.tag.split(" ")[0]}>`)}
              className={`grid h-7 min-w-7 place-items-center rounded px-1.5 text-xs hover:bg-background ${f.cls ?? ""}`}>{f.label}</button>
          ))}
          <button type="button" title="Link (texto que abre um site)" aria-label="Link" onClick={() => edit('<a href="https://">', "</a>")}
            className="grid h-7 min-w-7 place-items-center rounded px-1.5 text-xs hover:bg-background"><Link2 className="size-3.5" /></button>
          <EmojiToggle onPick={(e) => edit(e)} />
          <span className="ml-auto self-center pr-1 text-[11px] text-muted-foreground">{value.length}/4000</span>
        </div>
        <Textarea id={id} ref={ref} rows={rows} value={value} onChange={(e) => onChange(e.target.value.slice(0, 4000))} placeholder={placeholder} className="rounded-none border-0 focus-visible:ring-0" />
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1 text-xs text-muted-foreground">Variáveis:</span>
        {vars.map((v) => <button key={v} type="button" onClick={() => edit(`{${v}}`)} className="rounded border bg-muted/50 px-1.5 py-0.5 font-mono text-[11px] hover:bg-muted">{`{${v}}`}</button>)}
      </div>
    </div>
  );
}

const typeOf = (f: File): TgMedia["type"] => (f.type.startsWith("video") ? "video" : f.type.startsWith("audio") ? "audio" : "photo");
const ICON = { photo: ImagePlus, video: Video, audio: Music };

const TYPE_LABEL = { photo: "Imagem", video: "Vídeo", audio: "Áudio" };

function MediaView({ m, big }: { m: TgMedia; big: boolean }) {
  const I = ICON[m.type];
  if (m.type === "photo") return <img src={m.url} alt="" className={cn("w-full", big ? "max-h-[70vh] object-contain" : "h-full object-cover")} />;
  if (m.type === "video") return <video src={m.url} muted={!big} controls={big} playsInline preload="metadata" className={cn("w-full", big ? "max-h-[70vh] bg-black object-contain" : "h-full object-cover")} />;
  return big ? <audio src={m.url} controls className="w-full p-3" /> : <div className="grid h-full place-items-center"><I className="size-10 text-muted-foreground" /></div>;
}

/** Miniatura grande da mídia; tocar abre em tamanho real ali mesmo (vídeo e áudio tocam). */
type TileP = { m: TgMedia; onType: (t: TgMedia["type"]) => void; onRemove: () => void; extra?: ReactNode; onWith?: () => void };
export function MediaTile({ m, onType, onRemove, extra, onWith }: TileP) {
  const [big, setBig] = useState(false);
  return (
    <figure className={cn("group relative overflow-hidden rounded-lg border bg-muted/40", big && "col-span-full")}>
      <button type="button" onClick={() => setBig(!big)} aria-label={big ? "Diminuir mídia" : "Ver mídia em tamanho grande"} className={cn("block w-full", !big && "aspect-video")}>
        <MediaView m={m} big={big} />
        {!big && m.type === "video" && <span className="absolute inset-0 grid place-items-center"><span className="grid size-11 place-items-center rounded-full bg-black/60 text-white"><Play className="size-5" /></span></span>}
      </button>
      <span className="absolute left-1.5 top-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">{TYPE_LABEL[m.type]}</span>
      <div className="absolute right-1.5 top-1.5 flex gap-1">
        <Button type="button" size="icon" variant="secondary" className="size-7" aria-label={big ? "Diminuir" : "Ampliar"} onClick={() => setBig(!big)}>{big ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}</Button>
        <Button type="button" size="icon" variant="secondary" className="size-7" aria-label="Remover mídia" onClick={onRemove}><Trash2 className="size-3.5" /></Button>
      </div>
      <figcaption className="flex flex-wrap items-center gap-1.5 border-t bg-card p-1.5">
        <select aria-label="Tipo da mídia" value={m.type} onChange={(e) => onType(e.target.value as TgMedia["type"])} className="h-7 rounded border bg-background px-1 text-xs">
          <option value="photo">Imagem</option><option value="video">Vídeo</option><option value="audio">Áudio</option>
        </select>
        {extra}
        {onWith && <Button type="button" size="sm" variant="ghost" className="h-7 px-1.5 text-xs" onClick={onWith} title="Enviar outra mídia junto com esta (mesmos destinos)"><CopyPlus className="size-3.5" />Junto</Button>}
        <a href={m.url} target="_blank" rel="noreferrer" className="ml-auto truncate text-[11px] text-muted-foreground hover:underline">original</a>
      </figcaption>
    </figure>
  );
}

/** Até 3 mídias (ou max): envia o arquivo para a pasta do Superflow ou cola um link. */
type ListP = { wsId: string; value: TgMedia[]; onChange: (v: TgMedia[]) => void; max?: number; hint?: string;
  /** Campo extra em cada mídia (ex.: para quem vai). */ tileExtra?: (m: TgMedia) => ReactNode;
  /** "Junto": a mídia nova entra logo depois desta e herda os destinos dela. */ onAddWith?: (list: TgMedia[], from: TgMedia, added: TgMedia) => void };
export function MediaList({ wsId, value, onChange, max = 3, hint, tileExtra, onAddWith }: ListP) {
  const [busy, setBusy] = useState(false);
  const [withIdx, setWithIdx] = useState<number | null>(null);
  const [link, setLink] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const upload = async (f: File) => {
    if (f.size > 50 * 1024 * 1024) return toast.error("Arquivo acima de 50 MB.");
    setBusy(true);
    try {
      const url = await uploadTgMedia(wsId, f);
      const added = { url, type: typeOf(f) };
      if (withIdx !== null && onAddWith) onAddWith([...value.slice(0, withIdx + 1), added, ...value.slice(withIdx + 1)], value[withIdx], added);
      else onChange([...value, added]);
    } catch (e) { toast.error(`Não consegui enviar: ${(e as Error).message}`); } finally { setBusy(false); setWithIdx(null); }
  };
  const addLink = () => {
    if (!/^https:\/\//.test(link)) return toast.error("Cole um link que comece com https://");
    const type: TgMedia["type"] = /\.(mp4|mov|webm)(\?|$)/i.test(link) ? "video" : /\.(mp3|ogg|m4a|wav)(\?|$)/i.test(link) ? "audio" : "photo";
    onChange([...value, { url: link, type }]); setLink("");
  };
  return (
    <div className="space-y-2">
      <Label>Mídias ({value.length}/{max})</Label>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
      {value.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
          {value.map((m, i) => <MediaTile key={m.url + i} m={m} onType={(t) => onChange(value.map((x, j) => (j === i ? { ...x, type: t } : x)))} onRemove={() => onChange(value.filter((_, j) => j !== i))} extra={tileExtra?.(m)} onWith={onAddWith && value.length < max ? () => { setWithIdx(i); file.current?.click(); } : undefined} />)}
        </div>
      )}
      <input ref={file} type="file" accept="image/*,video/*,audio/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); else setWithIdx(null); e.target.value = ""; }} />
      {value.length < max && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => file.current?.click()}>{busy ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}Enviar arquivo</Button>
          <div className="flex min-w-[220px] flex-1 gap-1">
            <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="ou cole o link da mídia (https://…)" className="h-8" aria-label="Link da mídia" />
            <Button type="button" size="sm" variant="outline" onClick={addLink}><Link2 className="size-4" />Usar link</Button>
          </div>
        </div>
      )}
    </div>
  );
}
