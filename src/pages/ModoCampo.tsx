import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useSegundaEtapa } from "@/hooks/use-segunda-etapa";
import { useProtecaoSessao } from "@/hooks/use-protecao-sessao";
import { TelaSegundaEtapa } from "@/components/seguranca/SegundaEtapa";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import {
  AlertTriangle, ArrowLeft, Camera, CheckCircle2, ChevronRight, Clock, CloudUpload, MapPin,
  MessageSquare, Package, Pause, Play, RefreshCw, Trash2, Wifi, WifiOff, Wrench,
} from "@/lib/icons";
import {
  AcaoCampo, CampoAtividade, CampoItemCatalogo, CampoOS, ItemFila, LIMITE_COMENTARIO, MomentoFoto, PacoteCampo,
  aplicarFila, dataLocal, descreverAcao, ehMinhaAtividade, formatarDuracao, motivoParaNaoFinalizar,
  normalizarNome, novoId, resumoFila, segundosAtividade, situacaoCronometro, textoFila, usuarioDaSessaoGuardada,
} from "@/lib/modoCampo";
import {
  EVENTO_FILA_CAMPO, adicionarNaFila, atualizarItem, baixarPacote, enviarFila, lerFila, lerFoto, lerPacote,
  reduzirFoto, removerItem,
} from "@/lib/modoCampoArmazenamento";

function useOnline() {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine !== false));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  return online;
}

const fmtData = (d: string | null) => {
  if (!d) return null;
  const [a, m, dia] = d.slice(0, 10).split("-");
  return dia && m && a ? `${dia}/${m}/${a}` : null;
};
const fmtHora = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
};

const COR_PRIORIDADE: Record<string, string> = {
  urgente: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
  alta: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200",
  media: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  baixa: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
};

function Secao({ titulo, icone: Icone, children, extra }: { titulo: string; icone: any; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border bg-card p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-2">
        <Icone className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold">{titulo}</h2>
        {extra && <div className="ml-auto">{extra}</div>}
      </div>
      {children}
    </section>
  );
}

function Pendente() {
  return (
    <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-200">
      <Clock className="h-3 w-3" /> aguardando envio
    </span>
  );
}

function FotoGuardada({ id, momento }: { id: string; momento: MomentoFoto }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    let criada: string | null = null;
    lerFoto(id).then((b) => {
      if (!b || !vivo) return;
      criada = URL.createObjectURL(b);
      setUrl(criada);
    }).catch(() => null);
    return () => { vivo = false; if (criada) URL.revokeObjectURL(criada); };
  }, [id]);
  return (
    <div className="relative h-20 w-20 overflow-hidden rounded-lg border bg-muted">
      {url && <img src={url} alt={`Foto de ${momento}`} className="h-full w-full object-cover" />}
      <span className="absolute bottom-0 left-0 right-0 bg-black/55 px-1 text-center text-[10px] text-white">{momento}</span>
    </div>
  );
}

function LinhaAtividade({
  atividade, agora, podeControlar, onAcao,
}: { atividade: CampoAtividade; agora: number; podeControlar: boolean; onAcao: (acao: "iniciar" | "pausar" | "concluir") => void }) {
  const sit = situacaoCronometro(atividade);
  const segundos = segundosAtividade(atividade, agora);
  return (
    <div className="rounded-xl border p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium leading-snug">{atividade.nome || "Atividade"}</p>
          {atividade.responsavel && <p className="truncate text-xs text-muted-foreground">{atividade.responsavel}</p>}
        </div>
        <div className="text-right">
          <p className={`font-mono text-base font-semibold tabular-nums ${sit === "rodando" ? "text-primary" : ""}`}>{formatarDuracao(segundos)}</p>
          <p className="text-[11px] text-muted-foreground">
            {sit === "rodando" ? "Em execução" : sit === "pausada" ? "Pausada" : sit === "concluida" ? "Concluída" : atividade.status || "Não iniciada"}
          </p>
        </div>
      </div>
      {podeControlar && sit !== "concluida" && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {sit === "rodando" ? (
            <Button variant="outline" className="h-11" onClick={() => onAcao("pausar")}><Pause className="mr-1.5 h-4 w-4" /> Pausar</Button>
          ) : (
            <Button variant="outline" className="h-11" onClick={() => onAcao("iniciar")}><Play className="mr-1.5 h-4 w-4" /> {sit === "pausada" ? "Retomar" : "Iniciar"}</Button>
          )}
          <Button className="h-11" onClick={() => onAcao("concluir")}><CheckCircle2 className="mr-1.5 h-4 w-4" /> Concluir</Button>
        </div>
      )}
      {!podeControlar && sit !== "concluida" && (
        <p className="mt-2 text-[11px] text-muted-foreground">Só o responsável pela atividade controla o cronômetro.</p>
      )}
    </div>
  );
}

