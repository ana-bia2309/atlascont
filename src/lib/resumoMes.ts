/**
 * Resumo do mês — formato dos números (vêm da função resumo_do_mes do banco) e comparações.
 */
import { format, subMonths, startOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";

export type ResumoMes = {
  competencia: string; // "2026-11"
  os_abertas: number; os_concluidas: number; os_canceladas: number;
  os_com_prazo: number; os_no_prazo: number; tempo_medio_horas: number | null;
  os_por_tipo: { nome: string; qtd: number }[];
  ativos_mais_os: { nome: string; codigo: string | null; qtd: number }[];
  custo_materiais: number; gastos_total: number;
  gastos_por_tipo: { nome: string; valor: number }[];
  chamados: number; chamados_qr: number; chamados_viraram_os: number;
  chamados_respondidos_com_prazo: number; chamados_respondidos_no_prazo: number;
  preventivas_previstas: number; preventivas_executadas: number;
  avaliacao_media: number | null; avaliacoes: number;
  orcamentos_enviados: number; orcamentos_aprovados: number; orcamentos_valor_aprovado: number;
  pedidos_orcamento: number;
};

/** Percentual com uma casa (null quando não há base). Limitado a 100%. */
export function percentual(parte: number, total: number): number | null {
  if (!total) return null;
  return Math.min(100, Math.round((parte / total) * 1000) / 10);
}

export const fmtPct = (v: number | null) => (v == null ? "—" : `${v.toLocaleString("pt-BR")}%`);
export const fmtReais = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export type Variacao = { texto: string; tom: "bom" | "ruim" | "neutro" };

/**
 * Comparação com o mês anterior. `maiorMelhor` diz se subir é bom (O.S. concluídas) ou ruim (gastos).
 * Percentuais comparam em pontos ("+5 p.p."); quantidades em diferença absoluta.
 */
export function variacao(atual: number | null, anterior: number | null, opts: { maiorMelhor?: boolean; pontos?: boolean; moeda?: boolean } = {}): Variacao | null {
  if (atual == null || anterior == null) return null;
  const dif = Math.round((atual - anterior) * 10) / 10;
  if (dif === 0) return { texto: "igual ao mês anterior", tom: "neutro" };
  const sinal = dif > 0 ? "+" : "−";
  const abs = Math.abs(dif);
  const valor = opts.moeda ? fmtReais(abs) : opts.pontos ? `${abs.toLocaleString("pt-BR")} p.p.` : abs.toLocaleString("pt-BR");
  const melhor = opts.maiorMelhor === undefined ? null : (dif > 0) === opts.maiorMelhor;
  return { texto: `${sinal}${valor} vs mês anterior`, tom: melhor == null ? "neutro" : melhor ? "bom" : "ruim" };
}

/** Últimos meses para escolher (mais recente primeiro), incluindo o mês atual. */
export function mesesDisponiveis(hoje: Date = new Date(), quantidade = 12): { valor: string; rotulo: string }[] {
  return Array.from({ length: quantidade }, (_, i) => {
    const d = startOfMonth(subMonths(hoje, i));
    const rotulo = format(d, "MMMM 'de' yyyy", { locale: ptBR });
    return { valor: format(d, "yyyy-MM-01"), rotulo: rotulo.charAt(0).toUpperCase() + rotulo.slice(1) + (i === 0 ? " (até hoje)" : "") };
  });
}

export const mesAnterior = (mes: string) => format(subMonths(new Date(`${mes.slice(0, 7)}-01T12:00:00`), 1), "yyyy-MM-01");

export function rotuloMes(mes: string) {
  const t = format(new Date(`${mes.slice(0, 7)}-01T12:00:00`), "MMMM 'de' yyyy", { locale: ptBR });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Tempo médio legível: "5 h", "3 dias e 2 h" */
export function tempoLegivel(horas: number | null): string {
  if (horas == null) return "—";
  if (horas < 24) return `${Math.max(1, Math.round(horas))} h`;
  const dias = Math.floor(horas / 24);
  const resto = Math.round(horas - dias * 24);
  return `${dias} ${dias === 1 ? "dia" : "dias"}${resto ? ` e ${resto} h` : ""}`;
}
