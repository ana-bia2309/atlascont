import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { format } from "date-fns";
import SignatureCanvas from "react-signature-canvas";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusDot } from "@/components/ui/status-dot";
import { CheckCircle2, Loader2, XCircle, AlertTriangle } from "@/lib/icons";

type Item = { nome: string; quantidade: number; unidade: string | null; valor_unitario: number; total: number };
type Orcamento = {
  situacao: "aberto" | "respondido" | "expirado" | "revogado";
  empresa: string; logo_url: string | null; telefone: string | null;
  codigo_os: string | null; titulo: string | null; descricao: string | null;
  unidade: string | null; andar: string | null; sala: string | null;
  data_inicio: string | null; data_termino: string | null;
  itens: Item[]; total: number; enviado_em: string; expira_em: string;
  decisao: "aprovado" | "reprovado" | null; cliente_nome: string | null; respondido_em: string | null;
};

const moeda = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const data = (d: string | null) => (d ? format(new Date(d.length <= 10 ? d + "T00:00:00" : d), "dd/MM/yyyy") : "—");

export default function OrcamentoPublico() {
  const { token } = useParams();
  const [orc, setOrc] = useState<Orcamento | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [nome, setNome] = useState("");
  const [documento, setDocumento] = useState("");
  const [motivo, setMotivo] = useState("");
  const [modo, setModo] = useState<"aprovar" | "reprovar" | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const assinatura = useRef<SignatureCanvas>(null);

  const carregar = async () => {
    const { data: d } = await supabase.rpc("orcamento_publico", { p_token: token });
    setOrc(d && typeof d === "object" && !Array.isArray(d) ? { ...(d as unknown as Orcamento), itens: (d as unknown as Orcamento).itens || [] } : null);
    setCarregando(false);
  };

  useEffect(() => {
    document.title = "Orçamento para aprovação";
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const responder = async () => {
    setErro(null);
    if (nome.trim().length < 3) { setErro("Informe o seu nome completo."); return; }
    if (modo === "reprovar" && !motivo.trim()) { setErro("Informe o motivo da reprovação."); return; }
    let png: string | null = null;
    if (modo === "aprovar") {
      if (!assinatura.current || assinatura.current.isEmpty()) { setErro("Assine no quadro para aprovar."); return; }
      png = assinatura.current.getCanvas().toDataURL("image/png");
    }
    setEnviando(true);
    const { error } = await supabase.rpc("responder_orcamento", {
      p_token: token,
      p_decisao: modo === "aprovar" ? "aprovado" : "reprovado",
      p_nome: nome,
      p_documento: documento,
      p_justificativa: modo === "reprovar" ? motivo : null,
      p_assinatura: png,
    });
    setEnviando(false);
    if (error) { setErro(error.message); return; }
    await carregar();
  };

  if (carregando) {
    return <div className="mx-auto max-w-2xl space-y-4 p-4"><Skeleton className="h-20" /><Skeleton className="h-64" /></div>;
  }

  if (!orc) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-center">
        <div className="space-y-2">
          <AlertTriangle className="mx-auto h-8 w-8 text-amber-600" />
          <p className="font-semibold">Orçamento não encontrado</p>
          <p className="text-sm text-muted-foreground">Confira o link recebido ou peça um novo à empresa.</p>
        </div>
      </div>
    );
  }

  const local = [orc.unidade, orc.andar, orc.sala].filter(Boolean).join(" · ");

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-4">
          {orc.logo_url ? <img src={orc.logo_url} alt="" className="h-9 w-9 rounded object-contain" /> : null}
          <div className="min-w-0">
            <div className="truncate font-semibold">{orc.empresa}</div>
            <div className="text-xs text-muted-foreground">Orçamento para aprovação</div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <section className="rounded-xl border bg-card p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h1 className="text-xl font-bold tracking-tight">Orçamento — O.S. {orc.codigo_os || ""}</h1>
              {orc.titulo && <p className="mt-0.5 text-sm text-muted-foreground">{orc.titulo}</p>}
            </div>
            <div className="sm:text-right">
              <div className="text-xs text-muted-foreground">Valor total</div>
              <div className="text-2xl font-bold tabular-nums text-primary">{moeda(orc.total)}</div>
            </div>
          </div>
          <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {local && <div><dt className="text-xs text-muted-foreground">Local</dt><dd>{local}</dd></div>}
            {(orc.data_inicio || orc.data_termino) && (
              <div><dt className="text-xs text-muted-foreground">Prazo previsto</dt><dd>{data(orc.data_inicio)} a {data(orc.data_termino)}</dd></div>
            )}
            <div><dt className="text-xs text-muted-foreground">Enviado em</dt><dd>{data(orc.enviado_em)}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Válido até</dt><dd>{data(orc.expira_em)}</dd></div>
          </dl>
          {orc.descricao && <p className="mt-4 whitespace-pre-wrap rounded-lg bg-muted/40 p-3 text-sm">{orc.descricao}</p>}
        </section>

        <section className="overflow-hidden rounded-xl border bg-card">
          <div className="border-b px-5 py-3 text-sm font-semibold">Itens</div>
          <ul className="divide-y">
            {orc.itens.map((i, k) => (
              <li key={k} className="flex items-start justify-between gap-3 px-5 py-3 text-sm">
                <div className="min-w-0">
                  <div className="font-medium">{i.nome}</div>
                  <div className="text-xs text-muted-foreground tabular-nums">
                    {Number(i.quantidade).toLocaleString("pt-BR")} {i.unidade || ""} × {moeda(i.valor_unitario)}
                  </div>
                </div>
                <div className="shrink-0 font-medium tabular-nums">{moeda(i.total)}</div>
              </li>
            ))}
          </ul>
          <div className="flex justify-between border-t bg-muted/30 px-5 py-3 text-sm font-semibold">
            <span>Total</span><span className="tabular-nums">{moeda(orc.total)}</span>
          </div>
        </section>

        {orc.situacao === "respondido" ? (
          <section className="flex items-start gap-3 rounded-xl border bg-card p-5">
            {orc.decisao === "aprovado"
              ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              : <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />}
            <div>
              <p className="font-semibold">Orçamento {orc.decisao === "aprovado" ? "aprovado" : "reprovado"}</p>
              <p className="text-sm text-muted-foreground">Por {orc.cliente_nome} em {orc.respondido_em ? format(new Date(orc.respondido_em), "dd/MM/yyyy 'às' HH:mm") : "—"}. A empresa já foi avisada.</p>
            </div>
          </section>
        ) : orc.situacao !== "aberto" ? (
          <section className="rounded-xl border bg-card p-5">
            <StatusDot tone="apagado">{orc.situacao === "expirado" ? "Este link expirou." : "Este link foi substituído por um mais recente."}</StatusDot>
            <p className="mt-1 text-sm text-muted-foreground">Peça o link atualizado à empresa{orc.telefone ? ` (${orc.telefone})` : ""}.</p>
          </section>
        ) : (
          <section className="space-y-4 rounded-xl border bg-card p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="o-nome">Seu nome completo *</Label><Input id="o-nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={150} className="text-base" /></div>
              <div className="space-y-1.5"><Label htmlFor="o-doc">CPF ou CNPJ</Label><Input id="o-doc" value={documento} onChange={(e) => setDocumento(e.target.value)} maxLength={30} className="text-base" /></div>
            </div>

            {modo === null && (
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setModo("aprovar")} className="gap-1.5"><CheckCircle2 className="h-4 w-4" /> Aprovar orçamento</Button>
                <Button variant="outline" onClick={() => setModo("reprovar")} className="gap-1.5"><XCircle className="h-4 w-4" /> Reprovar</Button>
              </div>
            )}

            {modo === "aprovar" && (
              <div className="space-y-2">
                <Label>Assinatura *</Label>
                <div className="overflow-hidden rounded-lg border bg-white">
                  <SignatureCanvas ref={assinatura} penColor="#1A1D2B" clearOnResize={false} canvasProps={{ className: "h-40 w-full touch-none" }} />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={responder} disabled={enviando}>
                    {enviando ? <><Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Enviando…</> : `Confirmar aprovação de ${moeda(orc.total)}`}
                  </Button>
                  <Button variant="ghost" onClick={() => assinatura.current?.clear()} disabled={enviando}>Limpar assinatura</Button>
                  <Button variant="ghost" onClick={() => setModo(null)} disabled={enviando}>Voltar</Button>
                </div>
              </div>
            )}

            {modo === "reprovar" && (
              <div className="space-y-2">
                <Label htmlFor="o-motivo">Motivo *</Label>
                <Textarea id="o-motivo" rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={2000} className="text-base" />
                <div className="flex flex-wrap gap-2">
                  <Button variant="destructive" onClick={responder} disabled={enviando}>
                    {enviando ? <><Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Enviando…</> : "Confirmar reprovação"}
                  </Button>
                  <Button variant="ghost" onClick={() => setModo(null)} disabled={enviando}>Voltar</Button>
                </div>
              </div>
            )}

            {erro && <p className="text-sm text-destructive">{erro}</p>}
            <p className="text-xs text-muted-foreground">Ao aprovar, você autoriza a execução do serviço pelo valor acima. Sua resposta fica registrada com data e hora.</p>
          </section>
        )}
      </main>
    </div>
  );
}
