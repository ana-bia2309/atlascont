/**
 * Fornecedores e terceirizados: listas fixas e textos.
 */
import type { StatusTone } from "@/components/ui/status-dot";

export const CATEGORIAS_FORNECEDOR = [
  "Climatização", "Elétrica", "Hidráulica", "Elevadores", "Civil / predial", "Pintura", "Gerador",
  "Incêndio e extintores", "Portões e automação", "CFTV e segurança", "Telecom e TI", "Limpeza",
  "Jardinagem", "Dedetização", "Materiais", "Outro",
];

export const TIPO_FORNECEDOR = {
  servico: "Presta serviço",
  material: "Fornece material",
  ambos: "Serviço e material",
} as const;
export type TipoFornecedor = keyof typeof TIPO_FORNECEDOR;

/** Documentos que costumam ser pedidos de um terceirizado (vão para Documentos e Vencimentos) */
export const TIPOS_DOC_FORNECEDOR = [
  "Contrato de prestação de serviço",
  "Seguro de responsabilidade civil",
  "Certidão negativa de débitos (CND)",
  "Certificado de regularidade do FGTS",
  "Alvará / licença de funcionamento",
  "ART / RRT",
  "PGR / PCMSO da empresa",
  "Outro",
];

export type Fornecedor = {
  id: string;
  nome: string;
  tipo: TipoFornecedor;
  categorias: string[];
  documento: string | null;
  contato_nome: string | null;
  telefone: string | null;
  email: string | null;
  endereco: string | null;
  observacoes: string | null;
  ativo: boolean;
};

export type ResumoFornecedor = {
  fornecedor_id: string;
  os_total: number;
  os_abertas: number;
  ultima_os: string | null;
  custo_total: number;
  nota_media: number | null;
  avaliacoes: number;
  docs_vencidos: number;
  docs_vencendo: number;
};

export function situacaoDocsFornecedor(r?: Pick<ResumoFornecedor, "docs_vencidos" | "docs_vencendo">): { texto: string; tom: StatusTone } | null {
  if (!r) return null;
  if (Number(r.docs_vencidos) > 0) return { texto: `${r.docs_vencidos} vencido${Number(r.docs_vencidos) === 1 ? "" : "s"}`, tom: "perigo" };
  if (Number(r.docs_vencendo) > 0) return { texto: `${r.docs_vencendo} vencendo`, tom: "atencao" };
  return null;
}

export const notaTexto = (n: number | null | undefined) =>
  n == null ? "—" : `${Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ★`;

/** Ordena: ativos primeiro, depois por mais O.S., depois por nome */
export function ordenarFornecedores(lista: Fornecedor[], resumo: Map<string, ResumoFornecedor>) {
  return [...lista].sort((a, b) =>
    Number(b.ativo) - Number(a.ativo)
    || Number(resumo.get(b.id)?.os_total ?? 0) - Number(resumo.get(a.id)?.os_total ?? 0)
    || a.nome.localeCompare(b.nome));
}
