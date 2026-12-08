import { describe, expect, it } from "vitest";
import {
  aplicarModelo, custoMateriais, linhasParaAtividades, modeloDaOS, normalizarMateriais, resumoModelo, somarDias,
  type CamposOS, type ModeloOS,
} from "@/lib/modelosOs";

const modelo: ModeloOS = {
  id: "m1", nome: "Limpeza de split", descricao: "Limpar filtros e serpentina.",
  tipo_servico: "Climatização", natureza_servico: "Manutenção", prioridade: "Média", prazo_dias: 3,
  atividades: ["Desligar", "Limpar"], materiais: [], vezes_usado: 0, ativo: true,
};
const vazio: CamposOS = { tipoServico: "", naturezaServico: "", prioridade: "", observacoes: "", prazo: undefined };
const hoje = new Date(2026, 11, 8, 15, 30);

describe("aplicarModelo", () => {
  it("preenche uma O.S. vazia", () => {
    const r = aplicarModelo(modelo, vazio, hoje);
    expect(r.tipoServico).toBe("Climatização");
    expect(r.naturezaServico).toBe("Manutenção");
    expect(r.prioridade).toBe("Média");
    expect(r.observacoes).toBe("Limpar filtros e serpentina.");
    expect(r.prazo).toEqual(new Date(2026, 11, 11));
  });
  it("mantém o texto que veio do chamado e soma a descrição do modelo", () => {
    const r = aplicarModelo(modelo, { ...vazio, observacoes: "Split da sala 302 pingando" }, hoje);
    expect(r.observacoes).toBe("Split da sala 302 pingando\n\nLimpar filtros e serpentina.");
  });
  it("não repete a descrição se o modelo for aplicado duas vezes", () => {
    const uma = aplicarModelo(modelo, vazio, hoje);
    expect(aplicarModelo(modelo, uma, hoje).observacoes).toBe(uma.observacoes);
  });
  it("não apaga o que o modelo não define", () => {
    const prazo = new Date(2026, 11, 20);
    const m = { ...modelo, tipo_servico: null, prioridade: null, prazo_dias: null, descricao: null };
    const r = aplicarModelo(m, { ...vazio, tipoServico: "Elétrica", prioridade: "Alta", prazo, observacoes: "x" }, hoje);
    expect(r).toMatchObject({ tipoServico: "Elétrica", prioridade: "Alta", observacoes: "x", prazo });
  });
  it("prazo 0 = mesmo dia", () => {
    expect(aplicarModelo({ ...modelo, prazo_dias: 0 }, vazio, hoje).prazo).toEqual(new Date(2026, 11, 8));
  });
});

describe("somarDias", () => {
  it("vira o mês e o ano", () => {
    expect(somarDias(new Date(2026, 11, 30), 3)).toEqual(new Date(2027, 0, 2));
  });
});

describe("linhasParaAtividades", () => {
  it("uma por linha, sem marcadores, vazias ou repetidas", () => {
    expect(linhasParaAtividades("1. Desligar\n\n- Limpar filtros\n• limpar filtros\n2) Testar  ")).toEqual(["Desligar", "Limpar filtros", "Testar"]);
  });
});

describe("normalizarMateriais e custo", () => {
  it("descarta linhas sem nome e corrige quantidade", () => {
    const m = normalizarMateriais([{ nome_material: "Lâmpada", quantidade: 4, custo_unitario: 20 }, { nome_material: " " }, { nome_material: "Fita", quantidade: 0 }]);
    expect(m).toEqual([
      { material_id: null, nome_material: "Lâmpada", unidade: "un", quantidade: 4, custo_unitario: 20 },
      { material_id: null, nome_material: "Fita", unidade: "un", quantidade: 1, custo_unitario: 0 },
    ]);
    expect(custoMateriais(m)).toBe(80);
  });
  it("aceita valor que não é lista", () => {
    expect(normalizarMateriais(null)).toEqual([]);
  });
});

describe("resumoModelo", () => {
  it("monta o texto do cartão", () => {
    expect(resumoModelo(modelo)).toBe("Climatização · prioridade média · prazo 3 dias");
    expect(resumoModelo({ tipo_servico: null, prioridade: null, prazo_dias: 1 })).toBe("prazo 1 dia");
  });
});

describe("modeloDaOS", () => {
  it("cria o modelo a partir de uma O.S. feita, com o prazo em dias", () => {
    const m = modeloDaOS(
      { tipo_servico: "Hidráulica", prioridade: "Alta", observacoes: "Desentupir pia", created_at: "2026-12-01T13:00:00-03:00", prazo: "2026-12-03" },
      [{ nome_material: "Sonda", quantidade: 1, custo_unitario: 50, unidade: "un", material_id: "x" }],
      [{ nome: "Isolar área" }, { nome: "Desentupir" }],
    );
    expect(m).toMatchObject({ tipo_servico: "Hidráulica", prioridade: "Alta", descricao: "Desentupir pia", prazo_dias: 2, atividades: ["Isolar área", "Desentupir"] });
    expect(m.materiais[0].material_id).toBe("x");
  });
});
