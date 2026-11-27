import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Check, Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export function Pill({ tone, children }: { tone: "good" | "warn" | "bad" | "muted"; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
      tone === "good" && "bg-success/10 text-success", tone === "warn" && "bg-warning/15 text-warning",
      tone === "bad" && "bg-destructive/10 text-destructive", tone === "muted" && "bg-muted text-muted-foreground")}>{children}</span>
  );
}

export function CopyText({ value, label }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-2 py-1.5">
      <code className="min-w-0 flex-1 truncate text-xs">{value}</code>
      <Button type="button" size="sm" variant="ghost" className="h-7" aria-label={label ?? "Copiar"}
        onClick={() => { void navigator.clipboard.writeText(value); setDone(true); toast.success("Copiado"); setTimeout(() => setDone(false), 1500); }}>
        {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      </Button>
    </div>
  );
}

export interface SecretField { key: string; label: string; placeholder?: string; help?: string; required?: boolean }

/** Janela para colar chaves. O valor vai direto para o servidor e não volta mais para a tela. */
export function SecretDialog({ open, onOpenChange, title, description, fields, onSubmit, children }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: ReactNode; fields: SecretField[];
  onSubmit: (v: Record<string, string>) => Promise<unknown>; children?: ReactNode;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (open) { setValues({}); setError(null); } }, [open]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const missing = fields.find((f) => f.required && !values[f.key]?.trim());
    if (missing) return setError(`Preencha: ${missing.label}.`);
    if (!fields.some((f) => values[f.key]?.trim())) return setError("Cole pelo menos uma chave.");
    setBusy(true); setError(null);
    try { await onSubmit(values); onOpenChange(false); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-heading">{title}</DialogTitle>
          {description && <DialogDescription asChild><div className="space-y-1">{description}</div></DialogDescription>}
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3" noValidate>
          {fields.map((f) => (
            <div key={f.key} className="space-y-1.5">
              <Label htmlFor={`sec-${f.key}`}>{f.label}{f.required ? " *" : ""}</Label>
              <Input id={`sec-${f.key}`} type="password" autoComplete="off" spellCheck={false} value={values[f.key] ?? ""}
                onChange={(e) => setValues((p) => ({ ...p, [f.key]: e.target.value }))} placeholder={f.placeholder} className="h-9 font-mono" />
              {f.help && <p className="text-[11px] text-muted-foreground">{f.help}</p>}
            </div>
          ))}
          {children}
          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
          <DialogFooter>
            <Button type="submit" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />}Salvar no cofre</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
      {items.map((s, i) => <li key={i}>{s}</li>)}
    </ol>
  );
}
