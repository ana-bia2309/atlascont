import { describe, expect, it } from "vitest";
import { mesAnterior, mesesDisponiveis, percentual, rotuloMes, tempoLegivel, variacao } from "@/lib/resumoMes";

describe("resumo do mês", () => {
  it("calcula percentuais com teto de 100%", () => {
    expect(percentual(15, 20)).toBe(75);
    expect(percentual(5, 4)).toBe(100);
    expect(percentual(1, 0)).toBeNull();
  });

  it("compara com o mês anterior", () => {
    expect(variacao(15, 12, { maiorMelhor: true })).toEqual({ texto: "+3 vs mês anterior", tom: "bom" });
    expect(variacao(6387, 5000, { maiorMelhor: false, moeda: true })?.tom).toBe("ruim");
    expect(variacao(80, 85.5, { maiorMelhor: true, pontos: true })?.texto).toBe("−5,5 p.p. vs mês anterior");
    expect(variacao(3, 3)?.tom).toBe("neutro");
    expect(variacao(null, 3)).toBeNull();
  });

  it("lista meses e rótulos", () => {
    const m = mesesDisponiveis(new Date("2026-12-08T12:00:00"), 3);
    expect(m.map((x) => x.valor)).toEqual(["2026-12-01", "2026-11-01", "2026-10-01"]);
    expect(m[0].rotulo).toBe("Dezembro de 2026 (até hoje)");
    expect(mesAnterior("2026-01-01")).toBe("2025-12-01");
    expect(rotuloMes("2026-11-01")).toBe("Novembro de 2026");
    expect(tempoLegivel(119.1)).toBe("4 dias e 23 h");
  });
});
