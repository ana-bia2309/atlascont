/**
 * Programação da semana: o que cada técnico tem para fazer de segunda a domingo.
 * Sem banco: recebe as O.S. e preventivas já carregadas (testável).
 */
import { addDays, format, startOfWeek } from "date-fns";
import { ptBR } from "date-fns/locale";
import { isFinishedStatus } from "@/lib/os-status";

export type ItemProgramacao = {
  id: string;
  tipo: "os" | "preventiva";
  codigo: string | null;
  titulo: string | null;
  local: string | null;
  prioridade: string | null;
  status: string | null;
  data_inicio: string | null;
  prazo: string | null;
  data_termino: string | null;
  responsaveis: string[]; // ids de profiles
};

export type ProgramacaoTecnico = {
  tecnicoId: string;
  nome: string;
  /** 7 dias, de segunda a domingo */
  dias: { data: string; rotulo: string; itens: ItemProgramacao[] }[];
  atrasadas: ItemProgramacao[];
  semData: ItemProgramacao[];
  total: number;
};

const d10 = (s: string | null) => (s ? s.slice(0, 10) : null);

export const inicioDaSemana = (ref: Date) => format(startOfWeek(ref, { weekStartsOn: 1 }), "yyyy-MM-dd");

/** Em que dia da semana o item entra: início, senão prazo, senão término (o primeiro que cair na semana) */
export function diaDoItem(item: ItemProgramacao, inicio: string, fim: string): string | null {
  for (const d of [d10(item.data_inicio), d10(item.prazo), d10(item.data_termino)]) {
    if (d && d >= inicio && d <= fim) return d;
  }
  return null;
}

export function montarProgramacao(
  itens: ItemProgramacao[],
  tecnicos: { id: string; nome: string }[],
  semana: string, // segunda-feira, aaaa-mm-dd
): ProgramacaoTecnico[] {
  const seg = new Date(`${semana}T12:00:00`);
  const datas = Array.from({ length: 7 }, (_, i) => format(addDays(seg, i), "yyyy-MM-dd"));
  const fim = datas[6];
  const abertos = itens.filter((i) => !isFinishedStatus(i.status));

  return tecnicos.map((t) => {
    const meus = abertos.filter((i) => i.responsaveis.includes(t.id));
    const dias = datas.map((data) => {
      const rotulo = format(new Date(`${data}T12:00:00`), "EEEE dd/MM", { locale: ptBR });
      return { data, rotulo: rotulo.charAt(0).toUpperCase() + rotulo.slice(1), itens: [] as ItemProgramacao[] };
    });
    const atrasadas: ItemProgramacao[] = [];
    const semData: ItemProgramacao[] = [];
    for (const i of meus) {
      const dia = diaDoItem(i, semana, fim);
      if (dia) { dias.find((d) => d.data === dia)!.itens.push(i); continue; }
      const limite = d10(i.prazo) || d10(i.data_termino);
      if (limite && limite < semana) atrasadas.push(i);
      else if (!d10(i.data_inicio) && !limite) semData.push(i);
      // os que começam depois desta semana ficam de fora
    }
    const ordem = (a: ItemProgramacao, b: ItemProgramacao) => (PESO[b.prioridade || ""] ?? 0) - (PESO[a.prioridade || ""] ?? 0);
    dias.forEach((d) => d.itens.sort(ordem));
    atrasadas.sort(ordem);
    return { tecnicoId: t.id, nome: t.nome, dias, atrasadas, semData, total: dias.reduce((s, d) => s + d.itens.length, 0) + atrasadas.length + semData.length };
  }).filter((p) => p.total > 0).sort((a, b) => a.nome.localeCompare(b.nome));
}

const PESO: Record<string, number> = { "Crítica": 3, Alta: 2, "Média": 1, Baixa: 0 };

/** Texto para mandar no WhatsApp do técnico */
export function textoWhatsApp(p: ProgramacaoTecnico, semanaRotulo: string): string {
  const linha = (i: ItemProgramacao) => `• ${i.codigo || ""} ${i.titulo || ""}${i.local ? ` (${i.local})` : ""}`.replace(/\s+/g, " ").trim();
  const partes = [`*Programação da semana ${semanaRotulo}*`, `Olá, ${p.nome.split(" ")[0]}! Segue o que está com você:`];
  if (p.atrasadas.length) partes.push("", "*Atrasadas*", ...p.atrasadas.map(linha));
  for (const d of p.dias) if (d.itens.length) partes.push("", `*${d.rotulo}*`, ...d.itens.map(linha));
  if (p.semData.length) partes.push("", "*Sem data definida*", ...p.semData.map(linha));
  return partes.join("\n");
}
