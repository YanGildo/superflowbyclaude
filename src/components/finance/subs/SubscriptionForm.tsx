// Cadastro/edição de assinatura (Financeiro › Assinaturas), aberto na própria página (sem pop-up).
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { RefSelect, SimpleSelect } from "@/components/common/RefSelect";
import { MoneyInput } from "../MoneyInput";
import type { Payable } from "@/integrations/supabase/types";
import { useAccounts, useCards, useCategories, useFinMutations } from "@/hooks/useFinance";
import { useWorkspace } from "@/lib/workspace";
import { brlFromUsd, usdRate, CYCLE_LABEL, SUB_PRESETS, initialSubForm, subPayload, validateSubForm, type SubCycle, type SubForm } from "@/lib/subscriptions";

type SetField = <K extends keyof SubForm>(k: K, v: SubForm[K]) => void;
const CYCLES = (Object.keys(CYCLE_LABEL) as SubCycle[]).map((c) => ({ value: c, label: CYCLE_LABEL[c] }));

function Presets({ set }: { set: SetField }) {
  return (
    <div className="flex flex-wrap gap-1.5 sm:col-span-2" aria-label="Sugestões">
      {SUB_PRESETS.map((p) => (
        <button key={p.title} type="button" className="rounded-full border px-2.5 py-1 text-xs hover:bg-accent"
          onClick={() => { set("title", p.title); set("cycle", p.cycle); if (p.link) set("link", p.link); }}>{p.title}</button>
      ))}
    </div>
  );
}

const CURRENCIES = [{ value: "BRL", label: "Real (R$)" }, { value: "USD", label: "Dólar (US$)" }];

/** Valor em reais, ou em dólar com a cotação (o valor em reais é calculado e é o que entra no financeiro). */
function AmountFields({ f, set }: { f: SubForm; set: SetField }) {
  const brl = brlFromUsd(f.usd, f.rate);
  const fetchRate = async () => { const r = await usdRate(); if (r) set("rate", r.toFixed(4).replace(".", ",")); };
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="sub-cur">Moeda</Label>
        <SimpleSelect id="sub-cur" value={f.currency} onChange={(v) => set("currency", v as SubForm["currency"])} options={CURRENCIES} />
      </div>
      {f.currency === "BRL" ? (
        <div className="space-y-1.5">
          <Label htmlFor="sub-amount">Valor de cada cobrança</Label>
          <MoneyInput id="sub-amount" value={f.amount} onChange={(e) => set("amount", e.target.value)} />
        </div>
      ) : (
        <div className="space-y-1.5">
          <Label htmlFor="sub-usd">Valor em US$</Label>
          <Input id="sub-usd" inputMode="decimal" value={f.usd} onChange={(e) => set("usd", e.target.value)} placeholder="20,00" />
        </div>
      )}
      {f.currency === "USD" && (
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="sub-rate">Cotação (R$ por US$, com IOF se quiser o valor da fatura)</Label>
          <div className="flex gap-2">
            <Input id="sub-rate" inputMode="decimal" value={f.rate} onChange={(e) => set("rate", e.target.value)} placeholder="5,4000" />
            <Button type="button" variant="outline" onClick={() => void fetchRate()}>Cotação de hoje</Button>
          </div>
          <p className="text-xs text-muted-foreground">{brl ? `Entra no financeiro como ${brl.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} por cobrança.` : "Preencha o valor e a cotação."}</p>
        </div>
      )}
    </>
  );
}

function PayFields({ f, set }: { f: SubForm; set: SetField }) {
  const { data: accounts = [] } = useAccounts();
  const { data: cards = [] } = useCards();
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="sub-card">Cartão</Label>
        <RefSelect id="sub-card" value={f.card_id} onChange={(v) => set("card_id", v)} options={cards} placeholder="Não é no cartão" />
      </div>
      {!f.card_id && (
        <div className="space-y-1.5">
          <Label htmlFor="sub-acc">Sai da conta</Label>
          <RefSelect id="sub-acc" value={f.account_id} onChange={(v) => set("account_id", v)} options={accounts} placeholder="Sem conta" />
        </div>
      )}
    </>
  );
}

export function SubscriptionForm({ open, onOpenChange, sub }: { open: boolean; onOpenChange: (o: boolean) => void; sub?: Payable | null }) {
  const { businesses, businessFilter } = useWorkspace();
  const { data: categories = [] } = useCategories();
  const { data: accounts = [] } = useAccounts();
  const m = useFinMutations("payables");
  const [f, setF] = useState<SubForm | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setError(null);
    setF(initialSubForm(sub, { businessFilter, firstAccountId: accounts[0]?.id ?? null }));
  }, [open, sub]); // eslint-disable-line react-hooks/exhaustive-deps
  const cats = useMemo(() => categories.filter((c) => c.kind === "ambos" || c.kind === "saida"), [categories]);
  if (!f || !open) return null;
  const set: SetField = (k, v) => setF((p) => (p ? { ...p, [k]: v } : p));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = validateSubForm(f);
    if (problem) return setError(problem);
    await m.save.mutateAsync(subPayload(f, sub?.id));
    onOpenChange(false);
  };
  return (
    <section className="mb-5 rounded-xl border bg-card p-4" aria-label={sub ? "Editar assinatura" : "Nova assinatura"}>
        <h2 className="font-heading text-base font-semibold">{sub ? `Editar ${sub.title}` : "Nova assinatura"}</h2>
        <p className="mb-3 text-xs text-muted-foreground">Cada cobrança paga vira um lançamento de saída e a próxima é criada sozinha.</p>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2" noValidate>
          {!sub && <Presets set={set} />}
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="sub-title">Assinatura</Label>
            <Input id="sub-title" value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Ex.: Claude Pro" />
          </div>
          <AmountFields f={f} set={set} />
          <div className="space-y-1.5">
            <Label htmlFor="sub-cycle">Cobrança</Label>
            <SimpleSelect id="sub-cycle" value={f.cycle} onChange={(v) => set("cycle", v as SubCycle)} options={CYCLES} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sub-date">Próxima cobrança</Label>
            <Input id="sub-date" type="date" value={f.date} onChange={(e) => set("date", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sub-cat">Categoria</Label>
            <RefSelect id="sub-cat" value={f.category_id} onChange={(v) => set("category_id", v)} options={cats} placeholder="Sem categoria" />
          </div>
          <PayFields f={f} set={set} />
          <label className="flex items-start gap-2 text-sm sm:col-span-2">
            <Switch checked={f.auto_pay} onCheckedChange={(v) => set("auto_pay", v)} className="mt-0.5" />
            <span>Débito automático<span className="block text-xs text-muted-foreground">No dia da cobrança ela é lançada como paga sozinha. Desligue se você paga na mão.</span></span>
          </label>
          <div className="space-y-1.5">
            <Label htmlFor="sub-link">Link (para cancelar ou ver a fatura)</Label>
            <Input id="sub-link" value={f.link} onChange={(e) => set("link", e.target.value)} placeholder="https://" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sub-biz">Negócio</Label>
            <RefSelect id="sub-biz" value={f.business_id} onChange={(v) => set("business_id", v)} options={businesses} placeholder="Sem negócio" />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="sub-notes">Observações</Label>
            <Textarea id="sub-notes" rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Ex.: plano, conta usada, quando revisar" />
          </div>
          {error && <p className="text-sm text-destructive sm:col-span-2" role="alert">{error}</p>}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={m.save.isPending}>{m.save.isPending && <Loader2 className="size-4 animate-spin" />}Salvar</Button>
          </div>
        </form>
    </section>
  );
}
