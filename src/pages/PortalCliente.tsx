import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusDot } from "@/components/ui/status-dot";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AbrirChamado, type ModoAbertura } from "@/components/portal/AbrirChamado";
import { DetalheChamado } from "@/components/portal/DetalheChamado";
import { BotaoInstalar, useInstalarApp } from "@/components/portal/pecas";
import { PainelGestor } from "@/components/portal/PainelGestor";
import { cn } from "@/lib/utils";
import {
  Home, ListChecks, UserRound, QrCode, Keyboard, PenLine, ChevronRight, LogOut, MapPin, Wrench, Search,
  CheckCircle2, Star, RefreshCw, Smartphone, Inbox, Building2, Users, Megaphone, MessageCircle,
} from "@/lib/icons";
import {
  TIPO_AVISO, avisoEmAndamento, carregarInicio, carregarMeusChamados, etapasDoChamado, iniciais, periodoDoAviso,
  primeiroNome, quandoCurto, situacaoDoChamado,
  type AvisoPredio, type InicioPortal, type MeuChamado,
} from "@/lib/portalSolicitante";

type Aba = "inicio" | "chamados" | "contrato" | "perfil";
type Tela = null | { tipo: "abrir"; modo: ModoAbertura; codigo?: string } | { tipo: "chamado"; id: string } | { tipo: "criado"; id: string };

// ─── Peças da tela ──────────────────────────────────────────────────────────

function Avatar({ nome, email, grande }: { nome?: string | null; email?: string | null; grande?: boolean }) {
  const ini = iniciais(nome, email);
  return (
    <span className={cn(
      "shrink-0 rounded-full bg-primary text-primary-foreground font-semibold flex items-center justify-center select-none",
      grande ? "h-16 w-16 text-xl" : "h-9 w-9 text-xs",
    )}>
      {ini || <UserRound className={grande ? "h-7 w-7" : "h-4 w-4"} />}
    </span>
  );
}

function OpcaoAbrir({ icone: Icone, titulo, texto, onClick, destaque }: {
  icone: typeof QrCode; titulo: string; texto: string; onClick: () => void; destaque?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "w-full rounded-xl border p-3.5 flex items-center gap-3 text-left transition-colors",
        destaque ? "bg-primary text-primary-foreground border-primary hover:bg-primary/90" : "bg-card hover:border-primary/50 hover:bg-primary/5",
      )}
    >
      <span className={cn("h-11 w-11 shrink-0 rounded-xl flex items-center justify-center", destaque ? "bg-white/15" : "bg-primary/10 text-primary")}>
        <Icone className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-[15px] leading-tight">{titulo}</span>
        <span className={cn("block text-xs mt-0.5", destaque ? "text-primary-foreground/80" : "text-muted-foreground")}>{texto}</span>
      </span>
      <ChevronRight className={cn("h-4 w-4 shrink-0", destaque ? "text-primary-foreground/70" : "text-muted-foreground")} />
    </button>
  );
}

