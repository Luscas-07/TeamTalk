import { ptBR, type Dictionary } from "./pt-BR";
import { en } from "./en";

export type Locale = "pt-BR" | "en";
export const LOCALES: Locale[] = ["pt-BR", "en"];
export const dictionaries: Record<Locale, Dictionary> = { "pt-BR": ptBR, en };
export type { Dictionary };

export function isLocale(v: unknown): v is Locale {
  return v === "pt-BR" || v === "en";
}
