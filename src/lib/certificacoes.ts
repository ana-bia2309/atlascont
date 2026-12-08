/**
 * Certificações da equipe (NR-10, NR-35, ASO…): validade sugerida e situação de cada uma.
 * A conta de vencimento é a mesma dos documentos do prédio.
 */
import { addMonths, format } from "date-fns";
import { situacaoDocumento, type SituacaoDocumento } from "@/lib/documentos";

export type TipoCertificacao = {
  nome: string;
  /** Validade usual em meses (só uma sugestão ao cadastrar; confira a regra da sua empresa) */
  validadeMeses?: number;
  dica?: string;
};

export const TIPOS_CERTIFICACAO: TipoCertificacao[] = [
  { nome: "NR-10 — Segurança em instalações elétricas", validadeMeses: 24, dica: "Reciclagem a cada 2 anos (ou antes, se mudar a função ou a empresa)." },
  { nome: "NR-10 SEP — Sistema elétrico de potência", validadeMeses: 24 },
  { nome: "NR-35 — Trabalho em altura", validadeMeses: 24, dica: "Reciclagem a cada 2 anos." },
  { nome: "NR-33 — Espaço confinado", validadeMeses: 12, dica: "Reciclagem anual." },
  { nome: "NR-12 — Máquinas e equipamentos", validadeMeses: 24 },
  { nome: "NR-11 — Operação de empilhadeira", validadeMeses: 12 },
  { nome: "NR-13 — Caldeiras e vasos de pressão", validadeMeses: 24 },
  { nome: "ASO — Atestado de saúde ocupacional", validadeMeses: 12, dica: "O exame periódico costuma ser anual; confira o PCMSO da empresa." },
  { nome: "Brigada de incêndio", validadeMeses: 12 },
  { nome: "Primeiros socorros", validadeMeses: 24 },
  { nome: "Refrigeração / ar-condicionado (curso técnico)" },
  { nome: "CNH" },
  { nome: "Outro" },
];

/** Validade sugerida a partir da data de emissão e do tipo (aaaa-mm-dd), ou null */
export function validadeSugerida(tipo: string, dataEmissao: string | null | undefined): string | null {
  const t = TIPOS_CERTIFICACAO.find((x) => x.nome === tipo);
  if (!t?.validadeMeses || !dataEmissao) return null;
  return format(addMonths(new Date(dataEmissao + "T12:00:00"), t.validadeMeses), "yyyy-MM-dd");
}

export type Certificacao = {
  id: string;
  profile_id: string;
  tipo: string;
  descricao: string | null;
  instituicao: string | null;
  data_emissao: string | null;
  data_validade: string | null;
  alertar_dias: number | null;
  observacoes: string | null;
  arquivo_path: string | null;
  arquivo_nome: string | null;
};

export const situacaoCertificacao = (c: Pick<Certificacao, "data_validade" | "alertar_dias">, hoje = new Date()): SituacaoDocumento =>
  situacaoDocumento(c, hoje);

/**
 * Só a certificação mais recente de cada tipo conta para a pessoa
 * (a NR-10 renovada substitui a antiga, que fica no histórico).
 */
export function atuaisPorPessoa<T extends Pick<Certificacao, "profile_id" | "tipo" | "data_validade" | "data_emissao">>(lista: T[]): T[] {
  const mapa = new Map<string, T>();
  const chave = (c: T) => `${c.profile_id}|${c.tipo.trim().toLowerCase()}`;
  const peso = (c: T) => c.data_validade ?? "9999-12-31";
  for (const c of lista) {
    const atual = mapa.get(chave(c));
    if (!atual || peso(c) > peso(atual) || (peso(c) === peso(atual) && (c.data_emissao ?? "") > (atual.data_emissao ?? ""))) mapa.set(chave(c), c);
  }
  return Array.from(mapa.values());
}

export function resumoCertificacoes(atuais: Pick<Certificacao, "data_validade" | "alertar_dias">[], hoje = new Date()) {
  const r = { vencido: 0, vencendo: 0, em_dia: 0, sem_validade: 0 };
  for (const c of atuais) r[situacaoCertificacao(c, hoje)]++;
  return r;
}

/** Texto do aviso na O.S.: "João Pereira: NR-35 venceu em 08/12/2026" */
export function avisosDeVencidas(
  selecionados: string[],
  vencidas: { profile_id: string; tipo: string; data_validade: string }[],
  nomes: Map<string, string>,
): string[] {
  return selecionados.flatMap((pid) =>
    vencidas.filter((v) => v.profile_id === pid).map((v) =>
      `${nomes.get(pid) || "Técnico"}: ${v.tipo.split(" — ")[0]} venceu em ${format(new Date(v.data_validade + "T12:00:00"), "dd/MM/yyyy")}`),
  );
}
