import { createRoot } from "react-dom/client";
import App from "./App";
import "@fontsource/montserrat/400.css";
import "@fontsource/montserrat/500.css";
import "@fontsource/montserrat/600.css";
import "@fontsource/montserrat/700.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "./index.css";
import { applyTheme, readTheme } from "./lib/theme";
import { installMobileKeyboardFix } from "./lib/mobileKeyboard";

applyTheme(readTheme());
installMobileKeyboardFix();

// Service worker só para as notificações de venda (não guarda páginas em cache).
if ("serviceWorker" in navigator && import.meta.env.PROD) void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);

const root = document.getElementById("root");
if (!root) throw new Error("index.html sem o elemento #root");
createRoot(root).render(<App />);
