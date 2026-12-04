// Tema do quadro (claro/escuro) e cores do "Telegram" dentro dos blocos.
import { createContext, useContext } from "react";

export type BoardTheme = "claro" | "escuro";

export const TG_THEME = {
  escuro: { chat: "#0e1621", bubble: "#182533", text: "#ffffff", muted: "rgba(255,255,255,.55)", button: "rgba(43,82,120,.85)", link: "#6ab3f3", user: "#2b5278" },
  claro: { chat: "#c9d8c0", bubble: "#ffffff", text: "#000000", muted: "rgba(0,0,0,.5)", button: "rgba(0,0,0,.28)", link: "#168acd", user: "#effdde" },
} as const;

export const BoardThemeContext = createContext<BoardTheme>("escuro");
export const useBoardTheme = () => TG_THEME[useContext(BoardThemeContext)];

/** Ação "editar o texto aqui" pedida pelo menu do botão direito (id do bloco). */
export const InlineEditContext = createContext<{ editing: string | null; setEditing: (id: string | null) => void }>({ editing: null, setEditing: () => undefined });

const KEY = "superflow.quadro.tema";
export function savedTheme(): BoardTheme {
  try { return localStorage.getItem(KEY) === "claro" ? "claro" : "escuro"; } catch { return "escuro"; }
}
export function saveTheme(t: BoardTheme) {
  try { localStorage.setItem(KEY, t); } catch { /* navegador sem armazenamento */ }
}
