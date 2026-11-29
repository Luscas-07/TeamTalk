"use client";
import { useRef, useState } from "react";
import { FileText, Paperclip, SendHorizontal, X } from "lucide-react";
import { MAX_ATTACHMENT_BYTES } from "@/lib/data";
import { cn, formatBytes } from "@/lib/utils";
import { useT } from "../providers/PreferencesProvider";
import { useToast } from "../providers/ToastProvider";

export function Composer({
  onSend, canAttach, disabled,
}: { onSend: (body: string, file: File | null) => void; canAttach: boolean; disabled?: boolean }) {
  const t = useT();
  const toast = useToast();
  const [body, setBody] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const resize = () => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  };

  const submit = () => {
    const text = body.trim();
    if ((!text && !file) || disabled) return;
    onSend(text, file);
    setBody("");
    setFile(null);
    requestAnimationFrame(() => {
      resize();
      ta.current?.focus();
    });
  };

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_ATTACHMENT_BYTES) {
      toast.show({ tone: "error", title: t.chat.fileTooLarge, body: `${f.name} · ${formatBytes(f.size)}` });
      return;
    }
    setFile(f);
  };

  const canSend = !disabled && (body.trim().length > 0 || !!file);

  return (
    <div className="border-t border-line bg-surface/95 px-2 py-2 pb-safe backdrop-blur md:px-4 md:py-3">
      {file && (
        <div className="mx-1 mb-2 flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-2 animate-fade-in">
          <FileText className="size-5 shrink-0 text-brand-700" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{file.name}</span>
          <span className="text-xs text-muted">{formatBytes(file.size)}</span>
          <button onClick={() => setFile(null)} className="rounded-full p-1.5 text-muted hover:bg-hover" aria-label={t.common.cancel}>
            <X className="size-4" />
          </button>
        </div>
      )}
      <div className="flex items-end gap-1.5">
        {canAttach ? (
          <>
            <input ref={fileInput} type="file" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={disabled}
              aria-label={t.chat.attach}
              title={t.chat.attach}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-hover hover:text-fg disabled:opacity-50"
            >
              <Paperclip className="size-[22px]" />
            </button>
          </>
        ) : (
          <span className="inline-flex size-11 shrink-0 items-center justify-center text-muted/50" title={t.chat.attachBlocked}>
            <Paperclip className="size-[22px]" aria-label={t.chat.attachBlocked} />
          </span>
        )}
        <label className="sr-only" htmlFor="tt-composer">{t.chat.placeholder}</label>
        <textarea
          id="tt-composer"
          ref={ta}
          rows={1}
          value={body}
          maxLength={4000}
          placeholder={t.chat.placeholder}
          onChange={(e) => { setBody(e.target.value); resize(); }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          className="tt-scroll max-h-40 min-h-11 flex-1 resize-none rounded-3xl border border-line bg-surface-2 px-4 py-[10px] text-[15px] leading-6 text-fg placeholder:text-muted focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-600/10"
        />
        <button
          type="button"
          onClick={submit}
          disabled={!canSend}
          aria-label={t.chat.send}
          title={t.chat.send}
          className={cn(
            "inline-flex size-11 shrink-0 items-center justify-center rounded-full transition active:scale-95",
            canSend ? "bg-brand-700 text-white shadow-soft hover:bg-brand-800" : "bg-hover text-muted",
          )}
        >
          <SendHorizontal className="size-5" />
        </button>
      </div>
    </div>
  );
}
