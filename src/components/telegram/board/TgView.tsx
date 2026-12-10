import type { CSSProperties, ReactNode } from "react";
import { useReactFlow, Handle, Position } from "@xyflow/react";
import { ExternalLink, Music, Play } from "lucide-react";
import { brl } from "@/hooks/useTelegram";
import type { TgMedia, TgOffer } from "@/integrations/supabase/types";
import { comboTotal, isPack, TG_BTN_COLORS, type TgBoardData, type TgBoardKind } from "@/lib/tgBoard";
import { useBoardTheme } from "@/lib/tgBoardTheme";
import { TgText } from "../flow/Preview";
import { InlineText } from "./InlineText";
import { buttonKeys, planKeys, type Key } from "@/lib/tgBoardKeys";
import { Piece } from "./Piece";
import { OfferTag } from "../OfferTag";

/** Bolinha de saída na borda direita do bloco, na altura do botão. */
export function Out({ id }: { id: string }) {
  return <Handle id={id} type="source" position={Position.Right} style={{ right: -15 }} className="!size-3 !border-2 !border-card !bg-primary" />;
}

function Thumb({ m, spoiler }: { m: TgMedia; spoiler?: boolean }) {
  const blur = spoiler ? "blur-md scale-110" : "";
  if (m.type === "video") {
    return (
      <div className="relative size-full">
        <video src={m.url} muted playsInline preload="metadata" className={`size-full object-cover ${blur}`} />
        <span className="absolute inset-0 grid place-items-center"><span className="grid size-8 place-items-center rounded-full bg-black/55 text-white"><Play className="size-4" /></span></span>
      </div>
    );
  }
  return <img src={m.url} alt="" className={`size-full object-cover ${blur}`} />;
}

const GRID: Record<number, string> = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-2", 4: "grid-cols-2" };

/** Mídias como no Telegram: álbum (juntas, na largura do texto) ou soltas (uma por mensagem). */
export function MediaView({ media, mode, spoiler, node }: { media: TgMedia[]; mode?: TgBoardData["media_mode"]; spoiler?: boolean; node?: string }) {
  const at = (m: TgMedia) => `m:${media.indexOf(m)}`;
  const t = useBoardTheme();
  const vis = media.filter((m) => m.type !== "audio");
  const audios = media.filter((m) => m.type === "audio");
  const audio = audios.map((a, i) => (
    <Piece key={a.url + i} node={node} at={at(a)}><div className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-[12px]" style={{ background: t.bubble, color: t.text }}><Music className="size-4" />Áudio</div></Piece>
  ));
  if (!vis.length) return <>{audio}</>;
  if (mode === "soltas") {
    return <>{vis.map((m, i) => <Piece key={m.url + i} node={node} at={at(m)} className="aspect-video overflow-hidden rounded-xl"><Thumb m={m} spoiler={spoiler} /></Piece>)}{audio}</>;
  }
  const cols = GRID[vis.length] ?? "grid-cols-3";
  return (
    <>
      <div className={`grid gap-0.5 overflow-hidden rounded-t-xl ${cols}`}>
        {vis.map((m, i) => <Piece key={m.url + i} node={node} at={at(m)} className={vis.length === 3 && i === 0 ? "col-span-2 aspect-video" : vis.length === 1 ? "aspect-video" : "aspect-square"}><Thumb m={m} spoiler={spoiler} /></Piece>)}
      </div>
      {audio}
    </>
  );
}



/** Teclado de botões do Telegram. Botão com id ganha a bolinha de saída. */
export function Keyboard({ rows, node }: { rows: Key[]; node?: string }) {
  const t = useBoardTheme();
  if (!rows.length) return null;
  return (
    <div className="mt-0.5 grid gap-0.5">
      {rows.map((k, i) => {
        const style: CSSProperties = { background: k.color ? TG_BTN_COLORS[k.color] : t.button };
        const key = (
          <div className="relative flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-center text-[12px] font-medium text-white" style={style}>
            {k.tag && <OfferTag tag={k.tag} className="absolute left-1 top-1/2 -translate-y-1/2" />}
            <span className="truncate">{k.text || "botão"}</span>{k.url && <ExternalLink className="size-3 shrink-0 opacity-80" />}
            {k.id && <Out id={k.id} />}
          </div>
        );
        const row = k.side ? <div className="flex gap-0.5"><div className="min-w-0 flex-1">{key}</div><div className="flex flex-1 items-center justify-center rounded-md py-1.5 text-[12px]" style={style}>{k.side}</div></div> : key;
        return k.at ? <Piece key={k.at} node={node} at={k.at}>{row}</Piece> : <div key={(k.id ?? "") + i}>{row}</div>;
      })}
    </div>
  );
}

