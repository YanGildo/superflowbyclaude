// Segundo cérebro · fase 2: texto livre com o Claude (Haiku). Consultas respondem na hora; gravar só depois do ✅ Salvar.
// Só o espaço privado do robô (b.workspace_id) e as notas da própria pessoa. Gasto contado por mês, com teto em R$.
import Anthropic from "npm:@anthropic-ai/sdk@1.20.0";
import { brl, db, ddmm, hhmm, spAt, spNow, type Any, type Brain } from "./db.ts";
import { agendaView, pendingView } from "./views.ts";

export const MODEL = "claude-haiku-5-5";
// shortcut: preço do Haiku 5.5 e dólar fixos; atualizar se o preço da API ou o câmbio mudarem muito.
const USD_IN = 0.10 / 1e6, USD_OUT = 0.50 / 1e6, USD_BRL = 5.6;
const MAX_ROUNDS = 4;

export type Proposal =
  | { kind: "nota"; texto: string }
  | { kind: "tarefa"; titulo: string; quando: "hoje" | "amanha" | "sem" }
  | { kind: "lembrete"; titulo: string; at: string }
  | { kind: "gasto"; valor: number; descricao: string; categoria_id: string | null; categoria: string | null };

const SYSTEM = `Você é o Segundo cérebro: o assistente pessoal de quem usa este robô de Telegram ligado ao Superflow (o sistema da pessoa).
A pessoa escreve do jeito que fala. Entenda e use as ferramentas:
- Para guardar algo (anotação, tarefa, lembrete, gasto), use as ferramentas propor_*. Nada é gravado antes de a pessoa tocar em ✅ Salvar, então nunca diga que já salvou: diga o que vai ficar salvo.
- Uma mensagem pode ter vários itens ("gastei 40 no mercado e 25 no uber"): proponha cada um.
- Para perguntas (agenda, pendentes, quanto gastou, o que anotou), use as ferramentas consultar_*/buscar_notas e responda com os números.
- Datas e horas são do fuso de São Paulo. "Hoje", "amanhã", "sexta" partem da data informada no início da mensagem.
- Lembrete precisa de data e hora; sem hora dita, pergunte. Tarefa sem data fica "sem".
- Responda em português, curto (1 a 3 frases), texto simples, sem Markdown.
- Se pedirem algo fora disso, diga em uma frase o que você sabe fazer.`;

const str = { type: "string" } as const;
const tool = (name: string, description: string, properties: Record<string, unknown> = {}): Anthropic.Tool => ({
  name, description, strict: true,
  input_schema: { type: "object", properties, required: Object.keys(properties), additionalProperties: false },
});
const TOOLS: Anthropic.Tool[] = [
  tool("consultar_agenda", "Agenda de hoje: compromissos, lembretes, tarefas do dia e contas que vencem hoje."),
  tool("consultar_pendentes", "Tarefas atrasadas, de hoje e sem prazo, e contas vencidas."),
  tool("consultar_gastos", "Gastos (saídas) num período, com total, total por categoria e os maiores lançamentos.", {
    de: { type: "string", description: "Data inicial yyyy-mm-dd" }, ate: { type: "string", description: "Data final yyyy-mm-dd (inclusive)" },
    categoria: { type: ["string", "null"], description: "Nome da categoria para filtrar, ou null para todas" },
  }),
  tool("buscar_notas", "Busca nas anotações da pessoa (Notas rápidas) por um trecho de texto.", { texto: str }),
  tool("propor_anotacao", "Propõe guardar uma anotação.", { texto: str }),
  tool("propor_tarefa", "Propõe criar uma tarefa.", { titulo: str, quando: { type: "string", enum: ["hoje", "amanha", "sem"] } }),
  tool("propor_lembrete", "Propõe um lembrete numa data e hora.", {
    titulo: str, data: { type: "string", description: "yyyy-mm-dd" }, hora: { type: "string", description: "HH:MM (24 h)" },
  }),
  tool("propor_gasto", "Propõe lançar um gasto (saída paga hoje).", {
    valor: { type: "number", description: "Valor em reais" }, descricao: str,
    categoria: { type: ["string", "null"], description: "Uma das categorias de gasto informadas, ou null" },
  }),
];

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
const noHtml = (s: string) => s.replace(/<[^>]+>/g, "");
const month = () => spNow().date.slice(0, 7);

