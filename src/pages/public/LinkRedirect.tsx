import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { linkInfo, trackClick } from "@/hooks/useTgGrowth";

const KEYS = ["fbclid", "ttclid", "gclid", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "src", "sck"];
const cookie = (name: string) => document.cookie.split("; ").find((c) => c.startsWith(`${name}=`))?.split("=")[1] ?? "";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type W = Window & { fbq?: any; _fbq?: any; ttq?: any; TiktokAnalyticsObject?: string };

/** Carrega o pixel da Meta (PageView) — cria o cookie _fbp que melhora a correspondência das conversões. */
function loadMeta(id: string) {
  const w = window as W;
  if (w.fbq) return;
  const q: { (...a: unknown[]): void; queue: unknown[][]; loaded?: boolean; version?: string; push?: unknown; callMethod?: (...a: unknown[]) => void } = Object.assign(
    (...a: unknown[]) => { if (q.callMethod) q.callMethod(...a); else q.queue.push(a); }, { queue: [] as unknown[][] });
  q.push = q; q.loaded = true; q.version = "2.0";
  w.fbq = q; w._fbq = q;
  const s = document.createElement("script"); s.async = true; s.src = "https://connect.facebook.net/en_US/fbevents.js"; document.head.appendChild(s);
  w.fbq("init", id); w.fbq("track", "PageView");
}

type Q = unknown[] & Record<string, unknown>;
const methods = ["page", "track", "identify", "instances", "debug", "on", "off", "once", "ready", "alias", "group", "enableCookie", "disableCookie"];
const defer = (t: Q, m: string) => { t[m] = (...a: unknown[]) => { t.push([m, ...a]); }; };

/** Carrega o pixel do TikTok (page view) — cria o cookie _ttp. Mesmo formato do código oficial. */
function loadTikTok(id: string) {
  const w = window as W;
  if (w.ttq) return;
  const ttq = [] as unknown as Q;
  methods.forEach((m) => defer(ttq, m));
  const src = "https://analytics.tiktok.com/i18n/pixel/events.js";
  const inst = [] as unknown as Q; inst._u = src;
  ttq._i = { [id]: inst }; ttq._t = { [id]: Date.now() }; ttq._o = { [id]: {} };
  ttq.instance = (k: string) => { const e = ((ttq._i as Record<string, Q>)[k] ?? ([] as unknown as Q)); methods.forEach((m) => defer(e, m)); return e; };
  w.TiktokAnalyticsObject = "ttq"; w.ttq = ttq;
  const s = document.createElement("script"); s.async = true; s.src = `${src}?sdkid=${encodeURIComponent(id)}&lib=ttq`; document.head.appendChild(s);
  (ttq.page as () => void)();
}

/** Origem do clique: parâmetros do anúncio na URL + cookies dos pixels. */
function clickParams() {
  const url = new URL(window.location.href);
  const params: Record<string, string> = { page: `${url.origin}${url.pathname}` };
  for (const k of KEYS) { const v = url.searchParams.get(k); if (v) params[k] = v; }
  for (const [c, k] of [["_fbp", "fbp"], ["_fbc", "fbc"], ["_ttp", "ttp"]]) { const v = cookie(c); if (v) params[k] = v; }
  return params;
}

/** Página pública do link rastreado: registra a origem do clique e manda a pessoa para o robô no Telegram. */
export default function LinkRedirect() {
  const { code = "" } = useParams();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      const info = await linkInfo(code).catch(() => null);
      if (!info?.ok) { if (alive) setFailed(true); return; }
      if (info.meta) loadMeta(info.meta);
      if (info.tiktok) loadTikTok(info.tiktok);
      if (info.meta || info.tiktok) await wait(900);
      const r = await trackClick(code, clickParams()).catch(() => null);
      if (r?.url) window.location.replace(r.url); else if (alive) setFailed(true);
    })();
    return () => { alive = false; };
  }, [code]);
  return (
    <main className="grid min-h-dvh place-items-center bg-background p-6 text-center">
      {failed ? (
        <div><h1 className="font-heading text-xl font-semibold">Link indisponível</h1><p className="mt-1 text-sm text-muted-foreground">Esse link não existe mais ou o robô ainda não foi conectado.</p></div>
      ) : (
        <div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-5 animate-spin" aria-hidden />Abrindo o Telegram…</div>
      )}
    </main>
  );
}
