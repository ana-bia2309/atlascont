import { describe, expect, it } from "vitest";
import { MOTIVOS_GAS, fmtKg, lerKg, normalizarTipoGas, rotuloMotivo, vazamentoRecorrente } from "@/lib/gasRefrigerante";

describe("gás refrigerante", () => {
  it("padroniza o tipo de gás", () => {
    expect(normalizarTipoGas(" r410a ")).toBe("R-410A");
    expect(normalizarTipoGas("R-22")).toBe("R-22");
    expect(normalizarTipoGas("r 32")).toBe("R-32");
    expect(normalizarTipoGas("Outro gás")).toBe("OUTROGÁS");
  });

  it("lê a quantidade com vírgula ou ponto e recusa valores fora do razoável", () => {
    expect(lerKg("0,35")).toBe(0.35);
    expect(lerKg("1.2")).toBe(1.2);
    expect(lerKg("0")).toBeNull();
    expect(lerKg("abc")).toBeNull();
    expect(lerKg("600")).toBeNull();
  });

  it("mostra kg no formato brasileiro", () => {
    expect(fmtKg(0.35)).toBe("0,35 kg");
    expect(fmtKg(null)).toBe("—");
  });

  it("aponta vazamento recorrente pela regra combinada", () => {
    expect(vazamentoRecorrente(2, 0.3, 5)).toBe(true);       // 2 recargas por vazamento
    expect(vazamentoRecorrente(1, 1.0, 5)).toBe(true);       // 20% da carga
    expect(vazamentoRecorrente(1, 0.9, 5)).toBe(false);      // 18%
    expect(vazamentoRecorrente(1, 3, null)).toBe(false);     // sem carga nominal, só conta as recargas
  });

  it("vazamento só aparece como motivo de carga, desmontagem só de recolhimento", () => {
    expect(MOTIVOS_GAS.find((m) => m.valor === "vazamento")?.operacoes).toEqual(["carga"]);
    expect(MOTIVOS_GAS.find((m) => m.valor === "desmontagem")?.operacoes).toEqual(["recolhimento"]);
    expect(rotuloMotivo("troca_componente")).toBe("Troca de componente");
  });
});
