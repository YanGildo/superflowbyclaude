// Prévia das mensagens do robô: troca as variáveis por valores de exemplo.
const SAMPLE: Record<string, string> = {
  nome: "João", plano: "VIP Mensal", valor: "R$ 29,90", saudacao: "Boa noite", dias: "3", data_expiracao: "10/12/2026",
  "bot.nome": "Seu robô", "bot.username": "seu_bot", produto: "Pack extra", link: "t.me/+abc", uf: "SP",
};
export const fillSample = (t: string) => t.replace(/\{([\w.]+)\}/g, (m, k) => SAMPLE[k] ?? m);
