import type { Locale } from "./i18n";
import { MIN_PASSWORD_LENGTH } from "./data/api";

export function cn(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

export function initials(name: string | null | undefined) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

// Paleta de avatares com texto escuro (contraste AA).
const AVATAR_TONES = [
  "bg-[#FDE7DF] text-[#8A2A12]",
  "bg-[#FFEBD6] text-[#7A3A06]",
  "bg-[#E0ECFF] text-[#1E3A8A]",
  "bg-[#DCFCE7] text-[#14532D]",
  "bg-[#F3E8FF] text-[#581C87]",
  "bg-[#E0F2FE] text-[#0C4A6E]",
  "bg-[#FCE7F3] text-[#831843]",
  "bg-[#FEF9C3] text-[#713F12]",
];

export function avatarTone(seed: string | null | undefined) {
  let h = 0;
  for (const c of seed ?? "") h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[h % AVATAR_TONES.length];
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function formatTime(iso: string, locale: Locale) {
  return new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
}

/** Horário curto para a lista de conversas (hoje: hora; ontem; data). */
export function formatListTime(iso: string | null, locale: Locale, yesterday: string) {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  if (sameDay(d, now)) return formatTime(iso, locale);
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (sameDay(d, y)) return yesterday;
  const diffDays = (now.getTime() - d.getTime()) / 86_400_000;
  if (diffDays < 7) return d.toLocaleDateString(locale, { weekday: "short" }).replace(".", "");
  return d.toLocaleDateString(locale, { day: "2-digit", month: "2-digit", year: "2-digit" });
}

export function formatDayLabel(iso: string, locale: Locale, today: string, yesterday: string) {
  const d = new Date(iso);
  const now = new Date();
  if (sameDay(d, now)) return today;
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (sameDay(d, y)) return yesterday;
  return d.toLocaleDateString(locale, { day: "numeric", month: "long", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}

export function formatDateTime(iso: string, locale: Locale) {
  return new Date(iso).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" });
}

export function formatBytes(n: number | null | undefined) {
  if (!n && n !== 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function newId() {
  return crypto.randomUUID();
}

/** Senha provisória: 8 caracteres por padrão e pelo menos uma letra
 * maiúscula, uma minúscula, um número e um símbolo (RN-015). */
export function generatePassword(length = MIN_PASSWORD_LENGTH) {
  const groups = [
    "ABCDEFGHJKLMNPQRSTUVWXYZ",
    "abcdefghijkmnopqrstuvwxyz",
    "23456789",
    "!@#$%&*?",
  ];
  const randomIndex = (max: number) => {
    const values = crypto.getRandomValues(new Uint32Array(1));
    return values[0] % max;
  };
  const count = Math.max(MIN_PASSWORD_LENGTH, Math.trunc(length));
  const password = groups.map((group) => group[randomIndex(group.length)]);
  const alphabet = groups.join("");
  while (password.length < count) password.push(alphabet[randomIndex(alphabet.length)]);
  for (let i = password.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [password[i], password[j]] = [password[j], password[i]];
  }
  return password.join("");
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Abre uma URL obtida de forma assíncrona em nova aba. A aba é aberta antes
 * do await para não ser bloqueada pelo navegador (iOS/Safari).
 */
export async function openAsyncUrl(getUrl: () => Promise<string>) {
  const win = window.open("", "_blank");
  try {
    const url = await getUrl();
    if (win) win.location.assign(url);
    else window.location.assign(url);
  } catch (e) {
    win?.close();
    throw e;
  }
}

/** Aceita somente caminhos internos para "voltar" (evita redirecionamento aberto). */
export function safeReturnTo(value: string | null | undefined, fallback: string) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  return value;
}

export const sectionBase = (type: "direct" | "group" | "channel") =>
  type === "direct" ? "/conversas" : type === "group" ? "/grupos" : "/canais";
