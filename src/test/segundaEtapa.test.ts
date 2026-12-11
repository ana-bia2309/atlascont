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

import { codigoRecuperacaoCompleto, formatarCodigoRecuperacao, textoCodigosRecuperacao } from "@/lib/segundaEtapa";

describe("códigos de recuperação", () => {
  it("formata enquanto digita, em maiúsculas e com traço", () => {
    expect(formatarCodigoRecuperacao("zsh68")).toBe("ZSH68");
    expect(formatarCodigoRecuperacao("zsh68dew")).toBe("ZSH68-DEW");
    expect(formatarCodigoRecuperacao(" zsh68-dewp6 extra")).toBe("ZSH68-DEWP6");
  });
  it("só considera completo com 10 letras ou números", () => {
    expect(codigoRecuperacaoCompleto("ZSH68-DEWP6")).toBe(true);
    expect(codigoRecuperacaoCompleto("zsh68dewp6")).toBe(true);
    expect(codigoRecuperacaoCompleto("ZSH68-DEW")).toBe(false);
  });
  it("monta o arquivo com a conta e os 8 códigos", () => {
    const t = textoCodigosRecuperacao(["AAAAA-BBBBB", "CCCCC-DDDDD"], "ana@apa.com.br", new Date(2026, 11, 11, 14, 0));
    expect(t).toContain("Conta: ana@apa.com.br");
    expect(t).toContain(" 1. AAAAA-BBBBB");
    expect(t).toContain(" 2. CCCCC-DDDDD");
  });
});
