import { useState, type FormEvent } from "react";
import { KeyRound, Loader2, LogOut, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authApi, useAuth } from "@/lib/auth";

/** Segurança da conta: trocar a senha e sair de todos os aparelhos. */
export function SecurityCard() {
  const { updatePassword } = useAuth();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState<"pw" | "all" | null>(null);
  const [confirm, setConfirm] = useState(false);
  const change = async (e: FormEvent) => {
    e.preventDefault();
    if (pw.length < 8) return toast.error("A senha precisa ter pelo menos 8 caracteres.");
    if (pw !== pw2) return toast.error("As duas senhas não são iguais.");
    setBusy("pw");
    const err = await updatePassword(pw);
    setBusy(null);
    if (err) return toast.error(err);
    setPw(""); setPw2(""); toast.success("Senha trocada.");
  };
  const everywhere = async () => {
    setBusy("all");
    const err = await authApi.signOutEverywhere();
    setBusy(null);
    if (err) toast.error(err);
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="size-4 text-primary" />Segurança</CardTitle>
        <CardDescription>Troque a senha ou encerre o acesso em todos os aparelhos onde você entrou.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <form className="grid max-w-md gap-3" onSubmit={change}>
          <div className="space-y-1.5"><Label htmlFor="sec-pw">Nova senha</Label><Input id="sec-pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="sec-pw2">Repita a nova senha</Label><Input id="sec-pw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></div>
          <Button type="submit" variant="outline" className="w-fit" disabled={busy !== null}>{busy === "pw" ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}Trocar senha</Button>
        </form>
        <div className="space-y-2 border-t pt-4">
          <p className="text-sm">Perdeu o celular ou entrou num computador que não é seu? Saia de todos os aparelhos de uma vez. Você vai precisar entrar de novo aqui também.</p>
          {!confirm ? (
            <Button variant="outline" onClick={() => setConfirm(true)}><LogOut className="size-4" />Sair de todos os aparelhos</Button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
              <span className="flex-1">Encerrar todas as sessões agora?</span>
              <Button variant="ghost" size="sm" onClick={() => setConfirm(false)}>Cancelar</Button>
              <Button variant="destructive" size="sm" onClick={everywhere} disabled={busy !== null}>{busy === "all" ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}Sair de todos</Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