/** Motivo de não usar a IA agora (ou null se pode). */
export function aiBlocked(b: Brain): "sem_chave" | "desligada" | "teto" | null {
  if (!b.ai_key_secret_id) return "sem_chave";
  if (!b.ai_on) return "desligada";
  if (b.ai_month === month() && Number(b.ai_cost_brl) >= Number(b.ai_cap_brl)) return "teto";
  return null;
}

async function aiKey(b: Brain) {
  const { data, error } = await db.rpc("tg_read_secret", { _secret: b.ai_key_secret_id });
  if (error || !data) throw new Error("Não consegui ler a chave da API do Claude no cofre.");
  return String(data);
}

async function categories(b: Brain): Promise<{ id: string; name: string }[]> {
  const { data } = await db.from("fin_categories").select("id,name").eq("workspace_id", b.workspace_id).in("kind", ["saida", "ambos"]).order("name");
  return (data ?? []) as Any[];
}

async function spending(b: Brain, cats: { id: string; name: string }[], i: Any) {
  const { data } = await db.from("transactions").select("amount,description,date,category_id").eq("workspace_id", b.workspace_id)
    .eq("type", "saida").is("deleted_at", null).gte("date", String(i.de)).lte("date", String(i.ate)).limit(1000);
  const name = new Map(cats.map((c) => [c.id, c.name]));
  let rows = ((data ?? []) as Any[]).map((r) => ({ ...r, amount: Number(r.amount), cat: name.get(r.category_id) ?? "Sem categoria" }));
  if (i.categoria) rows = rows.filter((r) => plain(r.cat).includes(plain(String(i.categoria))));
  const byCat: Record<string, number> = {};
  for (const r of rows) byCat[r.cat] = (byCat[r.cat] ?? 0) + r.amount;
  const top = [...rows].sort((a, z) => z.amount - a.amount).slice(0, 15).map((r) => `${ddmm(r.date)} ${brl(r.amount)} ${r.description ?? ""} (${r.cat})`);
  return JSON.stringify({ total: brl(rows.reduce((s, r) => s + r.amount, 0)), lancamentos: rows.length,
    por_categoria: Object.fromEntries(Object.entries(byCat).map(([k, v]) => [k, brl(v)])), maiores: top });
}

async function notes(b: Brain, q: string) {
  const { data } = await db.from("user_notes").select("body,created_at").eq("user_id", b.user_id)
    .ilike("body", `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`).order("created_at", { ascending: false }).limit(10);
  const rows = (data ?? []) as Any[];
  return rows.length ? rows.map((n) => `${ddmm(n.created_at)}: ${String(n.body).slice(0, 300)}`).join("\n") : "Nenhuma anotação com esse texto.";
}

/** Ferramenta de proposta → item para confirmar (null se inválida). */
function toProposal(name: string, i: Any, cats: { id: string; name: string }[]): Proposal | null {
  if (name === "propor_anotacao" && i.texto) return { kind: "nota", texto: String(i.texto) };
  if (name === "propor_tarefa" && i.titulo) return { kind: "tarefa", titulo: String(i.titulo), quando: ["hoje", "amanha"].includes(i.quando) ? i.quando : "sem" };
  if (name === "propor_lembrete" && i.titulo && /^\d{4}-\d{2}-\d{2}$/.test(i.data) && /^\d{1,2}:\d{2}$/.test(i.hora)) {
    const [h, m] = String(i.hora).split(":").map(Number);
    return h < 24 && m < 60 ? { kind: "lembrete", titulo: String(i.titulo), at: spAt(i.data, h, m) } : null;
  }
  if (name === "propor_gasto" && Number(i.valor) > 0) {
    const c = i.categoria ? cats.find((x) => plain(x.name) === plain(String(i.categoria))) ?? null : null;
    return { kind: "gasto", valor: Math.round(Number(i.valor) * 100) / 100, descricao: String(i.descricao ?? ""), categoria_id: c?.id ?? null, categoria: c?.name ?? null };
  }
  return null;
}

