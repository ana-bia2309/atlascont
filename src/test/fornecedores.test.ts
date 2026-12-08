import { describe, expect, it } from "vitest";
import { notaTexto, ordenarFornecedores, situacaoDocsFornecedor, type Fornecedor } from "@/lib/fornecedores";

const f = (p: Partial<Fornecedor>): Fornecedor => ({
  id: Math.random().toString(36), nome: "X", tipo: "servico", categorias: [], documento: null, contato_nome: null,
  telefone: null, email: null, endereco: null, observacoes: null, ativo: true, ...p,
});

describe("fornecedores", () => {
  it("mostra a situação dos documentos", () => {
    expect(situacaoDocsFornecedor({ docs_vencidos: 1, docs_vencendo: 2 })).toEqual({ texto: "1 vencido", tom: "perigo" });
    expect(situacaoDocsFornecedor({ docs_vencidos: 0, docs_vencendo: 2 })?.tom).toBe("atencao");
    expect(situacaoDocsFornecedor({ docs_vencidos: 0, docs_vencendo: 0 })).toBeNull();
  });

  it("formata a nota", () => {
    expect(notaTexto(4.39)).toBe("4,4 ★");
    expect(notaTexto(null)).toBe("—");
  });

  it("ordena ativos e com mais O.S. primeiro", () => {
    const a = f({ id: "a", nome: "Alfa" }), b = f({ id: "b", nome: "Beta" }), c = f({ id: "c", nome: "Caio", ativo: false });
    const r = new Map([["b", { os_total: 5 } as any], ["c", { os_total: 99 } as any]]);
    expect(ordenarFornecedores([c, a, b], r).map((x) => x.id)).toEqual(["b", "a", "c"]);
  });
});
