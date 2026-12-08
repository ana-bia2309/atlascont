/**
 * Módulos que podem ser liberados/bloqueados por empresa (pacotes).
 * O Dashboard é sempre liberado. Telas que não aparecem aqui não são controladas por pacote.
 */

export type CompanyModule = {
  key: string;
  label: string;
  description: string;
  /** Chave do menu pai (menu-permissions.ts) que este módulo controla */
  menuKey: string;
  /** Telas (prefixo das permissões, ex.: "painel_os") que pertencem ao módulo */
  screens: string[];
};

export const COMPANY_MODULES: CompanyModule[] = [
  {
    key: "os",
    label: "Ordens de Serviço",
    description: "Painel de O.S., cronogramas, preventivas, chamados, relatórios, SLA e histórico",
    menuKey: "menu.os",
    screens: [
      "painel_os", "minhas_os", "modelos_os", "garantias", "cronogramas", "preventivas", "checklist_templates",
      "ordens_preventivas", "relatorios", "relatorio_hh", "sla", "chamados_os",
      "chamados_externos", "avaliacoes", "documentos", "pmoc",
    ],
  },
  {
    key: "financeiro",
    label: "Gestão Financeira",
    description: "Gastos, relatório mensal, medição de contratos, tipos de gasto e boletos",
    menuKey: "menu.custos",
    screens: ["gastos", "relatorio_mensal", "medicao", "tipos_gasto"],
  },
  {
    key: "almoxarifado",
    label: "Almoxarifado",
    description: "Materiais, estoque e pedidos de compra",
    menuKey: "menu.almoxarifado",
    screens: ["materiais", "estoque", "pedidos_compra"],
  },
  {
    key: "comercial",
    label: "Comercial",
    description: "Link público de pedido de orçamento, orçamentos enviados e lista de clientes",
    menuKey: "menu.comercial",
    screens: ["pedidos_orcamento", "orcamentos_enviados", "clientes"],
  },
  {
    key: "cadastros",
    label: "Cadastros",
    description: "Unidades de manutenção, ativos, mapa, controle e perfis de acesso",
    menuKey: "menu.cadastros",
    screens: ["blocos", "ativos", "controle_acesso", "perfis_acesso", "certificacoes", "fornecedores", "plantas"],
  },
];

export const ALL_MODULE_KEYS = COMPANY_MODULES.map((m) => m.key);

/** null/undefined = empresa com acesso a tudo (comportamento antigo) */
export function isModuleEnabled(modules: string[] | null | undefined, moduleKey: string) {
  return modules == null || modules.includes(moduleKey);
}

/** Retorna o módulo desligado que controla essa permissão (ex.: "gastos.criar"), ou null */
export function moduleBlockingPermission(modules: string[] | null | undefined, permission: string) {
  if (modules == null) return null;
  const screen = permission.split(".")[0];
  const mod = COMPANY_MODULES.find((m) => m.screens.includes(screen));
  return mod && !modules.includes(mod.key) ? mod : null;
}

/** Retorna o módulo desligado que controla essa chave de menu (ex.: "menu.os.painel"), ou null */
export function moduleBlockingMenu(modules: string[] | null | undefined, menuKey: string) {
  if (modules == null) return null;
  const mod = COMPANY_MODULES.find((m) => menuKey === m.menuKey || menuKey.startsWith(m.menuKey + "."));
  return mod && !modules.includes(mod.key) ? mod : null;
}
