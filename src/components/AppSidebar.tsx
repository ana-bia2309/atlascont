import {
  Gauge, ClipboardList, CalendarRange, FileStack, MapPinned, Wrench, Package, BarChart3, Clock, Activity,
  DollarSign, Timer, ListChecks, Building2, Box, ShieldCheck, KeyRound, LogOut, Bug, FileText, Wind, User, Settings, Settings2, Briefcase, ChevronRight, MessagesSquare,
  CheckCircle2, Bot, BookOpen, ShoppingCart, FileSignature, Mail, MonitorSmartphone, DatabaseBackup,
  Users, TrendingUp, Star, ArrowLeftRight, Megaphone, Handshake, Send, Inbox, Sparkles, Tv, Award, Truck, WifiOff,
} from "@/lib/icons";

import { usePendingCounts } from "@/hooks/use-pending-counts";
import { NotificationsPanel } from "@/components/NotificationsPanel";
import { NavLink } from "@/components/NavLink";
import { useNavigate, useLocation } from "react-router-dom";
import { usePermissions } from "@/hooks/use-permissions";
import { useUserRole } from "@/hooks/use-user-role";
import { URL_TO_MENU_KEY } from "@/lib/menu-permissions";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { logActivity } from "@/lib/activity-log";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarFooter, useSidebar,
} from "@/components/ui/sidebar";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useState, useCallback, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

type MenuItem = {
  title: string;
  url: string;
  icon: any;
  iconColor?: string;
  requiredPermission?: string;
  menuKey?: string;
  /** Só aparece para administradores da empresa */
  adminOnly?: boolean;
};

type MenuGroup = {
  id: string;
  title: string;
  icon: any;
  iconColor?: string;
  menuKey?: string;
  items: MenuItem[];
};

/* ── Section: Dashboard (standalone) ── */
const ativosItem: MenuItem = {
  title: "Ativos", url: "/ativos", icon: Box, iconColor: "#8B5CF6", requiredPermission: "ativos.visualizar",
};

const dashboardItem: MenuItem = {
  title: "Dashboard", url: "/dashboard", icon: Gauge, iconColor: "#3B82F6", requiredPermission: "dashboard.visualizar",
};

/* ── Section: Operacional ── */
const osGroup: MenuGroup = {
  id: "os", title: "Ordens de Serviço", icon: ClipboardList, iconColor: "#6366F1", menuKey: "menu.os",
  items: [
    { title: "Painel de O.S.", url: "/ordens-servico", icon: ClipboardList, requiredPermission: "painel_os.visualizar" },
    { title: "Minhas Ordens de Serviço", url: "/minhas-ordens-servico", icon: User, requiredPermission: "minhas_os.visualizar" },
    { title: "Modo campo (sem internet)", url: "/campo", icon: WifiOff, requiredPermission: "minhas_os.visualizar" },
    { title: "Modelos de O.S.", url: "/modelos-os", icon: FileStack, requiredPermission: "modelos_os.visualizar" },
    { title: "Programação da semana", url: "/programacao-semana", icon: CalendarRange, requiredPermission: "painel_os.visualizar" },
    { title: "Modo TV", url: "/modo-tv", icon: Tv, requiredPermission: "painel_os.visualizar" },
    { title: "Cronogramas", url: "/cronogramas", icon: CalendarRange, iconColor: "#64748B", requiredPermission: "cronogramas.visualizar" },
    { title: "Chamados Externos", url: "/chamados-externos", icon: MessagesSquare, iconColor: "#F97316", requiredPermission: "chamados_externos.visualizar" },
    { title: "Mural e dicas do portal", url: "/mural-avisos", icon: Megaphone, iconColor: "#F59E0B", requiredPermission: "chamados_externos.visualizar" },
    { title: "Aprovações", url: "/aprovacoes", icon: CheckCircle2, iconColor: "#22C55E" },
    { title: "Garantias e reincidência", url: "/garantias", icon: ShieldCheck, requiredPermission: "garantias.visualizar" },
    { title: "Avaliações", url: "/avaliacoes", icon: Star, iconColor: "#F59E0B", requiredPermission: "avaliacoes.visualizar" },
    { title: "Diagnóstico de Falhas", url: "/diagnostico", icon: Wrench, iconColor: "#F59E0B" },
  ],
};