/** Balão de texto do robô (com edição ali mesmo ao clicar duas vezes). */
export function TextBubble({ id, text, top, children }: { id: string; text: string; top?: boolean; children?: ReactNode }) {
  const t = useBoardTheme();
  return (
    <div className={`whitespace-pre-wrap break-words px-2.5 py-1.5 text-[12.5px] leading-snug ${top ? "rounded-b-xl" : "rounded-xl"}`} style={{ background: t.bubble, color: t.text }}>
      <InlineText id={id} text={text}><TgText text={text} /></InlineText>
      {children}
    </div>
  );
}

const bubbleStyle = (t: ReturnType<typeof useBoardTheme>) => ({ background: t.bubble, color: t.text });

/** Mensagem completa: mídia + texto (acima ou abaixo) + botões. */
export function MessageView({ id, data, keys, extra }: { id: string; data: TgBoardData; keys: Key[]; extra?: ReactNode }) {
  const media = data.media ?? [];
  const text = data.text ?? "";
  const album = media.length > 0 && data.media_mode !== "soltas";
  const above = data.text_pos === "acima";
  const mediaEl = <MediaView media={media} mode={data.media_mode} spoiler={data.media_spoiler} node={id} />;
  const bubble = (top?: boolean) => <Piece node={text ? id : undefined} at="t"><TextBubble id={id} text={text} top={top}>{extra}</TextBubble></Piece>;
  return (
    <div className="space-y-1">
      {above && bubble()}
      <div className={album && !above ? "overflow-hidden rounded-xl" : ""}>
        {mediaEl}
        {!above && bubble(album)}
      </div>
      <Keyboard rows={keys} node={id} />
    </div>
  );
}

function PlanLines({ offers, pct }: { offers: TgOffer[]; pct: number }) {
  if (!offers.length) return <p className="mt-1 text-[11px] opacity-70">Nenhum plano escolhido</p>;
  return (
    <div className="mt-1 space-y-0.5 text-[12px]">
      {offers.map((o) => <p key={o.id}>• <b>{o.name}</b> — {pct ? <s className="opacity-60">{brl(Number(o.price))}</s> : null} {brl(pct ? Math.round(Number(o.price) * (100 - pct)) / 100 : Number(o.price))}</p>)}
    </div>
  );
}

/** Vitrine de planos (ou downsell). */
export function PlansView({ id, data, offers }: { id: string; data: TgBoardData; offers: TgOffer[] }) {
  if (data.dynamic) return <MessageView id={id} data={data} keys={[{ id: "buy", text: `${data.buy_text || "{produto} · {valor}"} (vitalício da VIP aberta${data.discount ? `, -${data.discount}%` : ""})` }]} />;
  const chosen = (data.offer_ids ?? []).map((x) => offers.find((o) => o.id === x)).filter(Boolean) as TgOffer[];
  const keys = [...planKeys(data, offers), ...buttonKeys(data)];
  return <MessageView id={id} data={data} keys={keys} extra={data.list_plans === true || !chosen.length ? <PlanLines offers={chosen} pct={Number(data.discount ?? 0)} /> : null} />;
}

/** Order bump em combo: o botão de seguir só com o plano escolhido. */
function BumpSkip({ text }: { text?: string }) {
  const t = useBoardTheme();
  return (
    <>
      <div className="rounded-md px-2 py-1.5 text-center text-[12px] text-white" style={{ background: t.button }}>{text || "➡️ Não, quero só o meu plano"} (também segue &quot;Finalizou&quot;)</div>
      <p className="text-center text-[10px]" style={{ color: t.muted }}>order bump: o plano escolhido entra no preço e não aparece</p>
    </>
  );
}

