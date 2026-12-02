import type en from "./en";

type WidenStrings<T> = T extends string
  ? string
  : T extends object
    ? { [K in keyof T]: WidenStrings<T[K]> }
    : T;

export type TranslationDictionary = WidenStrings<typeof en>;
export type Language = "en" | "pl" | "es";
export const LANGUAGES: readonly Language[] = ["en", "pl", "es"];
