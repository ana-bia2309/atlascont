import { describe, expect, it } from "vitest";
import { formatarDuracao, resumirSla, situacaoResposta, type ChamadoSla, type OsSla } from "@/lib/slaPainel";

const agora = new Date("2026-12-10T12:00:00Z");
const h = (n: number) => new Date(agora.getTime() + n * 3600_000).toISOString();

const os = (p: Partial<OsSla>): OsSla => ({
  id: Math.random().toString(36), codigo_os: "OS-1", status: "Concluída", prioridade: "Alta", tipo_servico: "Climatização",
  created_at: h(-100), sla_prazo_limite: h(-50), finalizado_em: h(-60), responsible_user_id: "t1", ...p,
});

describe("prazo por prioridade", () => {
  it("formata durações", () => {
    expect(formatarDuracao(0.5)).toBe("30 min");
    expect(formatarDuracao(5.2)).toBe("5 h");
    expect(formatarDuracao(24)).toBe("1 dia");
    expect(formatarDuracao(51)).toBe("2 dias e 3 h");
    expect(formatarDuracao(-3)).toBe("3 h");
  });

  it("mostra a situação da resposta do chamado", () => {
    const base = { created_at: h(-20), sla_resposta_limite: h(4) };
    expect(situacaoResposta({ ...base, status: "Em análise" }, agora)).toMatchObject({ texto: "Responder em 4 h", tom: "atencao", urgente: true });
    expect(situacaoResposta({ created_at: h(-1), sla_resposta_limite: h(23), status: "Em análise" }, agora)).toMatchObject({ tom: "neutro", urgente: false });
    expect(situacaoResposta({ ...base, sla_resposta_limite: h(-2), status: "Em análise" }, agora)).toMatchObject({ texto: "Atrasado há 2 h", atrasado: true });
    expect(situacaoResposta({ ...base, status: "Encerrado", analisado_em: h(-18) }, agora)).toMatchObject({ texto: "Respondido em 2 h", tom: "sucesso" });
    expect(situacaoResposta({ ...base, sla_resposta_limite: h(-19), status: "Encerrado", analisado_em: h(-18) }, agora)?.texto).toMatch(/fora do prazo/);
    expect(situacaoResposta({ ...base, status: "Encerrado", cancelado_em: h(-1) }, agora)).toBeNull();
    expect(situacaoResposta({ status: "Em análise", created_at: h(-1) }, agora)).toBeNull();
  });

  it("resume o período", () => {
    const lista: OsSla[] = [
      os({}), // no prazo
      os({ finalizado_em: h(-40), prioridade: "Crítica", responsible_user_id: "t2" }), // fora (10h depois)
      os({ finalizado_em: h(-24 * 60) }), // fora do período
      os({ status: "Cancelada" }), // não conta
      os({ status: "Em execução", finalizado_em: null, sla_prazo_limite: h(-3) }), // atrasada agora
      os({ status: "Em execução", finalizado_em: null, created_at: h(-48), sla_prazo_limite: h(2) }), // em risco
      os({ status: "Em execução", finalizado_em: null, created_at: h(-1), sla_prazo_limite: h(200) }), // tranquila
    ];
    const chamados: ChamadoSla[] = [
      { id: "1", codigo: "C-1", status: "Encerrado", prioridade: "Média", created_at: h(-30), analisado_em: h(-28), sla_resposta_limite: h(-6) },
      { id: "2", codigo: "C-2", status: "Encerrado", prioridade: "Alta", created_at: h(-30), analisado_em: h(-20), sla_resposta_limite: h(-26) },
      { id: "3", codigo: "C-3", status: "Em análise", prioridade: "Alta", created_at: h(-10), analisado_em: null, sla_resposta_limite: h(-6) },
    ];
    const r = resumirSla(lista, chamados, { inicio: new Date(h(-24 * 30)), fim: agora }, agora);
    expect(r.os).toMatchObject({ total: 2, noPrazo: 1, pct: 50, atrasoMedioHoras: 10 });
    expect(r.porPrioridade.map((g) => g.chave)).toEqual(["Crítica", "Alta"]);
    expect(r.porTecnico.find((g) => g.chave === "t1")).toMatchObject({ total: 1, noPrazo: 1, pct: 100 });
    expect(r.abertas.atrasadas).toHaveLength(1);
    expect(r.abertas.emRisco).toHaveLength(1);
    expect(r.abertas.total).toBe(3);
    expect(r.chamados).toMatchObject({ respondidos: 2, noPrazo: 1, pct: 50, tempoMedioHoras: 6, aguardando: 1 });
    expect(r.chamados.atrasados.map((c) => c.codigo)).toEqual(["C-3"]);
    expect(r.tendencia).toHaveLength(6);
    expect(r.tendencia[5].mes).toBe("dez/26");
  });
});
