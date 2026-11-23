import { KeyRound, RefreshCw, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { PageHeader, EmptyState } from "@/components/common/PageHeader";
import { WidgetCard } from "@/components/widgets/WidgetCard";
import { useScope } from "@/hooks/useScope";
import { useWidgets } from "@/hooks/useWidgets";
import { useWorkspace } from "@/lib/workspace";
import { WIDGETS, widgetScript } from "@/lib/widgetScripts";

const STEPS = [
  "Instale o app Scriptable no iPhone.",
  "Copie o código do widget aqui embaixo.",
  "No Scriptable, toque em +, cole o código, dê um nome e toque ▶︎ uma vez para testar.",
  "Na tela inicial: segure, + , Scriptable, escolha o tamanho. Depois segure o widget > Editar widget > Script: o que você criou.",
];

export default function Widgets() {
  const { wsId } = useScope();
  const { workspace } = useWorkspace();
  const { token, data, generate } = useWidgets(wsId);
  const cfg = token.data && {
    url: import.meta.env.VITE_SUPABASE_URL as string, key: import.meta.env.VITE_SUPABASE_ANON_KEY as string,
    token: token.data, appUrl: window.location.origin,
  };

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader eyebrow="Sistema" title="Widgets do iPhone"
        description={`Resumos do espaço "${workspace?.name ?? ""}" para a tela inicial, via app Scriptable. Atualizam sozinhos a cada ~15 min.`}
        actions={token.data && (
          <AlertDialog>
            <AlertDialogTrigger asChild><Button variant="outline"><RefreshCw className="size-4" />Trocar token</Button></AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Trocar o token?</AlertDialogTitle>
                <AlertDialogDescription>Os widgets já instalados param de funcionar até você colar o código novo. Use se o código vazou.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={() => generate.mutate()}>Trocar</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )} />

      <ol className="mb-6 list-decimal space-y-1 rounded-xl border bg-card p-4 pl-8 text-sm text-muted-foreground">
        {STEPS.map((s) => <li key={s}>{s}</li>)}
      </ol>

      {token.isLoading ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : !cfg ? (
        <EmptyState icon={Smartphone} title="Crie seu token de widget"
          description="O token vai dentro do código e deixa o celular ler só estes resumos, sem precisar de login."
          action={<Button onClick={() => generate.mutate()} disabled={generate.isPending}><KeyRound className="size-4" />Gerar token</Button>} />
      ) : (
        <>
          {data.error && <p className="mb-4 text-sm text-destructive">Não consegui carregar a prévia: {data.error.message}</p>}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {WIDGETS.map((w) => <WidgetCard key={w.id} w={w} data={data.data} code={widgetScript(w, cfg)} />)}
          </div>
        </>
      )}
    </div>
  );
}
