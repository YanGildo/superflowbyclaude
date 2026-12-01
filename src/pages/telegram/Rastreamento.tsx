import { useState } from "react";
import { PageHeader } from "@/components/common/PageHeader";
import { SectionTabs } from "@/components/personal/Bits";
import { TrackingLinks } from "@/components/telegram/TrackingLinks";
import { TrackingProfiles } from "@/components/telegram/TrackingProfiles";

/** Trackeamento: links rastreados + pixels (Meta, TikTok) e UTMify. */
export default function Rastreamento() {
  const [tab, setTab] = useState("links");
  return (
    <div>
      <PageHeader eyebrow="Telegram" title="Trackeamento"
        description="Saiba qual anúncio traz lead e venda, e devolva as conversões para a Meta, o TikTok e a UTMify otimizarem seus anúncios." />
      <SectionTabs label="Trackeamento" tab={tab} go={setTab} tabs={[{ id: "links", label: "Links rastreados" }, { id: "pixels", label: "Pixels e UTMify" }]} />
      <div className="mt-4">
        {tab === "links" && <TrackingLinks />}
        {tab === "pixels" && <TrackingProfiles />}
      </div>
    </div>
  );
}
