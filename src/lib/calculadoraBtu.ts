/**
 * Calculadora de BTU (capacidade do ar-condicionado) — regra prática usada no mercado:
 * - 600 BTU por m² (sem sol direto) ou 800 BTU por m² (sol da tarde / sol direto);
 * - a partir da 2ª pessoa, +600 BTU por pessoa;
 * - +600 BTU por aparelho que esquenta o ambiente (TV, computador, geladeira…).
 * O resultado é arredondado para cima até a capacidade vendida no comércio.
 */

export type Sol = "nenhum" | "manha" | "tarde";

export type Comodo = {
  nome: string;
  area: number; // m²
  pessoas: number;
  aparelhos: number;
  sol: Sol;
};

export const SOL: Record<Sol, { rotulo: string; explicacao: string; btuPorM2: number }> = {
  nenhum: { rotulo: "Pouco ou nenhum sol", explicacao: "Sombra quase o dia todo", btuPorM2: 600 },
  manha: { rotulo: "Sol da manhã", explicacao: "Bate sol só até o meio-dia", btuPorM2: 600 },
  tarde: { rotulo: "Sol da tarde", explicacao: "Bate sol à tarde ou o dia todo", btuPorM2: 800 },
};

/** Capacidades mais comuns à venda (split) */
export const CAPACIDADES = [7500, 9000, 12000, 18000, 24000, 30000, 36000, 48000, 60000];

export const COMODO_VAZIO: Comodo = { nome: "", area: 0, pessoas: 2, aparelhos: 1, sol: "manha" };

export function btuNecessario(c: Pick<Comodo, "area" | "pessoas" | "aparelhos" | "sol">): number {
  const area = Math.max(0, c.area || 0);
  if (!area) return 0;
  const base = area * SOL[c.sol].btuPorM2;
  const pessoasExtras = Math.max(0, Math.round(c.pessoas || 0) - 1) * 600;
  const aparelhos = Math.max(0, Math.round(c.aparelhos || 0)) * 600;
  return Math.round(base + pessoasExtras + aparelhos);
}

/** Capacidade comercial indicada; null quando passa do maior aparelho comum (precisa de mais de um ou de visita técnica) */
export function capacidadeIndicada(btu: number): number | null {
  if (btu <= 0) return null;
  return CAPACIDADES.find((c) => c >= btu) ?? null;
}

export const formatarBtu = (n: number) => `${n.toLocaleString("pt-BR")} BTUs`;

export type ResultadoComodo = Comodo & { btu: number; indicada: number | null };

export function calcular(comodos: Comodo[]): ResultadoComodo[] {
  return comodos.map((c) => {
    const btu = btuNecessario(c);
    return { ...c, btu, indicada: capacidadeIndicada(btu) };
  });
}

/** Texto que já vai preenchido no pedido de orçamento */
export function descricaoParaOrcamento(r: ResultadoComodo[]): string {
  const validos = r.filter((c) => c.btu > 0);
  const linhas = validos.map((c, i) => {
    const nome = c.nome.trim() || (validos.length > 1 ? `Ambiente ${i + 1}` : "Ambiente");
    const cap = c.indicada ? `aparelho de ${formatarBtu(c.indicada)}` : `cerca de ${formatarBtu(c.btu)} (mais de um aparelho ou visita técnica)`;
    return `- ${nome}: ${c.area.toLocaleString("pt-BR")} m², ${c.pessoas} pessoa(s), ${c.aparelhos} aparelho(s), ${SOL[c.sol].rotulo.toLowerCase()} → ${cap}`;
  });
  return [`Quero orçamento de instalação de ar-condicionado. Fiz a conta na calculadora:`, ...linhas].join("\n");
}

/** "4 x 3,5" ou "14" → m² */
export function lerArea(texto: string): number {
  const t = texto.replace(/,/g, ".").replace(/\s/g, "").toLowerCase();
  const m = t.match(/^(\d+(?:\.\d+)?)[x*](\d+(?:\.\d+)?)$/);
  if (m) return Math.round(parseFloat(m[1]) * parseFloat(m[2]) * 100) / 100;
  const n = parseFloat(t);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
