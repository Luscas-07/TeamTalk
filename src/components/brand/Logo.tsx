import { useId } from "react";

type MarkProps = { size?: number; className?: string; title?: string };

/**
 * Símbolo TeamTalk (original): dois balões de conversa sobrepostos — o de
 * trás representa a equipe, o da frente traz um "T" com extremidades
 * arredondadas que lembram dois pontos conectados.
 */
export function LogoMark({ size = 36, className, title = "TeamTalk" }: MarkProps) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label={title}
      className={className}
    >
      <defs>
        <linearGradient id={`tt-g-${id}`} x1="6" y1="4" x2="42" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FF7337" />
          <stop offset="1" stopColor="#EE4D2D" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="13" fill={`url(#tt-g-${id})`} />
      <path
        d="M27 9.5h8a6.5 6.5 0 0 1 6.5 6.5v8a6.5 6.5 0 0 1-6.5 6.5h-.5v4.2l-4.9-4.2H27a6.5 6.5 0 0 1-6.5-6.5v-8A6.5 6.5 0 0 1 27 9.5Z"
        fill="#FFFFFF"
        fillOpacity="0.32"
      />
      <path
        d="M13 15h17a6.5 6.5 0 0 1 6.5 6.5V30a6.5 6.5 0 0 1-6.5 6.5H19.6l-6.1 4.9v-4.95A6.5 6.5 0 0 1 6.5 30v-8.5A6.5 6.5 0 0 1 13 15Z"
        fill="#FFFFFF"
      />
      <path d="M14.2 21.6h13.6" stroke="#EE4D2D" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M21 22v8.6" stroke="#EE4D2D" strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="14.2" cy="21.6" r="2.3" fill="#FF7337" />
      <circle cx="27.8" cy="21.6" r="2.3" fill="#FF7337" />
    </svg>
  );
}

type LogoProps = { size?: number; className?: string; tone?: "default" | "inverse"; showText?: boolean };

export function Logo({ size = 32, className = "", tone = "default", showText = true }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark size={size} title={showText ? "" : "TeamTalk"} />
      {showText && (
        <span
          className={`font-extrabold tracking-tight leading-none ${tone === "inverse" ? "text-white" : "text-fg"}`}
          style={{ fontSize: size * 0.62 }}
        >
          Team
          <span className={tone === "inverse" ? "text-white/85" : "text-brand-600"}>Talk</span>
        </span>
      )}
    </span>
  );
}
