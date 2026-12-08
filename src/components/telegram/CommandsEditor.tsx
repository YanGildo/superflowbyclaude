// Editor do menu de comandos do robô (usado no Fluxo › Robôs e no Quadro › Menu).
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmojiInput } from "@/components/common/Emoji";
import type { TgCommand } from "@/integrations/supabase/types";
import { cleanCommand, COMMAND_ACTIONS, DEFAULT_COMMANDS } from "@/lib/tgCommands";

type P = { value: TgCommand[] | undefined; onChange: (v: TgCommand[]) => void };

function Row({ c, set, remove }: { c: TgCommand; set: (c: TgCommand) => void; remove: () => void }) {
  return (
    <div className="space-y-1.5 rounded-md border p-2">
      <div className="flex items-center gap-1.5">
        <span className="text-sm text-muted-foreground">/</span>
        <Input value={c.command} onChange={(e) => set({ ...c, command: cleanCommand(e.target.value) })} placeholder="comando" aria-label="Comando" className="h-8 w-32" />
        <EmojiInput value={c.description} onValue={(v) => set({ ...c, description: v.slice(0, 60) })} placeholder="Texto no menu" aria-label="Texto no menu" className="flex-1" />
        <Button type="button" size="icon" variant="ghost" className="size-8 shrink-0" aria-label="Remover comando" onClick={remove}><Trash2 className="size-4" /></Button>
      </div>
      <select value={c.action} onChange={(e) => set({ ...c, action: e.target.value as TgCommand["action"] })} aria-label="O que o comando faz" className="h-8 w-full rounded-md border bg-background px-2 text-xs">
        {COMMAND_ACTIONS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
      </select>
      {c.action === "texto" && <Input value={c.text ?? ""} onChange={(e) => set({ ...c, text: e.target.value })} placeholder="Mensagem que o robô responde" aria-label="Mensagem" className="h-8 text-xs" />}
    </div>
  );
}

export function CommandsEditor({ value, onChange }: P) {
  const list = value ?? DEFAULT_COMMANDS;
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">Aparece no botão ☰ Menu ao lado do campo de mensagem no Telegram. &quot;Suporte&quot; usa o @ suporte do fluxo (ou o link de ajuda do PIX); &quot;Meus acessos&quot; mostra os grupos da pessoa e até quando valem.</p>
      {list.map((c, i) => <Row key={i} c={c} set={(n) => onChange(list.map((x, j) => (j === i ? n : x)))} remove={() => onChange(list.filter((_, j) => j !== i))} />)}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" disabled={list.length >= 20} onClick={() => onChange([...list, { command: "", description: "", action: "texto" }])}><Plus className="size-4" />Comando</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => onChange(DEFAULT_COMMANDS)}><RotateCcw className="size-4" />Voltar ao padrão</Button>
      </div>
    </div>
  );
}
