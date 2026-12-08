import { describe, expect, it } from "vitest";
import { btuNecessario, calcular, capacidadeIndicada, descricaoParaOrcamento, lerArea } from "@/lib/calculadoraBtu";

describe("calculadora de BTU", () => {
  it("segue a regra prática", () => {
    // 12 m² sem sol forte, 1 pessoa, sem aparelhos = 7.200
    expect(btuNecessario({ area: 12, pessoas: 1, aparelhos: 0, sol: "manha" })).toBe(7200);
    // 12 m² sol da tarde, 2 pessoas, 1 TV = 9.600 + 600 + 600
    expect(btuNecessario({ area: 12, pessoas: 2, aparelhos: 1, sol: "tarde" })).toBe(10800);
    expect(btuNecessario({ area: 0, pessoas: 3, aparelhos: 2, sol: "tarde" })).toBe(0);
  });

  it("arredonda para a capacidade vendida", () => {
    expect(capacidadeIndicada(7200)).toBe(7500);
    expect(capacidadeIndicada(10800)).toBe(12000);
    expect(capacidadeIndicada(12000)).toBe(12000);
    expect(capacidadeIndicada(70000)).toBeNull();
  });

  it("entende a área como medida ou multiplicação", () => {
    expect(lerArea("14")).toBe(14);
    expect(lerArea("4 x 3,5")).toBe(14);
    expect(lerArea("abc")).toBe(0);
  });

  it("monta o texto do pedido", () => {
    const t = descricaoParaOrcamento(calcular([{ nome: "Quarto", area: 12, pessoas: 2, aparelhos: 1, sol: "tarde" }]));
    expect(t).toContain("Quarto: 12 m²");
    expect(t).toContain("12.000 BTUs");
  });
});
