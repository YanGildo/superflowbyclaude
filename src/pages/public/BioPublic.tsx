import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { BioView, type BioData } from "@/components/telegram/BioView";
import { bioClick, loadBio } from "@/hooks/useTgGrowth";

/** Página pública do bio link: /l/<endereço>. */
export default function BioPublic() {
  const { slug = "" } = useParams();
  const [data, setData] = useState<BioData | null | "erro">(null);
  useEffect(() => {
    loadBio(slug).then((d) => {
      setData(d ?? "erro");
      if (d) document.title = d.title;
    }).catch(() => setData("erro"));
  }, [slug]);
  if (data === null) return <main className="grid min-h-dvh place-items-center"><Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Carregando" /></main>;
  if (data === "erro") return <main className="grid min-h-dvh place-items-center p-6 text-center"><div><h1 className="font-heading text-xl font-semibold">Página não encontrada</h1><p className="mt-1 text-sm text-muted-foreground">Esse endereço não existe ou foi desligado.</p></div></main>;
  return <main><BioView data={data} onClick={(i) => bioClick(slug, i)} /></main>;
}