/* ── Section: Manutenção Preventiva ── */
const preventivaGroup: MenuGroup = {
  id: "preventiva",
  title: "Manutenção Preventiva",
  icon: Wrench,
  iconColor: "#22C55E",
  menuKey: "menu.os",
  items: [
    {
      title: "Planos de Manutenção",
      url: "/preventivas",
      icon: Wrench,
      iconColor: "#22C55E",
      requiredPermission: "preventivas.visualizar"
    },
    {
      title: "Ordens Preventivas",
      url: "/ordens-preventivas",
      icon: ClipboardList,
      iconColor: "#22C55E",
      requiredPermission: "preventivas.visualizar"
    },
    {
      title: "Chamados",
      url: "/chamados",
      icon: MessagesSquare,
      iconColor: "#F97316"
    },
    {
      title: "Documentos e Vencimentos",
      url: "/documentos",
      icon: FileText,
      requiredPermission: "documentos.visualizar"
    },
    {
      title: "PMOC",
      url: "/pmoc",
      icon: Wind,
      requiredPermission: "pmoc.visualizar"
    },
  ],
};

/* ── Section: Comercial ── */
const comercialGroup: MenuGroup = {
  id: "comercial", title: "Comercial", icon: Handshake, iconColor: "#0EA5E9", menuKey: "menu.comercial",
  items: [
    { title: "Pedidos de orçamento", url: "/pedidos-orcamento", icon: Inbox, requiredPermission: "pedidos_orcamento.visualizar" },
    { title: "Orçamentos enviados", url: "/orcamentos-enviados", icon: Send, requiredPermission: "orcamentos_enviados.visualizar" },
    { title: "Clientes", url: "/clientes", icon: Users, requiredPermission: "clientes.visualizar" },
  ],
};

/* ── Section: Gestão ── */
const relatoriosGroup: MenuGroup = {
  id: "relatorios", title: "Relatórios", icon: BarChart3, iconColor: "#14B8A6", menuKey: "menu.os",
  items: [
    { title: "Resumo do mês", url: "/resumo-mes", icon: CalendarRange, iconColor: "#6366F1", requiredPermission: "relatorios.visualizar" },
    { title: "Relatórios", url: "/relatorios", icon: BarChart3, requiredPermission: "relatorios.visualizar" },
    { title: "Relatório Homem-Hora", url: "/relatorio-homem-hora", icon: Clock, iconColor: "#0EA5E9", requiredPermission: "relatorio_hh.visualizar" },
    { title: "Histórico Atividades", url: "/historico-atividades", icon: Activity, iconColor: "#6B7280", requiredPermission: "sla.visualizar" },
    { title: "Tempo de Parada de Ativos", url: "/relatorio-ativos", icon: BarChart3, requiredPermission: "relatorios.visualizar" },
    { title: "Saúde dos Ativos", url: "/saude-ativos", icon: Activity, iconColor: "#10B981" },
    { title: "Confiabilidade dos Equipamentos", url: "/confiabilidade", icon: Gauge, iconColor: "#10B981", requiredPermission: "relatorios.visualizar" },
    { title: "Relatório Geral de O.S.", url: "/relatorio-geral-os", icon: ClipboardList, iconColor: "#6366F1" },
    { title: "Materiais por O.S.", url: "/relatorio-materiais-os", icon: Package, iconColor: "#8B5CF6" },
    { title: "Consolidado de Materiais", url: "/relatorio-consolidado-materiais", icon: TrendingUp, iconColor: "#F59E0B" },
    { title: "Fluxo de Materiais", url: "/relatorio-fluxo-materiais", icon: ArrowLeftRight, iconColor: "#0891B2" },
    { title: "IMR", url: "/relatorio-imr", icon: Gauge, iconColor: "#7C3AED" },
    { title: "Simplificado de O.S.", url: "/relatorio-simplificado-os", icon: ClipboardList, iconColor: "#059669" },
    { title: "Gasto por Equipamento", url: "/relatorio-gasto-equipamento", icon: Wrench, iconColor: "#DC2626" },
    { title: "Relatório de Avaliações", url: "/relatorio-avaliacoes", icon: Star, iconColor: "#F59E0B", requiredPermission: "avaliacoes.visualizar" },
    { title: "Desempenho por Técnico", url: "/relatorio-tecnicos", icon: User, iconColor: "#0EA5E9" },
    { title: "Prazos (SLA)", url: "/relatorio-sla", icon: Timer, iconColor: "#DC2626", requiredPermission: "relatorios.visualizar" },
    { title: "Gás refrigerante", url: "/relatorio-gas", icon: Wind, iconColor: "#0EA5E9", requiredPermission: "relatorios.visualizar" },
  ],
};

