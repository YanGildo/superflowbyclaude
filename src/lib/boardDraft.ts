// Rascunho do Quadro: alteração não salva sobrevive à troca de tela do Superflow. Some ao salvar, descartar ou sair da conta.
import type { TgBoard } from "./tgBoard";

const PREFIX = "sf-board-draft:";
/** board = o que está na tela; base = o quadro do servidor quando a edição começou (para avisar se mudou em outro lugar). */
export type BoardDraft = { board: TgBoard; base: string | null };

export function readBoardDraft(flowId: string): BoardDraft | null {
  try { return JSON.parse(localStorage.getItem(PREFIX + flowId) ?? "null") as BoardDraft | null; } catch { return null; }
}
export function writeBoardDraft(flowId: string, d: BoardDraft) {
  try { localStorage.setItem(PREFIX + flowId, JSON.stringify(d)); } catch { /* sem armazenamento */ }
}
export function clearBoardDraft(flowId: string) {
  try { localStorage.removeItem(PREFIX + flowId); } catch { /* sem armazenamento */ }
}
/** Ao sair da conta: apaga todos os rascunhos (o próximo login no aparelho não herda nada). */
export function clearAllBoardDrafts() {
  try { Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k)); } catch { /* sem armazenamento */ }
}
