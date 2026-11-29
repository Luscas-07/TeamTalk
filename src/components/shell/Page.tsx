"use client";
import { cn } from "@/lib/utils";
import { AppBar, PageHeader } from "./Bars";

export function Page({
  title, subtitle, icon, actions, backHref, width = "md", children,
}: {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  backHref?: string;
  width?: "md" | "lg" | "xl";
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppBar title={title} backHref={backHref} actions={actions ? <div className="flex gap-1 [&_button]:text-white">{actions}</div> : undefined} />
      <div className="tt-scroll min-h-0 flex-1 overflow-y-auto">
        <div
          className={cn(
            "mx-auto w-full px-4 pb-10 pt-4 md:px-8 md:pt-8",
            width === "md" && "max-w-2xl",
            width === "lg" && "max-w-4xl",
            width === "xl" && "max-w-6xl",
          )}
        >
          <PageHeader title={title} subtitle={subtitle} icon={icon} actions={actions} backHref={backHref} />
          {subtitle && <p className="mb-4 text-sm text-muted md:hidden">{subtitle}</p>}
          {children}
        </div>
      </div>
    </div>
  );
}
