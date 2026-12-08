import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { usePermissions } from "@/hooks/use-permissions";
import { toast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/ui/page-header";
import { StatTile } from "@/components/ui/stat-tile";
import { StatusDot } from "@/components/ui/status-dot";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ClipboardList, Copy, ExternalLink, MessageCircle, RefreshCw, Search, Send, Trash2 } from "@/lib/icons";
import { buildPublicAppUrl } from "@/lib/publicAppUrl";
import { telefoneWhatsApp } from "@/lib/pedidoOrcamento";
import {
  SITUACAO_ORCAMENTO, resumirOrcamentos, situacaoOrcamento, ultimosEnvios,
  type LinkOrcamento, type SituacaoOrcamento,
} from "@/lib/comercial";
import { formatarDuracao } from "@/lib/slaPainel";
import { cn } from "@/lib/utils";

type Linha = LinkOrcamento & {
  codigo_os: string | null;
  titulo: string | null;
  contato: { nome: string; telefone: string | null; email: string | null; codigo: string } | null;
};

const FILTROS: { k: SituacaoOrcamento | "todos"; rotulo: string }[] = [
  { k: "aguardando", rotulo: "Aguardando" },
  { k: "aprovado", rotulo: "Aprovados" },
  { k: "recusado", rotulo: "Recusados" },
  { k: "vencido", rotulo: "Vencidos" },
  { k: "todos", rotulo: "Todos" },
];

