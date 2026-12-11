/**
 * Exportar todos os dados da empresa: o que entra no arquivo e como cada valor vira planilha.
 */

/** Tabela "filha", que não tem company_id: busca pelos ids da tabela-mãe */
export type Filha = { pai: string; coluna: string };
export type TabelaExportada = { tabela: string; aba: string; filha?: Filha };
export type GrupoExportacao = { id: string; nome: string; descricao: string; tabelas: TabelaExportada[] };

export const GRUPOS_EXPORTACAO: GrupoExportacao[] = [
  {
    id: "os", nome: "Ordens de serviço", descricao: "O.S., atividades, materiais usados, comentários, responsáveis, avaliações e histórico.",
    tabelas: [
      { tabela: "ordens_servico", aba: "O.S." },
      { tabela: "atividades_os", aba: "O.S. - atividades" },
      { tabela: "materiais_os", aba: "O.S. - materiais" },
      { tabela: "comentarios_os", aba: "O.S. - comentários" },
      { tabela: "os_responsaveis", aba: "O.S. - responsáveis" },
      { tabela: "os_colaboradores", aba: "O.S. - colaboradores" },
      { tabela: "os_ativos_vinculados", aba: "O.S. - equipamentos" },
      { tabela: "checklist_os", aba: "O.S. - checklist" },
      { tabela: "os_timers", aba: "O.S. - tempo de trabalho" },
      { tabela: "avaliacoes_os", aba: "O.S. - avaliações" },
      { tabela: "historico_os", aba: "O.S. - histórico" },
      { tabela: "os_photos", aba: "O.S. - fotos (nomes)" },
      { tabela: "anexos_os", aba: "O.S. - anexos (nomes)" },
      { tabela: "modelos_os", aba: "Modelos de O.S." },
    ],
  },
  {
    id: "chamados", nome: "Chamados", descricao: "Chamados abertos pelo portal e pelo QR Code, complementos e quem também foi afetado.",
    tabelas: [
      { tabela: "chamados", aba: "Chamados" },
      { tabela: "chamados_complementos", aba: "Chamados - complementos" },
      { tabela: "chamados_apoios", aba: "Chamados - também afetados" },
    ],
  },
  {
    id: "preventiva", nome: "Manutenção preventiva", descricao: "Planos, ordens preventivas, cronogramas e PMOC.",
    tabelas: [
      { tabela: "planos_manutencao", aba: "Planos de manutenção" },
      { tabela: "plano_atividades", aba: "Planos - atividades" },
      { tabela: "plano_ativos", aba: "Planos - equipamentos" },
      { tabela: "ordens_preventivas", aba: "Ordens preventivas" },
      { tabela: "atividades_ordem_preventiva", aba: "Preventivas - atividades" },
      { tabela: "cronogramas", aba: "Cronogramas" },
      { tabela: "pmoc_planos", aba: "PMOC" },
    ],
  },
  {
    id: "ativos", nome: "Equipamentos e locais", descricao: "Equipamentos, histórico, unidades, andares, plantas, documentos, fornecedores e certificações.",
    tabelas: [
      { tabela: "ativos", aba: "Equipamentos" },
      { tabela: "historico_ativos", aba: "Equipamentos - histórico" },
      { tabela: "ativo_manutencoes", aba: "Equipamentos - manutenções" },
      { tabela: "blocos", aba: "Unidades" },
      { tabela: "pavimentos", aba: "Andares" },
      { tabela: "plantas", aba: "Plantas baixas" },
      { tabela: "planta_pontos", aba: "Plantas - pontos" },
      { tabela: "documentos_prediais", aba: "Documentos e vencimentos" },
      { tabela: "diagnostico_falhas", aba: "Diagnóstico de falhas" },
      { tabela: "fornecedores", aba: "Fornecedores" },
      { tabela: "certificacoes_equipe", aba: "Certificações da equipe" },
    ],
  },
  {
    id: "estoque", nome: "Estoque e compras", descricao: "Materiais, estoque, movimentações, pedidos de compra, reajustes e empréstimos.",
    tabelas: [
      { tabela: "materiais", aba: "Materiais" },
      { tabela: "estoque", aba: "Estoque" },
      { tabela: "estoque_movimentacoes", aba: "Estoque - movimentações" },
      { tabela: "pedidos_compra", aba: "Pedidos de compra" },
      { tabela: "pedidos_compra_itens", aba: "Pedidos de compra - itens", filha: { pai: "pedidos_compra", coluna: "pedido_id" } },
      { tabela: "reajustes_materiais", aba: "Reajustes" },
      { tabela: "reajustes_materiais_itens", aba: "Reajustes - itens", filha: { pai: "reajustes_materiais", coluna: "reajuste_id" } },
      { tabela: "memorial_materiais", aba: "Memorial de materiais" },
      { tabela: "emprestimos", aba: "Empréstimos" },
      { tabela: "emprestimo_itens", aba: "Empréstimos - itens", filha: { pai: "emprestimos", coluna: "emprestimo_id" } },
    ],
  },
  {
    id: "financeiro", nome: "Financeiro e contratos", descricao: "Gastos, tipos de gasto, boletos, contratos e medições.",
    tabelas: [
      { tabela: "gastos", aba: "Gastos" },
      { tabela: "tipos_gasto", aba: "Tipos de gasto" },
      { tabela: "boletos", aba: "Boletos" },
      { tabela: "contratos", aba: "Contratos" },
      { tabela: "medicoes", aba: "Medições" },
    ],
  },
  {
    id: "comercial", nome: "Comercial", descricao: "Pedidos de orçamento recebidos pelo link público.",
    tabelas: [{ tabela: "pedidos_orcamento", aba: "Pedidos de orçamento" }],
  },
  {
    id: "cadastros", nome: "Equipe e configurações", descricao: "Usuários, perfis de acesso, tipos, prazos (SLA), regras de prioridade e checklists.",
    tabelas: [
      { tabela: "profiles", aba: "Usuários" },
      { tabela: "perfis_acesso", aba: "Perfis de acesso" },
      { tabela: "tipos_atividade", aba: "Tipos de atividade" },
      { tabela: "tipos_sistema", aba: "Tipos de sistema" },
      { tabela: "sla_definicoes", aba: "Prazos (SLA)" },
      { tabela: "prioridade_regras", aba: "Regras de prioridade" },
      { tabela: "checklist_templates", aba: "Modelos de checklist" },
      { tabela: "checklist_template_items", aba: "Checklists - itens" },
      { tabela: "avisos_predio", aba: "Avisos para moradores" },
    ],
  },
  {
    id: "planejamento", nome: "Planejamento", descricao: "Notas, ideias, projetos do Kanban e eventos da agenda.",
    tabelas: [
      { tabela: "notas", aba: "Notas" },
      { tabela: "ideias", aba: "Ideias" },
      { tabela: "kanban_projetos", aba: "Kanban - projetos" },
      { tabela: "kanban_cards", aba: "Kanban - cartões", filha: { pai: "kanban_projetos", coluna: "projeto_id" } },
      { tabela: "agenda_eventos", aba: "Agenda - eventos" },
    ],
  },
  {
    id: "historico", nome: "Histórico de atividades", descricao: "Registro de quem fez o quê no sistema (pode ser grande).",
    tabelas: [{ tabela: "activity_logs", aba: "Histórico de atividades" }],
  },
];

