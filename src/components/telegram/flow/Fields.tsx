import { useRef, useState, type ReactNode } from "react";
import { ImagePlus, Link2, Loader2, Music, Trash2, Video } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { uploadTgMedia } from "@/hooks/useTgPanel";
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

/** Texto da mensagem com os atalhos de variáveis (clique para inserir onde está o cursor). */
export function MessageField({ id, label, value, onChange, vars, placeholder, rows = 6 }: {
  id: string; label: string; value: string; onChange: (v: string) => void; vars: string[]; placeholder?: string; rows?: number;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const insert = (v: string) => {
    const el = ref.current; const tag = `{${v}}`;
    if (!el) return onChange(value + tag);
    const a = el.selectionStart ?? value.length, b = el.selectionEnd ?? value.length;
    onChange(value.slice(0, a) + tag + value.slice(b));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + tag.length, a + tag.length); });
  };
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Textarea id={id} ref={ref} rows={rows} value={value} onChange={(e) => onChange(e.target.value.slice(0, 4000))} placeholder={placeholder} />
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1 text-xs text-muted-foreground">Inserir:</span>
        {vars.map((v) => <button key={v} type="button" onClick={() => insert(v)} className="rounded border bg-muted/50 px-1.5 py-0.5 font-mono text-[11px] hover:bg-muted">{`{${v}}`}</button>)}
        <span className="ml-auto text-[11px] text-muted-foreground">{value.length}/4000 · aceita &lt;b&gt;negrito&lt;/b&gt; e &lt;i&gt;itálico&lt;/i&gt;</span>
      </div>
    </div>
  );
}

const typeOf = (f: File): TgMedia["type"] => (f.type.startsWith("video") ? "video" : f.type.startsWith("audio") ? "audio" : "photo");
const ICON = { photo: ImagePlus, video: Video, audio: Music };

/** Até 3 mídias: envia o arquivo para a pasta do Superflow ou cola um link. */
export function MediaList({ wsId, value, onChange }: { wsId: string; value: TgMedia[]; onChange: (v: TgMedia[]) => void }) {
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const upload = async (f: File) => {
    if (f.size > 50 * 1024 * 1024) return toast.error("Arquivo acima de 50 MB.");
    setBusy(true);
    try {
      const url = await uploadTgMedia(wsId, f);
      onChange([...value, { url, type: typeOf(f) }]);
    } catch (e) { toast.error(`Não consegui enviar: ${(e as Error).message}`); } finally { setBusy(false); }
  };
  const addLink = () => {
    if (!/^https:\/\//.test(link)) return toast.error("Cole um link que comece com https://");
    const type: TgMedia["type"] = /\.(mp4|mov|webm)(\?|$)/i.test(link) ? "video" : /\.(mp3|ogg|m4a|wav)(\?|$)/i.test(link) ? "audio" : "photo";
    onChange([...value, { url: link, type }]); setLink("");
  };
  return (
    <div className="space-y-2">
      <Label>Mídias ({value.length}/3)</Label>
      {value.map((m, i) => {
        const I = ICON[m.type];
        return (
          <div key={m.url + i} className="flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm">
            {m.type === "photo" ? <img src={m.url} alt="" className="size-10 rounded object-cover" /> : <I className="size-5 text-muted-foreground" />}
            <span className="min-w-0 flex-1 truncate text-xs">{m.url.split("/").pop()}</span>
            <select aria-label="Tipo da mídia" value={m.type} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, type: e.target.value as TgMedia["type"] } : x)))} className="h-8 rounded border bg-background px-1 text-xs">
              <option value="photo">Imagem</option><option value="video">Vídeo</option><option value="audio">Áudio</option>
            </select>
            <Button type="button" size="sm" variant="ghost" aria-label="Remover mídia" onClick={() => onChange(value.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>
          </div>
        );
      })}
      {value.length < 3 && (
        <div className="flex flex-wrap gap-2">
          <input ref={file} type="file" accept="image/*,video/*,audio/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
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
