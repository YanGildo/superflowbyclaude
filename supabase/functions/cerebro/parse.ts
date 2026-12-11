// Segundo cérebro · entender valor ("35,90 almoço") e quando ("amanhã 9h", "em 30 min", "25/12 14:30").
import { addDays, spAt, spNow } from "./db.ts";

/** "35,90 almoço" → { amount: 35.9, description: "almoço" }. Sem número = null. */
export function parseExpense(text: string): { amount: number; description: string } | null {
  const m = text.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/i);
  if (!m) return null;
  const raw = m[1];
  const amount = raw.includes(",") ? Number(raw.replace(/\./g, "").replace(",", "."))
    : /^\d{1,3}(\.\d{3})+$/.test(raw) ? Number(raw.replace(/\./g, "")) : Number(raw);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const description = (text.slice(0, m.index) + " " + text.slice((m.index ?? 0) + m[0].length))
    .replace(/\b(reais|real|conto|contos)\b/gi, " ").replace(/^\s*(de|no|na|com|em|pra|para)\s+/i, "").replace(/\s+(de|no|na|com|em|pra|para)\s*$/i, "")
    .replace(/\s+/g, " ").trim();
  return { amount: Math.round(amount * 100) / 100, description };
}

const WEEK = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];
const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

/** Hora escrita: "18h", "18:30", "18h30", "às 9" → [h, m] (ou null). */
function timeOf(s: string): [number, number] | null {
  const m = s.match(/\b(\d{1,2}):(\d{2})\b/) ?? s.match(/\b(\d{1,2})h(\d{2})?\b/) ?? s.match(/\b(\d{1,2})\s*horas?\b/)
    ?? s.match(/\bas\s+(\d{1,2})\b/) ?? s.match(/^(\d{1,2})$/);
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2] ?? 0);
  return h <= 23 && min <= 59 ? [h, min] : null;
}

/** Quando lembrar → instante ISO (no futuro) ou null se não entendeu. */
export function parseWhen(input: string, now = new Date()): string | null {
  const s = plain(input).replace(/\s+/g, " ");
  const rel = s.match(/(?:em|daqui(?: a)?)\s*(\d+)\s*(min|minutos?|h|hs|horas?|d|dias?)\b/);
  if (rel) {
    const n = Number(rel[1]), u = rel[2][0];
    return new Date(now.getTime() + n * (u === "m" ? 6e4 : u === "h" ? 36e5 : 864e5)).toISOString();
  }
  const today = spNow(now).date;
  let date: string | null = null;
  if (/\bdepois de amanha\b/.test(s)) date = addDays(today, 2);
  else if (/\bamanha\b/.test(s)) date = addDays(today, 1);
  else if (/\bhoje\b/.test(s)) date = today;
  const dm = s.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (dm) {
    const y = dm[3] ? (dm[3].length === 2 ? `20${dm[3]}` : dm[3]) : today.slice(0, 4);
    date = `${y}-${dm[2].padStart(2, "0")}-${dm[1].padStart(2, "0")}`;
    if (!dm[3] && date < today) date = `${Number(y) + 1}${date.slice(4)}`;
  }
  const wd = WEEK.findIndex((w) => new RegExp(`\\b${w}\\b`).test(s));
  if (!date && wd >= 0) {
    const cur = new Date(`${today}T12:00:00Z`).getUTCDay();
    date = addDays(today, ((wd - cur + 7) % 7) || 7);
  }
  const rest = dm ? s.replace(dm[0], " ") : s;
  const t = timeOf(rest.replace(/\s+/g, " ").trim());
  if (!date && !t) return null;
  const [h, m] = t ?? [9, 0];
  let at = spAt(date ?? today, h, m);
  // Só a hora e ela já passou hoje → amanhã.
  if (!date && Date.parse(at) <= now.getTime()) at = spAt(addDays(today, 1), h, m);
  return Date.parse(at) > now.getTime() - 60_000 ? at : null;
}

/** Botões prontos de "quando". */
export function quickWhen(key: string, now = new Date()): string | null {
  const today = spNow(now).date;
  if (key === "30m") return new Date(now.getTime() + 30 * 6e4).toISOString();
  if (key === "1h") return new Date(now.getTime() + 36e5).toISOString();
  if (key === "3h") return new Date(now.getTime() + 3 * 36e5).toISOString();
  if (key === "18h") return spAt(spNow(now).hour >= 18 ? addDays(today, 1) : today, 18);
  if (key === "am9") return spAt(addDays(today, 1), 9);
  return null;
}