/** Monte seu combo: cada item é um botão de marcar; o de finalizar mostra o total com desconto. */
export function ComboView({ id, data, offers }: { id: string; data: TgBoardData; offers: TgOffer[] }) {
  const t = useBoardTheme();
  const chosen = (data.offer_ids ?? []).map((x) => offers.find((o) => o.id === x)).filter(Boolean) as TgOffer[];
  const sample = chosen.filter((o) => !(data.exclusive ?? []).includes(o.id) || o.id === (data.exclusive ?? []).find((e) => chosen.some((c) => c.id === e))).slice(0, 2);
  const price = comboTotal(data, sample.map((o) => Number(o.price)));
  const label = (o: TgOffer) => (data.plan_buttons?.[o.id]?.text || `${o.name} · {valor}`).replace(/\{valor\}/g, brl(Number(o.price)));
  const keys: Key[] = chosen.map((o) => ({ text: `${sample.includes(o) ? "✅" : "⬜"} ${label(o)}`, color: data.plan_buttons?.[o.id]?.color, at: `p:${o.id}`, tag: o.tag }));
  const tiers = data.price_mode === "fixed"
    ? (data.prices ?? []).filter((x) => x.price > 0).map((x) => `${x.qty} = ${brl(x.price)}`).join(" · ")
    : (data.tiers ?? []).filter((x) => x.pct > 0).map((x) => `${x.min}+ = -${x.pct}%`).join(" · ");
  return (
    <div className="space-y-1">
      <MessageView id={id} data={data} keys={keys} extra={<p className="mt-1 text-[11px] opacity-70">{tiers || "Sem preço por quantidade"}{data.exclusive?.length ? " · só 1 dos itens marcados como \"um só\"" : ""}</p>} />
      <div className="relative flex items-center justify-center rounded-md px-2 py-1.5 text-[12px] font-semibold text-white" style={{ background: TG_BTN_COLORS.success }}>
        {data.finish_text || "💰 Finalizar"} · {brl(price.total)}{price.label ? ` (${price.label})` : ""}<Out id="ok" />
      </div>
      <ComboExtras data={data} items={chosen} />
      <p className="text-center text-[10px]" style={{ color: t.muted }}>exemplo com 2 itens marcados</p>
    </div>
  );
}

function ComboExtras({ data, items }: { data: TgBoardData; items: TgOffer[] }) {
  const first = items[0];
  const t = useBoardTheme();
  return (
    <>
      {data.as_bump && <BumpSkip text={data.skip_text} />}
      {data.preview_eye && first && <EyePreview items={items} data={data} />}
      {!first && <p className="rounded-md px-2 py-1 text-[11px]" style={bubbleStyle(t)}>⚠️ Escolha os itens do combo</p>}
    </>
  );
}

/** Etapa do 👁: o que aparece quando a pessoa toca no olho (texto e mídia da tela do grupo + voltar). */
const NUMS = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣", "🔟"];

function EyeMenu({ items, data }: { items: TgOffer[]; data: TgBoardData }) {
  const t = useBoardTheme();
  const keys = [...items.slice(0, 10).map((_, i) => NUMS[i]), data.preview_back || "↩️ Voltar"];
  return (
    <>
      <div className="mt-1 rounded-md px-2 py-1 text-center text-[11px] text-white" style={{ background: t.button }}>{data.preview_btn || "👁 Toque aqui para ver a prévia"}</div>
      <p className="mt-1.5 whitespace-pre-line rounded-lg px-2 py-1 text-[11px]" style={bubbleStyle(t)}>{`${data.preview_ask || "Qual prévia você quer ver?"}\n\n${items.slice(0, 10).map((o, i) => `${NUMS[i]} ${o.name}`).join("\n")}`}</p>
      <div className="mt-0.5 grid grid-cols-3 gap-0.5">{keys.map((k, i) => <div key={i} className="truncate rounded-md py-1 text-center text-[11px] text-white" style={{ background: t.button }}>{k}</div>)}</div>
    </>
  );
}

function EyePreview({ items, data }: { items: TgOffer[]; data: TgBoardData }) {
  const t = useBoardTheme();
  const offer = items[0];
  const back = data.preview_back;
  const tela = useReactFlow().getNodes().find((n) => n.type === "plans" && ((n.data as TgBoardData).offer_ids ?? []).includes(offer.id));
  const d = (tela?.data ?? {}) as TgBoardData;
  const img = (d.media ?? []).find((m) => m.type === "photo");
  return (
    <div className="mt-2 rounded-lg border border-dashed p-1.5" style={{ borderColor: t.muted }}>
      <EyeMenu items={items} data={data} />
      <p className="mb-1 mt-2 text-[10px] font-semibold" style={{ color: t.muted }}>Ao tocar em 1️⃣ ({offer.name})</p>
      <div className="overflow-hidden rounded-lg" style={bubbleStyle(t)}>
        {img ? <img src={img.url} alt="" className="h-20 w-full object-cover" /> : (d.media?.length ? <div className="grid h-12 place-items-center text-[10px] opacity-70">🎬 mídia da tela</div> : null)}
        <p className="line-clamp-3 px-2 py-1 text-[11px]">{(d.text || "Texto da tela deste grupo").replace(/<[^>]+>/g, "")}</p>
      </div>
      <div className="mt-1 rounded-md px-2 py-1 text-center text-[11px] text-white" style={{ background: t.button }}>{back || "↩️ Voltar ao combo"}</div>
      {!tela && <p className="mt-1 text-[10px] text-warning">Nenhuma tela de planos tem este plano: a prévia não abre.</p>}
    </div>
  );
}

