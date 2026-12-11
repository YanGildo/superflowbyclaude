// Mensagens prontas do Telegram: modelos de remarketing por público ("Para quem") e respostas rápidas da conversa com o lead.
import type { TgAudienceType } from "@/integrations/supabase/types";

export type CampaignTemplate = { title: string; name: string; text: string; discount: number };

/** Modelos de campanha por público. {nome} e {saudacao} são trocados pelo robô no envio. */
export const CAMPAIGN_TEMPLATES: Record<TgAudienceType, CampaignTemplate[]> = {
  nao_pagaram: [
    { title: "Convite com desconto", name: "Quem não comprou — desconto", discount: 20,
      text: "{saudacao}, {nome}! 👋\nVi que você passou por aqui e ainda não entrou no VIP.\nSó hoje liberei <b>20% off</b> para você conhecer. Escolha seu plano 👇" },
    { title: "Prova social", name: "Quem não comprou — prova social", discount: 0,
      text: "{nome}, essa semana muita gente nova entrou no VIP e está curtindo demais 🔥\nAinda dá tempo de entrar também. Os planos estão logo abaixo 👇" },
  ],
  pix_pendente: [
    { title: "PIX esquecido", name: "PIX pendente — lembrete", discount: 0,
      text: "{nome}, seu PIX ficou pendente e o acesso ainda não foi liberado 😕\nSe ainda quiser entrar, é só escolher o plano de novo 👇" },
    { title: "Último empurrão", name: "PIX pendente — desconto", discount: 15,
      text: "{nome}, guardei uma condição especial para você terminar sua compra: <b>15% off</b> só nas próximas horas ⏳\nEscolha o plano abaixo 👇" },
  ],
  ex_clientes: [
    { title: "Volta com desconto", name: "Ex-clientes — volta", discount: 30,
      text: "{saudacao}, {nome}! Sentimos sua falta no VIP 💜\nPara você voltar, liberei <b>30% off</b> em qualquer plano. Vale por pouco tempo 👇" },
    { title: "Novidades", name: "Ex-clientes — novidades", discount: 0,
      text: "{nome}, muita coisa nova entrou no VIP desde que você saiu 👀\nSe quiser ver de perto, os planos estão aqui embaixo 👇" },
  ],
  vips: [
    { title: "Upgrade de plano", name: "VIPs — upgrade", discount: 15,
      text: "{nome}, obrigado por estar no VIP! 🙌\nQuem troca para um plano maior economiza mais: <b>15% off</b> para você hoje 👇" },
    { title: "Aviso / novidade", name: "VIPs — aviso", discount: 0,
      text: "{saudacao}, {nome}! Passando para avisar que tem conteúdo novo no VIP hoje 🔥 Corre lá conferir!" },
  ],
  compradores: [
    { title: "Oferta para quem já comprou", name: "Compradores — oferta", discount: 25,
      text: "{nome}, como você já é da casa, preparei uma oferta só para quem já comprou: <b>25% off</b> 👇" },
  ],
  todos: [
    { title: "Promoção relâmpago", name: "Todos — promoção relâmpago", discount: 30,
      text: "⚡ <b>Promoção relâmpago</b> ⚡\n{nome}, só hoje: <b>30% off</b> em todos os planos. Depois volta ao preço normal 👇" },
    { title: "Aviso geral", name: "Todos — aviso", discount: 0,
      text: "{saudacao}, {nome}! Tenho uma novidade para você. Dá uma olhada nos planos abaixo 👇" },
  ],
};

/** Respostas rápidas da conversa (o {nome} é trocado na hora pelo primeiro nome do lead). */
export const QUICK_REPLIES: { title: string; text: string }[] = [
  { title: "Oi", text: "Oi, {nome}! Tudo bem? Posso te ajudar com alguma coisa? 😊" },
  { title: "Como pagar", text: "{nome}, é só tocar em /start, escolher o plano e pagar o PIX. O acesso chega aqui na hora, automático ✅" },
  { title: "PIX pendente", text: "{nome}, vi que seu PIX ficou pendente. Quer que eu te ajude a finalizar? Se o código expirou, é só gerar outro pelo /start." },
  { title: "Acesso liberado", text: "Prontinho, {nome}! Seu acesso foi liberado ✅ Qualquer coisa é só chamar aqui." },
  { title: "Desconto", text: "{nome}, consegui um desconto especial para você hoje. Toca em /start e escolhe o plano 👇" },
  { title: "Obrigado", text: "Obrigado, {nome}! 💜 Qualquer dúvida estou por aqui." },
];

/** Troca {nome}; sem nome, tira o {nome} e a vírgula junto ("Oi, {nome}!" → "Oi!"). */
export const fillName = (text: string, name: string | null) => (name?.trim()
  ? text.replace(/\{nome\}/g, () => name.trim())
  : text.replace(/,?\s*\{nome\}\s*,?\s*/g, (m) => (m.includes(",") ? " " : "")).replace(/\s+([!?.,])/g, "$1").replace(/^\s+/gm, ""));
