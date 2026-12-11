import { describe, expect, it } from "vitest";
import { codigoCompleto, forcaSenha, limparCodigo, senhaAceita, traduzirErroMfa } from "@/lib/segundaEtapa";

describe("forcaSenha", () => {
  it("senha curta é muito fraca ou fraca e diz o que falta", () => {
    const f = forcaSenha("abc1");
    expect(f.nivel).toBeLessThanOrEqual(1);
    expect(f.faltando).toContain("pelo menos 8 caracteres");
  });
  it("sem números não é aceita", () => {
    expect(senhaAceita("abcdefghij")).toBe(false);
    expect(forcaSenha("abcdefghij").faltando).toContain("números");
  });
  it("sequência óbvia fica fraca", () => {
    const f = forcaSenha("senha123456");
    expect(f.nivel).toBe(1);
    expect(senhaAceita("senha123456")).toBe(false);
  });
  it("boa e forte", () => {
    expect(forcaSenha("Manut2026x!").rotulo).toBe("Forte");
    expect(forcaSenha("manutencao2026predio").rotulo).toBe("Boa");
    expect(forcaSenha("manut2026x").rotulo).toBe("Boa");
    expect(senhaAceita("manut2026x")).toBe(true);
  });
});

describe("código", () => {
  it("limpa espaços e corta em 6", () => {
    expect(limparCodigo("123 456 7")).toBe("123456");
    expect(codigoCompleto("123456")).toBe(true);
    expect(codigoCompleto("12345")).toBe(false);
  });
  it("traduz erros", () => {
    expect(traduzirErroMfa("Invalid TOTP code entered")).toMatch(/Código incorreto/);
    expect(traduzirErroMfa("Too many requests")).toMatch(/Muitas tentativas/);
  });
});
