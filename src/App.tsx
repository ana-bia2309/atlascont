import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { SpeedInsights } from "@vercel/speed-insights/react"
import { AuthProvider } from "@/hooks/useAuth";
import Layout from "@/components/Layout";
import ScrollToTop from "@/components/ScrollToTop";
import ErrorBoundary from "@/components/ErrorBoundary";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Suspense } from "react";
import { lazyPage } from "@/lib/lazyPage";
import { CarregandoTela } from "@/components/CarregandoTela";

const Materiais = lazyPage(() => import("@/pages/Materiais"));
const HistoricoReajustes = lazyPage(() => import("@/pages/HistoricoReajustes"));
const TiposSistema = lazyPage(() => import("@/pages/TiposSistema"));
const AtivoPublico = lazyPage(() => import("@/pages/AtivoPublico"));
const AtivoDetalhes = lazyPage(() => import("@/pages/AtivoDetalhes"));
const AtivoEtiquetas = lazyPage(() => import("@/pages/AtivoEtiquetas"));
const Ativos = lazyPage(() => import("@/pages/Ativos"));
const Blocos = lazyPage(() => import("@/pages/Blocos"));
const Cronogramas = lazyPage(() => import("@/pages/Cronogramas"));
const Dashboard = lazyPage(() => import("@/pages/Dashboard"));
const Gastos = lazyPage(() => import("@/pages/Gastos"));
const NotFound = lazyPage(() => import("@/pages/NotFound"));
const OSPublica = lazyPage(() => import("@/pages/OSPublica"));
const OrdensServico = lazyPage(() => import("@/pages/OrdensServico"));
const MinhasOrdensServico = lazyPage(() => import("@/pages/MinhasOrdensServico"));
const RelatorioMensal = lazyPage(() => import("@/pages/RelatorioMensal"));
const Relatorios = lazyPage(() => import("@/pages/Relatorios"));
const ControleAcesso = lazyPage(() => import("@/pages/ControleAcesso"));
const Login = lazyPage(() => import("@/pages/Login"));
const Apresentacao = lazyPage(() => import("@/pages/Apresentacao"));
const TermosUso = lazyPage(() => import("@/pages/TermosUso"));
const PoliticaPrivacidade = lazyPage(() => import("@/pages/PoliticaPrivacidade"));
const ResetPassword = lazyPage(() => import("@/pages/ResetPassword"));
const HistoricoAtividades = lazyPage(() => import("@/pages/HistoricoAtividades"));
const PerfisAcesso = lazyPage(() => import("@/pages/PerfisAcesso"));
const SolicitarAcesso = lazyPage(() => import("@/pages/SolicitarAcesso"));
const SlaDefinicoes = lazyPage(() => import("@/pages/SlaDefinicoes"));
const PlanosManutencao = lazyPage(() => import("@/pages/PlanosManutencao"));
const ChecklistTemplates = lazyPage(() => import("@/pages/ChecklistTemplates"));
const TiposGasto = lazyPage(() => import("@/pages/TiposGasto"));
const TiposAtividade = lazyPage(() => import("@/pages/TiposAtividade"));
const RelatorioHomemHora = lazyPage(() => import("@/pages/RelatorioHomemHora"));
const OrdensPreventivas = lazyPage(() => import("@/pages/OrdensPreventivas"));
const Chamados = lazyPage(() => import("@/pages/Chamados"));
const ChamadosOS = lazyPage(() => import("@/pages/ChamadosOS"));
const ChamadosExternos = lazyPage(() => import("@/pages/ChamadosExternos"));
const AuthCallback = lazyPage(() => import("@/pages/AuthCallback"));
const Onboarding = lazyPage(() => import("@/pages/Onboarding"));
const Aprovacoes = lazyPage(() => import("@/pages/Aprovacoes"));
const Avaliacoes = lazyPage(() => import("@/pages/Avaliacoes"));
const AvaliacaoDetalhe = lazyPage(() => import("@/pages/AvaliacaoDetalhe"));
const RelatoriosAvaliacoes = lazyPage(() => import("@/pages/RelatoriosAvaliacoes"));
const RelatorioAtivos = lazyPage(() => import("@/pages/RelatorioAtivos"));
const IAAtlas = lazyPage(() => import("@/pages/IAAtlas"));
const OsCamposConfig = lazyPage(() => import("@/pages/OsCamposConfig"));
const RegrasPrioridade = lazyPage(() => import("@/pages/RegrasPrioridade"));
const RelatorioSla = lazyPage(() => import("@/pages/RelatorioSla"));
const RelatorioGas = lazyPage(() => import("@/pages/RelatorioGas"));
const MuralAvisos = lazyPage(() => import("@/pages/MuralAvisos"));
const PedidosOrcamento = lazyPage(() => import("@/pages/PedidosOrcamento"));
const ProgramacaoSemana = lazyPage(() => import("@/pages/ProgramacaoSemana"));
const ModelosOS = lazyPage(() => import("@/pages/ModelosOS"));
const PlantaBaixa = lazyPage(() => import("@/pages/PlantaBaixa"));
const Garantias = lazyPage(() => import("@/pages/Garantias"));
const ListaCompras = lazyPage(() => import("@/pages/ListaCompras"));
const Seguranca = lazyPage(() => import("@/pages/Seguranca"));
const Acessos = lazyPage(() => import("@/pages/Acessos"));
const ExportarDados = lazyPage(() => import("@/pages/ExportarDados"));
const Fornecedores = lazyPage(() => import("@/pages/Fornecedores"));
const Certificacoes = lazyPage(() => import("@/pages/Certificacoes"));
const UsoIA = lazyPage(() => import("@/pages/UsoIA"));
const ResumoMes = lazyPage(() => import("@/pages/ResumoMes"));
const ModoTv = lazyPage(() => import("@/pages/ModoTv"));
const NovidadesAdmin = lazyPage(() => import("@/pages/NovidadesAdmin"));
const OrcamentosEnviados = lazyPage(() => import("@/pages/OrcamentosEnviados"));
const Clientes = lazyPage(() => import("@/pages/Clientes"));
const PedirOrcamento = lazyPage(() => import("@/pages/PedirOrcamento"));
const CalculadoraBtu = lazyPage(() => import("@/pages/CalculadoraBtu"));
const AcompanharPedido = lazyPage(() => import("@/pages/AcompanharPedido"));
const Estoque = lazyPage(() => import("@/pages/Estoque"));
const CentralPlanejamento = lazyPage(() => import("@/pages/CentralPlanejamento"));
const Agenda = lazyPage(() => import("@/pages/Agenda"));
const Kanban = lazyPage(() => import("@/pages/Kanban"));
const Canvas = lazyPage(() => import("@/pages/Canvas"));
const PedidosCompra = lazyPage(() => import("@/pages/PedidosCompra"));
const PedidosRecebidos = lazyPage(() => import("@/pages/PedidosRecebidos"));
const DiagnosticoFalhas = lazyPage(() => import("@/pages/DiagnosticoFalhas"));
const MapaAtivos = lazyPage(() => import("@/pages/MapaAtivos"));
const RelatorioTecnicos = lazyPage(() => import("@/pages/RelatorioTecnicos"));
const Boletos = lazyPage(() => import("@/pages/Boletos"));
const GerenciarEmpresas = lazyPage(() => import("@/pages/GerenciarEmpresas"));
const ErrosSistema = lazyPage(() => import("@/pages/ErrosSistema"));
const PortalCliente = lazyPage(() => import("@/pages/PortalCliente"));
const RelatorioSaudeAtivos = lazyPage(() => import("@/pages/RelatorioSaudeAtivos"));
const RelatorioConfiabilidade = lazyPage(() => import("@/pages/RelatorioConfiabilidade"));
const Documentos = lazyPage(() => import("@/pages/Documentos"));
const Pmoc = lazyPage(() => import("@/pages/Pmoc"));
const Medicao = lazyPage(() => import("@/pages/Medicao"));
const EmailsAutomaticos = lazyPage(() => import("@/pages/EmailsAutomaticos"));
const OrcamentoPublico = lazyPage(() => import("@/pages/OrcamentoPublico"));
const PortalDoCliente = lazyPage(() => import("@/pages/PortalDoCliente"));
const RelatorioGeralOS = lazyPage(() => import("@/pages/RelatorioGeralOS"));
const RelatorioMateriais = lazyPage(() => import("@/pages/RelatorioMateriais"));
const RelatorioConsolidadoMateriais = lazyPage(() => import("@/pages/RelatorioConsolidadoMateriais"));
const RelatorioFluxoMateriais = lazyPage(() => import("@/pages/RelatorioFluxoMateriais"));
const RelatorioIMR = lazyPage(() => import("@/pages/RelatorioIMR"));
const RelatorioSimplificadoOS = lazyPage(() => import("@/pages/RelatorioSimplificadoOS"));
const RelatorioGastoEquipamento = lazyPage(() => import("@/pages/RelatorioGastoEquipamento"));
const GestaoEmprestimos = lazyPage(() => import("@/pages/GestaoEmprestimos"));
const MeusEmprestimos = lazyPage(() => import("@/pages/MeusEmprestimos"));
const ModoCampo = lazyPage(() => import("@/pages/ModoCampo"));
const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <BrowserRouter>
        <AuthProvider>
          <ScrollToTop />
          {/* Rede de segurança: qualquer erro mostra uma mensagem com "Tentar novamente" em vez de tela branca */}
          <ErrorBoundary fallbackMessage="Algo deu errado ao abrir esta tela">
          <Suspense fallback={<CarregandoTela />}>
          <Routes>
            <Route path="/" element={<Apresentacao />} />
            <Route element={<Layout />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/blocos" element={<Blocos />} />
              <Route path="/ordens-servico" element={<ErrorBoundary fallbackMessage="Erro ao carregar Ordens de Serviço"><OrdensServico /></ErrorBoundary>} />
              <Route path="/os-campos-config" element={<OsCamposConfig />} />
              <Route path="/minhas-ordens-servico" element={<ErrorBoundary fallbackMessage="Erro ao carregar Minhas O.S."><MinhasOrdensServico /></ErrorBoundary>} />
              <Route path="/gastos" element={<Gastos />} />
              <Route path="/relatorios" element={<Relatorios />} />
              <Route path="/relatorio-mensal" element={<RelatorioMensal />} />
              <Route path="/cronogramas" element={<Cronogramas />} />
              <Route path="/ativos" element={<Ativos />} />
              <Route path="/ativos/etiquetas" element={<AtivoEtiquetas />} />
              <Route path="/ativos/:id" element={<AtivoDetalhes />} />
              <Route path="/relatorio-ativos" element={<RelatorioAtivos />} />
              <Route path="/controle-acesso" element={<ControleAcesso />} />
              <Route path="/materiais" element={<Materiais />} />
              <Route path="/historico-reajustes" element={<HistoricoReajustes />} />
              <Route path="/historico-atividades" element={<HistoricoAtividades />} />
              <Route path="/perfis-acesso" element={<PerfisAcesso />} />
              <Route path="/sla" element={<SlaDefinicoes />} />
              <Route path="/preventivas" element={<PlanosManutencao />} />
              <Route path="/ordens-preventivas" element={<OrdensPreventivas />} />
              <Route path="/chamados" element={<ErrorBoundary fallbackMessage="Erro ao carregar Chamados"><Chamados /></ErrorBoundary>} />
              <Route path="/chamados-os" element={<ErrorBoundary fallbackMessage="Erro ao carregar Chamados de O.S."><ChamadosOS /></ErrorBoundary>} />
              <Route path="/chamados-externos" element={<ErrorBoundary fallbackMessage="Erro ao carregar Chamados Externos"><ChamadosExternos /></ErrorBoundary>} />
              <Route path="/checklist-templates" element={<ChecklistTemplates />} />
              <Route path="/tipos-gasto" element={<TiposGasto />} />
              <Route path="/tipos-atividade" element={<TiposAtividade />} />
              <Route path="/tipos-sistema" element={<TiposSistema />} />
              <Route path="/aprovacoes" element={<Aprovacoes />} />
              <Route path="/avaliacoes" element={<Avaliacoes />} />
              <Route path="/avaliacoes/:osId" element={<AvaliacaoDetalhe />} />
              <Route path="/relatorio-avaliacoes" element={<RelatoriosAvaliacoes />} />
              <Route path="/relatorio-homem-hora" element={<RelatorioHomemHora />} />
              <Route path="/ia" element={<IAAtlas />} />
              <Route path="/regras-prioridade" element={<RegrasPrioridade />} />
              <Route path="/estoque" element={<Estoque />} />
              <Route path="/planejamento" element={<CentralPlanejamento />} />
              <Route path="/kanban" element={<Kanban />} />
              <Route path="/agenda" element={<Agenda />} />
              <Route path="/canvas" element={<Canvas />} />
              <Route path="/pedidos-compra" element={<PedidosCompra />} />
              <Route path="/pedidos-recebidos" element={<PedidosRecebidos />} />
              <Route path="/boletos" element={<Boletos />} />
              <Route path="/diagnostico" element={<DiagnosticoFalhas />} />
              <Route path="/mapa-ativos" element={<MapaAtivos />} />
              <Route path="/relatorio-tecnicos" element={<RelatorioTecnicos />} />
              <Route path="/relatorio-sla" element={<RelatorioSla />} />
              <Route path="/relatorio-gas" element={<RelatorioGas />} />
              <Route path="/mural-avisos" element={<MuralAvisos />} />
              <Route path="/pedidos-orcamento" element={<PedidosOrcamento />} />
              <Route path="/orcamentos-enviados" element={<OrcamentosEnviados />} />
              <Route path="/clientes" element={<Clientes />} />
              <Route path="/gerenciar-empresas" element={<GerenciarEmpresas />} />
              <Route path="/erros-sistema" element={<ErrosSistema />} />
              <Route path="/novidades-admin" element={<NovidadesAdmin />} />
              <Route path="/modo-tv" element={<ModoTv />} />
              <Route path="/resumo-mes" element={<ResumoMes />} />
              <Route path="/uso-ia" element={<UsoIA />} />
              <Route path="/certificacoes" element={<Certificacoes />} />
              <Route path="/fornecedores" element={<Fornecedores />} />
              <Route path="/programacao-semana" element={<ProgramacaoSemana />} />
              <Route path="/modelos-os" element={<ModelosOS />} />
              <Route path="/plantas" element={<PlantaBaixa />} />
              <Route path="/garantias" element={<Garantias />} />
              <Route path="/lista-compras" element={<ListaCompras />} />
              <Route path="/seguranca" element={<Seguranca />} />
              <Route path="/acessos" element={<Acessos />} />
              <Route path="/exportar-dados" element={<ExportarDados />} />
              <Route path="/saude-ativos" element={<RelatorioSaudeAtivos />} />
              <Route path="/confiabilidade" element={<RelatorioConfiabilidade />} />
              <Route path="/documentos" element={<Documentos />} />
              <Route path="/pmoc" element={<Pmoc />} />
              <Route path="/medicao" element={<Medicao />} />
              <Route path="/emails-automaticos" element={<EmailsAutomaticos />} />
              <Route path="/relatorio-geral-os" element={<RelatorioGeralOS />} />
              <Route path="/relatorio-materiais-os" element={<RelatorioMateriais />} />
              <Route path="/relatorio-consolidado-materiais" element={<RelatorioConsolidadoMateriais />} />
              <Route path="/relatorio-fluxo-materiais" element={<RelatorioFluxoMateriais />} />
              <Route path="/relatorio-imr" element={<RelatorioIMR />} />
              <Route path="/relatorio-simplificado-os" element={<RelatorioSimplificadoOS />} />
              <Route path="/relatorio-gasto-equipamento" element={<RelatorioGastoEquipamento />} />
              <Route path="/emprestimos-gestao" element={<GestaoEmprestimos />} />
              <Route path="/emprestimos" element={<MeusEmprestimos />} />
            </Route>
            <Route path="/login" element={<Login />} />
            {/* Modo campo: fora do layout para abrir sem internet */}
            <Route path="/campo" element={<ErrorBoundary fallbackMessage="Erro ao abrir o Modo campo"><ModoCampo /></ErrorBoundary>} />
            <Route path="/termos" element={<TermosUso />} />
            <Route path="/privacidade" element={<PoliticaPrivacidade />} />
            <Route path="/portal-cliente" element={<PortalCliente />} />
            <Route path="/onboarding" element={<Onboarding />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/solicitar-acesso" element={<SolicitarAcesso />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/ativo/:id" element={<AtivoPublico />} />
            <Route path="/os/:id" element={<OSPublica />} />
            <Route path="/orcamento/:token" element={<OrcamentoPublico />} />
            <Route path="/pedir-orcamento/:token" element={<PedirOrcamento />} />
            <Route path="/calculadora-btu/:token" element={<CalculadoraBtu />} />
            <Route path="/acompanhar-pedido/:token" element={<AcompanharPedido />} />
            <Route path="/cliente/:token" element={<PortalDoCliente />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
          </ErrorBoundary>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>

    <SpeedInsights />

  </QueryClientProvider>
);

export default App;
