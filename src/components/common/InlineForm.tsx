import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Loader2, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FieldInput } from "@/components/personal/FormDialog";
import { cn } from "@/lib/utils";
import { fromForm, toForm, type Field, type FormValues } from "@/lib/formFields";

/**
 * Formulário aberto na própria página (sem janela por cima). Mesmos campos do FormDialog.
 * Aparece onde for colocado e rola a tela até ele quando abre. Para trocar de registro, use key={id}.
 */
export function InlineForm({ open, onOpenChange, title, description, fields, initial, onSubmit, onDelete, pending, children, submitLabel = "Salvar", className }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: ReactNode; fields: Field[];
  initial?: object | null; onSubmit: (v: Record<string, unknown>) => unknown; onDelete?: () => void; pending?: boolean;
  children?: ReactNode; submitLabel?: string; className?: string;
}) {
  const [values, setValues] = useState<FormValues>({});
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    setValues(toForm(fields, initial as Record<string, unknown> | null)); setError(null);
    requestAnimationFrame(() => {
      ref.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      ref.current?.querySelector<HTMLElement>("input, textarea, button[role='combobox']")?.focus({ preventScroll: true });
    });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const missing = fields.find((f) => f.required && !values[f.key]?.trim());
    if (missing) return setError(`Preencha: ${missing.label}.`);
    // onSubmit pode devolver false para manter o formulário aberto (ex.: validação extra).
    // Erro jogado pelo onSubmit aparece dentro do formulário (que continua aberto).
    try {
      if ((await onSubmit(fromForm(fields, values))) === false) return;
    } catch (err) {
      return setError((err as Error).message);
    }
    onOpenChange(false);
  };
  return (
    <section ref={ref} className={cn("scroll-mt-4 rounded-xl border-2 border-primary/30 bg-card p-4 sm:p-5", className)} aria-label={title}>
      <div className="mb-3 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-base font-semibold">{title}</h2>
          {description && <div className="mt-0.5 text-sm text-muted-foreground">{description}</div>}
        </div>
        <Button type="button" size="icon" variant="ghost" className="size-8" aria-label="Fechar" onClick={() => onOpenChange(false)}><X className="size-4" /></Button>
      </div>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2" noValidate>
        {fields.map((f) => (
          <div key={f.key} className={cn("space-y-1.5", f.half ? "sm:col-span-1" : "sm:col-span-2")}>
            <Label htmlFor={`ff-${f.key}`}>{f.label}{f.required ? " *" : ""}</Label>
            <FieldInput f={f} value={values[f.key] ?? ""} set={(v) => setValues((p) => ({ ...p, [f.key]: v }))} />
            {f.help && <p className="text-[11px] text-muted-foreground">{f.help}</p>}
          </div>
        ))}
        {children && <div className="sm:col-span-2">{children}</div>}
        {error && <p className="text-sm text-destructive sm:col-span-2" role="alert">{error}</p>}
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
          <Button type="submit" disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />}{submitLabel}</Button>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
          {onDelete && (
            <Button type="button" variant="ghost" className="ml-auto text-destructive"
              onClick={() => { if (window.confirm("Excluir este registro?")) { onDelete(); onOpenChange(false); } }}><Trash2 className="size-4" />Excluir</Button>
          )}
        </div>
      </form>
    </section>
  );
}
