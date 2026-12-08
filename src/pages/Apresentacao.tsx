import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import DigitalTwinNetwork from "@/pages/DigitalTwinNetwork";
import { BotaoDemonstracao } from "@/components/BotaoDemonstracao";
import { StatTile } from "@/components/ui/stat-tile";
import { StatusDot } from "@/components/ui/status-dot";
import { cn } from "@/lib/utils";
import {
  ArrowRight, Building2, Boxes, Wallet, ClipboardList, QrCode, CalendarClock, FileText, Star,
  PenLine, Bot, Smartphone, ShieldCheck, Users, Mail, MessageCircle, Check, Menu, X,
} from "@/lib/icons";

/**
 * Página de apresentação (entrada do site atlascontrol.systems).
 * Quem já está logado vai direto para o sistema.
 * Para mudar o contato, edite CONTATO abaixo. WhatsApp vazio = botão escondido.
 */
const CONTATO = {
  email: "amrsystems.atlas@gmail.com",
  /** Somente números, com DDI e DDD. Ex.: "5561999999999" */
  whatsapp: "5561995665565",
};

const assuntoEmail = encodeURIComponent("Quero conhecer o Atlas Control");
const corpoEmail = encodeURIComponent(
  "Olá! Gostaria de receber uma proposta do Atlas Control.\n\nEmpresa:\nCidade/UF:\nQuantidade aproximada de unidades/prédios:\nMódulos de interesse:\n",
);
const LINK_EMAIL = `mailto:${CONTATO.email}?subject=${assuntoEmail}&body=${corpoEmail}`;
const LINK_WHATSAPP = CONTATO.whatsapp
  ? `https://wa.me/${CONTATO.whatsapp}?text=${encodeURIComponent("Olá! Quero conhecer o Atlas Control.")}`
  : "";

const MODULOS = [
  {
    icon: ClipboardList,
    titulo: "Ordens de Serviço",
    texto: "Do chamado à conclusão: triagem, responsáveis, prazos e SLA, materiais usados, fotos, assinatura e avaliação do serviço.",
    itens: ["Painel e Kanban de O.S.", "Preventivas e cronogramas", "Chamados e avaliações", "Relatórios e homem-hora"],
  },
  {
    icon: Building2,
    titulo: "Cadastros e Ativos",
    texto: "Unidades de manutenção, equipamentos com QR code e histórico, mapa dos ativos e controle de quem acessa o quê.",
    itens: ["Unidades e equipamentos", "Etiquetas com QR code", "Perfis de acesso", "Mapa dos ativos"],
  },
  {
    icon: Boxes,
    titulo: "Almoxarifado",
    texto: "Materiais e serviços, estoque com baixa automática pelas O.S., inventário, pedidos de compra e empréstimo de ferramentas.",
    itens: ["Estoque e inventário", "Pedidos de compra", "Reajuste de preços", "Empréstimo de ferramentas"],
  },
  {
    icon: Wallet,
    titulo: "Gestão Financeira",
    texto: "Gastos por tipo e por equipamento, boletos e relatório mensal para saber quanto a manutenção custa de verdade.",
    itens: ["Gastos e tipos de gasto", "Boletos", "Relatório mensal", "Custo por equipamento"],
  },
];

const DESTAQUES = [
  { icon: CalendarClock, titulo: "Preventivas automáticas", texto: "Planos de manutenção geram as ordens preventivas sozinhos, na frequência certa." },
  { icon: QrCode, titulo: "QR code nos equipamentos", texto: "Aponte o celular para a etiqueta e veja os dados e o histórico do equipamento." },
  { icon: FileText, titulo: "Relatórios com a sua marca", texto: "PDF, Excel e Word prontos para enviar ao cliente, com o logo da sua empresa." },
  { icon: Star, titulo: "Avaliação dos serviços", texto: "Fiscais avaliam cada O.S. concluída e você acompanha o índice de satisfação." },
  { icon: PenLine, titulo: "Assinatura digital", texto: "O técnico assina a O.S. na tela, sem papel." },
  { icon: Bot, titulo: "IA Atlas", texto: "Pergunte em português sobre suas O.S., custos e equipamentos e receba análises." },
  { icon: Smartphone, titulo: "No computador e no celular", texto: "Funciona no navegador de qualquer aparelho, inclusive com conexão instável." },
  { icon: Users, titulo: "Equipe com permissões", texto: "Técnicos, fiscais e gestores, cada um vendo só o que precisa." },
];

