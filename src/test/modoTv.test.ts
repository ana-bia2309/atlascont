import { describe, expect, it } from "vitest";
import { montarPainelTv, type OsTv } from "@/lib/modoTv";

const agora = new Date("2026-12-10T15:00:00");
const os = (p: Partial<OsTv>): OsTv => ({
  id: Math.random().toString(36), codigo_os: "OS-1", titulo: "x", status: "Não Iniciada", prioridade: "Média",
  prazo: null, sla_prazo_limite: null, local: null, tecnicos: [], ...p,
});

describe("modo TV", () => {
  it("põe atrasadas primeiro, depois as que vencem logo e as de prioridade alta", () => {
    const p = montarPainelTv([
      os({ codigo_os: "alta", prioridade: "Alta" }),
      os({ codigo_os: "vence", sla_prazo_limite: "2026-12-10T17:00:00" }),
      os({ codigo_os: "atrasada", sla_prazo_limite: "2026-12-10T10:00:00" }),
      os({ codigo_os: "prazo-ontem", prazo: "2026-12-09" }),
      os({ codigo_os: "tranquila", prioridade: "Baixa" }),
      os({ codigo_os: "feita", status: "Concluída", sla_prazo_limite: "2026-12-01T00:00:00" }),
    ], [], [], agora);
    expect(p.alertas.map((a) => a.codigo_os)).toEqual(["prazo-ontem", "atrasada", "vence", "alta"]);
    expect(p.alertas[1].motivo).toBe("Atrasada há 5 h");
    expect(p.contadores).toMatchObject({ abertas: 5, atrasadas: 2 });
  });

  it("prazo de hoje só atrasa quando o dia termina", () => {
    const p = montarPainelTv([os({ prazo: "2026-12-10" })], [], [], agora);
    expect(p.contadores.atrasadas).toBe(0);
  });

  it("lista chamados aguardando e preventivas do dia", () => {
    const p = montarPainelTv([os({ status: "Em execução", tecnicos: ["João"] })], [
      { id: "1", codigo: "CH-1", status: "Em análise", prioridade: "Alta", created_at: "2026-12-10T08:00:00", sla_resposta_limite: "2026-12-10T12:00:00", titulo: "Vazamento", local: null },
      { id: "2", codigo: "CH-2", status: "Encerrado", prioridade: null, created_at: "2026-12-10T08:00:00", sla_resposta_limite: null, titulo: "x", local: null },
    ], [
      { id: "a", codigo_op: "OP-1", titulo: "Limpeza", status: "Não Iniciada", data_inicio: "2026-12-10", prazo: "2026-12-12", local: null },
      { id: "b", codigo_op: "OP-2", titulo: "Atrasada", status: "Não Iniciada", data_inicio: "2026-12-01", prazo: "2026-12-05", local: null },
      { id: "c", codigo_op: "OP-3", titulo: "Futura", status: "Não Iniciada", data_inicio: "2026-12-20", prazo: "2026-12-22", local: null },
    ], agora);
    expect(p.contadores).toMatchObject({ emExecucao: 1, chamados: 1, chamadosAtrasados: 1 });
    expect(p.preventivas.map((x) => x.codigo_op)).toEqual(["OP-2", "OP-1"]);
  });
});
