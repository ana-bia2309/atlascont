/** Garantia de serviço e retrabalho (O.S. que voltou dentro da garantia de outra). */

export const OPCOES_GARANTIA = [0, 30, 60, 90, 180, 365];

export type GarantiaOS = {
  os_id: string;
  codigo_os: string | null;
  titulo: string | null;
  finalizado_em: string | null;
  garantia_ate: string;
  quem_fez: string | null;
};

export function textoDias(d: number): string {
  if (d === 0) return "sem garantia";
  if (d % 365 === 0) return d === 365 ? "1 ano" : `${d / 365} anos`;
  if (d % 30 === 0 && d < 365) return d === 30 ? "1 mês" : `${d / 30} meses`;
  return d === 1 ? "1 dia" : `${d} dias`;
}

const soData = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00`);
export const dataBR = (d: string | null | undefined) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");

/** Quantos dias faltam para a garantia acabar (negativo = já acabou) */
export function diasRestantes(garantiaAte: string, hoje: Date = new Date()): number {
  const h = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  return Math.round((soData(garantiaAte).getTime() - h.getTime()) / 86_400_000);
}

export function textoGarantia(garantiaAte: string | null | undefined, hoje: Date = new Date()): string {
  if (!garantiaAte) return "Sem garantia";
  const r = diasRestantes(garantiaAte, hoje);
  if (r < 0) return `Garantia acabou em ${dataBR(garantiaAte)}`;
  if (r === 0) return "Garantia acaba hoje";
  return `Na garantia até ${dataBR(garantiaAte)} (${r === 1 ? "falta 1 dia" : `faltam ${r} dias`})`;
}

/** "Este equipamento está na garantia da OS-0123 …" */
export function avisoGarantia(g: GarantiaOS, hoje: Date = new Date()): string {
  const quando = g.finalizado_em ? ` em ${dataBR(g.finalizado_em)}` : "";
  const quem = g.quem_fez ? ` por ${g.quem_fez}` : "";
  const r = diasRestantes(g.garantia_ate, hoje);
  const falta = r <= 0 ? "acaba hoje" : r === 1 ? "falta 1 dia" : `faltam ${r} dias`;
  return `O serviço da ${g.codigo_os || "O.S. anterior"} foi concluído${quando}${quem} e ainda está na garantia até ${dataBR(g.garantia_ate)} (${falta}).`;
}

/** Percentual de serviços que voltaram (retrabalho) */
export function taxaRetrabalho(concluidas: number, retrabalhos: number): number {
  if (!concluidas) return 0;
  return Math.round((retrabalhos / concluidas) * 1000) / 10;
}

export function tomTaxa(taxa: number): "sucesso" | "atencao" | "perigo" {
  return taxa >= 15 ? "perigo" : taxa >= 5 ? "atencao" : "sucesso";
}
