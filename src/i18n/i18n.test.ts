import { describe, expect, it } from "vitest";
import en from "./en";
import pl from "./pl";
import es from "./es";
import { dictionaries, getDictionary, resolveLanguage } from "./index";
import { ui } from "./ui";

function leafEntries(value: unknown, prefix = ""): Array<[string, string]> {
  if (typeof value === "string") return [[prefix, value]];
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) =>
    leafEntries(child, prefix ? prefix + "." + key : key),
  );
}

function placeholders(value: string): string[] {
  return [...value.matchAll(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g)]
    .map((match) => match[1])
    .sort();
}

describe("translation dictionaries", () => {
  it("has exactly the same keys in English, Polish and Spanish", () => {
    const expected = leafEntries(en).map(([key]) => key).sort();
    expect(leafEntries(pl).map(([key]) => key).sort()).toEqual(expected);
    expect(leafEntries(es).map(([key]) => key).sort()).toEqual(expected);
  });

  it("contains a non-empty string for every translation key", () => {
    for (const [language, dictionary] of Object.entries(dictionaries)) {
      for (const [key, value] of leafEntries(dictionary)) {
        expect(value.trim(), language + ": " + key).not.toBe("");
      }
    }
  });

  it("uses the same interpolation placeholders in every language", () => {
    const expected = new Map(leafEntries(en).map(([key, value]) => [key, placeholders(value)]));
    for (const [language, dictionary] of Object.entries(dictionaries)) {
      for (const [key, value] of leafEntries(dictionary)) {
        expect(placeholders(value), language + ": " + key).toEqual(expected.get(key));
      }
    }
  });

  it("keeps English as the default and fallback", () => {
    expect(getDictionary(undefined)).toBe(en);
    expect(getDictionary("unsupported")).toBe(en);
    expect(resolveLanguage(undefined)).toBe("en");
    expect(resolveLanguage("fr-FR")).toBe("en");
  });

  it("recognizes Polish and Spanish locale variants", () => {
    expect(resolveLanguage("pl")).toBe("pl");
    expect(resolveLanguage("pl-PL")).toBe("pl");
    expect(resolveLanguage("es")).toBe("es");
    expect(resolveLanguage("es-MX")).toBe("es");
    expect(resolveLanguage("EN-us")).toBe("en");
    expect(resolveLanguage("es_ES")).toBe("es");
  });

  it("exposes all supported languages", () => {
    expect(Object.keys(dictionaries).sort()).toEqual(["en", "es", "pl"]);
  });
});

describe("GamePanel UI translations", () => {
  it("has the same panel keys in English, Polish and Spanish", () => {
    const expected = Object.keys(ui.en.panel).sort();
    expect(Object.keys(ui.pl.panel).sort()).toEqual(expected);
    expect(Object.keys(ui.es.panel).sort()).toEqual(expected);
  });

  it("keeps every panel translation non-empty and interpolation-compatible", () => {
    const expected = Object.fromEntries(
      Object.entries(ui.en.panel).map(([key, value]) => [key, placeholders(value)]),
    );
    for (const language of ["en", "pl", "es"] as const) {
      for (const [key, value] of Object.entries(ui[language].panel)) {
        expect(value.trim(), language + ": panel." + key).not.toBe("");
        expect(placeholders(value), language + ": panel." + key).toEqual(expected[key]);
      }
    }
  });
});
