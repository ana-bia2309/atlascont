/**
 * Lista de compras: material que as O.S. e preventivas programadas vão usar até uma data,
 * comparado com o estoque e com o que já está pedido.
 */
import { addDays, endOfWeek, format } from "date-fns";

export type OrigemCompra = { tipo: "os" | "preventiva"; codigo: string | null; titulo: string | null; data: string | null; qtd: number };

export type ItemCompra = {
  material_id: string | null;
  nome: string;
  unidade: string | null;
  codigo: string | null;
  necessario: number;
  em_estoque: number | null;
  minimo: number | null;
  ja_pedido: number;
  valor_unitario: number | null;
  fornecedor: string | null;
  origens: OrigemCompra[];
};

export type ListaCompras = {
  ate: string;
  os: number;
  preventivas: number;
  preventivas_sem_modelo: { titulo: string; qtd: number; proxima: string | null }[];
  itens: ItemCompra[];
};

export type Periodo = "semana" | "proxima" | "14" | "30";

/** Data final de cada período ("até domingo desta semana", "até domingo da próxima"…) */
export function dataAte(periodo: Periodo, hoje: Date = new Date()): string {
  const fimSemana = endOfWeek(hoje, { weekStartsOn: 1 });
  const d = periodo === "semana" ? fimSemana : periodo === "proxima" ? addDays(fimSemana, 7) : addDays(hoje, periodo === "14" ? 14 : 30);
  return format(d, "yyyy-MM-dd");
}

const arred = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Quanto comprar: o que vai precisar (+ o estoque mínimo, se marcado),
 * menos o que já tem e o que já está pedido. Material sem cadastro: compra tudo.
 */
export function quantoComprar(i: Pick<ItemCompra, "material_id" | "necessario" | "em_estoque" | "minimo" | "ja_pedido">, manterMinimo: boolean): number {
  if (!i.material_id) return arred(Math.max(0, i.necessario));
  const alvo = i.necessario + (manterMinimo ? Math.max(0, i.minimo || 0) : 0);
  return arred(Math.max(0, alvo - Math.max(0, i.em_estoque || 0) - Math.max(0, i.ja_pedido || 0)));
}

/** Itens a comprar (quantidade > 0), com o valor estimado */
export function itensParaComprar(itens: ItemCompra[], manterMinimo: boolean, ajustes: Record<string, number> = {}) {
  return itens
    .map((i) => {
      const chave = i.material_id || `nome:${i.nome.toLowerCase()}`;
      const qtd = ajustes[chave] ?? quantoComprar(i, manterMinimo);
      return { ...i, chave, comprar: qtd, valor: arred(qtd * (i.valor_unitario || 0)) };
    })
    .filter((i) => i.comprar > 0);
}

export function totalEstimado(itens: { valor: number }[]): number {
  return Math.round(itens.reduce((s, i) => s + i.valor, 0) * 100) / 100;
}