function LancarMaterial({ catalogo, onLancar }: { catalogo: CampoItemCatalogo[]; onLancar: (item: CampoItemCatalogo, qtd: number) => void }) {
  const [busca, setBusca] = useState("");
  const [escolhido, setEscolhido] = useState<CampoItemCatalogo | null>(null);
  const [qtd, setQtd] = useState("1");
  const resultados = useMemo(() => {
    const termo = normalizarNome(busca);
    if (!termo || escolhido) return [];
    return catalogo.filter((c) => normalizarNome(`${c.codigo || ""} ${c.descricao}`).includes(termo)).slice(0, 8);
  }, [busca, catalogo, escolhido]);

  const lancar = () => {
    const n = Number(String(qtd).replace(",", "."));
    if (!escolhido) { toast({ title: "Escolha um material da lista", variant: "destructive" }); return; }
    if (!Number.isFinite(n) || n <= 0) { toast({ title: "Informe uma quantidade maior que zero", variant: "destructive" }); return; }
    onLancar(escolhido, n);
    setEscolhido(null); setBusca(""); setQtd("1");
  };

  if (catalogo.length === 0) {
    return <p className="text-xs text-muted-foreground">Nenhum material cadastrado no catálogo da empresa.</p>;
  }
  return (
    <div className="space-y-2">
      {escolhido ? (
        <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
          <span className="min-w-0 flex-1 truncate">{escolhido.descricao}</span>
          <button className="text-xs text-primary underline" onClick={() => { setEscolhido(null); setBusca(""); }}>trocar</button>
        </div>
      ) : (
        <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar material ou serviço" className="h-11" />
      )}
      {resultados.length > 0 && (
        <ul className="max-h-56 overflow-y-auto rounded-lg border">
          {resultados.map((c) => (
            <li key={c.id}>
              <button className="w-full px-3 py-2.5 text-left text-sm hover:bg-muted" onClick={() => { setEscolhido(c); setBusca(c.descricao); }}>
                {c.descricao}
                <span className="block text-[11px] text-muted-foreground">{[c.codigo, c.unidade, c.categoria].filter(Boolean).join(" · ")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <Input value={qtd} onChange={(e) => setQtd(e.target.value)} inputMode="decimal" className="h-11 w-24" aria-label="Quantidade" />
        <span className="self-center text-sm text-muted-foreground">{escolhido?.unidade || "un"}</span>
        <Button className="ml-auto h-11" onClick={lancar}>Lançar</Button>
      </div>
    </div>
  );
}

export default function ModoCampo() {
  const { session, loading } = useAuth();
  const online = useOnline();
  const [params, setParams] = useSearchParams();
  const osAbertaId = params.get("os");

  // Sem internet a sessão pode não carregar (o acesso expira e não dá para renovar):
  // vale a pessoa que continua conectada neste aparelho
  const userId = session?.user?.id ?? (loading ? null : usuarioDaSessaoGuardada(localStorage));
  const segundaEtapa = useSegundaEtapa(session?.user?.id, session?.user?.email);
  useProtecaoSessao(!!session && segundaEtapa.estado === "ok", session);

  const [pacoteBase, setPacoteBase] = useState<PacoteCampo | null>(null);
  const [fila, setFila] = useState<ItemFila[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [baixando, setBaixando] = useState(false);
  const [erroBaixar, setErroBaixar] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [precisaEntrar, setPrecisaEntrar] = useState(false);
  const [confirmarFinalizar, setConfirmarFinalizar] = useState<CampoOS | null>(null);
  const [comentario, setComentario] = useState("");
  const [agora, setAgora] = useState(Date.now());
  const fotoRef = useRef<HTMLInputElement>(null);
  const momentoFoto = useRef<MomentoFoto>("antes");

  const recarregarLocal = useCallback(async () => {
    if (!userId) return;
    try {
      const [p, f] = await Promise.all([lerPacote(userId), lerFila(userId)]);
      setPacoteBase(p);
      setFila(f);
    } catch (e: any) {
      toast({ title: "Não foi possível ler os dados guardados", description: e?.message, variant: "destructive" });
    } finally {
      setCarregado(true);
    }
  }, [userId]);

  const sincronizar = useCallback(async (avisar: boolean) => {
    if (!userId || !session || session.user.id !== userId) return;
    setEnviando(true);
    try {
      const r = await enviarFila(userId);
      setPrecisaEntrar(r.precisaEntrar);
      r.mensagens.forEach((m) => toast({ title: m }));
      if (r.recusados > 0) {
        toast({
          title: r.recusados === 1 ? "1 alteração não foi aceita" : `${r.recusados} alterações não foram aceitas`,
          description: "Veja o motivo no topo da tela.",
          variant: "destructive",
        });
      }
      // Quando algo foi enviado, o envio já trouxe as O.S. atualizadas
      if (!r.semInternet && !r.precisaEntrar && r.enviados === 0 && r.recusados === 0) {
        setBaixando(true);
        try {
          await baixarPacote(userId);
          setErroBaixar(null);
        } catch (e: any) {
          setErroBaixar(e?.message || "Erro ao buscar as O.S.");
        } finally {
          setBaixando(false);
        }
      }
      if (avisar && r.enviados > 0 && r.recusados === 0 && r.mensagens.length === 0) toast({ title: "Tudo enviado" });
      await recarregarLocal();
    } finally {
      setEnviando(false);
    }
  }, [userId, session, recarregarLocal]);

  // Primeiro: mostra o que está guardado. Depois, com internet, envia a fila e atualiza.
  useEffect(() => { void recarregarLocal(); }, [recarregarLocal]);
  const sincronizouAoAbrir = useRef(false);
  useEffect(() => {
    if (!carregado || !online || !session || segundaEtapa.estado !== "ok" || sincronizouAoAbrir.current) return;
    sincronizouAoAbrir.current = true;
    void sincronizar(false);
  }, [carregado, online, session, segundaEtapa.estado, sincronizar]);

  // Sinal voltou: envia sozinho. E a cada minuto, se ainda tiver algo esperando.
  const pendentes = resumoFila(fila).pendentes;
  useEffect(() => {
    if (online && pendentes > 0 && session) void sincronizar(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);
  useEffect(() => {
    if (!online || pendentes === 0) return;
    const t = setInterval(() => { void sincronizar(false); }, 60_000);
    return () => clearInterval(t);
  }, [online, pendentes, sincronizar]);
  useEffect(() => {
    const h = () => { void recarregarLocal(); };
    window.addEventListener(EVENTO_FILA_CAMPO, h);
    return () => window.removeEventListener(EVENTO_FILA_CAMPO, h);
  }, [recarregarLocal]);

  const pacote = useMemo(() => (pacoteBase ? aplicarFila(pacoteBase, fila) : null), [pacoteBase, fila]);
  const os = pacote?.ordens.find((o) => o.id === osAbertaId) ?? null;
  const errosFila = fila.filter((i) => i.situacao === "erro");

  const algumaRodando = !!os?.atividades.some((a) => a.timer_status === "running")
    || (!os && !!pacote?.ordens.some((o) => o.atividades.some((a) => a.timer_status === "running")));
  useEffect(() => {
    if (!algumaRodando) return;
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [algumaRodando]);

  const registrar = async (acao: AcaoCampo, foto?: Blob) => {
    if (!userId) return;
    const item: ItemFila = { id: novoId(), userId, criadoEm: new Date().toISOString(), acao, situacao: "pendente" };
    try {
      await adicionarNaFila(item, foto);
      setAgora(Date.now());
      await recarregarLocal();
      if (online && session) void sincronizar(false);
    } catch (e: any) {
      toast({ title: "Não foi possível guardar no aparelho", description: e?.message, variant: "destructive" });
    }
  };

  const abrirFoto = (momento: MomentoFoto) => {
    momentoFoto.current = momento;
    fotoRef.current?.click();
  };
  const fotoEscolhida = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (!arquivo || !os) return;
    if (!arquivo.type.startsWith("image/")) {
      toast({ title: "Escolha uma foto", variant: "destructive" });
      return;
    }
    const reduzida = await reduzirFoto(arquivo);
    await registrar({ tipo: "foto", osId: os.id, momento: momentoFoto.current }, reduzida);
    toast({ title: `Foto de ${momentoFoto.current} guardada` });
  };

  const comentar = async () => {
    const texto = comentario.trim();
    if (!texto || !os) return;
    await registrar({ tipo: "comentario", osId: os.id, texto: texto.slice(0, LIMITE_COMENTARIO) });
    setComentario("");
  };

  const pedirFinalizacao = (alvo: CampoOS) => {
    const motivo = motivoParaNaoFinalizar(alvo);
    if (motivo) { toast({ title: "Ainda não dá para finalizar", description: motivo, variant: "destructive" }); return; }
    setConfirmarFinalizar(alvo);
  };

  const tentarDeNovo = async (item: ItemFila) => {
    await atualizarItem({ ...item, situacao: "pendente", erro: undefined });
    await recarregarLocal();
    if (online && session) void sincronizar(true);
  };
  const descartar = async (item: ItemFila) => {
    await removerItem(item.id);
    await recarregarLocal();
  };

  // ── Estados de tela ──
  if (loading) return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Carregando...</div>;
  if (!userId) return <Navigate to="/login?voltar=/campo" replace />;
  if (session && online && (segundaEtapa.estado === "codigo" || segundaEtapa.estado === "cadastrar")) {
    return <TelaSegundaEtapa modo={segundaEtapa.estado} fatorId={segundaEtapa.fatorId} email={session.user.email} />;
  }

  const textoTopo = textoFila(pendentes);

  return (
    <div className="min-h-screen bg-muted/30 pb-16">
      <input ref={fotoRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={fotoEscolhida} />

      {/* Topo fixo: conexão e fila */}
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-3">
          {os ? (
            <Button variant="ghost" size="icon" aria-label="Voltar para a lista" onClick={() => setParams({})}><ArrowLeft className="h-5 w-5" /></Button>
          ) : (
            <Button variant="ghost" size="icon" aria-label="Sair do Modo campo" asChild><Link to="/minhas-ordens-servico"><ArrowLeft className="h-5 w-5" /></Link></Button>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{os ? (os.codigo_os || "O.S.") : "Modo campo"}</p>
            <p className="truncate text-xs text-muted-foreground">{pacote ? `Atualizado em ${fmtHora(pacote.gerado_em)}` : "Suas O.S. guardadas no celular"}</p>
          </div>
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${online ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200"}`}>
            {online ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {online ? "Com internet" : "Sem internet"}
          </span>
        </div>
        <div className={`border-t ${pendentes > 0 ? "bg-amber-50 dark:bg-amber-950/40" : "bg-emerald-50/60 dark:bg-emerald-950/30"}`}>
          <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-2 text-sm">
            {pendentes > 0 ? <CloudUpload className="h-4 w-4 text-amber-700" /> : <CheckCircle2 className="h-4 w-4 text-emerald-700" />}
            <span className="flex-1">{enviando ? "Enviando..." : textoTopo}</span>
            <Button size="sm" variant="outline" className="h-8" disabled={!online || enviando || baixando || !session}
              onClick={() => void sincronizar(true)}>
              <RefreshCw className={`mr-1 h-3.5 w-3.5 ${enviando || baixando ? "animate-spin" : ""}`} />
              {pendentes > 0 ? "Enviar agora" : "Atualizar"}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-3 px-4 pt-4">
        {precisaEntrar && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
            <p className="font-medium">Entre de novo para enviar suas alterações.</p>
            <p className="mt-1">Elas continuam guardadas no celular e são enviadas assim que você entrar.</p>
            <Button className="mt-3" asChild><Link to="/login?voltar=/campo">Entrar</Link></Button>
          </div>
        )}

        {errosFila.length > 0 && (
          <div className="rounded-2xl border border-destructive/40 bg-destructive/5 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-destructive"><AlertTriangle className="h-4 w-4" /> Não foi possível enviar</p>
            <ul className="mt-2 space-y-3">
              {errosFila.map((item) => (
                <li key={item.id} className="text-sm">
                  <p className="font-medium">{descreverAcao(item.acao, pacoteBase)}</p>
                  <p className="text-xs text-muted-foreground">{item.erro}</p>
                  <div className="mt-1.5 flex gap-2">
                    <Button size="sm" variant="outline" className="h-8" onClick={() => void tentarDeNovo(item)}>Tentar de novo</Button>
                    <Button size="sm" variant="ghost" className="h-8 text-destructive" onClick={() => void descartar(item)}><Trash2 className="mr-1 h-3.5 w-3.5" /> Descartar</Button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {!carregado ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Carregando...</p>
        ) : !pacote ? (
          <div className="rounded-2xl border bg-card p-6 text-center text-sm">
            {online ? (
              baixando || !erroBaixar ? <p className="text-muted-foreground">Guardando suas O.S. no celular...</p> : (
                <>
                  <p className="font-medium">Não foi possível buscar suas O.S.</p>
                  <p className="mt-1 text-xs text-muted-foreground">{erroBaixar}</p>
                  <Button className="mt-3" onClick={() => void sincronizar(true)}>Tentar de novo</Button>
                </>
              )
            ) : (
              <>
                <WifiOff className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
                <p className="font-medium">Sem internet e ainda sem O.S. guardadas</p>
                <p className="mt-1 text-muted-foreground">Abra o Modo campo uma vez com internet (por exemplo, antes de sair para o serviço). As suas O.S. ficam guardadas no celular.</p>
              </>
            )}
          </div>
        ) : osAbertaId && !os ? (
          <div className="rounded-2xl border bg-card p-6 text-center text-sm">
            <p className="font-medium">Esta O.S. não está mais na sua lista.</p>
            <p className="mt-1 text-muted-foreground">Ela pode ter sido concluída, arquivada ou passada para outra pessoa.</p>
            <Button className="mt-3" variant="outline" onClick={() => setParams({})}>Ver minhas O.S.</Button>
          </div>
        ) : os ? (
          <DetalheOS
            os={os}
            pacote={pacote}
            agora={agora}
            comentario={comentario}
            setComentario={setComentario}
            onCronometro={(atividadeId, acao) => void registrar({ tipo: "cronometro", osId: os.id, atividadeId, acao })}
            onFoto={abrirFoto}
            onMaterial={(item, qtd) => void registrar({
              tipo: "material", osId: os.id, material_id: item.id, nome_material: item.descricao,
              quantidade: qtd, unidade: item.unidade || "un", custo_unitario: Number(item.valor_unitario || 0),
            })}
            onComentar={() => void comentar()}
            onFinalizar={() => pedirFinalizacao(os)}
          />
        ) : (
          <>
            <p className="px-1 text-xs text-muted-foreground">
              {pacote.ordens.length === 0
                ? "Nenhuma O.S. aberta com você agora."
                : `${pacote.ordens.length} O.S. aberta${pacote.ordens.length > 1 ? "s" : ""} com você. Funciona mesmo sem sinal.`}
            </p>
            {pacote.ordens.map((o) => {
              const pendentesOs = fila.filter((i) => i.situacao === "pendente" && i.acao.osId === o.id).length;
              const rodando = o.atividades.some((a) => a.timer_status === "running");
              return (
                <button key={o.id} onClick={() => { setParams({ os: o.id }); window.scrollTo(0, 0); }}
                  className="w-full rounded-2xl border bg-card p-4 text-left shadow-sm transition active:scale-[0.99]">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-primary">{o.codigo_os || "O.S."}</span>
                        {o.prioridade && (
                          <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${COR_PRIORIDADE[normalizarNome(o.prioridade)] || COR_PRIORIDADE.baixa}`}>{o.prioridade}</span>
                        )}
                        {rodando && <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">cronômetro ligado</span>}
                        {o.finalizacaoPendente && <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">finalização guardada</span>}
                      </div>
                      <p className="mt-1 font-medium leading-snug">{o.titulo || "Sem título"}</p>
                      {o.local && <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3" />{o.local}</p>}
                      <p className="mt-1 text-xs text-muted-foreground">
                        {o.status || "Aberta"}{fmtData(o.prazo) ? ` · prazo ${fmtData(o.prazo)}` : ""}
                        {pendentesOs > 0 ? ` · ${pendentesOs} esperando envio` : ""}
                      </p>
                    </div>
                    <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-muted-foreground" />
                  </div>
                </button>
              );
            })}
          </>
        )}
      </main>

      <AlertDialog open={!!confirmarFinalizar} onOpenChange={(v) => { if (!v) setConfirmarFinalizar(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Finalizar a {confirmarFinalizar?.codigo_os || "O.S."}?</AlertDialogTitle>
            <AlertDialogDescription>
              {online
                ? "A finalização é enviada agora. O sistema confere orçamento, estoque e fotos antes de concluir."
                : "Você está sem internet: a finalização fica guardada no celular e é enviada quando o sinal voltar. Nessa hora o sistema confere orçamento, estoque e fotos e avisa se algo impedir."}
            </AlertDialogDescription>
            {confirmarFinalizar?.atividades.some((a) => a.timer_status === "running") && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
                O cronômetro de "{confirmarFinalizar.atividades.find((a) => a.timer_status === "running")?.nome}" ainda está ligado.
                Pause ou conclua a atividade antes, para as horas trabalhadas ficarem certas.
              </p>
            )}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              const alvo = confirmarFinalizar;
              setConfirmarFinalizar(null);
              if (alvo) void registrar({ tipo: "finalizar", osId: alvo.id, data: dataLocal() });
            }}>Finalizar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function DetalheOS({
  os, pacote, agora, comentario, setComentario, onCronometro, onFoto, onMaterial, onComentar, onFinalizar,
}: {
  os: CampoOS;
  pacote: PacoteCampo;
  agora: number;
  comentario: string;
  setComentario: (v: string) => void;
  onCronometro: (atividadeId: string, acao: "iniciar" | "pausar" | "concluir") => void;
  onFoto: (m: MomentoFoto) => void;
  onMaterial: (item: CampoItemCatalogo, qtd: number) => void;
  onComentar: () => void;
  onFinalizar: () => void;
}) {
  const meuNome = pacote.perfil.nome;
  return (
    <div className="space-y-3">
      <section className="rounded-2xl border bg-card p-4 shadow-sm">
        <p className="text-lg font-semibold leading-snug">{os.titulo || "Sem título"}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {os.status || "Aberta"}{os.prioridade ? ` · prioridade ${os.prioridade}` : ""}{fmtData(os.prazo) ? ` · prazo ${fmtData(os.prazo)}` : ""}
        </p>
        {os.local && <p className="mt-2 flex items-center gap-1.5 text-sm"><MapPin className="h-4 w-4 text-muted-foreground" />{os.local}</p>}
        {os.equipamento && <p className="mt-1 flex items-center gap-1.5 text-sm"><Wrench className="h-4 w-4 text-muted-foreground" />{os.equipamento}</p>}
        {os.descricao && <p className="mt-3 whitespace-pre-line text-sm text-muted-foreground">{os.descricao}</p>}
        {os.finalizacaoPendente && (
          <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
            Finalização guardada: será enviada quando a internet voltar.
          </p>
        )}
      </section>

      <Secao titulo="Atividades" icone={Clock}>
        {os.atividades.length === 0 ? (
          <p className="text-xs text-muted-foreground">Esta O.S. não tem atividades no cronograma.</p>
        ) : (
          <div className="space-y-2">
            {os.atividades.map((a) => (
              <LinhaAtividade
                key={a.id}
                atividade={a}
                agora={agora}
                podeControlar={ehMinhaAtividade(a, meuNome) || !!os.sou_responsavel}
                onAcao={(acao) => onCronometro(a.id, acao)}
              />
            ))}
          </div>
        )}
      </Secao>

      <Secao titulo="Fotos" icone={Camera} extra={<span className="text-xs text-muted-foreground">{os.fotos.antes} antes · {os.fotos.depois} depois</span>}>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" className="h-12" onClick={() => onFoto("antes")}><Camera className="mr-1.5 h-4 w-4" /> Foto de antes</Button>
          <Button variant="outline" className="h-12" onClick={() => onFoto("depois")}><Camera className="mr-1.5 h-4 w-4" /> Foto de depois</Button>
        </div>
        {(os.fotosPendentes?.length ?? 0) > 0 && (
          <div className="mt-3">
            <p className="mb-1.5 text-xs text-muted-foreground">Guardadas no celular, aguardando envio:</p>
            <div className="flex flex-wrap gap-2">
              {os.fotosPendentes!.map((f) => <FotoGuardada key={f.id} id={f.id} momento={f.momento} />)}
            </div>
          </div>
        )}
        {os.exige_fotos && (os.fotos.antes === 0 || os.fotos.depois === 0) && (
          <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">Para concluir esta O.S. é preciso pelo menos uma foto de antes e uma de depois.</p>
        )}
      </Secao>

      <Secao titulo="Materiais" icone={Package}>
        {os.materiais.length > 0 && (
          <ul className="mb-3 divide-y rounded-lg border">
            {os.materiais.map((m) => (
              <li key={m.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1">{m.nome_material}{m.pendente && <Pendente />}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{Number(m.quantidade).toLocaleString("pt-BR")} {m.unidade || ""}</span>
              </li>
            ))}
          </ul>
        )}
        {pacote.pode_editar ? (
          <>
            <LancarMaterial catalogo={pacote.catalogo} onLancar={onMaterial} />
            {(os.orcamento_status === "aprovado" || os.orcamento_status === "pendente") && (
              <p className="mt-2 text-[11px] text-muted-foreground">Lançar material faz o orçamento desta O.S. voltar para aprovação.</p>
            )}
          </>
        ) : (
          <p className="text-xs text-muted-foreground">Você não tem permissão para lançar materiais.</p>
        )}
      </Secao>

      <Secao titulo="Comentários" icone={MessageSquare}>
        {os.comentarios.length > 0 && (
          <ul className="mb-3 space-y-2">
            {os.comentarios.map((c) => (
              <li key={c.id} className="rounded-lg bg-muted/50 px-3 py-2 text-sm">
                <p className="whitespace-pre-line">{c.texto}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">{c.autor_nome || "—"} · {fmtHora(c.created_at)}{c.pendente && <Pendente />}</p>
              </li>
            ))}
          </ul>
        )}
        <Textarea value={comentario} onChange={(e) => setComentario(e.target.value)} maxLength={LIMITE_COMENTARIO}
          placeholder="Escreva o que foi feito, o que falta, peças..." rows={3} />
        <div className="mt-2 flex justify-end">
          <Button disabled={!comentario.trim()} onClick={onComentar}>Comentar</Button>
        </div>
      </Secao>

      {pacote.pode_finalizar && !os.finalizacaoPendente && (
        <Button className="h-12 w-full text-base" onClick={onFinalizar}>
          <CheckCircle2 className="mr-2 h-5 w-5" /> Finalizar O.S.
        </Button>
      )}
    </div>
  );
}
