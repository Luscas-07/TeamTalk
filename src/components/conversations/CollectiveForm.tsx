"use client";
import { useState } from "react";
import { Hash, Megaphone, Users } from "lucide-react";
import type { CollectiveInput, PostingPolicy } from "@/lib/data";
import { cn } from "@/lib/utils";
import { Button } from "../ui/Button";
import { Field, Input, Textarea } from "../ui/Form";
import { useT } from "../providers/PreferencesProvider";

/** Campos de grupo/canal (nome, descrição e, em canais, quem publica). */
export function CollectiveForm({
  kind, initial, submitLabel, busy, onSubmit, onCancel, children,
}: {
  kind: "group" | "channel";
  initial?: Partial<CollectiveInput>;
  submitLabel: string;
  busy?: boolean;
  onSubmit: (input: CollectiveInput) => void;
  onCancel?: () => void;
  children?: React.ReactNode;
}) {
  const t = useT();
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [policy, setPolicy] = useState<PostingPolicy>(initial?.posting_policy ?? "all");
  const [error, setError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (n.length < 2 || n.length > 80) {
      setError(t.manageConv.nameError);
      return;
    }
    onSubmit({ name: n, description: description.trim() || null, posting_policy: kind === "channel" ? policy : "all" });
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Field label={t.manageConv.name} error={error}>
        {(p) => (
          <div className="relative">
            {kind === "group" ? (
              <Users className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            ) : (
              <Hash className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            )}
            <Input {...p} value={name} maxLength={80} autoComplete="off" className="pl-10"
              onChange={(e) => { setName(e.target.value); setError(null); }} />
          </div>
        )}
      </Field>
      <Field label={t.manageConv.description} hint={`${description.length}/280`}>
        {(p) => <Textarea {...p} rows={3} maxLength={280} value={description} onChange={(e) => setDescription(e.target.value)} />}
      </Field>

      {kind === "channel" && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">{t.manage.postingPolicy}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(["all", "admins"] as const).map((v) => (
              <label
                key={v}
                className={cn(
                  "flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border p-3 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-600",
                  policy === v ? "border-brand-700 bg-brand-50 dark:bg-brand-900/30" : "border-line hover:bg-hover",
                )}
              >
                <input type="radio" name="posting" className="mt-1 size-4 accent-brand-700" checked={policy === v} onChange={() => setPolicy(v)} />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-sm font-semibold">
                    {v === "admins" && <Megaphone className="size-4 text-brand-700 dark:text-brand-300" aria-hidden />}
                    {v === "all" ? t.manage.postingAll : t.manage.postingAdmins}
                  </span>
                  {v === "admins" && <span className="block text-xs text-muted">{t.manage.postingAdminsHelp}</span>}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {children}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onCancel && <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>{t.common.cancel}</Button>}
        <Button type="submit" loading={busy} size="lg">{submitLabel}</Button>
      </div>
    </form>
  );
}
