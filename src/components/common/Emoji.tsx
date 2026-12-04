import { useRef, useState, type ComponentProps } from "react";
import { Smile } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { insertAt } from "@/lib/textInsert";

const GROUPS: { name: string; list: string }[] = [
  { name: "Mais usados", list: "🔥 ✅ 👇 👉 💎 👑 ⭐ 🌟 ✨ 💰 💸 💵 🎁 🚀 ⚡ ⏰ ⏳ 🔒 🔓 🔞 📦 📲 💬 ❤️ 😍 😈 😏 🥵 👀 💦 🍑 🍆 🎉 🏆 💯 🆕 🆓 ❗ ⚠️ ❌ ➕" },
  { name: "Carinhas", list: "😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 😉 😌 😍 🥰 😘 😗 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 😐 😏 😒 🙄 😬 😮 😯 😲 😳 🥺 😢 😭 😤 😡 🤬 🥵 🥶 😱 😴 🤤 😎 🤓 😈 👿 💀 🤡 👻" },
  { name: "Gestos e pessoas", list: "👍 👎 👌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🖐️ 👋 👏 🙌 🙏 💪 🫶 🤝 ✍️ 💅 👄 👅 👁️ 👀 🧑 👨 👩 👫 👬 👭 💏 💑 🫦" },
  { name: "Símbolos", list: "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 ♠️ ♥️ ♦️ ♣️ ✔️ ☑️ ✅ ❌ ❎ ➕ ➖ ✖️ ➡️ ⬅️ ⬆️ ⬇️ ↗️ 🔝 🔛 🔜 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 🟥 🟩 🟦 🔶 🔷 🔸 🔹 1️⃣ 2️⃣ 3️⃣ 4️⃣ 5️⃣ 6️⃣ 7️⃣ 8️⃣ 9️⃣ 🔟" },
  { name: "Objetos", list: "📌 📍 📎 🔗 📝 📋 📅 📆 🗓️ 📊 📈 📉 💳 🧾 🏦 💼 📱 💻 🖥️ 📷 📸 🎥 🎬 📺 🎧 🎤 🔔 🔕 📣 📢 💡 🔑 🗝️ 🔐 🛒 🛍️ 🎀 🎈 🎊 🍾 🥂 🍷 🍓 🍒 🌶️ 🌹 🌈 ☀️ 🌙 🌎 🇧🇷 🇵🇹 🇺🇸" },
];

/** Painel de emojis que abre ali mesmo (sem pop-up). Clique num emoji para colocar onde está o cursor. */
export function EmojiPanel({ onPick, className }: { onPick: (e: string) => void; className?: string }) {
  const [tab, setTab] = useState(0);
  return (
    <div className={cn("nodrag nowheel rounded-md border bg-popover p-1.5 text-popover-foreground shadow-sm", className)} role="dialog" aria-label="Emojis">
      <div className="mb-1 flex flex-wrap gap-0.5">
        {GROUPS.map((g, i) => (
          <button key={g.name} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setTab(i)}
            className={cn("rounded px-1.5 py-0.5 text-[10px]", i === tab ? "bg-primary text-primary-foreground" : "hover:bg-accent")}>{g.name}</button>
        ))}
      </div>
      <div className="grid max-h-40 grid-cols-10 gap-0.5 overflow-y-auto">
        {GROUPS[tab].list.split(" ").map((e, i) => (
          <button key={e + i} type="button" onMouseDown={(ev) => ev.preventDefault()} onClick={() => onPick(e)} className="grid size-7 place-items-center rounded text-base hover:bg-accent" aria-label={`Emoji ${e}`}>{e}</button>
        ))}
      </div>
    </div>
  );
}

/** Botão 😀 que abre o painel de emojis logo abaixo. */
export function EmojiToggle({ onPick, className }: { onPick: (e: string) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className={cn("relative inline-flex", className)}>
      <button type="button" title="Emojis" aria-label="Emojis" aria-expanded={open} onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}
        className={cn("grid h-7 min-w-7 place-items-center rounded px-1 hover:bg-accent", open && "bg-accent")}><Smile className="size-3.5" /></button>
      {open && <EmojiPanel className="absolute right-0 top-8 z-50 w-72" onPick={onPick} />}
    </span>
  );
}

/** Campo de texto de uma linha com botão de emoji no fim. */
export function EmojiInput({ value, onValue, className, ...rest }: Omit<ComponentProps<typeof Input>, "value" | "onChange"> & { value: string; onValue: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className={cn("relative flex items-center", className)}>
      <Input ref={ref} value={value} onChange={(e) => onValue(e.target.value)} className="pr-9" {...rest} />
      <EmojiToggle className="absolute right-1" onPick={(e) => onValue(insertAt(ref.current, value, e))} />
    </div>
  );
}