const custosGroup: MenuGroup = {
  id: "custos", title: "Gestão Financeira", icon: DollarSign, iconColor: "#F59E0B", menuKey: "menu.custos",
  items: [
    { title: "Gastos", url: "/gastos", icon: DollarSign, requiredPermission: "gastos.visualizar" },
    { title: "Relatório Mensal", url: "/relatorio-mensal", icon: CalendarRange, requiredPermission: "relatorio_mensal.visualizar" },
    { title: "Medição Mensal", url: "/medicao", icon: FileSignature, requiredPermission: "medicao.visualizar", menuKey: "menu.custos.medicao" },
    { title: "Tipos de Gasto", url: "/tipos-gasto", icon: DollarSign, requiredPermission: "tipos_gasto.visualizar" },
    { title: "Boletos", url: "/boletos", icon: DollarSign, requiredPermission: "gastos.visualizar", menuKey: "menu.custos.boletos" },
  ],
};
const almoxarifadoGroup: MenuGroup = {
  id: "almoxarifado", title: "Almoxarifado", icon: Package, iconColor: "#8B5CF6", menuKey: "menu.almoxarifado",
  items: [
    { title: "Cadastro de Materiais", url: "/materiais", icon: Package, iconColor: "#8B5CF6", requiredPermission: "materiais.visualizar" },
    { title: "Histórico de Reajustes", url: "/historico-reajustes", icon: Clock, iconColor: "#8B5CF6", requiredPermission: "materiais.visualizar" },
    { title: "Estoque", url: "/estoque", icon: Package, iconColor: "#10B981", requiredPermission: "estoque.visualizar" },
    { title: "Pedidos de Compra", url: "/pedidos-compra", icon: ShoppingCart, requiredPermission: "pedidos_compra.visualizar" },
    { title: "Lista de compras", url: "/lista-compras", icon: ListChecks, requiredPermission: "pedidos_compra.visualizar" },
    { title: "Pedidos Recebidos", url: "/pedidos-recebidos", icon: ShoppingCart, requiredPermission: "pedidos_compra.visualizar" },
   { title: "Empréstimos (Gestão)", url: "/emprestimos-gestao", icon: Wrench, iconColor: "#7C3AED" },
    { title: "Meus Empréstimos", url: "/emprestimos", icon: Package, iconColor: "#7C3AED" },
  ],
};

/* ── Section: Configurações ── */
const configGroup: MenuGroup = {
  id: "config", title: "Configurações", icon: Settings, iconColor: "#374151", menuKey: "menu.os",
  items: [
    { title: "Definições de SLA", url: "/sla", icon: Timer, requiredPermission: "sla.visualizar" },
    { title: "Tipos de Sistema", url: "/tipos-sistema", icon: Settings2, requiredPermission: "sla.visualizar" },
    { title: "Tipos de Atividade", url: "/tipos-atividade", icon: Settings2 },
    { title: "Campos Obrigatórios O.S.", url: "/os-campos-config", icon: Settings2 },
    { title: "Regras de Prioridade", url: "/regras-prioridade", icon: Timer },
    { title: "Modelos de Checklist", url: "/checklist-templates", icon: ListChecks, requiredPermission: "checklist_templates.visualizar" },
    { title: "E-mails Automáticos", url: "/emails-automaticos", icon: Mail, requiredPermission: "emails_automaticos.visualizar", menuKey: "menu.os.emails" },
    { title: "Acessos", url: "/acessos", icon: MonitorSmartphone, adminOnly: true },
    { title: "Exportar dados", url: "/exportar-dados", icon: DatabaseBackup, adminOnly: true },
  ],
};

