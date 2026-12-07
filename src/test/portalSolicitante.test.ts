import { describe, expect, it } from "vitest";
import { itensDeAtencao } from "@/components/portal/PainelGestor";
import {
  avisoEmAndamento, categoriaDoEquipamento, dicasPara, etapasDoChamado, iniciais, periodoDoAviso, primeiroNome,
  problemasSugeridos, situacaoDoChamado, type MeuChamado,
} from "@/lib/portalSolicitante";

const base: MeuChamado = {
  id: "1", codigo: "C-0001", status: "Em análise", canal: "portal", created_at: "2026-12-01T12:00:00Z",
  descricao: "Pingando água", foto_path: null, ativo_nome: "Split", ativo_codigo: "AC-1",
  bloco_nome: "Aurora", andar: "2", sala: "204", analisado_em: null, analisado_por_nome: null,
  justificativa_recusa: null, cancelado_em: null, avaliacao: null, avaliacao_comentario: null, avaliado_em: null,
  os: null, complementos: [],
};
const os = (status: string) => ({ codigo: "OS-1", status, prazo: "2026-12-05", data_inicio: null, finalizado_em: null, tecnicos: ["Carlos"], fotos: [] });

describe("portal do solicitante", () => {
  it("nome e iniciais nunca ficam vazios quando há e-mail", () => {
    expect(iniciais("Juliana Rocha")).toBe("JR");
    expect(iniciais("", "maria.silva@x.com")).toBe("MS");
    expect(primeiroNome("", "joao@x.com")).toBe("Joao");
    expect(primeiroNome("ana beatriz")).toBe("Ana");
  });

  it("em análise: pode cancelar e acrescentar", () => {
    const s = situacaoDoChamado(base);
    expect(s.rotulo).toBe("Em análise");
    expect(s.podeCancelar).toBe(true);
    expect(etapasDoChamado(base).find((e) => e.estado === "atual")?.chave).toBe("analise");
  });

  it("virou O.S. em execução: mostra técnico e não deixa cancelar", () => {
    const c = { ...base, status: "Encerrado", analisado_em: "2026-12-01T13:00:00Z", os: os("Em execução") };
    const s = situacaoDoChamado(c);
    expect(s.rotulo).toBe("Em execução");
    expect(s.podeCancelar).toBe(false);
    const atual = etapasDoChamado(c).find((e) => e.estado === "atual")!;
    expect(atual.detalhe).toContain("Carlos");
    expect(atual.detalhe).toContain("05/12/2026");
  });

  it("concluído sem nota pede avaliação; com nota, não", () => {
    const c = { ...base, status: "Encerrado", os: os("Concluída") };
    expect(situacaoDoChamado(c).podeAvaliar).toBe(true);
    expect(etapasDoChamado(c).at(-1)?.estado).toBe("atual");
    const avaliado = { ...c, avaliacao: 4 };
    expect(situacaoDoChamado(avaliado).podeAvaliar).toBe(false);
    expect(etapasDoChamado(avaliado).at(-1)?.detalhe).toContain("★★★★☆");
  });

  it("recusado e cancelado encerram a linha do tempo", () => {
    const recusado = { ...base, status: "Encerrado", justificativa_recusa: "Fora do contrato" };
    expect(situacaoDoChamado(recusado).rotulo).toBe("Não aprovado");
    expect(etapasDoChamado(recusado).at(-1)?.estado).toBe("erro");
    const cancelado = { ...base, status: "Encerrado", cancelado_em: "2026-12-01T12:30:00Z", justificativa_recusa: "Cancelado pelo solicitante: voltou a funcionar" };
    expect(situacaoDoChamado(cancelado).rotulo).toBe("Cancelado");
    expect(etapasDoChamado(cancelado).at(-1)?.detalhe).toContain("voltou a funcionar");
  });

  it("sugere problemas conforme o tipo de equipamento", () => {
    expect(problemasSugeridos({ nome: "Split 12.000 BTU", categoria: "Climatização", tipo: null })).toContain("Não gela");
    expect(problemasSugeridos({ nome: "Elevador Torre A", categoria: "Elevadores", tipo: null })).toContain("Porta não fecha");
    expect(problemasSugeridos(null)).toContain("Vazamento");
  });
});

