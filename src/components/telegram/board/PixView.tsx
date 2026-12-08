// Bloco PIX no quadro: mostra a mensagem do jeito que está configurada no fluxo (passo a passo ou simples).
import { useBoardTheme } from "@/lib/tgBoardTheme";
import { PIX_PLAIN_DEFAULT, PIX_STEPS_DEFAULT, pixStepButtons, useBoardFlow } from "@/lib/tgBoardFlow";
import type { TgBoardData } from "@/lib/tgBoard";
import { TgText } from "../flow/Preview";
import { Keyboard, Out } from "./TgView";

const CODE = "00020126…5204 (copia e cola)";

function Qr({ caption, style }: { caption?: string; style: { background: string; color: string } }) {
  return (
    <div className="w-28 overflow-hidden rounded-xl" style={style}>
      <div className="grid h-20 place-items-center bg-white text-[10px] text-black">QR Code</div>
      <p className="px-2 py-1 text-[10px]">{caption || "Escaneie o QR Code para pagar"}</p>
    </div>
  );
}

export function PixView({ data }: { data: TgBoardData }) {
  const t = useBoardTheme();
  const s = useBoardFlow();
  const steps = (s.pix_layout ?? "passos") === "passos";
  const bubble = { background: t.bubble, color: t.text };
  const b = "rounded-xl px-2.5 py-1.5 text-[12px]";
  return (
    <div className="space-y-1">
      {steps && s.pix_show_qr !== false && <Qr caption={s.pix_qr_caption} style={bubble} />}
      <div className={b} style={bubble}><TgText text={s.pix_text || (steps ? PIX_STEPS_DEFAULT : PIX_PLAIN_DEFAULT)} /></div>
      {steps && <div className={b} style={bubble}>{s.pix_copy_label || "Copie o código abaixo:"}</div>}
      <div className={`${b} font-mono text-[11px] opacity-80`} style={bubble}>{CODE}</div>
      {steps && <div className={b} style={bubble}><TgText text={s.pix_cta || "Após efetuar o pagamento, clique no botão abaixo ⤵️"} /></div>}
      <Keyboard rows={(steps ? pixStepButtons(s) : ["✅ Já paguei"]).map((text) => ({ text }))} />
      <div className="mt-1 rounded-lg border border-dashed px-2 py-1 text-[11px]" style={{ color: t.text, borderColor: t.muted }}>
        <p className="font-semibold">Pagou → 🔓 Entrega automática</p>
        <p className="opacity-70">Mensagem de pagamento aprovado + convite de cada grupo do que foi pago. Acontece sozinho, sem seta.</p>
      </div>
      <div className="relative text-right text-[11px]" style={{ color: t.muted }}>Depois da entrega<Out id="paid" /></div>
      <div className="relative text-right text-[11px]" style={{ color: t.muted }}>Não pagou em {data.unpaid_min ?? 30} min<Out id="unpaid" /></div>
    </div>
  );
}
