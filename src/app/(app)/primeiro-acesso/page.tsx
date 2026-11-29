"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Lock, LogOut } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Form";
import { Notice } from "@/components/ui/Display";
import { useSession } from "@/components/providers/SessionProvider";
import { MIN_PASSWORD_LENGTH } from "@/lib/data/api";

export default function FirstAccessPage() {
  const { api, refresh, signOut } = useSession();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    if (password.length < MIN_PASSWORD_LENGTH) return setError(`A nova senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`);
    if (password !== confirmation) return setError("As senhas informadas não coincidem.");
    setBusy(true);
    try {
      await api.completeFirstLogin(password);
      setPassword("");
      setConfirmation("");
      await refresh();
      router.replace("/termos");
    } catch {
      setError("Não foi possível alterar a senha. Confira os requisitos e tente novamente.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="border-b border-line bg-surface px-5 py-4 pt-safe">
        <Logo size={30} />
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-5 px-5 py-8">
        <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
          <KeyRound className="size-6" />
        </span>
        <div>
          <h1 className="text-2xl font-bold">Primeiro acesso</h1>
          <p className="mt-2 text-sm text-muted">
            Sua senha provisória deve ser substituída por uma senha pessoal antes de acessar o TeamTalk.
          </p>
        </div>
        <form onSubmit={(e) => void submit(e)} className="space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-soft">
          <Field label="Nova senha" hint={`Mínimo de ${MIN_PASSWORD_LENGTH} caracteres`}>
            {(field) => (
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                <Input {...field} type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH}
                  value={password} onChange={(e) => setPassword(e.target.value)} className="pl-10" required />
              </div>
            )}
          </Field>
          <Field label="Confirmar nova senha">
            {(field) => (
              <Input {...field} type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH}
                value={confirmation} onChange={(e) => setConfirmation(e.target.value)} required />
            )}
          </Field>
          {error && <Notice tone="danger">{error}</Notice>}
          <Button type="submit" block size="lg" loading={busy}>Salvar senha e continuar</Button>
        </form>
        <Button variant="ghost" block icon={<LogOut className="size-4" />}
          onClick={() => void signOut().then(() => router.replace("/login"))}>
          Sair
        </Button>
        <p className="text-center text-xs text-muted">
          Sua senha não é mostrada ao Administrador e é processada pelo Supabase Auth.
        </p>
      </main>
    </div>
  );
}