/** Colunas que nunca saem no arquivo: chaves de acesso e controles internos */
const COLUNA_PROIBIDA = /(token|hash|segredo|secret|senha|password|^chave$)/i;
const COLUNA_INTERNA = new Set(["company_id", "boas_vindas_vista_em", "novidades_vistas_em"]);

export function colunaExportavel(coluna: string): boolean {
  return !COLUNA_PROIBIDA.test(coluna) && !COLUNA_INTERNA.has(coluna);
}

const NOMES_COLUNAS: Record<string, string> = {
  id: "Id", created_at: "Criado em", updated_at: "Atualizado em", codigo_os: "Código O.S.", os_id: "Id da O.S.",
  ativo_id: "Id do equipamento", material_id: "Id do material", bloco_id: "Id da unidade", profile_id: "Id da pessoa",
  user_id: "Id do usuário", descricao: "Descrição", titulo: "Título", codigo: "Código", observacoes: "Observações",
};

/** Cabeçalho legível: "data_abertura" → "Data abertura" */
export function nomeColuna(coluna: string): string {
  if (NOMES_COLUNAS[coluna]) return NOMES_COLUNAS[coluna];
  const t = coluna.replace(/_/g, " ").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const ISO_DATA = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATA_HORA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/** Converte um valor do banco para o que vai na célula */
export function valorCelula(v: unknown): string | number {
  if (v === null || v === undefined) return "";
  if (typeof v === "boolean") return v ? "Sim" : "Não";
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    if (ISO_DATA.test(v)) { const [a, m, d] = v.split("-"); return `${d}/${m}/${a}`; }
    if (ISO_DATA_HORA.test(v)) {
      const data = new Date(v);
      if (!Number.isNaN(data.getTime())) {
        return data.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
      }
    }
    return v.length > 32000 ? `${v.slice(0, 32000)}…` : v;
  }
  if (Array.isArray(v) && v.every((x) => typeof x !== "object" || x === null)) return v.join(", ");
  const json = JSON.stringify(v);
  return json.length > 32000 ? `${json.slice(0, 32000)}…` : json;
}

/** Linhas do banco → linhas da planilha (só colunas permitidas, cabeçalhos legíveis) */
export function linhasPlanilha(linhas: Record<string, unknown>[]): Record<string, string | number>[] {
  if (!linhas.length) return [];
  const colunas = Object.keys(linhas[0]).filter(colunaExportavel);
  return linhas.map((l) => {
    const saida: Record<string, string | number> = {};
    for (const c of colunas) saida[nomeColuna(c)] = valorCelula(l[c]);
    return saida;
  });
}

/** Nome de aba válido no Excel: até 31 caracteres, sem []:*?/\ e sem repetir */
export function nomeAbaUnico(nome: string, usados: Set<string>): string {
  const base = nome.replace(/[[\]:*?/\\]/g, "-").slice(0, 31).trim() || "Aba";
  let final = base;
  for (let i = 2; usados.has(final.toLowerCase()); i++) {
    const sufixo = ` (${i})`;
    final = base.slice(0, 31 - sufixo.length) + sufixo;
  }
  usados.add(final.toLowerCase());
  return final;
}

/** Nome do arquivo: atlas-dados-<empresa>-<data>.xlsx */
export function nomeArquivoExportacao(empresa: string, data = new Date()): string {
  const slug = (empresa || "empresa").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "empresa";
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(data);
  return `atlas-dados-${slug}-${dia}.xlsx`;
}