/** Order bump e upsell: pergunta de sim/não. */
export function YesNoView({ id, type, data, offers }: { id: string; type: TgBoardKind; data: TgBoardData; offers: TgOffer[] }) {
  const t = useBoardTheme();
  if (type === "upsell" && isPack(data)) return <PackView id={id} data={data} offers={offers} />;
  const o = offers.find((x) => x.id === data.offer_id);
  const price = o ? brl(Math.max(0.01, Math.round(Number(o.price) * (100 - Number(data.discount ?? 0))) / 100)) : "—";
  const keys: Key[] = [{ id: "yes", text: data.yes_text || `✅ Sim, quero (${price})`, color: "success" }, { id: "no", text: data.no_text || "Não, obrigado" }];
  const product = o ? <p className="mt-1 text-[11px] opacity-70">{"{produto}"} = {o.name} · {"{valor}"} = {price}</p> : null;
  return (
    <div className="space-y-1">
      {!o && <p className="rounded-md px-2 py-1 text-[11px]" style={bubbleStyle(t)}>⚠️ Escolha o produto {type === "bump" ? "do order bump" : "do upsell"}</p>}
      <MessageView id={id} data={data} keys={keys} extra={product} />
    </div>
  );
}

/** Upsell em pacote: todos os grupos marcados, com o preço para a quantidade cheia. */
function PackView({ id, data, offers }: { id: string; data: TgBoardData; offers: TgOffer[] }) {
  const t = useBoardTheme();
  const items = (data.offer_ids ?? []).map((x) => offers.find((o) => o.id === x)).filter(Boolean) as TgOffer[];
  const total = comboTotal(data, items.map((o) => Number(o.price)));
  const v = { quantidade: String(items.length), valor: brl(total.total) };
  const yes = (data.yes_text || "✅ Quero os {quantidade} por {valor}").replace(/\{(quantidade|valor)\}/g, (_, k: "quantidade" | "valor") => v[k]);
  const keys: Key[] = [{ id: "yes", text: yes, color: "success" }, { id: "no", text: data.no_text || "Não, obrigado" }];
  const extra = <p className="mt-1 text-[11px] opacity-70">{items.length} grupos · {brl(total.full)} → {brl(total.total)} (pula o que a pessoa já tem)</p>;
  return (
    <div className="space-y-1">
      {!items.length && <p className="rounded-md px-2 py-1 text-[11px]" style={bubbleStyle(t)}>⚠️ Escolha os grupos do pacote</p>}
      <MessageView id={id} data={data} keys={keys} extra={extra} />
    </div>
  );
}

/** Início: a pessoa manda /start. */
export function StartView() {
  const t = useBoardTheme();
  return (
    <div className="relative flex justify-end">
      <span className="rounded-xl px-2.5 py-1 font-mono text-[12px]" style={{ background: t.user, color: t.text }}>/start</span>
      <Out id="out" />
    </div>
  );
}

/** Espera X minutos. */
export function DelayView({ data }: { data: TgBoardData }) {
  const t = useBoardTheme();
  const m = Number(data.minutes ?? 0);
  const when = !m ? "Na hora" : m % 1440 === 0 ? `${m / 1440} dia(s)` : m % 60 === 0 ? `${m / 60} hora(s)` : `${m} min`;
  return (
    <div className="relative rounded-xl px-2.5 py-2 text-center text-[12px]" style={{ background: t.bubble, color: t.text }}>
      ⏱ {when}{m > 0 && data.only_if_not_bought !== false ? <span className="block text-[10px] opacity-70">só se ainda não comprou</span> : null}
      {data.restart ? <span className="block text-[10px] opacity-70">🔁 recomeça a sequência</span> : null}
      <Out id="out" />
    </div>
  );
}