const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function OrcamentosEnviados() {
  const { companyId } = useCompany();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const podeExcluir = can("orcamentos_enviados.excluir");
  const [excluindo, setExcluindo] = useState<Linha | null>(null);
  const [apagando, setApagando] = useState(false);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["k"]>("aguardando");
  const [busca, setBusca] = useState("");

  const carregar = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    const { data, error } = await (supabase as any).from("orcamento_links")
      .select("id, token, os_id, created_at, expira_em, revogado, total_enviado, respondido_em, decisao, cliente_nome, cliente_documento, justificativa")
      .eq("company_id", companyId).order("created_at", { ascending: false }).limit(3000);
    if (error) {
      toast({ title: "Não foi possível carregar", description: error.message, variant: "destructive" });
      setLoading(false);
      return;
    }
    const links = ultimosEnvios((data || []) as LinkOrcamento[]);
    const osIds = links.map((l) => l.os_id);
    const [os, ped] = osIds.length
      ? await Promise.all([
          (supabase as any).from("ordens_servico").select("id, codigo_os, titulo").in("id", osIds),
          (supabase as any).from("pedidos_orcamento").select("os_id, codigo, nome, telefone, email").in("os_id", osIds),
        ])
      : [{ data: [] }, { data: [] }];
    const osPorId = new Map<string, any>((os.data || []).map((o: any) => [o.id, o]));
    const pedPorOs = new Map<string, any>((ped.data || []).map((p: any) => [p.os_id, p]));
    setLinhas(links.map((l) => ({
      ...l,
      codigo_os: osPorId.get(l.os_id)?.codigo_os ?? null,
      titulo: osPorId.get(l.os_id)?.titulo ?? null,
      contato: pedPorOs.get(l.os_id) ?? null,
    })));
    setLoading(false);
  }, [companyId]);

  useEffect(() => { carregar(); }, [carregar]);

  const resumo = useMemo(() => resumirOrcamentos(linhas), [linhas]);

  const filtradas = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return linhas.filter((l) => {
      if (filtro !== "todos" && situacaoOrcamento(l) !== filtro) return false;
      if (!t) return true;
      return [l.codigo_os, l.titulo, l.cliente_nome, l.contato?.nome, l.contato?.codigo, l.contato?.email]
        .some((x) => (x || "").toLowerCase().includes(t));
    });
  }, [linhas, filtro, busca]);

  const copiar = async (texto: string) => {
    try { await navigator.clipboard.writeText(texto); toast({ title: "Link copiado" }); }
    catch { toast({ title: "Não foi possível copiar", variant: "destructive" }); }
  };

  const excluir = async () => {
    if (!excluindo) return;
    setApagando(true);
    const { error } = await (supabase as any).rpc("excluir_orcamento_enviado", { p_link_id: excluindo.id });
    setApagando(false);
    if (error) { toast({ title: "Não foi possível excluir", description: error.message, variant: "destructive" }); return; }
    setLinhas((ls) => ls.filter((x) => x.id !== excluindo.id));
    toast({ title: "Orçamento excluído", description: "O link foi cancelado. A O.S. continua no sistema." });
    setExcluindo(null);
  };

  const mensagemWhats = (l: Linha) => {
    const primeiro = l.contato?.nome?.trim().split(/\s+/)[0];
    return `Olá${primeiro ? `, ${primeiro}` : ""}! Passando para lembrar do orçamento ${l.codigo_os || ""} que enviamos. `
      + `Você pode ver e aprovar por aqui: ${buildPublicAppUrl(`/orcamento/${l.token}`)}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={["Comercial", "Orçamentos enviados"]}
        title="Orçamentos enviados"
        description="Todos os orçamentos mandados por link para o cliente aprovar: quem respondeu, quem falta e quanto foi aprovado."
        actions={<Button variant="outline" size="icon" onClick={carregar} title="Atualizar"><RefreshCw className="h-4 w-4" /></Button>}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Aguardando resposta" tone="atencao" value={resumo.grupos.aguardando.quantidade}
          detalhe={reais(resumo.grupos.aguardando.total)} onClick={() => setFiltro("aguardando")} />
        <StatTile label="Aprovados" tone="sucesso" value={resumo.grupos.aprovado.quantidade}
          detalhe={reais(resumo.grupos.aprovado.total)} onClick={() => setFiltro("aprovado")} />
        <StatTile label="Taxa de aprovação" tone="info"
          value={resumo.taxaAprovacao == null ? "—" : `${resumo.taxaAprovacao.toLocaleString("pt-BR")}%`}
          detalhe={`${resumo.grupos.recusado.quantidade} recusado(s)`} onClick={() => setFiltro("recusado")} />
        <StatTile label="Tempo médio de resposta" tone="roxo"
          value={resumo.tempoMedioRespostaHoras == null ? "—" : formatarDuracao(resumo.tempoMedioRespostaHoras)}
          detalhe={resumo.grupos.vencido.quantidade ? `${resumo.grupos.vencido.quantidade} venceram sem resposta` : "do envio até o cliente responder"}
          onClick={() => setFiltro("vencido")} />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
          {FILTROS.map((x) => (
            <button key={x.k} onClick={() => setFiltro(x.k)}
              className={cn("h-8 rounded-md px-3 text-sm font-medium", filtro === x.k ? "bg-card text-primary shadow-sm" : "text-muted-foreground")}>
              {x.rotulo}
            </button>
          ))}
        </div>
        <div className="relative sm:ml-auto sm:w-72">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar O.S., cliente, pedido…" className="h-9 pl-8" />
        </div>
      </div>

      {/* Celular: cartões */}
      <div className="space-y-2 md:hidden">
        {loading ? Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28" />)
          : filtradas.length === 0 ? <EmptyState icon={Send} title="Nada por aqui" description="Os orçamentos enviados pela O.S. (Enviar para aprovação) aparecem nesta tela." />
          : filtradas.map((l) => <CartaoOrcamento key={l.id} l={l} onCopiar={copiar} mensagem={mensagemWhats(l)} onAbrir={() => navigate(`/ordens-servico?os=${l.os_id}`)}
              onExcluir={podeExcluir ? () => setExcluindo(l) : undefined} />)}
      </div>

      {/* Computador: tabela */}
      <div className="hidden overflow-auto rounded-lg border bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[110px]">O.S.</TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead className="w-[130px] text-right">Valor</TableHead>
              <TableHead className="w-[120px]">Enviado</TableHead>
              <TableHead className="w-[200px]">Situação</TableHead>
              <TableHead className="w-[180px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? Array.from({ length: 4 }).map((_, i) => (
              <TableRow key={i}><TableCell colSpan={6}><Skeleton className="h-6" /></TableCell></TableRow>
            )) : filtradas.length === 0 ? (
              <TableRow><TableCell colSpan={6}>
                <EmptyState icon={Send} title="Nada por aqui" description="Os orçamentos enviados pela O.S. (Enviar para aprovação) aparecem nesta tela." className="py-6" />
              </TableCell></TableRow>
            ) : filtradas.map((l) => {
              const s = situacaoOrcamento(l);
              const link = buildPublicAppUrl(`/orcamento/${l.token}`);
              const tel = l.contato?.telefone ? telefoneWhatsApp(l.contato.telefone) : "";
              return (
                <TableRow key={l.id}>
                  <TableCell>
                    <div className="font-mono font-medium text-primary">{l.codigo_os || "—"}</div>
                    {l.contato?.codigo && <div className="text-[11px] text-muted-foreground">Pedido {l.contato.codigo}</div>}
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">{l.cliente_nome || l.contato?.nome || "Cliente não identificado"}</div>
                    <div className="line-clamp-1 text-xs text-muted-foreground">{l.titulo}</div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{reais(Number(l.total_enviado || 0))}</TableCell>
                  <TableCell className="text-xs">{format(new Date(l.created_at), "dd/MM/yyyy", { locale: ptBR })}</TableCell>
                  <TableCell>
                    <StatusDot tone={SITUACAO_ORCAMENTO[s].tom}>{SITUACAO_ORCAMENTO[s].rotulo}</StatusDot>
                    <div className="text-[11px] text-muted-foreground">
                      {l.respondido_em ? `em ${format(new Date(l.respondido_em), "dd/MM HH:mm")}`
                        : s === "vencido" ? "Gere um novo link na O.S."
                        : `vale até ${format(new Date(l.expira_em), "dd/MM")}`}
                    </div>
                    {s === "recusado" && l.justificativa && <div className="line-clamp-2 text-[11px] italic text-muted-foreground">“{l.justificativa}”</div>}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      {s === "aguardando" && (
                        <>
                          <Button size="icon" variant="ghost" className="h-8 w-8" title="Copiar link" onClick={() => copiar(link)}><Copy className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" className="h-8 w-8" title={tel ? "Lembrar pelo WhatsApp" : "Mandar pelo WhatsApp"} asChild>
                            <a href={`https://wa.me/${tel}?text=${encodeURIComponent(mensagemWhats(l))}`} target="_blank" rel="noopener"><MessageCircle className="h-4 w-4" /></a>
                          </Button>
                        </>
                      )}
                      <Button size="icon" variant="ghost" className="h-8 w-8" title="Ver como o cliente vê" asChild>
                        <a href={link} target="_blank" rel="noopener"><ExternalLink className="h-4 w-4" /></a>
                      </Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8" title="Abrir a O.S." onClick={() => navigate(`/ordens-servico?os=${l.os_id}`)}><ClipboardList className="h-4 w-4" /></Button>
                      {podeExcluir && (
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-destructive" title="Excluir orçamento" onClick={() => setExcluindo(l)}><Trash2 className="h-4 w-4" /></Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">Quando a mesma O.S. recebe um link novo, só o envio mais recente aparece aqui. Links cancelados e orçamentos excluídos ficam de fora.</p>

      <AlertDialog open={!!excluindo} onOpenChange={(o) => { if (!o && !apagando) setExcluindo(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir o orçamento {excluindo?.codigo_os || ""}?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <p>
                  {excluindo?.respondido_em
                    ? `O cliente já ${excluindo.decisao === "aprovado" ? "aprovou" : "recusou"} este orçamento. Ele sai desta lista e das contas.`
                    : "O link para de funcionar: se o cliente abrir, vai ver que foi cancelado."}
                </p>
                <p>A O.S. e os materiais dela <b>não</b> são apagados. {excluindo?.contato ? `O pedido ${excluindo.contato.codigo} volta para "Montando orçamento".` : ""}</p>
                <p>Se precisar, é só mandar um orçamento novo pela O.S.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={apagando}>Voltar</AlertDialogCancel>
            <AlertDialogAction disabled={apagando} onClick={(e) => { e.preventDefault(); excluir(); }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {apagando ? "Excluindo…" : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function CartaoOrcamento({ l, onCopiar, mensagem, onAbrir, onExcluir }: { l: Linha; onCopiar: (t: string) => void; mensagem: string; onAbrir: () => void; onExcluir?: () => void }) {
  const s = situacaoOrcamento(l);
  const link = buildPublicAppUrl(`/orcamento/${l.token}`);
  const tel = l.contato?.telefone ? telefoneWhatsApp(l.contato.telefone) : "";
  return (
    <Card>
      <CardContent className="space-y-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-mono text-sm font-medium text-primary">{l.codigo_os || "—"}</p>
            <p className="truncate font-medium">{l.cliente_nome || l.contato?.nome || "Cliente não identificado"}</p>
          </div>
          <span className="shrink-0 font-semibold tabular-nums">{reais(Number(l.total_enviado || 0))}</span>
        </div>
        <StatusDot tone={SITUACAO_ORCAMENTO[s].tom}>{SITUACAO_ORCAMENTO[s].rotulo}</StatusDot>
        <div className="flex flex-wrap gap-2">
          {s === "aguardando" && (
            <>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => onCopiar(link)}><Copy className="h-4 w-4" /> Copiar</Button>
              <Button size="sm" variant="outline" className="gap-1.5" asChild>
                <a href={`https://wa.me/${tel}?text=${encodeURIComponent(mensagem)}`} target="_blank" rel="noopener"><MessageCircle className="h-4 w-4" /> WhatsApp</a>
              </Button>
            </>
          )}
          <Button size="sm" variant="ghost" className="gap-1.5" onClick={onAbrir}><ClipboardList className="h-4 w-4" /> Abrir O.S.</Button>
          {onExcluir && <Button size="sm" variant="ghost" className="gap-1.5 text-muted-foreground" onClick={onExcluir}><Trash2 className="h-4 w-4" /> Excluir</Button>}
        </div>
      </CardContent>
    </Card>
  );
}
