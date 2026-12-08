/**
 * Modo TV — o que mostrar no painel da sala de manutenção.
 * Sem banco: recebe as listas já carregadas (testável).
 */
import { isFinishedStatus } from "@/lib/os-status";
import { formatarDuracao, situacaoResposta } from "@/lib/slaPainel";

export type OsTv = {
  id: string;
  codigo_os: string | null;
  titulo: string | null;
  status: string | null;
  prioridade: string | null;
  prazo: string | null; // data (aaaa-mm-dd)
  sla_prazo_limite: string | null;
  local: string | null;
  tecnicos: string[];
};

export type ChamadoTv = {
  id: string;
  codigo: string;
  status: string;
  prioridade: string | null;
  created_at: string;
  sla_resposta_limite: string | null;
  cancelado_em?: string | null;
  titulo: string;
  local: string | null;
};

export type PreventivaTv = {
  id: string;
  codigo_op: string | null;
  titulo: string | null;
  status: string | null;
  data_inicio: string | null;
  prazo: string | null;
  local: string | null;
};

export type Alerta = OsTv & { motivo: string; peso: number; atrasada: boolean };

const PESO_PRIORIDADE: Record<string, number> = { "Crítica": 3, Alta: 2, "Média": 1, Baixa: 0 };
const HORA = 3600_000;

/** Fim do dia do prazo (a O.S. só atrasa depois que o dia termina) */
const fimDoDia = (data: string) => new Date(`${data.slice(0, 10)}T23:59:59`).getTime();
const hojeISO = (agora: Date) => {
  const d = new Date(agora.getTime() - agora.getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 10);
};

/** Quanto passou do limite (em horas; negativo = ainda no prazo). Usa o SLA e, se não houver, o prazo da O.S. */
export function atrasoHoras(o: Pick<OsTv, "sla_prazo_limite" | "prazo">, agora: Date): number | null {
  const limite = o.sla_prazo_limite ? new Date(o.sla_prazo_limite).getTime() : o.prazo ? fimDoDia(o.prazo) : null;
  if (limite == null) return null;
  return (agora.getTime() - limite) / HORA;
}

export function montarPainelTv(os: OsTv[], chamados: ChamadoTv[], preventivas: PreventivaTv[], agora: Date = new Date()) {
  const abertas = os.filter((o) => !isFinishedStatus(o.status));
  const hoje = hojeISO(agora);

  const alertas: Alerta[] = [];
  for (const o of abertas) {
    const atraso = atrasoHoras(o, agora);
    const prio = PESO_PRIORIDADE[o.prioridade || ""] ?? 0;
    if (atraso != null && atraso > 0) {
      alertas.push({ ...o, atrasada: true, motivo: `Atrasada há ${formatarDuracao(atraso)}`, peso: 100 + prio * 10 + Math.min(atraso, 999) / 100 });
    } else if (atraso != null && atraso > -4) {
      alertas.push({ ...o, atrasada: false, motivo: `Vence em ${formatarDuracao(-atraso)}`, peso: 50 + prio * 10 });
    } else if (prio >= 2) {
      alertas.push({ ...o, atrasada: false, motivo: o.prioridade === "Crítica" ? "Prioridade crítica" : "Prioridade alta", peso: prio * 10 });
    }
  }
  alertas.sort((a, b) => b.peso - a.peso);

  const execucao = abertas.filter((o) => o.status === "Em execução");

  const chamadosAbertos = chamados
    .filter((c) => c.status === "Em análise" && !c.cancelado_em)
    .map((c) => ({ ...c, situacao: situacaoResposta(c, agora) }))
    .sort((a, b) => {
      const la = a.sla_resposta_limite ? new Date(a.sla_resposta_limite).getTime() : Infinity;
      const lb = b.sla_resposta_limite ? new Date(b.sla_resposta_limite).getTime() : Infinity;
      return la - lb || a.created_at.localeCompare(b.created_at);
    });

  const preventivasHoje = preventivas
    .filter((p) => !isFinishedStatus(p.status))
    .filter((p) => (p.prazo && p.prazo.slice(0, 10) <= hoje) || (p.data_inicio && p.data_inicio.slice(0, 10) <= hoje))
    .map((p) => ({ ...p, atrasada: !!p.prazo && p.prazo.slice(0, 10) < hoje }))
    .sort((a, b) => Number(b.atrasada) - Number(a.atrasada) || (a.prazo || "").localeCompare(b.prazo || ""));

  return {
    contadores: {
      abertas: abertas.length,
      atrasadas: alertas.filter((a) => a.atrasada).length,
      emExecucao: execucao.length,
      chamados: chamadosAbertos.length,
      chamadosAtrasados: chamadosAbertos.filter((c) => c.situacao?.atrasado).length,
    },
    alertas,
    execucao,
    chamados: chamadosAbertos,
    preventivas: preventivasHoje,
  };
}

export type PainelTv = ReturnType<typeof montarPainelTv>;
