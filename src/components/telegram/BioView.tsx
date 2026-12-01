import type { BioPage } from "@/integrations/supabase/types";

export interface BioData { title: string; bio: string | null; avatar_url: string | null; theme: BioPage["theme"]; links: { i: number; label: string; url: string }[] }

const initials = (s: string) => { const w = s.split(/\s+/).filter(Boolean); return ((w[0]?.[0] ?? "") + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase(); };

/** O bio link como o visitante vê (usado na página pública e na prévia do editor). */
export function BioView({ data, onClick, compact }: { data: BioData; onClick?: (i: number) => void; compact?: boolean }) {
  const { bg, accent, text } = data.theme;
  return (
    <div style={{ background: bg, color: text }} className={compact ? "min-h-full rounded-xl px-5 py-8" : "min-h-dvh px-5 py-12"}>
      <div className="mx-auto flex max-w-sm flex-col items-center text-center">
        {data.avatar_url ? (
          <img src={data.avatar_url} alt="" className="size-24 rounded-full object-cover" style={{ boxShadow: `0 0 0 3px ${accent}` }} />
        ) : (
          <div className="grid size-24 place-items-center rounded-full font-heading text-3xl font-semibold" style={{ background: accent, color: bg }} aria-hidden>{initials(data.title)}</div>
        )}
        <h1 className="mt-4 font-heading text-2xl font-semibold leading-tight">{data.title}</h1>
        {data.bio && <p className="mt-2 whitespace-pre-line text-sm opacity-80">{data.bio}</p>}
        <nav className="mt-7 flex w-full flex-col gap-3" aria-label="Links">
          {data.links.map((l) => (
            <a key={l.i} href={l.url} target="_blank" rel="noopener noreferrer" onClick={() => onClick?.(l.i)}
              className="rounded-xl border-2 px-4 py-3.5 text-[15px] font-semibold transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{ borderColor: accent, color: text, outlineColor: accent }}>
              {l.label}
            </a>
          ))}
        </nav>
      </div>
    </div>
  );
}
