import { describe, expect, it } from "vitest";
import {
  GRUPOS_EXPORTACAO, colunaExportavel, linhasPlanilha, nomeAbaUnico, nomeArquivoExportacao, nomeColuna, valorCelula,
} from "@/lib/exportarDados";

describe("exportar dados", () => {
  it("nunca exporta chaves de acesso nem colunas internas", () => {
    for (const c of ["token", "acesso_token", "hash", "segredo", "senha", "chave", "company_id"]) expect(colunaExportavel(c)).toBe(false);
    for (const c of ["nome", "codigo_os", "status", "descricao"]) expect(colunaExportavel(c)).toBe(true);
  });

  it("deixa cabeçalhos e valores legíveis", () => {
    expect(nomeColuna("data_abertura")).toBe("Data abertura");
    expect(nomeColuna("created_at")).toBe("Criado em");
    expect(nomeColuna("codigo_os")).toBe("Código O.S.");
    expect(valorCelula(true)).toBe("Sim");
    expect(valorCelula(false)).toBe("Não");
    expect(valorCelula(null)).toBe("");
    expect(valorCelula(12.5)).toBe(12.5);
    expect(valorCelula("2026-12-11")).toBe("11/12/2026");
    expect(valorCelula("2026-12-11T17:30:00+00:00")).toBe("11/12/2026, 14:30");
    expect(valorCelula(["a", "b"])).toBe("a, b");
    expect(valorCelula({ x: 1 })).toBe('{"x":1}');
  });

  it("monta as linhas só com as colunas permitidas", () => {
    const l = linhasPlanilha([{ id: "1", company_id: "c", nome: "Split", token: "abc", ativo: true }]);
    expect(l).toEqual([{ Id: "1", Nome: "Split", Ativo: "Sim" }]);
  });

  it("gera nomes de aba válidos e sem repetir", () => {
    const usados = new Set<string>();
    expect(nomeAbaUnico("O.S. - fotos (nomes)", usados)).toBe("O.S. - fotos (nomes)");
    expect(nomeAbaUnico("Estoque / compras: itens?", usados)).toBe("Estoque - compras- itens-");
    const longo = "Um nome de aba muito comprido demais para o Excel";
    const a = nomeAbaUnico(longo, usados);
    const b = nomeAbaUnico(longo, usados);
    expect(a.length).toBeLessThanOrEqual(31);
    expect(b.length).toBeLessThanOrEqual(31);
    expect(a).not.toBe(b);
  });

  it("todas as abas configuradas cabem no Excel e não se repetem", () => {
    const usados = new Set<string>();
    const abas = GRUPOS_EXPORTACAO.flatMap((g) => g.tabelas.map((t) => nomeAbaUnico(t.aba, usados)));
    expect(new Set(abas).size).toBe(abas.length);
    for (const t of GRUPOS_EXPORTACAO.flatMap((g) => g.tabelas)) expect(t.aba.length).toBeLessThanOrEqual(31);
  });

  it("nomeia o arquivo com a empresa e a data", () => {
    expect(nomeArquivoExportacao("APA Refrigeração e Climatização", new Date("2026-12-11T15:00:00Z")))
      .toBe("atlas-dados-apa-refrigeracao-e-climatizacao-2026-12-11.xlsx");
  });
});
