import { describe, expect, it } from "vitest";
import { calcularMedicao, descontoPorImr, totalizar, type Contrato } from "@/lib/medicao";

const contrato: Contrato = {
  id: "c1", numero: "001/2026", cliente_nome: "Cliente", cliente_documento: null, objeto: null,
  valor_mensal: 10000, data_inicio: "2026-01-01", data_fim: null, bloco_ids: [], cobrar_materiais: true,
  faixas_imr: [{ min: 90, desconto: 0 }, { min: 80, desconto: 2 }, { min: 0, desconto: 5 }], ativo: true, observacoes: null,
};

const os = (id: string, finalizado: string, prazo: string | null, valor: number) => ({
  id, codigo_os: id, titulo: `O.S. ${id}`, bloco_id: null, finalizado_em: finalizado, prazo, valor,
});

describe("medição mensal", () => {
  it("escolhe a faixa de desconto certa pelo IMR", () => {
    expect(descontoPorImr(95, contrato.faixas_imr)).toBe(0);
    expect(descontoPorImr(90, contrato.faixas_imr)).toBe(0);
    expect(descontoPorImr(85, contrato.faixas_imr)).toBe(2);
    expect(descontoPorImr(10, contrato.faixas_imr)).toBe(5);
    expect(descontoPorImr(null, contrato.faixas_imr)).toBe(0);
    expect(descontoPorImr(50, [])).toBe(0);
  });

  it("soma fixo + eventuais e aplica descontos", () => {
    const m = calcularMedicao({
      contrato, competencia: "2026-11-01",
      os: [os("a", "2026-11-03T10:00:00Z", "2026-11-05", 300), os("b", "2026-11-10T10:00:00Z", "2026-11-08", 0)],
      notasAvaliacao: [4, 4], preventivas: [], nomesUnidades: {},
    });
    expect(m.valor_fixo).toBe(10000);
    expect(m.itens_os).toHaveLength(1); // a O.S. sem valor não entra como eventual
    expect(m.valor_eventuais).toBe(300);
    expect(m.indicadores.pct_prazo).toBe(50); // 1 de 2 no prazo
    expect(m.indicadores.pct_avaliacao).toBe(80); // 4 de 5
    expect(m.imr).toBe(65);
    expect(m.desconto_imr_pct).toBe(5);
    expect(m.valor_desconto_imr).toBe(500);
    expect(m.valor_total).toBe(9800);

    const comGlosa = totalizar({ ...m, descontos: [{ descricao: "falta", valor: 100 }] });
    expect(comGlosa.valor_total).toBe(9700);

    const semItem = totalizar({ ...comGlosa, itens_os: comGlosa.itens_os.map((i) => ({ ...i, incluida: false })) });
    expect(semItem.valor_total).toBe(9400);
  });

  it("cobra o valor fixo proporcional no mês em que o contrato começa", () => {
    const m = calcularMedicao({
      contrato: { ...contrato, data_inicio: "2026-11-16", faixas_imr: [] },
      competencia: "2026-11-01", os: [], notasAvaliacao: [], preventivas: [], nomesUnidades: {},
    });
    expect(m.indicadores.dias_cobrados).toBe(15);
    expect(m.valor_fixo).toBe(5000);
  });

  it("não cobra materiais quando o contrato não prevê", () => {
    const m = calcularMedicao({
      contrato: { ...contrato, cobrar_materiais: false },
      competencia: "2026-11-01", os: [os("a", "2026-11-03T10:00:00Z", null, 300)], notasAvaliacao: [], preventivas: [], nomesUnidades: {},
    });
    expect(m.valor_eventuais).toBe(0);
  });

  it("mantém O.S. desmarcadas ao recalcular", () => {
    const base = { contrato, competencia: "2026-11-01", os: [os("a", "2026-11-03T10:00:00Z", null, 300)], notasAvaliacao: [], preventivas: [], nomesUnidades: {} };
    const primeira = calcularMedicao(base);
    const desmarcada = totalizar({ ...primeira, itens_os: primeira.itens_os.map((i) => ({ ...i, incluida: false })) });
    const recalculada = calcularMedicao({ ...base, anterior: desmarcada });
    expect(recalculada.itens_os[0].incluida).toBe(false);
    expect(recalculada.valor_eventuais).toBe(0);
  });

  it("conta preventivas previstas e executadas no mês", () => {
    const m = calcularMedicao({
      contrato, competencia: "2026-11-01", os: [], notasAvaliacao: [], nomesUnidades: {},
      preventivas: [
        { status: "Concluída", data_inicio: "2026-11-03", finalizado_em: "2026-11-05T10:00:00Z" },
        { status: "Pendente", data_inicio: "2026-11-20", finalizado_em: null },
        { status: "Concluída", data_inicio: "2026-10-28", finalizado_em: "2026-11-02T10:00:00Z" },
      ],
    });
    expect(m.indicadores.preventivas_previstas).toBe(2);
    expect(m.indicadores.preventivas_executadas).toBe(2);
  });
});