describe("painel do gestor", () => {
  it("lista orçamentos pendentes, documentos vencidos e a última medição", () => {
    const dados: any = {
      orcamentos_pendentes: [{ codigo_os: "OS-1", titulo: "Troca de compressor", unidade: "Aurora", total: 1500, enviado_em: "2026-12-01", expira_em: "2026-12-31", caminho: "/orcamento/x" }],
      documentos: [{ situacao: "vencido" }, { situacao: "vencendo" }, { situacao: "em_dia" }],
      medicoes: [{ competencia: "2026-11-01", valor_total: 18500 }],
    };
    const itens = itensDeAtencao(dados, () => {});
    expect(itens.map((i) => i.chave)).toEqual(["orc-OS-1", "docs", "med"]);
    expect(itens[1].tom).toBe("perigo");
    expect(itens[0].acao.href).toBe("/orcamento/x");
  });
});

describe("eu também, mural e dicas", () => {
  it("quem só acompanha não cancela, não complementa e não avalia", () => {
    const emAnalise = situacaoDoChamado({ ...base, acompanhando: true });
    expect(emAnalise).toMatchObject({ rotulo: "Em análise", podeCancelar: false, podeComplementar: false });
    const concluido = { ...base, status: "Encerrado", os: os("Concluída"), acompanhando: true };
    expect(situacaoDoChamado(concluido).podeAvaliar).toBe(false);
    expect(etapasDoChamado(concluido).some((e) => e.chave === "avaliacao")).toBe(false);
  });

  it("descobre a categoria do equipamento", () => {
    expect(categoriaDoEquipamento({ nome: "Split sala 2", categoria: null, tipo: "Hi-wall" })).toBe("ar");
    expect(categoriaDoEquipamento({ nome: "EL-02", categoria: null, tipo: null, sistema: "Elevador" })).toBe("elevador");
    expect(categoriaDoEquipamento(null)).toBe("geral");
  });

  it("junta dicas da empresa e padrão, sem repetir", () => {
    const inicio = { dicas: [{ categoria: "ar" as const, problema: null, texto: "O ar liga no painel ao lado da porta." }], dicas_padrao: true };
    const d = dicasPara("ar", "Não liga", inicio);
    expect(d[0]).toBe("O ar liga no painel ao lado da porta.");
    expect(d.length).toBe(3);
    expect(dicasPara("ar", "Não liga", { ...inicio, dicas_padrao: false })).toHaveLength(1);
    expect(dicasPara("ar", "Barulho", { dicas: [], dicas_padrao: true })).toHaveLength(0);
  });

  it("descreve o período do aviso", () => {
    const agora = new Date("2026-12-10T10:00:00");
    expect(periodoDoAviso({ inicio: "2026-12-10T08:00:00", fim: "2026-12-10T12:00:00" }, agora)).toBe("hoje, 08:00 até 12:00");
    expect(periodoDoAviso({ inicio: "2026-12-11T08:00:00", fim: null }, agora)).toBe("a partir de amanhã, 08:00");
    expect(periodoDoAviso({ inicio: "2026-12-12T08:00:00", fim: "2026-12-13T18:00:00" }, agora)).toBe("12/12, 08:00 até 13/12, 18:00");
    expect(avisoEmAndamento({ inicio: "2026-12-10T08:00:00", fim: "2026-12-10T12:00:00" }, agora)).toBe(true);
    expect(avisoEmAndamento({ inicio: "2026-12-11T08:00:00", fim: null }, agora)).toBe(false);
  });
});
