/**
 * Documentos obrigatórios do prédio (AVCB, laudos, inspeções…) e o cálculo de vencimento.
 */
import { differenceInCalendarDays } from "date-fns";
import type { StatusTone } from "@/components/ui/status-dot";

export type TipoDocumento = {
  nome: string;
  /** Validade usual, em meses (sugestão ao cadastrar) */
  validadeMeses?: number;
  dica?: string;
};

export const TIPOS_DOCUMENTO: TipoDocumento[] = [
  { nome: "AVCB / CLCB (Corpo de Bombeiros)", dica: "A validade varia conforme o estado e o tipo de edificação." },
  { nome: "Alvará de funcionamento", validadeMeses: 12 },
  { nome: "Análise da qualidade do ar (PMOC)", validadeMeses: 6, dica: "Exigida a cada 6 meses em ambientes climatizados (RE 09/ANVISA)." },
  { nome: "ART do PMOC", validadeMeses: 12 },
  { nome: "Laudo do SPDA (para-raios)", validadeMeses: 12, dica: "Inspeção anual recomendada pela NBR 5419." },
  { nome: "Relatório de inspeção de elevadores (RIA)", validadeMeses: 12 },
  { nome: "Laudo das instalações elétricas", validadeMeses: 12 },
  { nome: "Limpeza e desinfecção de reservatórios", validadeMeses: 6 },
  { nome: "Análise de potabilidade da água", validadeMeses: 6 },
  { nome: "Recarga e inspeção de extintores", validadeMeses: 12 },
  { nome: "Teste hidrostático de mangueiras de incêndio", validadeMeses: 12 },
  { nome: "Controle de pragas (dedetização)", validadeMeses: 6 },
  { nome: "Laudo de estanqueidade de gás", validadeMeses: 12 },
  { nome: "Seguro predial", validadeMeses: 12 },
  { nome: "Laudo de inspeção predial", validadeMeses: 60 },
  { nome: "Outro" },
];

export type SituacaoDocumento = "vencido" | "vencendo" | "em_dia" | "sem_validade";

export const SITUACAO_DOC: Record<SituacaoDocumento, { label: string; tone: StatusTone }> = {
  vencido: { label: "Vencido", tone: "perigo" },
  vencendo: { label: "Vence em breve", tone: "atencao" },
  em_dia: { label: "Em dia", tone: "sucesso" },
  sem_validade: { label: "Sem validade", tone: "neutro" },
};

export function diasParaVencer(dataValidade: string | null | undefined, hoje = new Date()): number | null {
  if (!dataValidade) return null;
  return differenceInCalendarDays(new Date(dataValidade + "T00:00:00"), hoje);
}

export function situacaoDocumento(doc: { data_validade: string | null; alertar_dias?: number | null }, hoje = new Date()): SituacaoDocumento {
  const dias = diasParaVencer(doc.data_validade, hoje);
  if (dias == null) return "sem_validade";
  if (dias < 0) return "vencido";
  if (dias <= (doc.alertar_dias ?? 30)) return "vencendo";
  return "em_dia";
}

export function textoPrazo(dataValidade: string | null | undefined) {
  const dias = diasParaVencer(dataValidade);
  if (dias == null) return "—";
  if (dias < 0) return `venceu há ${Math.abs(dias)} dia${Math.abs(dias) === 1 ? "" : "s"}`;
  if (dias === 0) return "vence hoje";
  return `vence em ${dias} dia${dias === 1 ? "" : "s"}`;
}
