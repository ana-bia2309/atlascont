import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import QrCodeScanner from "@/components/op/QrCodeScanner";
import { CampoFoto } from "@/components/portal/pecas";
import { cn } from "@/lib/utils";
import {
  ArrowLeft, QrCode, Keyboard, PenLine, Search, Loader2, CheckCircle2, AlertTriangle, MapPin, Wrench, ChevronRight,
  Users, Lightbulb, CalendarClock,
} from "@/lib/icons";
import {
  TIPO_AVISO, abrirChamado, buscarEquipamento, categoriaDoEquipamento, dicasPara, enviarFoto, periodoDoAviso,
  problemasSugeridos, quandoCurto, registrarDica, tambemAfetado,
  type Equipamento, type InicioPortal,
} from "@/lib/portalSolicitante";

export type ModoAbertura = "qr" | "codigo" | "livre";

type Props = {
  inicio: InicioPortal;
  modoInicial: ModoAbertura;
  codigoInicial?: string;
  onVoltar: () => void;
  onCriado: (id: string) => void;
  onAbrirExistente: (codigo: string) => void;
  /** A pessoa disse "eu também tenho esse problema" e passou a acompanhar o chamado */
  onEntrou: (chamadoId: string) => void;
};

const PASSOS = ["Equipamento", "Problema", "Local e contato"];

