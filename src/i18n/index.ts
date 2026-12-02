import en from "./en";
import pl from "./pl";
import es from "./es";
import type { Language, TranslationDictionary } from "./types";

export type { Language, TranslationDictionary } from "./types";
export { LANGUAGES } from "./types";

export const dictionaries: Record<Language, TranslationDictionary> = { en, pl, es };

export function resolveLanguage(locale?: string | null): Language {
  const normalized = locale?.trim().toLowerCase().replace(/_/g, "-");
  if (!normalized) return "en";
  const primary = normalized.split("-")[0];
  return primary === "pl" || primary === "es" ? primary : "en";
}

export function getDictionary(language: Language | string | null | undefined): TranslationDictionary {
  if (language === "pl" || language === "es") return dictionaries[language];
  return dictionaries.en;
}

export function translate(
  dictionary: TranslationDictionary,
  key: keyof TranslationDictionary["common"],
): string {
  return dictionary.common[key];
}
