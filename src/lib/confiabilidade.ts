/**
 * Indicadores de confiabilidade dos equipamentos.
 *
 * - Falha: O.S. corretiva (qualquer origem que não seja "Preventiva") não cancelada,
 *   aberta dentro do período, ligada ao equipamento.
 * - MTTR (tempo médio de reparo): média do tempo entre a abertura e a conclusão das falhas concluídas.
 * - MTBF (tempo médio entre falhas): horas do período ÷ número de falhas.
 * - Disponibilidade: MTBF ÷ (MTBF + MTTR). Sem falhas no período = 100%.
 * - Custo: soma do custo das O.S. (materiais/serviços) + gastos lançados nelas.
 *   Uma O.S. com vários equipamentos tem o custo dividido igualmente entre eles.
 * - Trocar ou consertar: custo acumulado (todo o histórico) ÷ valor de reposição.
 */

export type AtivoBase = {
  id: string;
  nome: string;
  codigo_identificacao: string | null;
  categoria: string | null;
  bloco_id: string | null;
  valor_reposicao: number | null;
};

export type OSBase = {
  id: string;
  ativo_id: string | null;
  origem: string | null;
  status: string | null;
  created_at: string;
  finalizado_em: string | null;
  custo_total: number | null;
};

export type SituacaoTroca = "avaliar" | "atencao" | "ok" | "sem_valor";

export type IndicadorAtivo = {
  ativo: AtivoBase;
  falhas: number;
  mttrHoras: number | null;
  mtbfHoras: number | null;
  disponibilidade: number | null; // 0..1
  custoPeriodo: number;
  custoAcumulado: number;
  razaoTroca: number | null; // custoAcumulado / valor_reposicao
  situacaoTroca: SituacaoTroca;
};

export type ResumoConfiabilidade = {
  falhas: number;
  mttrHoras: number | null;
  mtbfHoras: number | null;
  disponibilidadeMedia: number | null;
  custoPeriodo: number;
  porAtivo: IndicadorAtivo[];
};

export const LIMITE_AVALIAR_TROCA = 0.5;
export const LIMITE_ATENCAO_TROCA = 0.3;

const HORA = 3600 * 1000;
const cancelada = (s: string | null) => (s || "").toLowerCase().startsWith("cancel");
const ehFalha = (os: OSBase) => (os.origem || "Corretiva") !== "Preventiva" && !cancelada(os.status);

export function calcularConfiabilidade(params: {
  ativos: AtivoBase[];
  ordens: OSBase[];
  vinculos: { os_id: string; ativo_id: string }[];
  gastos: { os_id: string | null; valor: number | null }[];
  inicio: Date;
  fim: Date;
}): ResumoConfiabilidade {
  const { ativos, ordens, vinculos, gastos, inicio, fim } = params;
  const horasPeriodo = Math.max(1, (fim.getTime() - inicio.getTime()) / HORA);

  // Equipamentos de cada O.S. (principal + vinculados)
  const ativosDaOS = new Map<string, Set<string>>();
  for (const os of ordens) {
    const s = new Set<string>();
    if (os.ativo_id) s.add(os.ativo_id);
    ativosDaOS.set(os.id, s);
  }
  for (const v of vinculos) ativosDaOS.get(v.os_id)?.add(v.ativo_id);

  const gastoPorOS = new Map<string, number>();
  for (const g of gastos) {
    if (!g.os_id) continue;
    gastoPorOS.set(g.os_id, (gastoPorOS.get(g.os_id) || 0) + Number(g.valor || 0));
  }

  type Acc = { falhas: number; reparos: number[]; custoPeriodo: number; custoAcumulado: number };
  const acc = new Map<string, Acc>(ativos.map((a) => [a.id, { falhas: 0, reparos: [], custoPeriodo: 0, custoAcumulado: 0 }]));
  const todosReparos: number[] = [];
  let totalFalhas = 0;

  for (const os of ordens) {
    const lista = [...(ativosDaOS.get(os.id) || [])].filter((id) => acc.has(id));
    if (lista.length === 0) continue;
    const criada = new Date(os.created_at);
    const noPeriodo = criada >= inicio && criada <= fim;
    const custo = cancelada(os.status) ? 0 : Number(os.custo_total || 0) + (gastoPorOS.get(os.id) || 0);
    const parte = custo / lista.length;

    let duracao: number | null = null;
    if (ehFalha(os) && os.finalizado_em) {
      const h = (new Date(os.finalizado_em).getTime() - criada.getTime()) / HORA;
      if (h >= 0) duracao = h;
    }
    if (noPeriodo && ehFalha(os)) {
      totalFalhas++;
      if (duracao != null) todosReparos.push(duracao);
    }

    for (const id of lista) {
      const a = acc.get(id)!;
      a.custoAcumulado += parte;
      if (noPeriodo) {
        a.custoPeriodo += parte;
        if (ehFalha(os)) {
          a.falhas++;
          if (duracao != null) a.reparos.push(duracao);
        }
      }
    }
  }

  const media = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

  const porAtivo: IndicadorAtivo[] = ativos.map((ativo) => {
    const a = acc.get(ativo.id)!;
    const mttr = media(a.reparos);
    const mtbf = a.falhas > 0 ? horasPeriodo / a.falhas : null;
    const disponibilidade = a.falhas === 0 ? 1 : mtbf != null && mttr != null ? mtbf / (mtbf + mttr) : null;
    const valor = Number(ativo.valor_reposicao || 0);
    const razao = valor > 0 ? a.custoAcumulado / valor : null;
    const situacaoTroca: SituacaoTroca =
      razao == null ? "sem_valor" : razao >= LIMITE_AVALIAR_TROCA ? "avaliar" : razao >= LIMITE_ATENCAO_TROCA ? "atencao" : "ok";
    return {
      ativo,
      falhas: a.falhas,
      mttrHoras: mttr,
      mtbfHoras: mtbf,
      disponibilidade,
      custoPeriodo: a.custoPeriodo,
      custoAcumulado: a.custoAcumulado,
      razaoTroca: razao,
      situacaoTroca,
    };
  });

  const disps = porAtivo.map((p) => p.disponibilidade).filter((d): d is number => d != null);
  return {
    falhas: totalFalhas,
    mttrHoras: media(todosReparos),
    mtbfHoras: totalFalhas > 0 ? (horasPeriodo * ativos.length) / totalFalhas : null,
    disponibilidadeMedia: media(disps),
    custoPeriodo: porAtivo.reduce((s, p) => s + p.custoPeriodo, 0),
    porAtivo,
  };
}

/** "3 d 4 h", "5 h", "40 min" */
export function formatarDuracao(horas: number | null) {
  if (horas == null) return "—";
  if (horas < 1) return `${Math.max(1, Math.round(horas * 60))} min`;
  if (horas < 48) return `${Math.round(horas)} h`;
  const d = Math.floor(horas / 24);
  const h = Math.round(horas - d * 24);
  return h ? `${d} d ${h} h` : `${d} d`;
}

export const formatarMoeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const formatarPercentual = (v: number | null) =>
  v == null ? "—" : `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