export function AbrirChamado({ inicio, modoInicial, codigoInicial, onVoltar, onCriado, onAbrirExistente, onEntrou }: Props) {
  const [passo, setPasso] = useState(1);
  const [modo, setModo] = useState<ModoAbertura>(modoInicial);

  // Passo 1 — equipamento
  const [codigo, setCodigo] = useState(codigoInicial || "");
  const [buscando, setBuscando] = useState(false);
  const [equip, setEquip] = useState<Equipamento | null>(null);
  const [naoAchou, setNaoAchou] = useState(false);
  const [scanner, setScanner] = useState(modoInicial === "qr" && !codigoInicial);
  const [outroProblemaOk, setOutroProblemaOk] = useState(false);

  // Passo 2 — problema
  const [oQue, setOQue] = useState("");
  const [problema, setProblema] = useState<string | null>(null);
  const [detalhe, setDetalhe] = useState("");
  const [foto, setFoto] = useState<File | null>(null);

  // Passo 3 — local e contato (já vem preenchido)
  const ult = inicio.ultimo_local;
  const [nome, setNome] = useState(inicio.nome || ult?.nome || "");
  const [blocoId, setBlocoId] = useState<string>(ult?.bloco_id || "");
  const [andar, setAndar] = useState(ult?.andar || "");
  const [sala, setSala] = useState(ult?.sala || "");
  const [ramal, setRamal] = useState(ult?.ramal || "");
  const [telefone, setTelefone] = useState(ult?.telefone || "");

  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // "Eu também tenho esse problema"
  const [juntando, setJuntando] = useState(false);
  const [comentario, setComentario] = useState("");
  const [confirmarJunto, setConfirmarJunto] = useState(false);

  // Dicas: problemas em que a pessoa já disse "não resolveu"
  const [dicaDispensada, setDicaDispensada] = useState<Record<string, boolean>>({});
  const [resolvido, setResolvido] = useState(false);

  const entrarNoChamado = async () => {
    if (!equip?.chamado_aberto) return;
    setJuntando(true); setErro(null);
    try {
      await tambemAfetado(equip.chamado_aberto.id, comentario);
      onEntrou(equip.chamado_aberto.id);
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setJuntando(false);
    }
  };

  const procurar = async (valor: string) => {
    const v = valor.trim();
    setErro(null); setNaoAchou(false); setEquip(null); setOutroProblemaOk(false);
    if (v.length < 2) { setErro("Digite o código que está na etiqueta."); return null; }
    setBuscando(true);
    try {
      const r = await buscarEquipamento(v);
      if (!r) { setNaoAchou(true); return null; }
      setEquip(r);
      return r;
    } catch (e: any) {
      setErro(e.message);
      return null;
    } finally {
      setBuscando(false);
    }
  };

  useEffect(() => {
    if (codigoInicial) procurar(codigoInicial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const confirmarEquipamento = () => {
    if (!equip) return;
    if (equip.bloco_id) setBlocoId(equip.bloco_id);
    if (equip.andar) setAndar(equip.andar);
    if (equip.sala) setSala(equip.sala);
    setPasso(2);
  };

  const irSemEquipamento = () => {
    setModo("livre"); setEquip(null); setNaoAchou(false); setErro(null); setPasso(2);
  };

  const chips = useMemo(() => problemasSugeridos(modo === "livre" ? null : equip), [modo, equip]);
  const categoria = modo === "livre" ? "geral" : categoriaDoEquipamento(equip);
  const dicas = useMemo(
    () => (problema && problema !== "Outro" && !dicaDispensada[problema] ? dicasPara(categoria, problema, inicio) : []),
    [categoria, problema, dicaDispensada, inicio],
  );
  const responderDica = (resolveu: boolean) => {
    registrarDica(categoria, problema, resolveu);
    if (resolveu) setResolvido(true);
    else if (problema) setDicaDispensada((d) => ({ ...d, [problema]: true }));
  };

  const descricaoFinal = () => {
    const partes: string[] = [];
    if (modo === "livre" && oQue.trim()) partes.push(`${oQue.trim()}:`);
    if (problema && problema !== "Outro") partes.push(detalhe.trim() ? `${problema} — ${detalhe.trim()}` : problema);
    else partes.push(detalhe.trim());
    return partes.filter(Boolean).join(" ");
  };

  const validarPasso2 = () => {
    setErro(null);
    if (!problema && detalhe.trim().length < 5) { setErro("Toque no que mais parece ou escreva o que está acontecendo."); return; }
    if (problema === "Outro" && detalhe.trim().length < 5) { setErro("Escreva em poucas palavras o que está acontecendo."); return; }
    if (modo === "livre" && !oQue.trim() && detalhe.trim().length < 10) { setErro("Diga o que é (ex.: porta da copa) ou descreva melhor o problema."); return; }
    if (!foto) { setErro("Tire ou escolha uma foto do problema."); return; }
    setPasso(3);
  };

  const enviar = async () => {
    setErro(null);
    if (nome.trim().length < 2) { setErro("Informe o seu nome."); return; }
    if (!blocoId) { setErro("Escolha o prédio."); return; }
    if (!sala.trim()) { setErro("Informe a sala ou o ambiente."); return; }
    if (!ramal.trim() && !telefone.trim()) { setErro("Informe um ramal ou telefone para a equipe falar com você."); return; }
    if (!foto) { setErro("Volte e escolha uma foto."); return; }
    setEnviando(true);
    try {
      const fotoPath = await enviarFoto(foto);
      const r = await abrirChamado({
        ativoId: modo === "livre" ? null : equip?.id ?? null, descricao: descricaoFinal(), fotoPath,
        blocoId, andar, sala, nome, ramal, telefone,
      });
      onCriado(r.id);
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setEnviando(false);
    }
  };

  const voltar = () => {
    setErro(null);
    if (passo === 1) onVoltar();
    else setPasso(passo - 1);
  };

  const blocoNome = inicio.blocos.find((b) => b.id === blocoId)?.nome;

  if (resolvido) {
    return (
      <div className="max-w-md mx-auto rounded-2xl border bg-card p-6 sm:p-8 text-center space-y-4">
        <span className="mx-auto h-16 w-16 rounded-full bg-emerald-600 text-white flex items-center justify-center">
          <CheckCircle2 className="h-8 w-8" />
        </span>
        <div>
          <h1 className="text-xl font-bold">Que bom que resolveu!</h1>
          <p className="text-sm text-muted-foreground mt-1">Nenhum chamado foi aberto. Se o problema voltar, é só abrir um novo.</p>
        </div>
        <Button className="h-11 w-full" onClick={onVoltar}>Voltar ao início</Button>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto">
      {/* Cabeçalho do passo */}
      <div className="flex items-center gap-3 mb-5">
        <button onClick={voltar} className="h-10 w-10 shrink-0 rounded-full border bg-card flex items-center justify-center hover:bg-muted" aria-label="Voltar">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <h1 className="text-lg font-bold leading-tight">Novo chamado</h1>
          <p className="text-sm text-muted-foreground">Passo {passo} de 3 · {PASSOS[passo - 1]}</p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1.5 mb-6" aria-hidden>
        {PASSOS.map((_, i) => (
          <div key={i} className={cn("h-1.5 rounded-full", i < passo ? "bg-primary" : "bg-border")} />
        ))}
      </div>

      {/* ── Passo 1 ── */}
      {passo === 1 && (
        <div className="space-y-4">
          {modo !== "livre" && (
            <div className="rounded-2xl border bg-card p-4 sm:p-5 space-y-4">
              <div>
                <h2 className="font-semibold">Qual é o equipamento?</h2>
                <p className="text-sm text-muted-foreground">Escaneie o QR Code ou digite o código da etiqueta colada nele.</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant={modo === "qr" ? "default" : "outline"} className="gap-2 h-11" onClick={() => { setModo("qr"); setScanner(true); }}>
                  <QrCode className="h-4 w-4" /> Escanear
                </Button>
                <Button type="button" variant={modo === "codigo" ? "default" : "outline"} className="gap-2 h-11" onClick={() => setModo("codigo")}>
                  <Keyboard className="h-4 w-4" /> Digitar código
                </Button>
              </div>
              <form className="space-y-1.5" onSubmit={(e) => { e.preventDefault(); procurar(codigo); }}>
                <label htmlFor="codigo-etiqueta" className="text-sm font-medium">Código da etiqueta</label>
                <div className="flex gap-2">
                  <Input
                    id="codigo-etiqueta"
                    value={codigo}
                    onChange={(e) => setCodigo(e.target.value.toUpperCase())}
                    placeholder="Ex.: AC-204"
                    autoCapitalize="characters"
                    autoComplete="off"
                    className="h-11 text-base font-mono tracking-wide"
                  />
                  <Button type="submit" className="h-11 gap-1.5" disabled={buscando}>
                    {buscando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                    <span className="hidden sm:inline">Procurar</span>
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">Fica na etiqueta do equipamento. Pode digitar com ou sem traço.</p>
              </form>

              {naoAchou && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  <p className="font-medium">Não encontramos o código “{codigo}”.</p>
                  <p className="mt-0.5">Confira as letras e números. Se a etiqueta estiver apagada, descreva o equipamento.</p>
                </div>
              )}

              {equip && (
                <div className="rounded-xl border-2 border-emerald-500/40 bg-emerald-50/60 p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <span className="h-10 w-10 shrink-0 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                      <CheckCircle2 className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Equipamento encontrado</p>
                      <p className="font-semibold leading-snug">{equip.nome}</p>
                      <p className="text-sm text-muted-foreground">
                        {[equip.codigo, [equip.marca, equip.modelo].filter(Boolean).join(" ")].filter(Boolean).join(" · ")}
                      </p>
                      {(equip.bloco_nome || equip.andar || equip.sala) && (
                        <p className="text-sm text-muted-foreground flex items-center gap-1 mt-0.5">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          {[equip.bloco_nome, equip.andar && `${equip.andar}${/andar|todos/i.test(equip.andar) ? "" : "º andar"}`, equip.sala].filter(Boolean).join(" · ")}
                        </p>
                      )}
                    </div>
                  </div>

                  {equip.aviso && (
                    <div className="rounded-lg border border-sky-300 bg-sky-50 p-3 text-sm text-sky-900 space-y-1">
                      <p className="flex items-start gap-2 font-medium">
                        <CalendarClock className="h-4 w-4 mt-0.5 shrink-0" />
                        {TIPO_AVISO[equip.aviso.tipo]}: {equip.aviso.titulo}
                      </p>
                      <p>{periodoDoAviso(equip.aviso)}{equip.aviso.mensagem ? ` · ${equip.aviso.mensagem}` : ""}</p>
                      <p className="text-xs">Se o problema tem a ver com isso, não precisa abrir chamado.</p>
                    </div>
                  )}

                  {equip.chamado_aberto && !outroProblemaOk ? (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 space-y-2">
                      <p className="flex items-start gap-2 font-medium">
                        <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                        {equip.chamado_aberto.meu ? "Você já abriu um chamado para este equipamento" : "Alguém já avisou um problema neste equipamento"}
                      </p>
                      <p>
                        {equip.chamado_aberto.codigo} · {equip.chamado_aberto.situacao} · aberto {quandoCurto(equip.chamado_aberto.created_at)}
                        {equip.chamado_aberto.descricao ? <> · <span className="italic">“{equip.chamado_aberto.descricao}”</span></> : null}
                      </p>
                      {(equip.chamado_aberto.afetados ?? 1) > 1 && (
                        <p className="flex items-center gap-1.5 text-xs"><Users className="h-3.5 w-3.5" /> {equip.chamado_aberto.afetados} pessoas relataram este problema</p>
                      )}
                      {equip.chamado_aberto.meu || equip.chamado_aberto.eu_tambem ? (
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" onClick={() => onAbrirExistente(equip.chamado_aberto!.codigo)}>
                            {equip.chamado_aberto.meu ? "Ver o chamado" : "Você já acompanha — ver"}
                          </Button>
                          <Button size="sm" variant="outline" className="bg-white" onClick={() => setOutroProblemaOk(true)}>É outro problema, continuar</Button>
                        </div>
                      ) : confirmarJunto ? (
                        <div className="space-y-2">
                          <Textarea value={comentario} onChange={(e) => setComentario(e.target.value)} rows={2} maxLength={500}
                            placeholder="Quer acrescentar algo? (opcional) Ex.: na minha sala também está pingando" className="bg-white text-base" />
                          <div className="flex flex-wrap gap-2">
                            <Button size="sm" onClick={entrarNoChamado} disabled={juntando} className="gap-1.5">
                              {juntando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Users className="h-3.5 w-3.5" />} Confirmar
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setConfirmarJunto(false)}>Voltar</Button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <p className="text-xs">Se for o mesmo problema, não precisa abrir outro: junte-se a este chamado e acompanhe por aqui.</p>
                          <div className="flex flex-wrap gap-2">
                            <Button size="sm" className="gap-1.5" onClick={() => setConfirmarJunto(true)}><Users className="h-3.5 w-3.5" /> Eu também tenho esse problema</Button>
                            <Button size="sm" variant="outline" className="bg-white" onClick={() => setOutroProblemaOk(true)}>É outro problema</Button>
                          </div>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <Button className="flex-1 h-11" onClick={confirmarEquipamento}>É este, continuar</Button>
                      <Button variant="outline" className="h-11 bg-white" onClick={() => { setEquip(null); setCodigo(""); }}>Não é</Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={irSemEquipamento}
            className="w-full rounded-2xl border border-dashed bg-card hover:border-primary/50 p-4 flex items-center gap-3 text-left"
          >
            <span className="h-10 w-10 shrink-0 rounded-full bg-muted flex items-center justify-center"><PenLine className="h-5 w-5 text-muted-foreground" /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium text-sm">Sem etiqueta, código apagado ou não é um equipamento?</span>
              <span className="block text-xs text-muted-foreground">Descreva o problema e o local (vazamento, porta, iluminação…)</span>
            </span>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </button>
          {erro && <p className="text-sm text-destructive">{erro}</p>}
        </div>
      )}

      {/* ── Passo 2 ── */}
      {passo === 2 && (
        <div className="space-y-5">
          {modo !== "livre" && equip ? (
            <div className="rounded-xl border bg-card p-3 flex items-center gap-3">
              <span className="h-9 w-9 shrink-0 rounded-full bg-primary/10 text-primary flex items-center justify-center"><Wrench className="h-4 w-4" /></span>
              <div className="min-w-0">
                <p className="font-medium text-sm truncate">{equip.nome}</p>
                <p className="text-xs text-muted-foreground truncate">{[equip.codigo, equip.bloco_nome, equip.sala].filter(Boolean).join(" · ")}</p>
              </div>
            </div>
          ) : (
            <div>
              <label htmlFor="oque" className="text-sm font-medium mb-1.5 block">O que é?</label>
              <Input id="oque" value={oQue} onChange={(e) => setOQue(e.target.value)} className="h-11"
                placeholder="Ex.: ar da sala de reunião (sem etiqueta), porta da copa" />
            </div>
          )}

          <div>
            <p className="text-sm font-medium mb-2">O que está acontecendo?</p>
            <div className="flex flex-wrap gap-2">
              {chips.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setProblema(problema === c ? null : c)}
                  className={cn(
                    "px-3.5 h-10 rounded-full border text-sm font-medium transition-colors",
                    problema === c ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:border-primary/50",
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {dicas.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-3">
              <p className="flex items-center gap-2 font-medium text-sm text-amber-900"><Lightbulb className="h-4 w-4" /> Antes de abrir, tente isto:</p>
              <ul className="list-disc pl-5 space-y-1.5 text-sm text-amber-950">
                {dicas.map((d) => <li key={d}>{d}</li>)}
              </ul>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" className="bg-white" onClick={() => responderDica(true)}>Resolveu, não preciso abrir</Button>
                <Button size="sm" variant="ghost" onClick={() => responderDica(false)}>Não resolveu, continuar</Button>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="detalhe" className="text-sm font-medium mb-1.5 block">
              Detalhes {problema && problema !== "Outro" ? <span className="text-muted-foreground font-normal">(opcional)</span> : null}
            </label>
            <Textarea id="detalhe" value={detalhe} onChange={(e) => setDetalhe(e.target.value)} rows={3} maxLength={1800}
              placeholder="Ex.: está pingando sobre a mesa desde cedo" className="text-base" />
          </div>

          <CampoFoto arquivo={foto} onChange={setFoto} obrigatoria />

          {erro && <p className="text-sm text-destructive">{erro}</p>}
          <Button className="w-full h-12 text-base" onClick={validarPasso2}>Continuar</Button>
        </div>
      )}

      {/* ── Passo 3 ── */}
      {passo === 3 && (
        <div className="space-y-5">
          <div className="rounded-2xl border bg-card p-4 space-y-4">
            <div>
              <h2 className="font-semibold">Onde e como falar com você</h2>
              <p className="text-sm text-muted-foreground">Já preenchemos o que deu. Confira e ajuste se precisar.</p>
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Prédio</label>
              <Select value={blocoId} onValueChange={setBlocoId}>
                <SelectTrigger className="h-11"><SelectValue placeholder="Escolha o prédio" /></SelectTrigger>
                <SelectContent>
                  {inicio.blocos.map((b) => <SelectItem key={b.id} value={b.id}>{b.nome || "Sem nome"}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-[1fr_2fr] gap-2">
              <div>
                <label htmlFor="andar" className="text-sm font-medium mb-1.5 block">Andar</label>
                <Input id="andar" value={andar} onChange={(e) => setAndar(e.target.value)} className="h-11" placeholder="Ex.: 2º" />
              </div>
              <div>
                <label htmlFor="sala" className="text-sm font-medium mb-1.5 block">Sala ou ambiente</label>
                <Input id="sala" value={sala} onChange={(e) => setSala(e.target.value)} className="h-11" placeholder="Ex.: sala 204" />
              </div>
            </div>
            <div>
              <label htmlFor="nome" className="text-sm font-medium mb-1.5 block">Seu nome</label>
              <Input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} className="h-11" autoComplete="name" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="ramal" className="text-sm font-medium mb-1.5 block">Ramal</label>
                <Input id="ramal" value={ramal} onChange={(e) => setRamal(e.target.value)} className="h-11" inputMode="numeric" placeholder="Ex.: 1234" />
              </div>
              <div>
                <label htmlFor="tel" className="text-sm font-medium mb-1.5 block">Telefone</label>
                <Input id="tel" value={telefone} onChange={(e) => setTelefone(e.target.value)} className="h-11" inputMode="tel" autoComplete="tel" placeholder="(00) 00000-0000" />
              </div>
            </div>
            <p className="text-xs text-muted-foreground -mt-2">Basta um dos dois.</p>
          </div>

          <div className="rounded-xl bg-muted/60 p-3 text-sm space-y-1">
            <p className="font-medium">Resumo</p>
            <p className="text-muted-foreground">{modo !== "livre" && equip ? equip.nome : oQue || "Problema no local"} — {descricaoFinal()}</p>
            <p className="text-muted-foreground">{[blocoNome, andar, sala].filter(Boolean).join(" · ")}</p>
          </div>

          {erro && <p className="text-sm text-destructive">{erro}</p>}
          <Button className="w-full h-12 text-base gap-2" onClick={enviar} disabled={enviando}>
            {enviando ? <><Loader2 className="h-4 w-4 animate-spin" /> Enviando…</> : "Enviar chamado"}
          </Button>
        </div>
      )}

      <QrCodeScanner
        open={scanner}
        onClose={() => setScanner(false)}
        title="Escanear o QR Code"
        description="Aponte a câmera para a etiqueta colada no equipamento."
        errorText="Não reconhecemos esse QR Code. Tente de novo ou digite o código da etiqueta."
        manualLabel="Código da etiqueta"
        onValidate={async (valor) => {
          const r = await procurar(valor);
          if (r) setCodigo(r.codigo || "");
          return !!r;
        }}
      />
    </div>
  );
}