/** Uma linha por item, para a mensagem de confirmação. */
export function describe(p: Proposal) {
  if (p.kind === "nota") return `📝 ${p.texto}`;
  if (p.kind === "tarefa") return `✅ ${p.titulo} (${p.quando === "hoje" ? "hoje" : p.quando === "amanha" ? "amanhã" : "sem data"})`;
  if (p.kind === "lembrete") return `⏰ ${p.titulo} · ${ddmm(p.at)} às ${hhmm(p.at)}`;
  return `💸 ${brl(p.valor)}${p.descricao ? ` · ${p.descricao}` : ""}${p.categoria ? ` · ${p.categoria}` : ""}`;
}

async function runTool(b: Brain, cats: { id: string; name: string }[], name: string, i: Any) {
  if (name === "consultar_agenda") return noHtml((await agendaView(b)).text);
  if (name === "consultar_pendentes") return noHtml((await pendingView(b)).text);
  if (name === "consultar_gastos") return await spending(b, cats, i);
  if (name === "buscar_notas") return await notes(b, String(i.texto ?? ""));
  return "Ferramenta desconhecida.";
}

/** Manda o texto ao Claude, roda as consultas e devolve a resposta + o que propôs gravar. */
export async function askClaude(b: Brain, text: string): Promise<{ reply: string; proposals: Proposal[] }> {
  const client = new Anthropic({ apiKey: await aiKey(b), maxRetries: 1, timeout: 45_000 });
  const cats = await categories(b);
  const now = spNow();
  const weekday = new Date(`${now.date}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", timeZone: "UTC" });
  const context = `[Agora: ${weekday}, ${now.date} ${String(now.hour).padStart(2, "0")}:${String(now.minute).padStart(2, "0")} (São Paulo). ` +
    `Categorias de gasto: ${cats.map((c) => c.name).join(", ") || "nenhuma"}.]`;
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: `${context}\n\n${text}` }];
  const proposals: Proposal[] = [];
  let reply = "", usd = 0;
  try {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const r = await client.messages.create({ model: MODEL, max_tokens: 4000, system: SYSTEM, tools: TOOLS, messages, output_config: { effort: "low" } });
      usd += r.usage.input_tokens * USD_IN + r.usage.output_tokens * USD_OUT;
      if (r.stop_reason === "refusal") return { reply: "Não consigo ajudar com isso.", proposals: [] };
      reply = r.content.flatMap((c) => (c.type === "text" ? [c.text] : [])).join("\n").trim() || reply;
      const uses = r.content.filter((c): c is Anthropic.ToolUseBlock => c.type === "tool_use");
      if (r.stop_reason !== "tool_use" || !uses.length) break;
      messages.push({ role: "assistant", content: r.content });
      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const u of uses) {
        if (u.name.startsWith("propor_")) {
          const p = toProposal(u.name, u.input, cats);
          if (p) proposals.push(p);
          results.push({ type: "tool_result", tool_use_id: u.id, content: p ? "Mostrado para a pessoa confirmar com ✅ Salvar." : "Dados inválidos.", is_error: !p });
        } else {
          results.push({ type: "tool_result", tool_use_id: u.id, content: await runTool(b, cats, u.name, u.input).catch((e) => `Erro: ${(e as Error).message}`) });
        }
      }
      // Só propostas: não precisa de mais uma volta (economiza uma chamada).
      if (uses.every((u) => u.name.startsWith("propor_"))) break;
      messages.push({ role: "user", content: results });
    }
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error("A chave da API do Claude foi recusada. Troque no Superflow (Segundo cérebro).");
    if (e instanceof Anthropic.RateLimitError) throw new Error("A API do Claude pediu um tempo (limite). Tente de novo em 1 minuto.");
    throw e;
  } finally {
    if (usd > 0) await db.rpc("brain_ai_usage", { _bot: b.id, _month: month(), _brl: usd * USD_BRL });
  }
  return { reply, proposals };
}
