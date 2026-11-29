"use client";
import { memo, useRef, type TouchEvent } from "react";
import { AlertCircle, Ban, Check, Clock, Download, FileText, RotateCcw, Trash2, X } from "lucide-react";
import type { Message } from "@/lib/data";
import { avatarTone, cn, formatBytes, formatTime } from "@/lib/utils";
import { usePrefs } from "../providers/PreferencesProvider";

export type UiMessage = Message & { status: "sent" | "sending" | "failed"; file?: File | null };

interface Props {
  m: UiMessage;
  mine: boolean;
  senderName?: string | null;
  showSender: boolean;
  firstInRun: boolean;
  selected: boolean;
  onSelect: () => void;
  onRetry: () => void;
  onDiscard: () => void;
  onDelete: () => void;
  onOpenAttachment: () => void;
  /** Only enabled for deleted messages belonging to an active Admin session. */
  canInspectDeleted?: boolean;
  onOpenDeletedMenu?: () => void;
}

function StatusIcon({ status }: { status: UiMessage["status"] }) {
  const { t } = usePrefs();
  if (status === "sending") return <Clock className="size-3.5" aria-label={t.chat.sending} />;
  if (status === "failed") return <AlertCircle className="size-3.5 text-danger" aria-label={t.chat.failed} />;
  return <Check className="size-3.5" aria-label={t.chat.sent} />;
}

export const MessageBubble = memo(function MessageBubble({
  m, mine, senderName, showSender, firstInRun, selected, onSelect, onRetry, onDiscard, onDelete, onOpenAttachment,
  canInspectDeleted = false, onOpenDeletedMenu,
}: Props) {
  const { t, locale } = usePrefs();
  const deleted = !!m.deleted_at;
  const canAct = mine && !deleted && m.status === "sent";
  const auditGesture = deleted && canInspectDeleted && m.status === "sent";
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTap = useRef(0);
  const held = useRef(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const cancelHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };
  const beginTouch = (event: TouchEvent<HTMLDivElement>) => {
    if (!auditGesture) return;
    cancelHold();
    held.current = false;
    const touch = event.touches[0];
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
    holdTimer.current = setTimeout(() => {
      held.current = true;
      lastTap.current = 0;
      onOpenDeletedMenu?.();
    }, 550);
  };
  const moveTouch = (event: TouchEvent<HTMLDivElement>) => {
    if (!touchStart.current || !event.touches[0]) return;
    const touch = event.touches[0];
    if (Math.hypot(touch.clientX - touchStart.current.x, touch.clientY - touchStart.current.y) > 12) {
      cancelHold();
      touchStart.current = null;
      lastTap.current = 0;
    }
  };
  const finishTouch = () => {
    if (!auditGesture) return;
    const validTap = !!touchStart.current && !held.current;
    cancelHold();
    touchStart.current = null;
    if (!validTap) return;
    const now = Date.now();
    if (lastTap.current && now - lastTap.current <= 350) {
      lastTap.current = 0;
      onOpenDeletedMenu?.();
    } else lastTap.current = now;
  };
  const attachmentName = m.attachment_name ?? m.file?.name;
  const attachmentSize = m.attachment_size ?? m.file?.size;
  const hasAttachment = !deleted && (!!m.attachment_path || !!m.file);

  return (
    <div className={cn("flex flex-col px-3 md:px-[6%]", mine ? "items-end" : "items-start", firstInRun ? "mt-2.5" : "mt-0.5")}>
      <div
        role={canAct || auditGesture ? "button" : undefined}
        tabIndex={canAct || auditGesture ? 0 : undefined}
        aria-label={auditGesture ? t.chat.deletedOptions : undefined}
        aria-expanded={canAct ? selected : undefined}
        title={auditGesture ? t.chat.deletedGestureHint : undefined}
        onClick={canAct ? onSelect : undefined}
        onKeyDown={canAct || auditGesture ? (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (auditGesture) onOpenDeletedMenu?.();
            else onSelect();
          }
        } : undefined}
        onContextMenu={auditGesture ? (e) => { e.preventDefault(); cancelHold(); onOpenDeletedMenu?.(); } : undefined}
        onDoubleClick={auditGesture ? (e) => { e.preventDefault(); onOpenDeletedMenu?.(); } : undefined}
        onTouchStart={auditGesture ? beginTouch : undefined}
        onTouchMove={auditGesture ? moveTouch : undefined}
        onTouchEnd={auditGesture ? finishTouch : undefined}
        onTouchCancel={auditGesture ? () => { cancelHold(); touchStart.current = null; } : undefined}
        className={cn(
          "relative max-w-[85%] rounded-2xl px-3 pb-1.5 pt-2 text-[15px] leading-snug shadow-soft md:max-w-[65%]",
          mine ? "bg-bubble-out text-fg" : "bg-bubble-in text-fg",
          firstInRun && (mine ? "rounded-tr-md" : "rounded-tl-md"),
          m.status === "failed" && "ring-1 ring-danger/60",
          m.status === "sending" && "opacity-80",
          (canAct || auditGesture) && "cursor-pointer",
          auditGesture && "touch-manipulation focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600",
          selected && "ring-2 ring-brand-600",
          "animate-pop",
        )}
      >
        {showSender && !mine && senderName && (
          <p className={cn("mb-0.5 inline-block rounded px-1 -mx-1 text-[13px] font-semibold", avatarTone(m.sender_id))}>{senderName}</p>
        )}
        {deleted ? (
          <p className="flex items-center gap-1.5 italic text-muted">
            <Ban className="size-4" aria-hidden />
            {t.chat.deleted}
          </p>
        ) : (
          <>
            {hasAttachment && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (m.attachment_path) onOpenAttachment();
                }}
                disabled={!m.attachment_path}
                className="mb-1 flex w-full min-w-[220px] items-center gap-3 rounded-xl border border-line/70 bg-surface/70 p-2.5 text-left transition hover:bg-surface disabled:cursor-default"
              >
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-800 dark:bg-brand-900/50 dark:text-brand-200">
                  <FileText className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{attachmentName}</span>
                  <span className="block text-xs text-muted">{formatBytes(attachmentSize)}</span>
                </span>
                {m.attachment_path && <Download className="size-5 shrink-0 text-muted" aria-label={t.chat.download} />}
              </button>
            )}
            {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
          </>
        )}
        <span className="float-right ml-3 mt-1 inline-flex translate-y-0.5 items-center gap-1 text-[11px] text-muted">
          {formatTime(m.created_at, locale)}
          {mine && !deleted && <StatusIcon status={m.status} />}
        </span>
      </div>

      {m.status === "failed" && (
        <div className="mt-1 flex items-center gap-1 text-xs" role="alert">
          <span className="font-medium text-danger">{t.chat.failed}</span>
          <button onClick={onRetry} className="inline-flex items-center gap-1 rounded-full px-2 py-1.5 font-semibold text-brand-700 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-900/30">
            <RotateCcw className="size-3.5" aria-hidden /> {t.chat.resend}
          </button>
          <button onClick={onDiscard} className="inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-muted hover:bg-hover">
            <X className="size-3.5" aria-hidden /> {t.chat.discard}
          </button>
        </div>
      )}

      {selected && canAct && (
        <div className="mt-1 animate-fade-in">
          <button onClick={onDelete} className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-2 text-xs font-semibold text-danger shadow-soft hover:bg-red-50 dark:hover:bg-red-900/30">
            <Trash2 className="size-3.5" aria-hidden /> {t.chat.deleteMessage}
          </button>
        </div>
      )}
    </div>
  );
});
