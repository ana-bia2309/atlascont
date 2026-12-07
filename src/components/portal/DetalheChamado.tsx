import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { StatusDot } from "@/components/ui/status-dot";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { CampoFoto, FotoAssinada } from "@/components/portal/pecas";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { ArrowLeft, MapPin, Wrench, Check, X, Loader2, MessageSquarePlus, Star, Ban, Users } from "@/lib/icons";
import {
  avaliarChamado, cancelarChamado, complementarChamado, deixarDeAcompanhar, enviarFoto, etapasDoChamado, marcarVisto, quandoCurto, situacaoDoChamado,
  type MeuChamado,
} from "@/lib/portalSolicitante";

export function DetalheChamado({ c, onVoltar, onAtualizar }: { c: MeuChamado; onVoltar: () => void; onAtualizar: () => Promise<void> }) {
  const sit = situacaoDoChamado(c);
  const etapas = etapasDoChamado(c);
  const [complementando, setComplementando] = useState(false);
  const [texto, setTexto] = useState("");
  const [foto, setFoto] = useState<File | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [cancelarAberto, setCancelarAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [nota, setNota] = useState(0);
  const [comentario, setComentario] = useState("");

  const local = [c.bloco_nome, c.andar, c.sala].filter(Boolean).join(" · ");

  // Ao abrir o chamado, as mensagens da equipe contam como vistas
  useEffect(() => {
    if ((c.nao_lidas ?? 0) > 0) marcarVisto(c.id).then(() => onAtualizar());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id]);

  const enviarComplemento = async () => {
    if (!texto.trim() && !foto) { toast({ title: "Escreva algo ou escolha uma foto", variant: "destructive" }); return; }
    setSalvando(true);
    try {
      const path = foto ? await enviarFoto(foto) : null;
      await complementarChamado(c.id, texto, path);
      setTexto(""); setFoto(null); setComplementando(false);
      toast({ title: "Informação enviada", description: "A equipe de manutenção já pode ver." });
      await onAtualizar();
    } catch (e: any) {
      toast({ title: "Não foi possível enviar", description: e.message, variant: "destructive" });
    } finally {
      setSalvando(false);
    }
  };

  const cancelar = async () => {
    setSalvando(true);
    try {
      await cancelarChamado(c.id, motivo);
      setCancelarAberto(false);
      toast({ title: "Chamado cancelado" });
      await onAtualizar();
    } catch (e: any) {
      toast({ title: "Não foi possível cancelar", description: e.message, variant: "destructive" });
    } finally {
      setSalvando(false);
    }
  };

  const sairDoChamado = async () => {
    setSalvando(true);
    try {
      await deixarDeAcompanhar(c.id);
      toast({ title: "Você deixou de acompanhar este chamado" });
      await onAtualizar();
      onVoltar();
    } catch (e: any) {
      toast({ title: "Não foi possível", description: e.message, variant: "destructive" });
    } finally {
      setSalvando(false);
    }
  };

  const avaliar = async () => {
    if (!nota) { toast({ title: "Toque nas estrelas para dar a nota", variant: "destructive" }); return; }
    setSalvando(true);
    try {
      await avaliarChamado(c.id, nota, comentario);
      toast({ title: "Obrigado pela avaliação!" });
      await onAtualizar();
    } catch (e: any) {
      toast({ title: "Não foi possível avaliar", description: e.message, variant: "destructive" });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={onVoltar} className="h-10 w-10 shrink-0 rounded-full border bg-card flex items-center justify-center hover:bg-muted" aria-label="Voltar">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-bold leading-tight">Chamado {c.codigo}</h1>
          <p className="text-sm text-muted-foreground">Aberto {quandoCurto(c.created_at)}</p>
        </div>
        <StatusDot tone={sit.tom} className="text-sm shrink-0">{sit.rotulo}</StatusDot>
      </div>

      {/* Resumo */}
      <div className="rounded-2xl border bg-card p-4 flex gap-3">
        {c.foto_path && <FotoAssinada bucket="chamados-fotos" path={c.foto_path} alt="Foto enviada" className="h-20 w-20 shrink-0" />}
        <div className="min-w-0 space-y-1">
          <p className="font-semibold leading-snug whitespace-pre-line">{c.descricao}</p>
          {c.ativo_nome && (
            <p className="text-sm text-muted-foreground flex items-center gap-1.5"><Wrench className="h-3.5 w-3.5 shrink-0" />{[c.ativo_nome, c.ativo_codigo].filter(Boolean).join(" · ")}</p>
          )}
          {local && <p className="text-sm text-muted-foreground flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 shrink-0" />{local}</p>}
        </div>
      </div>

      {(c.acompanhando || (c.afetados ?? 1) > 1) && (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm flex items-start gap-2">
          <Users className="h-4 w-4 mt-0.5 text-primary shrink-0" />
          <div className="flex-1 space-y-1">
            {c.acompanhando && <p>Você informou que também tem este problema. Este chamado foi aberto por outra pessoa; você recebe as novidades por aqui.</p>}
            {(c.afetados ?? 1) > 1 && <p className="text-muted-foreground">{c.afetados} pessoas relataram este problema.</p>}
            {c.acompanhando && sit.emAndamento && (
              <button className="text-xs font-medium text-primary hover:underline" disabled={salvando} onClick={sairDoChamado}>Deixar de acompanhar</button>
            )}
          </div>
        </div>
      )}

      {/* Linha do tempo */}
      <div className="rounded-2xl border bg-card p-4">
        <p className="text-sm font-semibold mb-3">Andamento</p>
        <ol className="relative">
          {etapas.map((e, i) => (
            <li key={e.chave} className="flex gap-3 pb-4 last:pb-0 relative">
              {i < etapas.length - 1 && (
                <span className={cn("absolute left-[11px] top-6 bottom-0 w-0.5", e.estado === "feito" ? "bg-primary" : "bg-border")} aria-hidden />
              )}
              <span
                className={cn(
                  "h-6 w-6 shrink-0 rounded-full flex items-center justify-center border-2 z-[1]",
                  e.estado === "feito" && "bg-primary border-primary text-primary-foreground",
                  e.estado === "atual" && "bg-card border-primary",
                  e.estado === "futuro" && "bg-card border-border",
                  e.estado === "erro" && "bg-destructive border-destructive text-white",
                )}
              >
                {e.estado === "feito" && <Check className="h-3.5 w-3.5" />}
                {e.estado === "erro" && <X className="h-3.5 w-3.5" />}
                {e.estado === "atual" && <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />}
              </span>
              <div className="min-w-0 pt-0.5">
                <p className={cn("text-sm font-medium leading-tight", e.estado === "futuro" && "text-muted-foreground")}>{e.titulo}</p>
                {e.detalhe && <p className="text-xs text-muted-foreground mt-0.5">{e.detalhe}</p>}
                {e.chave === "concluido" && e.estado === "feito" && (c.os?.fotos?.length ?? 0) > 0 && (
                  <div className="flex gap-2 mt-2">
                    {c.os!.fotos.slice(0, 3).map((f) => (
                      <FotoAssinada key={f} bucket="anexos-os" path={f} alt="Foto do serviço" className="h-16 w-16" />
                    ))}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>

      {/* Avaliar */}
      {sit.podeAvaliar && (
        <div className="rounded-2xl border-2 border-primary/30 bg-primary/5 p-4 space-y-3">
          <div>
            <p className="font-semibold">Como foi o atendimento?</p>
            <p className="text-sm text-muted-foreground">Sua nota ajuda a melhorar o serviço.</p>
          </div>
          <div className="flex gap-1" role="radiogroup" aria-label="Nota">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" onClick={() => setNota(n)} aria-label={`${n} estrela${n > 1 ? "s" : ""}`}
                className="p-1">
                <Star className={cn("h-8 w-8", n <= nota ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40")} />
              </button>
            ))}
          </div>
          {nota > 0 && (
            <Textarea value={comentario} onChange={(e) => setComentario(e.target.value)} rows={2} maxLength={900}
              placeholder={nota <= 3 ? "O que poderia ter sido melhor? (opcional)" : "Quer deixar um comentário? (opcional)"} />
          )}
          <Button onClick={avaliar} disabled={salvando || !nota} className="w-full h-11">Enviar avaliação</Button>
        </div>
      )}

      {/* Conversa com a manutenção */}
      {c.complementos.length > 0 && (
        <div className="rounded-2xl border bg-card p-4 space-y-3">
          <p className="text-sm font-semibold">Conversa com a manutenção</p>
          {c.complementos.map((k, i) => {
            const daEquipe = k.autor_tipo === "equipe";
            return (
              <div key={i} className={cn("flex", daEquipe ? "justify-start" : "justify-end")}>
                <div className={cn("max-w-[85%] rounded-2xl px-3 py-2 space-y-1.5",
                  daEquipe ? "bg-muted rounded-bl-sm" : "bg-primary/10 rounded-br-sm")}>
                  <p className="text-[11px] text-muted-foreground">
                    {daEquipe ? `${k.autor_nome || "Manutenção"} · equipe` : c.acompanhando ? (k.autor_nome || "Quem abriu") : "Você"} · {quandoCurto(k.created_at)}
                  </p>
                  {k.foto_path && <FotoAssinada bucket="chamados-fotos" path={k.foto_path} alt="Foto enviada" className="h-28 w-28" />}
                  {k.texto && <p className="text-sm whitespace-pre-line">{k.texto}</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Ações */}
      {sit.podeComplementar && (
        complementando ? (
          <div className="rounded-2xl border bg-card p-4 space-y-3">
            <p className="font-semibold text-sm">Mensagem para a manutenção</p>
            <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} maxLength={1800}
              placeholder="Ex.: agora está pingando mais; o melhor horário é depois das 14h" />
            <CampoFoto arquivo={foto} onChange={setFoto} rotulo="Nova foto" />
            <div className="flex gap-2">
              <Button onClick={enviarComplemento} disabled={salvando} className="flex-1 h-11 gap-2">
                {salvando && <Loader2 className="h-4 w-4 animate-spin" />} Enviar
              </Button>
              <Button variant="outline" className="h-11" onClick={() => { setComplementando(false); setTexto(""); setFoto(null); }}>Cancelar</Button>
            </div>
          </div>
        ) : (
          <Button variant="outline" className="w-full h-11 gap-2 bg-card" onClick={() => setComplementando(true)}>
            <MessageSquarePlus className="h-4 w-4" /> {c.complementos.some((k) => k.autor_tipo === "equipe") ? "Responder à manutenção" : "Mandar mensagem ou foto"}
          </Button>
        )
      )}
      {sit.podeCancelar && (
        <Button variant="ghost" className="w-full h-11 gap-2 text-muted-foreground hover:text-destructive" onClick={() => setCancelarAberto(true)}>
          <Ban className="h-4 w-4" /> O problema se resolveu? Cancelar chamado
        </Button>
      )}

      <AlertDialog open={cancelarAberto} onOpenChange={setCancelarAberto}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar o chamado {c.codigo}?</AlertDialogTitle>
            <AlertDialogDescription>A equipe de manutenção não vai mais atender este pedido.</AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={2} maxLength={400} placeholder="Motivo (opcional). Ex.: voltou a funcionar" />
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); cancelar(); }} disabled={salvando}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Cancelar chamado
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
