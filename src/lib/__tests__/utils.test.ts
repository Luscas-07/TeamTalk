import { describe, expect, it } from "vitest";
import { EMAIL_RE, formatBytes, generatePassword, initials } from "../utils";
import { dictionaries } from "../i18n";
import { MAX_ATTACHMENT_BYTES, MIN_PASSWORD_LENGTH } from "../data/api";

describe("utilitários", () => {
  it("gera iniciais do nome", () => {
    expect(initials("Helena Duarte")).toBe("HD");
    expect(initials("Ana")).toBe("A");
    expect(initials(null)).toBe("?");
  });

  it("gera senhas fortes com o tamanho mínimo da RN-015", () => {
    const pw = generatePassword();
    expect(MIN_PASSWORD_LENGTH).toBe(8);
    expect(pw.length).toBe(8);
    expect(generatePassword(16)).toHaveLength(16);
    expect(generatePassword(4)).toHaveLength(8);
    for (let i = 0; i < 20; i++) {
      const password = generatePassword();
      expect(password).toHaveLength(8);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[0-9]/);
      expect(password).toMatch(/[!@#$%&*?]/);
    }
    expect(new Set(Array.from({ length: 20 }, () => generatePassword())).size).toBe(20);
  });

  it("valida e-mails", () => {
    expect(EMAIL_RE.test("ana@empresa.com")).toBe(true);
    expect(EMAIL_RE.test("ana@empresa")).toBe(false);
    expect(EMAIL_RE.test("ana empresa.com")).toBe(false);
  });

  it("formata tamanhos e respeita o limite de 15 MB (RF-013)", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(MAX_ATTACHMENT_BYTES).toBe(15 * 1024 * 1024);
  });
});

describe("internacionalização (RNF-011)", () => {
  const flatten = (o: object, prefix = ""): string[] =>
    Object.entries(o).flatMap(([k, v]) =>
      v && typeof v === "object" ? flatten(v, `${prefix}${k}.`) : [`${prefix}${k}`],
    );

  it("português e inglês têm exatamente as mesmas chaves", () => {
    expect(flatten(dictionaries.en).sort()).toEqual(flatten(dictionaries["pt-BR"]).sort());
  });

  it("nenhum texto está vazio", () => {
    for (const dict of Object.values(dictionaries)) {
      const walk = (o: object) =>
        Object.values(o).forEach((v) => {
          if (typeof v === "string") expect(v.trim().length).toBeGreaterThan(0);
          else if (v && typeof v === "object") walk(v);
        });
      walk(dict);
    }
  });
});
