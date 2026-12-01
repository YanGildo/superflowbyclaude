// Pendências do Telegram: o que está impedindo vender ou entregar agora. Calculado a partir dos cadastros;
// cada item some sozinho quando o problema é resolvido.
import type { OfferVipGroup, PaymentEvent, TgBot, TgFlow, TgGateway, TgOffer, TgSecretStatus, VipGroup } from "@/integrations/supabase/types";

export type Severity = "venda" | "trafego" | "aviso";
export interface Issue {
  id: string; severity: Severity; title: string; impact: string; how: string; items: string[]; to: string;
}
export interface IssueInput {
  bots: TgBot[]; flows: TgFlow[]; offers: TgOffer[]; links: OfferVipGroup[]; groups: VipGroup[];
  gateways: TgGateway[]; secrets?: TgSecretStatus; events: PaymentEvent[];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function botIssues({ bots, secrets, flows }: IssueInput): Issue[] {
  const out: Issue[] = [];
  const noToken = bots.filter((b) => !secrets?.bots[b.id]?.token);
  if (noToken.length) out.push({
    id: "bot-token", severity: "trafego", title: `${plural(noToken.length, "robô sem token", "robôs sem token")}`,
    impact: "Quem clica no link do robô não recebe resposta.", how: "Em Meus robôs, toque em Conectar token e cole o token do @BotFather.",
    items: noToken.map((b) => b.name), to: "/telegram/robos",
  });
  const broken = bots.filter((b) => b.last_error && secrets?.bots[b.id]?.token);
  if (broken.length) out.push({
    id: "bot-erro", severity: "aviso", title: `${plural(broken.length, "robô com erro recente", "robôs com erro recente")}`,
    impact: "Alguma etapa falhou (PIX, convite ou mensagem).", how: "Veja o erro no card do robô. Depois de corrigir, toque em Reconectar para limpar o aviso.",
    items: broken.map((b) => `${b.name}: ${b.last_error}`), to: "/telegram/robos",
  });
  const noFlow = bots.filter((b) => !b.default_flow_id || !flows.some((f) => f.id === b.default_flow_id));
  if (noFlow.length) out.push({
    id: "bot-fluxo", severity: "trafego", title: `${plural(noFlow.length, "robô sem fluxo", "robôs sem fluxo")}`,
    impact: "O robô responde o /start, mas não mostra nenhum plano.", how: "Em Fluxos, abra o fluxo e adicione o robô na seção Robôs.",
    items: noFlow.map((b) => b.name), to: "/telegram/fluxos",
  });
  return out;
}

function flowIssues({ bots, flows, offers }: IssueInput): Issue[] {
  const out: Issue[] = [];
  const orphan = flows.filter((f) => !bots.some((b) => b.default_flow_id === f.id));
  if (orphan.length) out.push({
    id: "fluxo-sem-robo", severity: "aviso", title: `${plural(orphan.length, "fluxo sem robô", "fluxos sem robô")}`,
    impact: "Ninguém consegue chegar nesse fluxo.", how: "Abra o fluxo e adicione um robô na seção Robôs.", items: orphan.map((f) => f.name), to: "/telegram/fluxos",
  });
  const empty = flows.filter((f) => bots.some((b) => b.default_flow_id === f.id) && !offers.some((o) => o.flow_id === f.id && o.active && (o.role ?? "plano") === "plano"));
  if (empty.length) out.push({
    id: "fluxo-sem-plano", severity: "venda", title: `${plural(empty.length, "fluxo sem plano à venda", "fluxos sem plano à venda")}`,
    impact: "O lead chega e não tem o que comprar.", how: "Abra o fluxo, seção Planos, e crie ou reative um plano.", items: empty.map((f) => f.name), to: "/telegram/fluxos",
  });
  return out;
}

function deliveryIssues({ offers, links, groups }: IssueInput): Issue[] {
  const out: Issue[] = [];
  const active = offers.filter((o) => o.active);
  const noGroup = active.filter((o) => !links.some((l) => l.offer_id === o.id) && !(o.role === "pack" && o.delivery?.text));
  if (noGroup.length) out.push({
    id: "plano-sem-grupo", severity: "venda", title: `${plural(noGroup.length, "produto sem entrega", "produtos sem entrega")}`,
    impact: "A pessoa paga e não recebe acesso a nada.", how: "Abra o produto (plano, upsell, bump ou pack) e marque os grupos/canais que ele libera — ou, no pack, escreva o conteúdo de entrega.", items: noGroup.map((o) => o.name), to: "/telegram/fluxos",
  });
  const used = new Set(links.filter((l) => active.some((o) => o.id === l.offer_id)).map((l) => l.vip_group_id));
  const bad = groups.filter((g) => used.has(g.id) && (!g.bot_is_admin || !g.can_invite));
  if (bad.length) out.push({
    id: "grupo-sem-permissao", severity: "venda", title: `${plural(bad.length, "grupo de entrega quebrado", "grupos de entrega quebrados")}`,
    impact: "A próxima venda não vai receber o convite na hora.", how: "No Telegram, coloque o robô como administrador com permissão de convidar membros. Depois toque em Conferir permissões em Meus grupos.",
    items: bad.map((g) => `${g.title}${g.bot_is_admin ? " · sem permissão de convidar" : " · o robô não é admin"}`), to: "/telegram/vip",
  });
  return out;
}

function payIssues({ gateways, secrets, events, offers }: IssueInput): Issue[] {
  const out: Issue[] = [];
  const ready = gateways.filter((g) => g.active && secrets?.gateways[g.id]?.key);
  if (offers.some((o) => o.active) && !ready.length) out.push({
    id: "sem-gateway", severity: "venda", title: "Nenhuma gateway pronta para gerar PIX",
    impact: "O lead escolhe o plano e o PIX não é gerado.", how: "Em Gateways, cadastre a NXGate ou a SyncPay e cole as chaves.", items: gateways.map((g) => g.name), to: "/telegram/gateways",
  });
  const failing = ready.filter((g) => g.fail_count > 0);
  if (failing.length) out.push({
    id: "gateway-falhando", severity: ready.length > failing.length ? "aviso" : "venda",
    title: `${plural(failing.length, "gateway falhando", "gateways falhando")} ao gerar PIX`,
    impact: ready.length > failing.length ? "Os PIX estão saindo pelo próximo gateway da lista." : "Nenhum gateway está conseguindo gerar PIX.",
    how: "Em Gateways, veja o erro, confira as chaves e toque em Testar chave. O aviso some na próxima cobrança que der certo.",
    items: failing.map((g) => `${g.name}: ${g.last_error ?? ""}`), to: "/telegram/gateways",
  });
  const week = Date.now() - 7 * 86400_000;
  const failed = events.filter((e) => new Date(e.created_at).getTime() > week && (e.status.startsWith("erro") || e.status === "nao_confirmado" || e.signature_ok === false));
  if (failed.length) out.push({
    id: "aviso-pagamento", severity: "aviso", title: `${plural(failed.length, "aviso de pagamento com problema", "avisos de pagamento com problema")} nos últimos 7 dias`,
    impact: "Pode ter venda paga que não foi liberada sozinha.", how: "Confira em Financeiro › Avisos do gateway. O cliente pode tocar em \"Já paguei\" no robô para liberar.",
    items: failed.slice(0, 5).map((e) => `${new Date(e.created_at).toLocaleString("pt-BR")} · ${e.status}`), to: "/telegram/financeiro",
  });
  return out;
}

const ORDER: Record<Severity, number> = { venda: 0, trafego: 1, aviso: 2 };
export function findIssues(input: IssueInput): Issue[] {
  return [...payIssues(input), ...deliveryIssues(input), ...botIssues(input), ...flowIssues(input)].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
}