const PASSOS = [
  { titulo: "Cadastre suas unidades e equipamentos", texto: "Prédios, blocos e equipamentos com código e local. Depois é só imprimir as etiquetas com QR code." },
  { titulo: "Abra e acompanhe as ordens de serviço", texto: "Chamados viram O.S., com responsável, prazo, materiais e fotos. As preventivas entram sozinhas." },
  { titulo: "Acompanhe indicadores e envie relatórios", texto: "Painel com prazos e SLA e relatórios prontos para o cliente ou para a diretoria." },
];

const PLANOS = [
  {
    nome: "Essencial",
    para: "Para começar a organizar a manutenção.",
    inclui: ["Ordens de Serviço completas", "Preventivas e cronogramas", "Cadastros, ativos e QR code", "Relatórios em PDF, Excel e Word", "Perfis de acesso da equipe"],
    destaque: false,
  },
  {
    nome: "Completo",
    para: "Para controlar também materiais e custos.",
    inclui: ["Tudo do Essencial", "Almoxarifado: estoque, inventário e compras", "Gestão Financeira: gastos e boletos", "Custo por equipamento e por O.S.", "Empréstimo de ferramentas"],
    destaque: true,
  },
];

function BotoesContato({ claro = false, className }: { claro?: boolean; className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-3", className)}>
      <a
        href={LINK_EMAIL}
        className={cn(
          "inline-flex h-11 items-center gap-2 rounded-lg px-5 text-sm font-semibold transition-colors",
          claro ? "bg-white text-primary hover:bg-white/90" : "btn-premium text-white",
        )}
      >
        <Mail className="h-4 w-4" /> Pedir proposta por e-mail
      </a>
      {LINK_WHATSAPP && (
        <a
          href={LINK_WHATSAPP}
          target="_blank"
          rel="noopener"
          className={cn(
            "inline-flex h-11 items-center gap-2 rounded-lg border px-5 text-sm font-semibold transition-colors",
            claro ? "border-white/40 text-white hover:bg-white/10" : "border-border bg-card text-foreground hover:bg-muted",
          )}
        >
          <MessageCircle className="h-4 w-4" /> Falar no WhatsApp
        </a>
      )}
    </div>
  );
}

