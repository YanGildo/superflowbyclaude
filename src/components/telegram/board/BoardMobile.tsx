// Quadro no celular: blocos e painel do bloco abrem por baixo (tela quase cheia), e o modo tela cheia.
import type { ReactNode } from "react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

/** No celular, o conteúdo (blocos, editar, prévia, versões) abre numa folha por baixo; no computador fica ao lado. */
export function MobileSheet({ mobile, open, onClose, title, children }: { mobile: boolean; open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!mobile) return <>{children}</>;
  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="bottom" className="h-[90dvh] overflow-y-auto rounded-t-2xl p-0 [&>aside]:w-full [&>aside]:border-0">
        <SheetTitle className="sr-only">{title}</SheetTitle>
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-muted" aria-hidden />
        {children}
      </SheetContent>
    </Sheet>
  );
}