/** Mural: avisos do prédio. Os do prédio da pessoa aparecem primeiro. */
function MuralDeAvisos({ avisos, blocoId }: { avisos: AvisoPredio[]; blocoId?: string | null }) {
  if (!avisos.length) return null;
  const ordenados = [...avisos].sort((a, b) => {
    const pa = !a.bloco_id || a.bloco_id === blocoId ? 0 : 1;
    const pb = !b.bloco_id || b.bloco_id === blocoId ? 0 : 1;
    return pa - pb || a.inicio.localeCompare(b.inicio);
  });
  return (
    <section className="rounded-2xl border bg-card p-4 sm:p-5 space-y-3">
      <h2 className="font-semibold flex items-center gap-2"><Megaphone className="h-4 w-4 text-primary" /> Avisos do prédio</h2>
      <div className="space-y-2">
        {ordenados.slice(0, 6).map((a) => {
          const agora = avisoEmAndamento(a);
          return (
            <div key={a.id} className={cn("rounded-xl border p-3", agora ? "border-amber-300 bg-amber-50/70" : "bg-muted/30")}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                <span className={cn("font-semibold uppercase tracking-wide", a.tipo === "interrupcao" ? "text-red-700" : agora ? "text-amber-800" : "text-primary")}>
                  {agora ? "Acontecendo agora" : TIPO_AVISO[a.tipo]}
                </span>
                <span className="text-muted-foreground">{periodoDoAviso(a)}</span>
              </div>
              <p className="font-medium text-sm mt-0.5">{a.titulo}</p>
              {a.mensagem && <p className="text-sm text-muted-foreground whitespace-pre-wrap">{a.mensagem}</p>}
              {(a.bloco_nome || a.ativo_nome) && (
                <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                  <MapPin className="h-3 w-3" /> {[a.bloco_nome || "Todos os prédios", a.ativo_nome].filter(Boolean).join(" · ")}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function CartaoChamado({ c, onClick }: { c: MeuChamado; onClick: () => void }) {
  const sit = situacaoDoChamado(c);
  const atual = etapasDoChamado(c).find((e) => e.estado === "atual");
  const local = [c.bloco_nome, c.sala].filter(Boolean).join(" · ");
  return (
    <button type="button" onClick={onClick} className="w-full text-left rounded-xl border bg-card p-4 hover:border-primary/40 hover:shadow-sm transition-colors">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-xs text-muted-foreground">
          <span className="font-mono">{c.codigo}</span> · {quandoCurto(c.created_at)}
          {c.acompanhando && <span className="ml-1.5 inline-flex items-center gap-1 text-primary"><Users className="h-3 w-3" /> acompanhando</span>}
        </span>
        <StatusDot tone={sit.tom} className="text-xs">{sit.rotulo}</StatusDot>
      </div>
      <p className="font-semibold text-sm leading-snug line-clamp-2">{c.descricao}</p>
      {(c.ativo_nome || local) && (
        <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1.5 min-w-0">
          {c.ativo_nome ? <Wrench className="h-3 w-3 shrink-0" /> : <MapPin className="h-3 w-3 shrink-0" />}
          <span className="truncate">{[c.ativo_nome, local].filter(Boolean).join(" · ")}</span>
        </p>
      )}
      {(c.nao_lidas ?? 0) > 0 ? (
        <p className="mt-3 pt-3 border-t text-sm font-medium text-primary flex items-center gap-1.5">
          <MessageCircle className="h-4 w-4" /> {c.nao_lidas === 1 ? "Nova mensagem da manutenção" : `${c.nao_lidas} mensagens novas da manutenção`}
        </p>
      ) : sit.podeAvaliar ? (
        <p className="mt-3 pt-3 border-t text-sm font-medium text-primary flex items-center gap-1.5">
          <Star className="h-4 w-4" /> Avaliar o atendimento
        </p>
      ) : sit.emAndamento && atual ? (
        <p className="mt-3 pt-3 border-t text-xs text-foreground flex items-start gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
          <span><b className="font-medium">{atual.titulo}</b>{atual.detalhe ? ` · ${atual.detalhe}` : ""}</span>
        </p>
      ) : null}
    </button>
  );
}

// ─── Página ─────────────────────────────────────────────────────────────────

export default function PortalCliente() {
  const { session, loading: authLoading } = useAuth();
  const [params, setParams] = useSearchParams();
  const [inicio, setInicio] = useState<InicioPortal | null>(null);
  const [chamados, setChamados] = useState<MeuChamado[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [aba, setAba] = useState<Aba>("inicio");
  const [tela, setTelaBruta] = useState<Tela>(null);
  const [filtro, setFiltro] = useState<"andamento" | "concluidos" | "todos">("andamento");
  const [busca, setBusca] = useState("");
  const { podeMostrar: podeInstalar } = useInstalarApp();

  // O botão "voltar" do celular fecha a tela aberta em vez de sair do portal
  const empilhado = useRef(false);
  const setTela = useCallback((t: Tela) => {
    if (t && !empilhado.current) { window.history.pushState({ portalTela: true }, ""); empilhado.current = true; }
    setTelaBruta(t);
    window.scrollTo({ top: 0 });
  }, []);
  const fecharTela = useCallback(() => {
    if (empilhado.current) window.history.back();
    else setTelaBruta(null);
  }, []);
  useEffect(() => {
    const aoVoltar = () => { if (empilhado.current) { empilhado.current = false; setTelaBruta(null); } };
    window.addEventListener("popstate", aoVoltar);
    return () => window.removeEventListener("popstate", aoVoltar);
  }, []);

  const recarregar = useCallback(async () => {
    if (!session?.user?.id) return;
    try {
      const [ini, lista] = await Promise.all([carregarInicio(), carregarMeusChamados()]);
      setInicio(ini);
      setChamados(lista);
      setErro(null);
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setCarregando(false);
    }
  }, [session?.user?.id]);

  useEffect(() => { recarregar(); }, [recarregar]);

  // Atualiza sozinho quando a pessoa volta para a tela e a cada minuto
  useEffect(() => {
    const aoVoltar = () => { if (document.visibilityState === "visible") recarregar(); };
    document.addEventListener("visibilitychange", aoVoltar);
    const t = window.setInterval(() => { if (document.visibilityState === "visible") recarregar(); }, 60_000);
    return () => { document.removeEventListener("visibilitychange", aoVoltar); window.clearInterval(t); };
  }, [recarregar]);

  // Links diretos: ?codigo=AC-204 (abre chamado para o equipamento) e ?chamado=C-0031
  useEffect(() => {
    if (carregando || !inicio) return;
    const cod = params.get("codigo") || params.get("ativo");
    const ch = params.get("chamado");
    if (!cod && !ch) return;
    if (cod) setTela({ tipo: "abrir", modo: "codigo", codigo: cod });
    else if (ch) {
      const achado = chamados.find((c) => c.codigo === ch || c.id === ch);
      if (achado) setTela({ tipo: "chamado", id: achado.id });
    }
    setParams({}, { replace: true });
  }, [carregando, inicio, params, chamados, setParams, setTela]);

  const emAndamento = useMemo(() => chamados.filter((c) => situacaoDoChamado(c).emAndamento), [chamados]);
  const paraAvaliar = useMemo(() => chamados.filter((c) => situacaoDoChamado(c).podeAvaliar), [chamados]);
  const listaFiltrada = useMemo(() => {
    let l = chamados;
    if (filtro === "andamento") l = l.filter((c) => situacaoDoChamado(c).emAndamento);
    if (filtro === "concluidos") l = l.filter((c) => !situacaoDoChamado(c).emAndamento);
    const q = busca.trim().toLowerCase();
    if (q) l = l.filter((c) => `${c.codigo} ${c.descricao} ${c.ativo_nome || ""} ${c.ativo_codigo || ""} ${c.sala || ""}`.toLowerCase().includes(q));
    return l;
  }, [chamados, filtro, busca]);

  if (!authLoading && !session) return <Navigate to="/login" replace />;

  const sair = async () => { await supabase.auth.signOut({ scope: "local" }); };
  const nome = inicio?.nome || "";
  const ultimo = inicio?.ultimo_local;
  const abrir = (modo: ModoAbertura) => setTela({ tipo: "abrir", modo });
  const verChamado = (id: string) => setTela({ tipo: "chamado", id });
  const chamadoAberto = tela && tela.tipo !== "abrir" ? chamados.find((c) => c.id === tela.id) : null;

  const irPara = (a: Aba) => { if (tela) fecharTela(); setAba(a); window.scrollTo({ top: 0 }); };

  // ── Conteúdo ──────────────────────────────────────────────────────────────

  let conteudo: React.ReactNode;
  if (carregando) {
    conteudo = (
      <div className="space-y-4 max-w-xl mx-auto">
        <Skeleton className="h-16 w-2/3" />
        <Skeleton className="h-56 w-full rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    );
  } else if (erro || !inicio) {
    conteudo = (
      <div className="max-w-md mx-auto rounded-2xl border bg-card p-6 text-center space-y-3">
        <p className="font-semibold">Não foi possível abrir o portal</p>
        <p className="text-sm text-muted-foreground">{erro || "Tente de novo em instantes."}</p>
        <div className="flex justify-center gap-2">
          <Button variant="outline" onClick={() => { setCarregando(true); recarregar(); }} className="gap-2"><RefreshCw className="h-4 w-4" /> Tentar de novo</Button>
          <Button variant="ghost" onClick={sair}>Sair</Button>
        </div>
      </div>
    );
  } else if (tela?.tipo === "abrir") {
    conteudo = (
      <AbrirChamado
        key={`${tela.modo}-${tela.codigo || ""}`}
        inicio={inicio}
        modoInicial={tela.modo}
        codigoInicial={tela.codigo}
        onVoltar={fecharTela}
        onCriado={async (id) => { await recarregar(); setTela({ tipo: "criado", id }); }}
        onAbrirExistente={(codigo) => {
          const achado = chamados.find((c) => c.codigo === codigo);
          if (achado) setTela({ tipo: "chamado", id: achado.id });
        }}
        onEntrou={async (id) => { await recarregar(); setTela({ tipo: "chamado", id }); }}
      />
    );
  } else if (tela?.tipo === "criado") {
    conteudo = (
      <div className="max-w-md mx-auto rounded-2xl border bg-card p-6 sm:p-8 text-center space-y-4">
        <span className="mx-auto h-16 w-16 rounded-full bg-emerald-600 text-white flex items-center justify-center">
          <CheckCircle2 className="h-8 w-8" />
        </span>
        <div>
          <h1 className="text-xl font-bold">Chamado {chamadoAberto?.codigo || ""} aberto!</h1>
          <p className="text-sm text-muted-foreground mt-1">A equipe de manutenção já recebeu. Você acompanha cada etapa por aqui.</p>
        </div>
        <div className="flex flex-col gap-2">
          {chamadoAberto && <Button className="h-11" onClick={() => setTela({ tipo: "chamado", id: chamadoAberto.id })}>Acompanhar o chamado</Button>}
          <Button variant="outline" className="h-11" onClick={fecharTela}>Voltar ao início</Button>
        </div>
      </div>
    );
  } else if (tela?.tipo === "chamado" && chamadoAberto) {
    conteudo = <DetalheChamado key={chamadoAberto.id} c={chamadoAberto} onVoltar={fecharTela} onAtualizar={recarregar} />;
  } else if (aba === "chamados") {
    conteudo = (
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">Meus chamados</h1>
            <p className="text-sm text-muted-foreground">{chamados.length} no total · {emAndamento.length} em andamento</p>
          </div>
          <Button size="sm" className="gap-1.5 hidden sm:inline-flex" onClick={() => abrir("codigo")}>Novo chamado</Button>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex gap-1 bg-muted p-1 rounded-lg w-fit">
            {([["andamento", "Em andamento"], ["concluidos", "Encerrados"], ["todos", "Todos"]] as const).map(([k, r]) => (
              <button key={k} onClick={() => setFiltro(k)}
                className={cn("px-3 h-8 rounded-md text-sm font-medium", filtro === k ? "bg-card shadow-sm text-primary" : "text-muted-foreground")}>
                {r}
              </button>
            ))}
          </div>
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por código, equipamento ou sala"
              className="w-full h-10 pl-9 pr-3 rounded-lg border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring/30" />
          </div>
        </div>
        {listaFiltrada.length === 0 ? (
          <div className="rounded-2xl border bg-card py-12 px-4 text-center">
            <Inbox className="h-9 w-9 mx-auto text-muted-foreground/50 mb-2" />
            <p className="font-medium">Nenhum chamado aqui</p>
            <p className="text-sm text-muted-foreground">Mude o filtro ou abra um novo chamado.</p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {listaFiltrada.map((c) => <CartaoChamado key={c.id} c={c} onClick={() => verChamado(c.id)} />)}
          </div>
        )}
      </div>
    );
  } else if (aba === "contrato" && inicio.contratos_gestor?.length) {
    conteudo = <PainelGestor contratos={inicio.contratos_gestor} />;
  } else if (aba === "contrato" && inicio.eh_admin) {
    // Administrador sem nenhum contrato ativo cadastrado
    conteudo = (
      <div className="max-w-md mx-auto rounded-2xl border bg-card p-6 text-center space-y-3">
        <Building2 className="h-10 w-10 mx-auto text-muted-foreground/60" />
        <h1 className="text-lg font-bold">Nenhum contrato ativo</h1>
        <p className="text-sm text-muted-foreground">
          O painel do contrato mostra orçamentos, documentos, medições e as pessoas que abrem chamados de cada cliente.
          Cadastre um contrato em <b>Medição Mensal</b> para ele aparecer aqui.
        </p>
        <Button className="h-11 w-full" onClick={() => { window.location.href = "/medicao"; }}>Ir para Medição Mensal</Button>
      </div>
    );
  } else if (aba === "perfil") {
    conteudo = (
      <div className="max-w-md mx-auto space-y-4">
        <div className="rounded-2xl border bg-card p-5 flex items-center gap-4">
          <Avatar nome={nome} email={inicio.email} grande />
          <div className="min-w-0">
            <p className="font-bold text-lg leading-tight truncate">{nome}</p>
            {inicio.email && <p className="text-sm text-muted-foreground truncate">{inicio.email}</p>}
            {inicio.empresa?.nome && <p className="text-xs text-muted-foreground mt-0.5">{inicio.empresa.nome}</p>}
          </div>
        </div>
        {ultimo && (ultimo.bloco_nome || ultimo.sala) && (
          <div className="rounded-2xl border bg-card p-4 text-sm">
            <p className="font-medium mb-1">Local usado por último</p>
            <p className="text-muted-foreground">{[ultimo.bloco_nome, ultimo.andar, ultimo.sala].filter(Boolean).join(" · ")}</p>
            <p className="text-xs text-muted-foreground mt-1">Ele já vem preenchido nos próximos chamados. Dá para trocar na hora.</p>
          </div>
        )}
        <div className="rounded-2xl border bg-card p-4 space-y-2 text-sm">
          <p className="font-medium">Como funciona</p>
          <ol className="list-decimal pl-5 space-y-1 text-muted-foreground">
            <li>Escaneie o QR Code do equipamento ou digite o código da etiqueta.</li>
            <li>Diga o que está acontecendo e tire uma foto.</li>
            <li>Acompanhe aqui: análise, técnico, conclusão — e avalie no fim.</li>
          </ol>
        </div>
        <BotaoInstalar className="w-full h-11" />
        <Button variant="outline" className="w-full h-11 gap-2" onClick={sair}><LogOut className="h-4 w-4" /> Sair</Button>
      </div>
    );
  } else {
    conteudo = (
      <div className="max-w-5xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Olá{primeiroNome(nome, inicio.email) ? `, ${primeiroNome(nome, inicio.email)}` : ""}</h1>
          <p className="text-sm text-muted-foreground">
            {ultimo && (ultimo.bloco_nome || ultimo.sala)
              ? [ultimo.bloco_nome, ultimo.andar, ultimo.sala].filter(Boolean).join(" · ")
              : "Precisa de manutenção? Abra um chamado em menos de um minuto."}
          </p>
        </div>

        {(inicio.contratos_gestor?.length ?? 0) > 0 && (
          <button type="button" onClick={() => irPara("contrato")}
            className="w-full rounded-xl border bg-card p-3.5 flex items-center gap-3 text-left hover:border-primary/40">
            <span className="h-10 w-10 shrink-0 rounded-full bg-primary/10 text-primary flex items-center justify-center"><Building2 className="h-5 w-5" /></span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold">Painel do contrato</span>
              <span className="block text-xs text-muted-foreground truncate">
                {inicio.contratos_gestor!.map((c) => `${c.cliente_nome} · ${c.numero}`).join(" | ")} — orçamentos, documentos, medições e pessoas
              </span>
            </span>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </button>
        )}

        <MuralDeAvisos avisos={inicio.avisos || []} blocoId={ultimo?.bloco_id} />

        {paraAvaliar.length > 0 && (
          <button type="button" onClick={() => verChamado(paraAvaliar[0].id)}
            className="w-full rounded-xl border-2 border-primary/30 bg-primary/5 p-3.5 flex items-center gap-3 text-left">
            <span className="h-10 w-10 shrink-0 rounded-full bg-amber-400/20 text-amber-600 flex items-center justify-center"><Star className="h-5 w-5" /></span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold">Serviço concluído — como foi?</span>
              <span className="block text-xs text-muted-foreground truncate">{paraAvaliar[0].codigo} · {paraAvaliar[0].descricao}</span>
            </span>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </button>
        )}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-start">
          <section className="rounded-2xl border bg-card p-4 sm:p-5 space-y-3">
            <div>
              <h2 className="font-semibold text-lg">Abrir um chamado</h2>
              <p className="text-sm text-muted-foreground">Como você quer identificar o problema?</p>
            </div>
            <OpcaoAbrir destaque icone={QrCode} titulo="Escanear o QR Code" texto="Aponte a câmera para a etiqueta do equipamento" onClick={() => abrir("qr")} />
            <OpcaoAbrir icone={Keyboard} titulo="Digitar o código" texto="Está na etiqueta, por exemplo AC-204" onClick={() => abrir("codigo")} />
            <OpcaoAbrir icone={PenLine} titulo="Não é um equipamento" texto="Vazamento, iluminação, porta, limpeza…" onClick={() => abrir("livre")} />
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-lg">Seus chamados</h2>
              {chamados.length > 0 && (
                <button className="text-sm font-medium text-primary hover:underline" onClick={() => { setFiltro("todos"); irPara("chamados"); }}>Ver todos</button>
              )}
            </div>
            {chamados.length === 0 ? (
              <div className="rounded-2xl border border-dashed bg-card/60 py-10 px-4 text-center">
                <Inbox className="h-9 w-9 mx-auto text-muted-foreground/50 mb-2" />
                <p className="font-medium">Você ainda não abriu chamados</p>
                <p className="text-sm text-muted-foreground">Quando abrir, acompanha cada etapa por aqui.</p>
              </div>
            ) : emAndamento.length === 0 ? (
              <>
                <p className="text-sm text-muted-foreground">Nada em andamento agora. Os últimos:</p>
                {chamados.slice(0, 3).map((c) => <CartaoChamado key={c.id} c={c} onClick={() => verChamado(c.id)} />)}
              </>
            ) : (
              emAndamento.slice(0, 4).map((c) => <CartaoChamado key={c.id} c={c} onClick={() => verChamado(c.id)} />)
            )}
          </section>
        </div>

        {podeInstalar && (
          <div className="rounded-2xl border bg-card p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <span className="h-10 w-10 shrink-0 rounded-full bg-primary/10 text-primary flex items-center justify-center"><Smartphone className="h-5 w-5" /></span>
            <div className="flex-1">
              <p className="font-medium text-sm">Tenha o portal na tela do celular</p>
              <p className="text-xs text-muted-foreground">Abre com um toque, como um aplicativo.</p>
            </div>
            <BotaoInstalar />
          </div>
        )}
      </div>
    );
  }

  const ehGestor = (inicio?.contratos_gestor?.length ?? 0) > 0 || !!inicio?.eh_admin;
  const abas: { k: Aba; rotulo: string; icone: typeof Home; selo?: number }[] = [
    { k: "inicio", rotulo: "Início", icone: Home },
    { k: "chamados", rotulo: "Chamados", icone: ListChecks, selo: emAndamento.length || undefined },
    ...(ehGestor ? [{ k: "contrato" as Aba, rotulo: "Contrato", icone: Building2 }] : []),
    { k: "perfil", rotulo: "Perfil", icone: UserRound },
  ];
  const abaAtiva = tela ? (tela.tipo === "chamado" ? "chamados" : "inicio") : aba;

  return (
    <div className="min-h-screen bg-muted/40 text-foreground">
      <header className="bg-card border-b sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button className="flex items-center gap-2.5 min-w-0" onClick={() => irPara("inicio")}>
            {inicio?.empresa?.logo_url
              ? <img src={inicio.empresa.logo_url} alt="" className="h-9 w-9 rounded-lg object-contain bg-white border shrink-0" />
              : <img src="/icons/icon-128.png" alt="" className="h-9 w-9 object-contain shrink-0" />}
            <span className="min-w-0 text-left">
              <span className="block font-bold leading-tight truncate">{inicio?.empresa?.nome || "Atlas Control"}</span>
              <span className="block text-xs text-muted-foreground leading-tight">Portal de chamados</span>
            </span>
          </button>

          <nav className="hidden sm:flex items-center gap-1">
            {abas.filter((a) => a.k !== "perfil").map((a) => (
              <button key={a.k} onClick={() => irPara(a.k)}
                className={cn("px-3 h-9 rounded-md text-sm font-medium flex items-center gap-1.5",
                  abaAtiva === a.k ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground")}>
                {a.rotulo}
                {a.selo ? <span className="min-w-5 h-5 px-1 rounded-full bg-primary text-primary-foreground text-[11px] flex items-center justify-center">{a.selo}</span> : null}
              </button>
            ))}
          </nav>

          <DropdownMenu>
            <DropdownMenuTrigger className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Menu da conta">
              <Avatar nome={nome} email={inicio?.email ?? session?.user?.email} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel className="font-normal">
                <p className="font-semibold truncate">{nome || session?.user?.email}</p>
                {inicio?.email && <p className="text-xs text-muted-foreground truncate">{inicio.email}</p>}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => irPara("perfil")}><UserRound className="h-4 w-4 mr-2" /> Meu perfil</DropdownMenuItem>
              <DropdownMenuItem onClick={() => recarregar()}><RefreshCw className="h-4 w-4 mr-2" /> Atualizar</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={sair}><LogOut className="h-4 w-4 mr-2" /> Sair</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <main className="px-4 sm:px-6 pt-5 sm:pt-8 pb-28 sm:pb-12">{conteudo}</main>

      {/* Barra de baixo no celular */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-20 bg-card border-t pb-[env(safe-area-inset-bottom)]">
        <div className={cn("grid", abas.length === 4 ? "grid-cols-4" : "grid-cols-3")}>
          {abas.map((a) => (
            <button key={a.k} onClick={() => irPara(a.k)}
              className={cn("h-16 flex flex-col items-center justify-center gap-1 text-xs font-medium relative",
                abaAtiva === a.k ? "text-primary" : "text-muted-foreground")}>
              <a.icone className="h-5 w-5" />
              {a.rotulo}
              {a.selo ? <span className="absolute top-2 left-[calc(50%+6px)] min-w-4 h-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] flex items-center justify-center">{a.selo}</span> : null}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
