import { describe, expect, it } from "vitest";
import { situacaoDocumento, diasParaVencer } from "@/lib/documentos";
import { isFinishedStatus, isConcludedStatus } from "@/lib/os-status";
import { calcularConfiabilidade } from "@/lib/confiabilidade";

describe("documentos e vencimentos", () => {
  const hoje = new Date("2026-12-07T12:00:00");
  it("classifica vencido, vencendo, em dia e sem validade", () => {
    expect(situacaoDocumento({ data_validade: "2026-12-01" }, hoje)).toBe("vencido");
    expect(situacaoDocumento({ data_validade: "2026-12-20" }, hoje)).toBe("vencendo");
    expect(situacaoDocumento({ data_validade: "2027-03-01" }, hoje)).toBe("em_dia");
    expect(situacaoDocumento({ data_validade: "2026-12-20", alertar_dias: 5 }, hoje)).toBe("em_dia");
    expect(situacaoDocumento({ data_validade: null }, hoje)).toBe("sem_validade");
    expect(diasParaVencer("2026-12-08", hoje)).toBe(1);
  });
});

describe("status de O.S.", () => {
  it("reconhece finalizadas e concluídas", () => {
    expect(isFinishedStatus("Concluída")).toBe(true);
    expect(isFinishedStatus("Cancelada")).toBe(true);
    expect(isFinishedStatus("Em andamento")).toBe(false);
    expect(isConcludedStatus("Cancelada")).toBe(false);
    expect(isConcludedStatus(" concluida ")).toBe(true);
  });
});

describe("confiabilidade dos equipamentos", () => {
  it("calcula falhas, tempo de reparo e sinal de troca", () => {
    const r = calcularConfiabilidade({
      ativos: [{ id: "a1", nome: "Split", codigo_identificacao: null, categoria: null, bloco_id: null, valor_reposicao: 1000 }],
      ordens: [
        { id: "o1", ativo_id: "a1", origem: "Corretiva", status: "Concluída", created_at: "2026-11-01T08:00:00Z", finalizado_em: "2026-11-01T12:00:00Z", custo_total: 300 },
        { id: "o2", ativo_id: "a1", origem: "Corretiva", status: "Concluída", created_at: "2026-11-10T08:00:00Z", finalizado_em: "2026-11-10T10:00:00Z", custo_total: 300 },
        { id: "o3", ativo_id: "a1", origem: "Preventiva", status: "Concluída", created_at: "2026-11-15T08:00:00Z", finalizado_em: "2026-11-15T09:00:00Z", custo_total: 50 },
        { id: "o4", ativo_id: "a1", origem: "Corretiva", status: "Cancelada", created_at: "2026-11-20T08:00:00Z", finalizado_em: null, custo_total: 999 },
      ],
      vinculos: [],
      gastos: [],
      inicio: new Date("2026-11-01T00:00:00Z"),
      fim: new Date("2026-11-30T23:59:59Z"),
    });
    const a = r.porAtivo[0];
    expect(a.falhas).toBe(2); // preventiva e cancelada não contam como falha
    expect(a.mttrHoras).toBe(3); // (4h + 2h) / 2
    expect(a.custoAcumulado).toBe(650); // cancelada não soma custo
    expect(a.situacaoTroca).toBe("avaliar"); // 650 / 1000 >= 50%
  });
});
