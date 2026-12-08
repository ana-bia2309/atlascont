import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { ativosParaMarcar, contarSituacoes, piorSituacao, posicaoNaPlanta, situacaoValida } from "@/lib/plantaBaixa";

describe("posicaoNaPlanta", () => {
  const caixa = { left: 100, top: 50, width: 800, height: 400 };
  it("converte o clique em porcentagem", () => {
    expect(posicaoNaPlanta(500, 250, caixa)).toEqual({ x: 50, y: 50 });
    expect(posicaoNaPlanta(180, 90, caixa)).toEqual({ x: 10, y: 10 });
  });
  it("não deixa o ponto sair da planta", () => {
    expect(posicaoNaPlanta(0, 1000, caixa)).toEqual({ x: 0, y: 100 });
  });
  it("arredonda para uma casa", () => {
    expect(posicaoNaPlanta(101, 51, caixa)).toEqual({ x: 0.1, y: 0.3 });
  });
});

describe("situações", () => {
  const pontos = [{ situacao: "ok" }, { situacao: "os_aberta" }, { situacao: "atrasada" }, { situacao: "ok" }] as any[];
  it("conta para a legenda", () => {
    expect(contarSituacoes(pontos)).toEqual({ ok: 2, os_aberta: 1, atrasada: 1, parado: 0 });
  });
  it("pior situação", () => {
    expect(piorSituacao(pontos)).toBe("atrasada");
    expect(piorSituacao([...pontos, { situacao: "parado" }])).toBe("parado");
    expect(piorSituacao([])).toBe("ok");
  });
  it("valor desconhecido vira ok", () => {
    expect(situacaoValida("xyz")).toBe("ok");
  });
});

describe("ativosParaMarcar", () => {
  const ativos = [
    { id: "1", nome: "Bomba", codigo_identificacao: "BR-001", bloco_id: "B", andar: "Subsolo", sala: null },
    { id: "2", nome: "Split Hall", codigo_identificacao: "AC-004", bloco_id: "A", andar: "Térreo", sala: "Hall" },
    { id: "3", nome: "Alarme", codigo_identificacao: "CA-001", bloco_id: "A", andar: "Subsolo", sala: "Portaria" },
    { id: "4", nome: "Câmera", codigo_identificacao: "CF-001", bloco_id: "A", andar: "terreo", sala: "Portaria" },
  ];
  it("mesmo bloco e andar primeiro, sem os já marcados", () => {
    const r = ativosParaMarcar(ativos, { bloco_id: "A", andar: "Térreo" }, new Set(["2"]));
    expect(r.map((a) => a.id)).toEqual(["4", "3", "1"]);
  });
  it("busca por nome, código ou sala, sem acento", () => {
    expect(ativosParaMarcar(ativos, { bloco_id: null, andar: null }, new Set(), "portaria").map((a) => a.id)).toEqual(["3", "4"]);
    expect(ativosParaMarcar(ativos, { bloco_id: null, andar: null }, new Set(), "camera").map((a) => a.id)).toEqual(["4"]);
  });
});