const cadastrosGroup: MenuGroup = {
  id: "cadastros", title: "Cadastros", icon: Briefcase, iconColor: "#2563EB", menuKey: "menu.cadastros",
  items: [
    { title: "Unidades de Manutenção", url: "/blocos", icon: Building2, requiredPermission: "blocos.visualizar" },
    { title: "Controle de Acesso", url: "/controle-acesso", icon: ShieldCheck, requiredPermission: "controle_acesso.visualizar" },
    { title: "Certificações da equipe", url: "/certificacoes", icon: Award, requiredPermission: "certificacoes.visualizar" },
    { title: "Fornecedores", url: "/fornecedores", icon: Truck, requiredPermission: "fornecedores.visualizar" },
    { title: "Perfis de Acesso", url: "/perfis-acesso", icon: KeyRound, requiredPermission: "perfis_acesso.visualizar" },
    { title: "Mapa dos Ativos", url: "/mapa-ativos", icon: Building2, iconColor: "#3B82F6", requiredPermission: "ativos.visualizar" },
    { title: "Planta baixa", url: "/plantas", icon: MapPinned, requiredPermission: "plantas.visualizar" },
  ],
};

/* ── Sidebar standalone item (Dashboard-level) ── */
function SidebarTopItem({ item, collapsed }: { item: MenuItem; collapsed: boolean }) {
  // Ícones numa cor só: herdam a cor do texto (cinza; roxo quando o item está ativo)
  const iconStyle = undefined;
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild className="h-9">
        <NavLink
          to={item.url}
          className="relative flex items-center gap-2 rounded-md px-2 py-1.5 text-sm font-semibold text-sidebar-foreground transition-colors hover:bg-muted hover:text-foreground"
          activeClassName="bg-sidebar-accent text-sidebar-accent-foreground font-semibold"
        >
          <item.icon className="h-4 w-4 shrink-0" strokeWidth={2} style={iconStyle} />
          {!collapsed && <span className="truncate">{item.title}</span>}
        </NavLink>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

/* ── Sidebar Sub-Item Component (lighter weight) ── */
function SidebarSubItem({ item, collapsed, badgeCount }: { item: MenuItem; collapsed: boolean; badgeCount?: number }) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild className="h-8">
        <NavLink
          to={item.url}
          className="relative flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] font-normal text-sidebar-foreground transition-colors hover:bg-muted hover:text-foreground"
          activeClassName="bg-sidebar-accent text-sidebar-accent-foreground font-semibold"
        >
          <item.icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
          {!collapsed && <span className="truncate">{item.title}</span>}
          {!collapsed && badgeCount != null && badgeCount > 0 && (
            <span className="ml-auto inline-flex items-center justify-center rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold min-w-[18px] h-[18px] px-1">
              {badgeCount}
            </span>
          )}
        </NavLink>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

/* ── Collapsible Group Component ── */
function CollapsibleGroup({
  group, collapsed, open, onToggle, filterItems, badgeCounts,
}: {
  group: MenuGroup;
  collapsed: boolean;
  open: boolean;
  onToggle: (id: string) => void;
  filterItems: (items: MenuItem[]) => MenuItem[];
  badgeCounts?: Record<string, number>;
}) {
  const visible = filterItems(group.items);
  if (visible.length === 0) return null;

  const groupIconStyle = undefined;
  const totalBadge = badgeCounts ? visible.reduce((sum, item) => sum + (badgeCounts[item.url] || 0), 0) : 0;

  return (
    <Collapsible open={open} onOpenChange={() => onToggle(group.id)}>
      <SidebarMenuItem>
        <CollapsibleTrigger asChild>
          <SidebarMenuButton className="h-9 w-full justify-between hover:bg-muted">
            <span className="flex items-center gap-2">
              <group.icon className="h-4 w-4 shrink-0" strokeWidth={2} style={groupIconStyle} />
              {!collapsed && <span className="text-sm font-semibold text-sidebar-foreground">{group.title}</span>}
            </span>
            {!collapsed && (
              <span className="flex items-center gap-1">
                {!open && totalBadge > 0 && (
                  <span className="inline-flex items-center justify-center rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold min-w-[18px] h-[18px] px-1">
                    {totalBadge}
                  </span>
                )}
                <ChevronRight
                  className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform duration-200", open && "rotate-90")}
                />
              </span>
            )}
          </SidebarMenuButton>
        </CollapsibleTrigger>
      </SidebarMenuItem>
      <CollapsibleContent>
        <SidebarMenu className="ml-3 border-l border-sidebar-border pl-2">
          {visible.map((item) => (
            <SidebarSubItem key={item.url} item={item} collapsed={collapsed} badgeCount={badgeCounts?.[item.url]} />
          ))}
        </SidebarMenu>
      </CollapsibleContent>
    </Collapsible>
  );
}

/* ── Main Sidebar ── */
export function AppSidebar() {
  console.log("SIDEBAR NOVA CARREGADA");
  const { state } = useSidebar();
  const { can, canMenu } = usePermissions();
  const { isAdmin } = useUserRole();
  const navigate = useNavigate();
  const location = useLocation();
  const collapsed = state === "collapsed";
  const { minhasOs, cronogramasPendentes } = usePendingCounts();
  const { session } = useAuth();
  const isSuperAdmin = session?.user?.email === "anafranca00@icloud.com";

  const [userName, setUserName] = useState<string | null>(null);
  const [companyLogo, setCompanyLogo] = useState<string | null>(null);

  useEffect(() => {
    if (!session?.user?.id) return;
    (supabase as any)
      .from("profiles")
      .select("company_id")
      .eq("user_id", session.user.id)
      .maybeSingle()
      .then(({ data }: any) => {
        if (!data?.company_id) return;
        (supabase as any)
          .from("companies")
          .select("logo_url")
          .eq("id", data.company_id)
          .maybeSingle()
          .then(({ data: company }: any) => {
            setCompanyLogo(company?.logo_url || null);
          });
      });
  }, [session?.user?.id]);
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) { setUserName(null); return; }

    let cancelled = false;
    supabase
      .from("profiles")
      .select("nome")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) {
          setUserName(data?.nome ?? null);
        }
      });

    return () => { cancelled = true; };
  }, [session?.user?.id]);

  const badgeCounts: Record<string, number> = {
    "/minhas-ordens-servico": minhasOs,
    "/cronogramas": cronogramasPendentes,
  };

  const allGroups = [osGroup, preventivaGroup, comercialGroup, relatoriosGroup, custosGroup, almoxarifadoGroup, configGroup, cadastrosGroup]; const initialOpen = allGroups.find((g) =>
    g.items.some((i) => location.pathname === i.url || location.pathname.startsWith(i.url + "/"))
  )?.id ?? null;

  const [openGroupId, setOpenGroupId] = useState<string | null>(initialOpen);

  const handleToggle = useCallback((id: string) => {
    setOpenGroupId((prev) => (prev === id ? null : id));
  }, []);

  const filterItems = useCallback(
    (items: MenuItem[]) =>
      items.filter((item) => {
        if (item.adminOnly && !isAdmin) return false;
        if (item.requiredPermission && !can(item.requiredPermission)) return false;
        const menuKey = URL_TO_MENU_KEY[item.url];
        if (menuKey && !canMenu(menuKey)) return false;
        return true;
      }),
    [can, canMenu, isAdmin],
  );

  const showDashboard = can("dashboard.visualizar") && canMenu("menu.dashboard");

  const handleLogout = async () => {
    logActivity({ actionType: "logout", module: "Autenticação", description: "Logout realizado" });
    await supabase.auth.signOut({ scope: "local" });
    toast({ title: "Sessão encerrada" });
    navigate("/login");
  };

  const groupProps = (group: MenuGroup) => ({
    group,
    collapsed,
    open: openGroupId === group.id,
    onToggle: handleToggle,
    filterItems,
    badgeCounts,
  });

  return (
    <Sidebar collapsible="icon">
      <SidebarContent className="py-2">
        {/* Brand */}
        <SidebarGroup>
          <SidebarGroupLabel className="h-auto py-1">
            {!collapsed && (companyLogo
              ? <img src={companyLogo} alt="Logo" className="h-8 object-contain max-w-[150px]" />
              : (
                <span className="flex items-center gap-2.5">
                  <img src="/icons/icon-128.png" alt="" className="h-8 w-8 object-contain" />
                  <span className="text-[15px] font-bold tracking-tight text-primary normal-case">Atlas Control</span>
                </span>
              ))}
          </SidebarGroupLabel>
          {!collapsed && userName && (
            <div className="px-3 pb-1 text-xs text-muted-foreground leading-snug">
              <span className="font-medium text-sidebar-foreground">Olá, {userName}.</span>{" "}
              Seja bem-vindo(a).
            </div>
          )}
        </SidebarGroup>

        {/* Dashboard */}
        {showDashboard && (
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarTopItem item={dashboardItem} collapsed={collapsed} />
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        <Separator className="mx-3 my-1 w-auto" />

        {/* Operacional */}
        <SidebarGroup>
          {!collapsed && (
            <SidebarGroupLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              Operacional
            </SidebarGroupLabel>
          )}
          <SidebarGroupContent>
            <SidebarMenu>
              <CollapsibleGroup {...groupProps(osGroup)} />
              <CollapsibleGroup {...groupProps(preventivaGroup)} />
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <Separator className="mx-3 my-1 w-auto" />

        {/* Comercial */}
        {filterItems(comercialGroup.items).length > 0 && (
          <>
            <SidebarGroup>
              {!collapsed && (
                <SidebarGroupLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Comercial
                </SidebarGroupLabel>
              )}
              <SidebarGroupContent>
                <SidebarMenu>
                  <CollapsibleGroup {...groupProps(comercialGroup)} />
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
            <Separator className="mx-3 my-1 w-auto" />
          </>
        )}

        {/* Gestão */}
        <SidebarGroup>
          {!collapsed && (
            <SidebarGroupLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              Gestão
            </SidebarGroupLabel>
          )}
          <SidebarGroupContent>
            <SidebarMenu>
              <CollapsibleGroup {...groupProps(relatoriosGroup)} />
              <CollapsibleGroup {...groupProps(custosGroup)} />
              <CollapsibleGroup {...groupProps(almoxarifadoGroup)} />
              {filterItems([ativosItem]).map((item) => (
                <SidebarTopItem key={item.url} item={item} collapsed={collapsed} />
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <Separator className="mx-3 my-1 w-auto" />

        {/* IA Atlas + Planejamento */}
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild>
                  <a href="/ia" className="flex items-center gap-2">
                    <Bot className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="font-medium">IA Atlas</span>}
                  </a>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton asChild>
                  <a href="/planejamento" className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="font-medium">Central de Planejamento</span>}
                  </a>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <Separator className="mx-3 my-1 w-auto" />

        {/* Configurações */}
        <SidebarGroup>
          {!collapsed && (
            <SidebarGroupLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              Configurações
            </SidebarGroupLabel>
          )}
          <SidebarGroupContent>
            <SidebarMenu>
              <CollapsibleGroup {...groupProps(configGroup)} />
              <CollapsibleGroup {...groupProps(cadastrosGroup)} />
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {isSuperAdmin && (
          <>
            <Separator className="mx-3 my-1 w-auto" />
            <SidebarGroup>
              {!collapsed && (
                <SidebarGroupLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Super Admin
                </SidebarGroupLabel>
              )}
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarTopItem item={{ title: "Gerenciar Empresas", url: "/gerenciar-empresas", icon: Building2, iconColor: "#6366F1" }} collapsed={collapsed} />
                  <SidebarTopItem item={{ title: "Erros do sistema", url: "/erros-sistema", icon: Bug, iconColor: "#6366F1" }} collapsed={collapsed} />
                  <SidebarTopItem item={{ title: "Novidades", url: "/novidades-admin", icon: Sparkles, iconColor: "#6366F1" }} collapsed={collapsed} />
                  <SidebarTopItem item={{ title: "Uso da IA", url: "/uso-ia", icon: Bot, iconColor: "#6366F1" }} collapsed={collapsed} />
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </>
        )}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <div className="flex items-center justify-center py-1">
              <NotificationsPanel />
            </div>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={() => navigate("/seguranca")} className="text-muted-foreground" isActive={location.pathname === "/seguranca"}>
              <ShieldCheck className="mr-2 h-4 w-4" strokeWidth={1.75} />
              {!collapsed && <span>Segurança da conta</span>}
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={handleLogout} className="hover:bg-destructive/10 text-muted-foreground hover:text-destructive">
              <LogOut className="mr-2 h-4 w-4" strokeWidth={1.75} />
              {!collapsed && <span>Sair</span>}
            </SidebarMenuButton>
          </SidebarMenuItem>
          {!collapsed && (
            <SidebarMenuItem>
              <div className="flex items-center gap-1.5 px-2 pb-1 pt-0.5 text-[11px] text-muted-foreground">
                <a href="/termos" target="_blank" rel="noopener" className="hover:text-foreground hover:underline">Termos de Uso</a>
                <span aria-hidden="true">·</span>
                <a href="/privacidade" target="_blank" rel="noopener" className="hover:text-foreground hover:underline">Privacidade</a>
              </div>
            </SidebarMenuItem>
          )}
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
