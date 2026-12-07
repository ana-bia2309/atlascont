/**
 * Prazo por prioridade (SLA) — contas usadas no painel de prazos, na lista de
 * chamados e no sino de avisos. Sem banco: recebe as listas já carregadas.
 */
import { isConcludedStatus, isFinishedStatus } from "@/lib/os-status";
import type { StatusTone } from "@/components/ui/status-dot";

export const PRIORIDADES = ["Crítica", "Alta", "Média", "Baixa"] as const;

export const PRIORIDADE_TOM: Record<string, StatusTone> = {
  "Crítica": "perigo",
  Alta: "laranja",
  "Média": "info",
  Baixa: "neutro",
};

const HORA = 3600_000;

/** "45 min", "5 h", "2 dias e 3 h" */
export function formatarDuracao(horas: number): string {
  const h = Math.abs(horas);
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 24) return `${Math.round(h)} h`;
  const dias = Math.floor(h / 24);
  const resto = Math.round(h - dias * 24);
  return resto ? `${dias} ${dias === 1 ? "dia" : "dias"} e ${resto} h` : `${dias} ${dias === 1 ? "dia" : "dias"}`;
}

export type SituacaoResposta = { tom: StatusTone; texto: string; atrasado: boolean; urgente: boolean };

/**
 * Situação do prazo para responder a um chamado.
 * Em análise: "Responder em 3 h" / "Atrasado há 2 h". Já respondido: "Respondido em 1 h" (no prazo ou fora).
 */
export function situacaoResposta(
  c: { status: string; created_at: string; sla_resposta_limite?: string | null; analisado_em?: string | null; cancelado_em?: string | null },
  agora: Date = new Date(),
): SituacaoResposta | null {
  if (!c.sla_resposta_limite) return null;
  const limite = new Date(c.sla_resposta_limite).getTime();
  const criado = new Date(c.created_at).getTime();
  if (c.status === "Em análise") {
    const falta = (limite - agora.getTime()) / HORA;
    if (falta < 0) return { tom: "perigo", texto: `Atrasado há ${formatarDuracao(falta)}`, atrasado: true, urgente: true };
    const janela = Math.max((limite - criado) / HORA, 1);
    const urgente = falta <= janela * 0.25;
    return { tom: urgente ? "atencao" : "neutro", texto: `Responder em ${formatarDuracao(falta)}`, atrasado: false, urgente };
  }
  if (c.cancelado_em || !c.analisado_em) return null;
  const resp = new Date(c.analisado_em).getTime();
  const noPrazo = resp <= limite;
  return {
    tom: noPrazo ? "sucesso" : "perigo",
    texto: `Respondido em ${formatarDuracao((resp - criado) / HORA)}${noPrazo ? "" : " (fora do prazo)"}`,
    atrasado: !noPrazo,
    urgente: false,
  };
}

export type OsSla = {
  id: string;
  codigo_os: string | null;
  titulo?: string | null;
  status: string | null;
  prioridade: string | null;
  tipo_servico: string | null;
  created_at: string;
  sla_prazo_limite: string | null;
  finalizado_em: string | null;
  responsible_user_id: string | null;
};

export type ChamadoSla = {
  id: string;
  codigo: string;
  status: string;
  prioridade: string | null;
  created_at: string;
  analisado_em: string | null;
  sla_resposta_limite: string | null;
  cancelado_em?: string | null;
};

export type Grupo = { chave: string; total: number; noPrazo: number; pct: number | null };

export type ResumoSla = {
  os: { total: number; noPrazo: number; pct: number | null; atrasoMedioHoras: number | null };
  porPrioridade: Grupo[];
  porTipo: Grupo[];
  porTecnico: Grupo[];
  abertas: { atrasadas: (OsSla & { horas: number })[]; emRisco: (OsSla & { horas: number })[]; total: number };
  chamados: {
    respondidos: number;
    noPrazo: number;
    pct: number | null;
    tempoMedioHoras: number | null;
    aguardando: number;
    atrasados: (ChamadoSla & { horas: number })[];
  };
  tendencia: { mes: string; total: number; noPrazo: number; pct: number | null }[];
};

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);

/** Uma O.S. concluída cumpriu o SLA? (null = sem prazo ou sem data de conclusão) */
export function osNoPrazo(o: OsSla): boolean | null {
  if (!o.sla_prazo_limite || !o.finalizado_em) return null;
  return new Date(o.finalizado_em).getTime() <= new Date(o.sla_prazo_limite).getTime();
}

function agrupar(lista: OsSla[], chave: (o: OsSla) => string): Grupo[] {
  const m = new Map<string, { total: number; noPrazo: number }>();
  for (const o of lista) {
    const k = chave(o);
    const g = m.get(k) ?? { total: 0, noPrazo: 0 };
    g.total++;
    if (osNoPrazo(o)) g.noPrazo++;
    m.set(k, g);
  }
  return Array.from(m.entries())
    .map(([k, g]) => ({ chave: k, ...g, pct: pct(g.noPrazo, g.total) }))
    .sort((a, b) => b.total - a.total);
}

