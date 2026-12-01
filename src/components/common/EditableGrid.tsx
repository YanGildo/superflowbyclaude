import { Fragment, type ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Lista em cartões onde o item em edição vira o formulário no mesmo lugar (sem janela por cima).
 * - loading: mostra o esqueleto; empty: o que aparece quando não há itens (some enquanto cria um novo).
 */
export function EditableGrid<T extends { id: string }>({ items, editingId, form, render, loading, empty, creating, className = "grid gap-3 md:grid-cols-2" }: {
  items: T[]; editingId?: string | null; form: ReactNode; render: (item: T) => ReactNode;
  loading?: boolean; empty?: ReactNode; creating?: boolean; className?: string;
}) {
  if (loading) return <Skeleton className="h-40 rounded-xl" />;
  if (!items.length) return creating ? null : <>{empty}</>;
  return (
    <div className={className}>
      {items.map((it) => (it.id === editingId
        ? <div key={it.id} className="md:col-span-2 xl:col-span-full">{form}</div>
        : <Fragment key={it.id}>{render(it)}</Fragment>))}
    </div>
  );
}
