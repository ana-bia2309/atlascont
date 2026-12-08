import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { AlertTriangle, Check, MapPin, Phone, RefreshCw, X } from "@/lib/icons";
import { acompanharPedido, etapasDoPedido, type AcompanhamentoPedido } from "@/lib/pedidoOrcamento";

const moeda = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const quando = (iso: string | null | undefined) =>
  iso ? new Date(iso.length <= 10 ? `${iso}T12:00:00` : iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: iso.length > 10 ? "2-digit" : undefined, minute: iso.length > 10 ? "2-digit" : undefined }) : "";

/** Página pública: quem pediu orçamento acompanha o pedido, sem login. */
export default function AcompanharPedido() {
  const { token = "" } = useParams();
  const [dados, setDados] = useState<AcompanhamentoPedido | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);

  const carregar = useCallback(async () => {
    try { setDados(await acompanharPedido(token)); } catch { setDados(null); }
    setCarregando(false);
  }, [token]);

  useEffect(() => {
    document.title = "Acompanhar pedido";
    carregar();
    // Atualiza sozinho ao voltar para a página
    const aoVoltar = () => { if (document.visibilityState === "visible") carregar(); };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => document.removeEventListener("visibilitychange", aoVoltar);
  }, [carregar]);

  useEffect(() => {
    if (dados) document.title = `Pedido ${dados.codigo} — ${dados.empresa.nome}`;
  }, [dados]);

  if (carregando) {
    return <div className="mx-auto max-w-xl space-y-4 p-6"><Skeleton className="h-12" /><Skeleton className="h-80" /></div>;
  }
  if (!dados) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/40 p-6 text-center">
        <div className="space-y-2">
          <AlertTriangle className="mx-auto h-8 w-8 text-amber-600" />
          <p className="font-semibold">Pedido não encontrado</p>
          <p className="text-sm text-muted-foreground">Confira o link que você recebeu ao fazer o pedido.</p>
        </div>
      </div>
    );
  }

  const etapas = etapasDoPedido(dados);
  const orc = dados.orcamento;
  const podeResponder = !!orc && !orc.respondido_em && new Date(orc.expira_em).getTime() > Date.now();

  return (
    <div className="min-h-screen bg-muted/40">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-4">
          {dados.empresa.logo_url
            ? <img src={dados.empresa.logo_url} alt="" className="h-10 w-10 rounded-lg border bg-white object-contain" />
            : <img src="/icons/icon-128.png" alt="" className="h-10 w-10 object-contain" />}
          <div className="min-w-0 flex-1">
            <div className="truncate font-bold">{dados.empresa.nome}</div>
            <div className="text-xs text-muted-foreground">Acompanhamento do pedido</div>
          </div>
          <Button variant="ghost" size="icon" aria-label="Atualizar" disabled={atualizando}
            onClick={async () => { setAtualizando(true); await carregar(); setAtualizando(false); }}>
            <RefreshCw className={cn("h-4 w-4", atualizando && "animate-spin")} />
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-4 p-4 pb-10">
        <section className="rounded-2xl border bg-card p-5 space-y-2">
          <p className="text-sm text-muted-foreground">Olá, {dados.nome}! Este é o seu pedido</p>
          <h1 className="text-2xl font-bold">Pedido {dados.codigo}</h1>
          <p className="text-sm whitespace-pre-line line-clamp-4">{dados.descricao}</p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>Feito em {quando(dados.criado_em)}</span>
            {dados.tipo_servico && <span>{dados.tipo_servico}</span>}
            {dados.local && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {dados.local}</span>}
          </p>
        </section>

        {podeResponder && orc && (
          <section className="rounded-2xl border-2 border-primary bg-primary/5 p-5 space-y-3">
            <p className="font-semibold">Seu orçamento está pronto</p>
            <p className="text-3xl font-bold tabular-nums text-primary">{moeda(orc.total)}</p>
            <p className="text-sm text-muted-foreground">Veja os itens e aprove ou recuse até {quando(orc.expira_em.slice(0, 10))}.</p>
            <Button asChild className="h-12 w-full text-base"><Link to={orc.caminho}>Ver e responder o orçamento</Link></Button>
          </section>
        )}

        <section className="rounded-2xl border bg-card p-5">
          <h2 className="mb-4 font-semibold">Situação</h2>
          <ol className="space-y-0">
            {etapas.map((e, i) => (
              <li key={i} className="relative flex gap-3 pb-5 last:pb-0">
                {i < etapas.length - 1 && (
                  <span className={cn("absolute left-[13px] top-7 h-[calc(100%-1.5rem)] w-0.5", e.feita ? "bg-primary" : "bg-border")} />
                )}
                <span className={cn("relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2",
                  e.problema ? "border-red-500 bg-red-500 text-white"
                    : e.feita ? "border-primary bg-primary text-primary-foreground"
                      : e.atual ? "border-primary bg-card" : "border-border bg-card")}>
                  {e.problema ? <X className="h-4 w-4" /> : e.feita ? <Check className="h-4 w-4" /> : e.atual ? <span className="h-2.5 w-2.5 rounded-full bg-primary animate-pulse" /> : null}
                </span>
                <div className="min-w-0 pt-0.5">
                  <p className={cn("text-sm font-medium", !e.feita && !e.atual && "text-muted-foreground", e.problema && "text-red-700")}>{e.titulo}</p>
                  {e.quando && <p className="text-xs text-muted-foreground">{quando(e.quando)}</p>}
                  {e.detalhe && <p className="text-xs text-muted-foreground mt-0.5">{e.detalhe}</p>}
                </div>
              </li>
            ))}
          </ol>
          {orc?.respondido_em && (
            <Button asChild variant="outline" size="sm" className="mt-4"><Link to={orc.caminho}>Ver o orçamento ({moeda(orc.total)})</Link></Button>
          )}
        </section>

        {dados.empresa.telefone && (
          <p className="flex items-center justify-center gap-1.5 text-sm text-muted-foreground">
            <Phone className="h-4 w-4" /> Dúvidas: <a href={`tel:${dados.empresa.telefone.replace(/[^\d+]/g, "")}`} className="text-primary hover:underline">{dados.empresa.telefone}</a>
          </p>
        )}
        <p className="text-center text-xs text-muted-foreground">Guarde este link para acompanhar o seu pedido. Feito com Atlas Control.</p>
      </main>
    </div>
  );
}
