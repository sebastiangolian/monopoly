import { describe, expect, it } from "vitest";
import en from "./en";
import pl from "./pl";
import es from "./es";
import { dictionaries, getDictionary, resolveLanguage } from "./index";

function leafPaths(value: unknown, prefix = ""): string[] {
  if (value === null || typeof value !== "object") return [prefix];
  return Object.entries(value).flatMap(([key, child]) =>
    leafPaths(child, prefix ? prefix + "." + key : key),
  );
}

describe("translation dictionaries", () => {
  it("has exactly the same keys in English, Polish and Spanish", () => {
    const expected = leafPaths(en).sort();
    expect(leafPaths(pl).sort()).toEqual(expected);
    expect(leafPaths(es).sort()).toEqual(expected);
  });

  it("contains a non-empty string for every translation key", () => {
    for (const [language, dictionary] of Object.entries(dictionaries)) {
      for (const path of leafPaths(dictionary)) {
        const value = path.split(".").reduce<unknown>((current, key) =>
          current && typeof current === "object"
            ? (current as Record<string, unknown>)[key]
            : undefined, dictionary);
        expect(typeof value, language + ": " + path).toBe("string");
        expect((value as string).trim(), language + ": " + path).not.toBe("");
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