/** Ilustração do sistema (dados de exemplo) */
function JanelaSistema() {
  const linhas = [
    { cod: "OS-000412", titulo: "Ar-condicionado sem refrigerar — Sala 204", local: "Bloco A", tone: "info" as const, status: "Em execução" },
    { cod: "OS-000411", titulo: "Troca de lâmpadas do estacionamento", local: "Garagem", tone: "atencao" as const, status: "Aguardando material" },
    { cod: "OS-000409", titulo: "Vazamento na prumada do 3º andar", local: "Bloco B", tone: "perigo" as const, status: "Atrasada" },
    { cod: "OS-000405", titulo: "Preventiva mensal — bombas de recalque", local: "Casa de máquinas", tone: "sucesso" as const, status: "Concluída" },
  ];
  return (
    <div className="rounded-xl border bg-background shadow-[0_24px_60px_-20px_rgba(57,52,91,0.35)] overflow-hidden" aria-hidden="true">
      <div className="flex items-center gap-1.5 border-b bg-card px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-zinc-300" />
        <span className="h-2.5 w-2.5 rounded-full bg-zinc-300" />
        <span className="h-2.5 w-2.5 rounded-full bg-zinc-300" />
        <span className="ml-3 truncate text-xs text-muted-foreground">atlascontrol.systems/dashboard</span>
      </div>
      <div className="space-y-3 p-4">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatTile label="Em aberto" value={37} tone="info" />
          <StatTile label="Atrasadas" value={3} tone="perigo" destacar />
          <StatTile label="Concluídas" value={41} tone="sucesso" />
          <StatTile label="Preventivas" value={152} tone="roxo" />
        </div>
        <div className="rounded-lg border bg-card">
          <div className="border-b px-4 py-2.5 text-sm font-semibold">Ordens de serviço</div>
          <ul className="divide-y">
            {linhas.map((l) => (
              <li key={l.cod} className="flex items-center gap-3 px-4 py-2.5">
                <span className="hidden font-mono text-xs text-muted-foreground sm:inline">{l.cod}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{l.titulo}</span>
                  <span className="block text-xs text-muted-foreground">{l.local}</span>
                </span>
                <StatusDot tone={l.tone} className="text-xs">{l.status}</StatusDot>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export default function Apresentacao() {
  const { session, loading } = useAuth();
  const [menuAberto, setMenuAberto] = useState(false);

  useEffect(() => {
    document.title = "Atlas Control · Gestão de manutenção predial";
  }, []);

  // Quem já está logado vai direto para o sistema (o /login encaminha para a tela certa)
  if (!loading && session) return <Navigate to="/login" replace />;

  const nav = [
    { href: "#modulos", rotulo: "Módulos" },
    { href: "#como-funciona", rotulo: "Como funciona" },
    { href: "#planos", rotulo: "Planos" },
    { href: "#contato", rotulo: "Contato" },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground antialiased">
      {/* ── Topo ── */}
      <header className="sticky top-0 z-40 border-b bg-card/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <a href="#inicio" className="flex items-center gap-2.5">
            <img src="/icons/icon-128.png" alt="" className="h-8 w-8 object-contain" />
            <span className="text-[15px] font-bold tracking-tight text-primary">Atlas Control</span>
          </a>
          <nav className="hidden items-center gap-7 md:flex" aria-label="Seções">
            {nav.map((n) => (
              <a key={n.href} href={n.href} className="text-sm font-medium text-muted-foreground hover:text-foreground">
                {n.rotulo}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border bg-card px-4 text-sm font-semibold hover:bg-muted"
            >
              Entrar
            </Link>
            <button
              type="button"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border bg-card md:hidden"
              onClick={() => setMenuAberto((v) => !v)}
              aria-label={menuAberto ? "Fechar menu" : "Abrir menu"}
              aria-expanded={menuAberto}
            >
              {menuAberto ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
        {menuAberto && (
          <nav className="border-t bg-card px-4 py-2 md:hidden" aria-label="Seções">
            {nav.map((n) => (
              <a
                key={n.href}
                href={n.href}
                onClick={() => setMenuAberto(false)}
                className="block py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                {n.rotulo}
              </a>
            ))}
          </nav>
        )}
      </header>

      {/* ── Abertura ── */}
      <section id="inicio" className="relative overflow-hidden border-b bg-[#F8FAFC] dark:bg-background">
        <DigitalTwinNetwork className="pointer-events-none absolute inset-0 z-0 h-full w-full opacity-70" />
        <div className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.05fr] lg:py-24">
          <div>
            <p className="mb-4 text-sm font-semibold text-primary">Gestão de manutenção predial</p>
            <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight text-foreground sm:text-5xl">
              A manutenção dos seus prédios sob controle, do chamado ao relatório.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">
              Ordens de serviço, preventivas, equipamentos com QR code, estoque e custos em um só lugar, para
              a sua equipe trabalhar organizada e o seu cliente receber relatórios claros.
            </p>
            <BotoesContato className="mt-8" />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <BotaoDemonstracao className="h-11 rounded-lg border border-primary/30 bg-primary/5 px-5 text-sm font-semibold text-primary transition-colors hover:bg-primary/10">
                Ver demonstração ao vivo
              </BotaoDemonstracao>
              <span className="text-sm text-muted-foreground">Sem cadastro: entre e explore o sistema com dados de exemplo.</span>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              Já é cliente?{" "}
              <Link to="/login" className="font-semibold text-primary hover:underline">
                Entre no sistema <ArrowRight className="inline h-3.5 w-3.5" />
              </Link>
            </p>
          </div>
          <JanelaSistema />
        </div>
      </section>

      {/* ── Módulos ── */}
      <section id="modulos" className="scroll-mt-16 border-b">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-bold tracking-tight">Tudo o que a manutenção precisa, em módulos</h2>
            <p className="mt-3 text-muted-foreground">
              Contrate só o que faz sentido para a sua operação e libere os outros módulos quando precisar.
            </p>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2">
            {MODULOS.map((m) => (
              <div key={m.titulo} className="rounded-xl border bg-card p-6">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <m.icon className="h-5 w-5" />
                  </span>
                  <h3 className="text-lg font-semibold">{m.titulo}</h3>
                </div>
                <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{m.texto}</p>
                <ul className="mt-4 grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-2">
                  {m.itens.map((i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> {i}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="mt-14 grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4 lg:gap-x-8">
            {DESTAQUES.map((d) => (
              <div key={d.titulo}>
                <d.icon className="h-5 w-5 text-primary" />
                <h3 className="mt-3 font-semibold">{d.titulo}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{d.texto}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Como funciona ── */}
      <section id="como-funciona" className="scroll-mt-16 border-b bg-card">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
          <h2 className="text-3xl font-bold tracking-tight">Como funciona</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {PASSOS.map((p, i) => (
              <li key={p.titulo} className="relative">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-lg font-semibold">{p.titulo}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{p.texto}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── Planos ── */}
      <section id="planos" className="scroll-mt-16 border-b">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-bold tracking-tight">Planos</h2>
            <p className="mt-3 text-muted-foreground">
              O valor depende do tamanho da operação (unidades, equipamentos e usuários). Conte como é a sua e
              enviamos uma proposta.
            </p>
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-2">
            {PLANOS.map((p) => (
              <div
                key={p.nome}
                className={cn("flex flex-col rounded-xl border bg-card p-6", p.destaque && "border-primary/50 ring-1 ring-primary/20")}
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-xl font-bold">{p.nome}</h3>
                  {p.destaque && (
                    <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">Mais completo</span>
                  )}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{p.para}</p>
                <p className="mt-5 text-2xl font-bold tracking-tight">Sob consulta</p>
                <ul className="mt-5 flex-1 space-y-2 text-[15px]">
                  {p.inclui.map((i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Check className="mt-1 h-4 w-4 shrink-0 text-primary" /> {i}
                    </li>
                  ))}
                </ul>
                <a
                  href={LINK_EMAIL}
                  className={cn(
                    "mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-lg text-sm font-semibold",
                    p.destaque ? "btn-premium text-white" : "border bg-card hover:bg-muted",
                  )}
                >
                  Pedir proposta <ArrowRight className="h-4 w-4" />
                </a>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Segurança ── */}
      <section className="border-b bg-card">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 md:grid-cols-[auto_1fr] md:items-start">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ShieldCheck className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Seus dados separados e protegidos</h2>
            <p className="mt-3 max-w-3xl text-[15px] leading-relaxed text-muted-foreground">
              Cada empresa vê apenas os próprios dados, com regras aplicadas direto no banco de dados. Conexão
              criptografada, permissões por perfil, histórico de quem fez o quê e tratamento conforme a LGPD.
            </p>
            <p className="mt-3 text-sm">
              <Link to="/privacidade" className="font-semibold text-primary hover:underline">Política de Privacidade</Link>
              <span className="mx-2 text-muted-foreground">·</span>
              <Link to="/termos" className="font-semibold text-primary hover:underline">Termos de Uso</Link>
            </p>
          </div>
        </div>
      </section>

      {/* ── Contato ── */}
      <section id="contato" className="scroll-mt-16 bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-16 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl">
            <h2 className="text-3xl font-bold tracking-tight text-white">Vamos organizar a sua manutenção?</h2>
            <p className="mt-3 text-white/80">
              Conte quantos prédios ou unidades você atende e quais módulos interessam, e enviamos uma
              proposta.
            </p>
            <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-white/80">
              <span><Mail className="mr-1.5 inline h-4 w-4" />{CONTATO.email}</span>
              {CONTATO.whatsapp && <span><MessageCircle className="mr-1.5 inline h-4 w-4" />WhatsApp (61) 99566-5565</span>}
            </p>
          </div>
          <BotoesContato claro />
        </div>
      </section>

      {/* ── Rodapé ── */}
      <footer className="bg-card">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:px-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2.5">
            <img src="/icons/icon-128.png" alt="" className="h-6 w-6 object-contain" />
            <span>Atlas Control · AMRSystems</span>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Link to="/termos" className="hover:text-foreground">Termos de Uso</Link>
            <Link to="/privacidade" className="hover:text-foreground">Política de Privacidade</Link>
            <Link to="/login" className="font-semibold text-primary hover:underline">Entrar</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
