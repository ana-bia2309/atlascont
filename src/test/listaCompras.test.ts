import { describe, expect, it } from "vitest";
import { dataAte, itensParaComprar, quantoComprar, totalEstimado, type ItemCompra } from "@/lib/listaCompras";

const base: ItemCompra = { material_id: "m1", nome: "Cabo", unidade: "m", codigo: null, necessario: 10, em_estoque: 4, minimo: 5, ja_pedido: 2, valor_unitario: 3, fornecedor: null, origens: [] };

describe("quantoComprar", () => {
  it("precisa menos estoque menos já pedido", () => {
    expect(quantoComprar(base, false)).toBe(4);
  });
  it("mantendo o mínimo soma o mínimo", () => {
    expect(quantoComprar(base, true)).toBe(9);
  });
  it("nunca negativo", () => {
    expect(quantoComprar({ ...base, em_estoque: 50 }, true)).toBe(0);
  });
  it("estoque negativo conta como zero", () => {
    expect(quantoComprar({ ...base, em_estoque: -3, ja_pedido: 0 }, false)).toBe(10);
  });
  it("material sem cadastro compra tudo", () => {
    expect(quantoComprar({ ...base, material_id: null, em_estoque: null }, true)).toBe(10);
  });
});

describe("itensParaComprar", () => {
  it("só o que falta, com ajuste manual e valor", () => {
    const itens = [base, { ...base, material_id: "m2", nome: "Fita", em_estoque: 100 }];
    const r = itensParaComprar(itens, false, { m1: 6 });
    expect(r.map((i) => [i.chave, i.comprar, i.valor])).toEqual([["m1", 6, 18]]);
    expect(totalEstimado(r)).toBe(18);
  });
});

describe("dataAte", () => {
  const hoje = new Date(2026, 11, 8); // terça
  it("períodos", () => {
    expect(dataAte("semana", hoje)).toBe("2026-12-13");
    expect(dataAte("proxima", hoje)).toBe("2026-12-20");
    expect(dataAte("14", hoje)).toBe("2026-12-22");
    expect(dataAte("30", hoje)).toBe("2027-01-07");
  });
});
