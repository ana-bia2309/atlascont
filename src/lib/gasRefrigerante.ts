/**
 * Controle de gás refrigerante: tipos, motivos e a regra de vazamento recorrente.
 */

export const TIPOS_GAS = ["R-410A", "R-32", "R-22", "R-134A", "R-407C", "R-404A", "R-290", "R-600A", "R-1234YF"] as const;

export type Operacao = "carga" | "recolhimento";
export type MotivoGas = "instalacao" | "vazamento" | "manutencao" | "troca_componente" | "desmontagem" | "outro";

export const MOTIVOS_GAS: { valor: MotivoGas; rotulo: string; operacoes: Operacao[] }[] = [
  { valor: "manutencao", rotulo: "Manutenção", operacoes: ["carga", "recolhimento"] },
  { valor: "vazamento", rotulo: "Vazamento", operacoes: ["carga"] },
  { valor: "troca_componente", rotulo: "Troca de componente", operacoes: ["carga", "recolhimento"] },
  { valor: "instalacao", rotulo: "Instalação", operacoes: ["carga"] },
  { valor: "desmontagem", rotulo: "Desmontagem / descarte", operacoes: ["recolhimento"] },
  { valor: "outro", rotulo: "Outro", operacoes: ["carga", "recolhimento"] },
];

export const rotuloMotivo = (m: string) => MOTIVOS_GAS.find((x) => x.valor === m)?.rotulo.split(" (")[0] ?? m;
export const rotuloOperacao = (o: string) => (o === "carga" ? "Carga" : "Recolhimento");

/** "R410a", " r-410A " → "R-410A" */
export function normalizarTipoGas(t: string): string {
  const s = (t || "").trim().toUpperCase().replace(/\s+/g, "");
  const m = s.match(/^R-?(\d.*)$/);
  return m ? `R-${m[1]}` : s;
}

/** Quantidade em kg digitada com vírgula ou ponto → número (ou null se inválida) */
export function lerKg(texto: string): number | null {
  const n = Number(String(texto || "").trim().replace(/\s/g, "").replace(",", "."));
  if (!Number.isFinite(n) || n <= 0 || n > 500) return null;
  return Math.round(n * 1000) / 1000;
}

export const fmtKg = (v: number | null | undefined) =>
  v == null ? "—" : `${Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 3 })} kg`;

/**
 * Vazamento recorrente nos últimos 12 meses: 2 ou mais recargas por vazamento,
 * ou recargas somando 20% ou mais da carga nominal do equipamento.
 */
export function vazamentoRecorrente(recargasVazamento12m: number, recarga12mKg: number, cargaNominalKg: number | null | undefined): boolean {
  if (recargasVazamento12m >= 2) return true;
  return !!cargaNominalKg && cargaNominalKg > 0 && recarga12mKg >= cargaNominalKg * 0.2;
}
