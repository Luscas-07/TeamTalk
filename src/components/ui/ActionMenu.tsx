"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { MoreVertical } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ActionItem {
  label: string;
  icon?: React.ReactNode;
  href?: string;
  onSelect?: () => void;
  tone?: "default" | "danger";
  hidden?: boolean;
}

/**
 * Menu contextual de três pontos (um nível só). Teclado: Enter/Espaço/↓ abre,
 * ↑/↓ navegam, Esc fecha e devolve o foco ao botão.
 */
export function ActionMenu({
  items, label, tone = "default", align = "end",
}: { items: ActionItem[]; label: string; tone?: "default" | "inverse"; align?: "start" | "end" }) {
  const visible = items.filter((i) => !i.hidden);
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();

  const focusItem = (idx: number) => {
    const els = menu.current?.querySelectorAll<HTMLElement>("[role=menuitem]");
    if (!els?.length) return;
    els[(idx + els.length) % els.length].focus();
  };

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => focusItem(0));
    const onDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (!menu.current?.contains(target) && !btn.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
  }, [open]);

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) btn.current?.focus();
  };

  const onMenuKey = (e: React.KeyboardEvent) => {
    const els = Array.from(menu.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? []);
    const idx = els.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") { e.preventDefault(); focusItem(idx + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); focusItem(idx - 1); }
    else if (e.key === "Home") { e.preventDefault(); focusItem(0); }
    else if (e.key === "End") { e.preventDefault(); focusItem(els.length - 1); }
    else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); close(); }
  };

  if (!visible.length) return null;
  const itemClass = (t?: ActionItem["tone"]) =>
    cn(
      "flex min-h-11 w-full items-center gap-3 px-4 text-left text-[15px] outline-none transition-colors hover:bg-hover focus-visible:bg-hover",
      t === "danger" ? "text-danger" : "text-fg",
    );

  return (
    <div className="relative">
      <button
        ref={btn}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) { e.preventDefault(); setOpen(true); }
        }}
        className={cn(
          "inline-flex size-11 items-center justify-center rounded-full transition-colors",
          tone === "inverse" ? "text-white hover:bg-white/15 md:text-muted md:hover:bg-hover" : "text-muted hover:bg-hover hover:text-fg",
        )}
      >
        <MoreVertical className="size-[22px]" aria-hidden />
      </button>
      {open && (
        <div
          ref={menu}
          id={id}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKey}
          className={cn(
            "absolute top-12 z-40 w-64 max-w-[calc(100vw-1.5rem)] animate-pop overflow-hidden rounded-2xl border border-line bg-surface py-1.5 text-fg shadow-pop",
            align === "end" ? "right-0" : "left-0",
          )}
        >
          {visible.map((it) =>
            it.href ? (
              <Link key={it.label} href={it.href} role="menuitem" tabIndex={-1} className={itemClass(it.tone)} onClick={() => close(false)}>
                <span aria-hidden className="shrink-0 text-muted [&>svg]:size-5">{it.icon}</span>
                {it.label}
              </Link>
            ) : (
              <button
                key={it.label}
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={itemClass(it.tone)}
                onClick={() => { close(false); it.onSelect?.(); }}
              >
                <span aria-hidden className={cn("shrink-0 [&>svg]:size-5", it.tone === "danger" ? "text-danger" : "text-muted")}>{it.icon}</span>
                {it.label}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}
