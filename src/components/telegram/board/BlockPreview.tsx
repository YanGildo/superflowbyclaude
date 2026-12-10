// Prévia de um bloco no celular (aba Quadro): ver um downsell sem esperar ele chegar.
import { useState } from "react";
import { useReactFlow } from "@xyflow/react";
import type { TgFlow, TgMedia } from "@/integrations/supabase/types";
import { useOffers } from "@/hooks/useTelegram";
import type { TgBoardData, TgBoardKind } from "@/lib/tgBoard";
import { vipScreens } from "@/lib/tgBoardFlow";
import { blockPreview, previewMedia, type Vip } from "@/lib/tgBlockPreview";
import { Bubble, Buttons, MediaBubble, TelegramPreview, TgText } from "../flow/Preview";
import { fillSample } from "@/lib/tgPreview";
import { PaymentPreview } from "../flow/ExtraSections";

type P = { flow: TgFlow; wsId: string; type: TgBoardKind; data: TgBoardData };

const chunks = (m: TgMedia[]) => Array.from({ length: Math.ceil(m.length / 3) }, (_, i) => m.slice(i * 3, i * 3 + 3));

function VipPicker({ vips, vip, set }: { vips: Vip[]; vip?: Vip; set: (id: string) => void }) {
  return (
    <div className="space-y-1">
      <label htmlFor="pv-vip" className="text-xs font-medium">Ver como quem abriu</label>
      <select id="pv-vip" value={vip?.id ?? ""} onChange={(e) => set(e.target.value)} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
        {vips.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
      </select>
    </div>
  );
}

/** O celular com a mensagem do bloco (texto em cima ou embaixo da mídia, como no robô). */
function Phone({ title, text, media, buttons, above }: { title: string; text: string; media: TgMedia[]; buttons: string[]; above: boolean }) {
  const msg = text ? <Bubble><TgText text={text} /></Bubble> : null;
  return (
    <TelegramPreview title={title}>
      {above && msg}
      {chunks(media).map((c, i) => <MediaBubble key={i} media={c} />)}
      {!above && msg}
      <Buttons rows={buttons} />
    </TelegramPreview>
  );
}

/** O que chega ao tocar no 👁 do primeiro item: texto e mídias da tela de planos do grupo + voltar. */
function EyePhone({ data }: { data: TgBoardData }) {
  const nodes = useReactFlow().getNodes();
  if (!data.preview_eye) return null;
  const first = (data.offer_ids ?? [])[0];
  const tela = nodes.find((n) => n.type === "plans" && ((n.data as TgBoardData).offer_ids ?? []).includes(first));
  if (!tela) return <p className="text-[11px] text-muted-foreground">👁 Nenhuma tela de planos tem o primeiro item: a prévia do olho não abre.</p>;
  const d = tela.data as TgBoardData;
  return <Phone title="Ao tocar no 👁 (ex.: 1º item)" text={fillSample(d.text || "")} media={d.media ?? []} buttons={[data.preview_back || "↩️ Voltar ao combo"]} above={d.text_pos === "acima"} />;
}

// Order bump em combo também: o plano base dele é o vitalício da VIP aberta.
const followsVip = (type: TgBoardKind, d: TgBoardData) => (type === "downsell" && !!d.dynamic) || (type === "combo" && !!d.as_bump) || Object.values(d.media_for ?? {}).some((v) => v.length);

function MessagePreview({ type, data }: Omit<P, "flow" | "wsId">) {
  const offers = useOffers().data ?? [];
  const vips = vipScreens(useReactFlow().getNodes() as never);
  const [vipId, setVipId] = useState(vips[0]?.id ?? "");
  const follows = followsVip(type, data);
  const vip = follows ? (vips.find((v) => v.id === vipId) ?? vips[0]) : undefined;
  const { text, buttons } = blockPreview({ type, data, offers, vip });
  const media = previewMedia(data, vip);
  const hidden = (data.media ?? []).length - media.length;
  return (
    <div className="space-y-3">
      {follows && vips.length > 0 && <VipPicker vips={vips} vip={vip} set={setVipId} />}
      <Phone title={data.label || "Prévia no Telegram"} text={text} media={media} buttons={buttons} above={data.text_pos === "acima"} />
      {type === "combo" && <EyePhone data={data} />}
      {hidden > 0 && <p className="text-[11px] text-muted-foreground">{hidden} mídia(s) deste bloco vão só para outras VIPs.</p>}
    </div>
  );
}

export function BlockPreview({ flow, wsId, type, data }: P) {
  if (type === "pix") return <PaymentPreview s={flow.settings ?? {}} set={() => undefined} wsId={wsId} />;
  if (type === "delay" || type === "start") return <p className="text-sm text-muted-foreground">Este bloco não manda mensagem.</p>;
  return <MessagePreview type={type} data={data} />;
}
