/** Agenda de manutenção do portal do cliente: preventivas e visitas programadas, com a resposta de acesso. */

export type AcessoResposta = {
  situacao: "confirmado" | "outro_horario";
  sugestao: string | null;
  observacao: string | null;
  nome: string | null;
  respondido_em: string;
};

export type ItemAgenda = {
  tipo: "os" | "preventiva";
  id: string;
  codigo: string | null;
  titulo: string | null;
  data: string; // yyyy-MM-dd
  unidade: string;
  local: string;
  status: string;
  acesso: AcessoResposta | null;
};

const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const soData = (d: string) => { const [a, m, dd] = d.slice(0, 10).split("-").map(Number); return new Date(a, m - 1, dd); };
const chave = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** "Hoje", "Amanhã" ou "Qui, 11/12" */
export function rotuloDia(data: string, hoje: Date = new Date()): string {
  const h = chave(hoje);
  const amanha = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 1);
  const d = data.slice(0, 10);
  if (d === h) return "Hoje";
  if (d === chave(amanha)) return "Amanhã";
  const x = soData(d);
  return `${DIAS[x.getDay()]}, ${String(x.getDate()).padStart(2, "0")}/${String(x.getMonth() + 1).padStart(2, "0")}`;
}

export function agruparPorDia(itens: ItemAgenda[], hoje: Date = new Date()) {
  const mapa = new Map<string, ItemAgenda[]>();
  for (const i of [...itens].sort((a, b) => a.data.localeCompare(b.data))) {
    const d = i.data.slice(0, 10);
    mapa.set(d, [...(mapa.get(d) || []), i]);
  }
  return [...mapa.entries()].map(([data, lista]) => ({ data, rotulo: rotuloDia(data, hoje), itens: lista }));
}

export function textoAcesso(a: AcessoResposta | null): { texto: string; tom: "sucesso" | "atencao" | "apagado" } {
  if (!a) return { texto: "Aguardando confirmação", tom: "apagado" };
  if (a.situacao === "confirmado") return { texto: `Acesso confirmado${a.nome ? ` por ${a.nome}` : ""}`, tom: "sucesso" };
  return { texto: `Pediu outro horário: ${a.sugestao || "—"}`, tom: "atencao" };
}

/** Quantos itens ainda esperam resposta */
export function semResposta(itens: ItemAgenda[]): number {
  return itens.filter((i) => !i.acesso).length;
}
