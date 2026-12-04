/**
 * Exportação completa dos dados de uma empresa (super admin).
 * Usa a função do banco `exportar_dados_empresa`, que só responde ao super admin.
 *
 * - Planilha (.xlsx): uma aba de resumo + uma aba por tabela com dados.
 * - Arquivo completo (.json): tudo, sem cortes, para importar em outro sistema.
 */
import { supabase } from "@/integrations/supabase/client";
import { exportarExcel, type AbaExcel } from "@/lib/docStyle";

/** Nome amigável das tabelas mais comuns (as demais usam o nome técnico) */
const NOMES: Record<string, string> = {
  ordens_servico: "Ordens de serviço",
  atividades_os: "Atividades das O.S.",
  materiais_os: "Materiais das O.S.",
  os_responsaveis: "Responsáveis das O.S.",
  os_colaboradores: "Colaboradores das O.S.",
  os_fiscais: "Fiscais das O.S.",
  os_photos: "Fotos das O.S.",
  anexos_os: "Anexos das O.S.",
  comentarios_os: "Comentários das O.S.",
  historico_os: "Histórico das O.S.",
  avaliacoes_os: "Avaliações",
  chamados: "Chamados",
  ordens_preventivas: "Ordens preventivas",
  atividades_ordem_preventiva: "Atividades preventivas",
  planos_manutencao: "Planos de manutenção",
  plano_ativos: "Equipamentos dos planos",
  plano_atividades: "Atividades dos planos",
  cronogramas: "Cronogramas",
  blocos: "Unidades",
  ativos: "Equipamentos",
  historico_ativos: "Histórico dos equipamentos",
  materiais: "Materiais",
  estoque: "Estoque",
  estoque_movimentacoes: "Movimentações de estoque",
  pedidos_compra: "Pedidos de compra",
  pedidos_compra_itens: "Itens dos pedidos",
  gastos: "Gastos",
  tipos_gasto: "Tipos de gasto",
  boletos: "Boletos",
  profiles: "Usuários",
  user_roles: "Papéis dos usuários",
  perfis_acesso: "Perfis de acesso",
  permissoes_perfil: "Permissões dos perfis",
  tipos_atividade: "Tipos de atividade",
  sla_definicoes: "Regras de SLA",
  emprestimos: "Empréstimos",
  emprestimo_itens: "Itens emprestados",
  activity_logs: "Registro de atividades",
};

const LIMITE_CELULA = 32000; // o Excel aceita até 32.767 caracteres por célula

function valorParaCelula(v: unknown): unknown {
  if (v == null) return "";
  if (typeof v === "object") v = JSON.stringify(v);
  if (typeof v === "string" && v.length > LIMITE_CELULA) {
    return "[conteúdo grande demais para a planilha — veja o arquivo .json]";
  }
  return v;
}

function nomeAba(base: string, usados: Set<string>) {
  let nome = base.replace(/[\\/?*[\]:]/g, " ").slice(0, 31).trim();
  let n = 2;
  while (usados.has(nome.toLowerCase())) {
    const sufixo = ` (${n++})`;
    nome = base.slice(0, 31 - sufixo.length).trim() + sufixo;
  }
  usados.add(nome.toLowerCase());
  return nome;
}

function slug(texto: string) {
  return texto
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "empresa";
}

export type FormatoExportacao = "xlsx" | "json";

export async function exportarDadosEmpresa(empresa: { id: string; name: string }, formato: FormatoExportacao) {
  const { data, error } = await (supabase as any).rpc("exportar_dados_empresa", { p_company_id: empresa.id });
  if (error) throw new Error(error.message);

  const hoje = new Date();
  const dataArquivo = hoje.toISOString().slice(0, 10);
  const base = `dados-${slug(empresa.name)}-${dataArquivo}`;
  const tabelas: Record<string, Record<string, unknown>[]> = data?.tabelas || {};

  if (formato === "json") {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${base}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { tabelas: Object.keys(tabelas).length };
  }

  const comDados = Object.entries(tabelas)
    .filter(([, linhas]) => Array.isArray(linhas) && linhas.length > 0)
    .sort(([a], [b]) => (NOMES[a] || a).localeCompare(NOMES[b] || b, "pt-BR"));

  const usados = new Set<string>();
  const abas: AbaExcel[] = [
    {
      nome: nomeAba("Resumo", usados),
      titulo: `Exportação de dados — ${empresa.name}`,
      subtitulo: `${comDados.length} tabelas com dados`,
      linhas: comDados.map(([tabela, linhas]) => ({
        Conteúdo: NOMES[tabela] || tabela,
        "Tabela no sistema": tabela,
        Registros: linhas.length,
      })),
    },
  ];

  for (const [tabela, linhas] of comDados) {
    abas.push({
      nome: nomeAba(NOMES[tabela] || tabela, usados),
      titulo: NOMES[tabela] || tabela,
      subtitulo: `${linhas.length} registro${linhas.length === 1 ? "" : "s"}`,
      linhas: linhas.map((l) => Object.fromEntries(Object.entries(l).map(([k, v]) => [k, valorParaCelula(v)]))),
    });
  }

  exportarExcel(base, abas);
  return { tabelas: comDados.length };
}
