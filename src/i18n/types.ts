import type en from "./en";

export type TranslationDictionary = typeof en;
export type Language = "en" | "pl" | "es";
export const LANGUAGES: readonly Language[] = ["en", "pl", "es"];
