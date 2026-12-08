// Fluxo › Robôs: menu de comandos do robô (☰ no Telegram).
import { CommandsEditor } from "../CommandsEditor";
import { Card } from "./Fields";
import type { SectionProps } from "./SettingsSections";

export function CommandsCard({ s, set }: SectionProps) {
  return (
    <Card title="Menu de comandos (☰)" description="Os comandos que aparecem no menu do robô. Ao salvar, o Telegram é atualizado na hora.">
      <CommandsEditor value={s.commands} onChange={(v) => set({ commands: v })} />
    </Card>
  );
}