const NOMES_MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/**
 * Resumo do painel de prazos.
 * - O.S.: conta as concluídas no período (por data de conclusão) que tinham prazo.
 * - Chamados: conta os abertos no período.
 * - Abertas agora / aguardando resposta: independem do período.
 */
export function resumirSla(
  os: OsSla[],
  chamados: ChamadoSla[],
  periodo: { inicio: Date; fim: Date },
  agora: Date = new Date(),
): ResumoSla {
  const t0 = periodo.inicio.getTime();
  const t1 = periodo.fim.getTime();
  const concluidas = os.filter((o) => isConcludedStatus(o.status) && osNoPrazo(o) !== null);
  const noPeriodo = concluidas.filter((o) => {
    const t = new Date(o.finalizado_em!).getTime();
    return t >= t0 && t <= t1;
  });
  const noPrazo = noPeriodo.filter((o) => osNoPrazo(o)).length;
  const atrasos = noPeriodo
    .filter((o) => osNoPrazo(o) === false)
    .map((o) => (new Date(o.finalizado_em!).getTime() - new Date(o.sla_prazo_limite!).getTime()) / HORA);

  const abertasComPrazo = os.filter((o) => !isFinishedStatus(o.status) && o.sla_prazo_limite);
  const atrasadas: (OsSla & { horas: number })[] = [];
  const emRisco: (OsSla & { horas: number })[] = [];
  for (const o of abertasComPrazo) {
    const limite = new Date(o.sla_prazo_limite!).getTime();
    const horas = (limite - agora.getTime()) / HORA;
    const janela = Math.max((limite - new Date(o.created_at).getTime()) / HORA, 1);
    if (horas < 0) atrasadas.push({ ...o, horas });
    else if (horas <= Math.max(janela * 0.2, 4)) emRisco.push({ ...o, horas });
  }
  atrasadas.sort((a, b) => a.horas - b.horas);
  emRisco.sort((a, b) => a.horas - b.horas);

  const chNoPeriodo = chamados.filter((c) => {
    const t = new Date(c.created_at).getTime();
    return t >= t0 && t <= t1 && !c.cancelado_em;
  });
  const respondidos = chNoPeriodo.filter((c) => c.analisado_em && c.sla_resposta_limite);
  const chNoPrazo = respondidos.filter((c) => new Date(c.analisado_em!).getTime() <= new Date(c.sla_resposta_limite!).getTime()).length;
  const tempos = respondidos.map((c) => (new Date(c.analisado_em!).getTime() - new Date(c.created_at).getTime()) / HORA);
  const aguardando = chamados.filter((c) => c.status === "Em análise");
  const chAtrasados = aguardando
    .filter((c) => c.sla_resposta_limite && new Date(c.sla_resposta_limite).getTime() < agora.getTime())
    .map((c) => ({ ...c, horas: (new Date(c.sla_resposta_limite!).getTime() - agora.getTime()) / HORA }))
    .sort((a, b) => a.horas - b.horas);

  // Últimos 6 meses (até o mês de `agora`)
  const tendencia: ResumoSla["tendencia"] = [];
  for (let i = 5; i >= 0; i--) {
    const ini = new Date(agora.getFullYear(), agora.getMonth() - i, 1);
    const fim = new Date(agora.getFullYear(), agora.getMonth() - i + 1, 1);
    const doMes = concluidas.filter((o) => {
      const t = new Date(o.finalizado_em!).getTime();
      return t >= ini.getTime() && t < fim.getTime();
    });
    const ok = doMes.filter((o) => osNoPrazo(o)).length;
    tendencia.push({ mes: `${NOMES_MES[ini.getMonth()]}/${String(ini.getFullYear()).slice(2)}`, total: doMes.length, noPrazo: ok, pct: pct(ok, doMes.length) });
  }

  const ordemPrio = (k: string) => { const i = PRIORIDADES.indexOf(k as never); return i < 0 ? 99 : i; };

  return {
    os: {
      total: noPeriodo.length,
      noPrazo,
      pct: pct(noPrazo, noPeriodo.length),
      atrasoMedioHoras: atrasos.length ? atrasos.reduce((a, b) => a + b, 0) / atrasos.length : null,
    },
    porPrioridade: agrupar(noPeriodo, (o) => o.prioridade || "Sem prioridade").sort((a, b) => ordemPrio(a.chave) - ordemPrio(b.chave)),
    porTipo: agrupar(noPeriodo, (o) => o.tipo_servico || "Sem tipo"),
    porTecnico: agrupar(noPeriodo, (o) => o.responsible_user_id || ""),
    abertas: { atrasadas, emRisco, total: abertasComPrazo.length },
    chamados: {
      respondidos: respondidos.length,
      noPrazo: chNoPrazo,
      pct: pct(chNoPrazo, respondidos.length),
      tempoMedioHoras: tempos.length ? tempos.reduce((a, b) => a + b, 0) / tempos.length : null,
      aguardando: aguardando.length,
      atrasados: chAtrasados,
    },
    tendencia,
  };
}
