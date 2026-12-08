import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format, subDays } from "date-fns";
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
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ClipboardList, Download, Mail, MapPin, MessageCircle, RefreshCw, Search, Users } from "@/lib/icons";
import { exportarExcel } from "@/lib/docStyle";
import { STATUS_PEDIDO, linkMapa, telefoneWhatsApp, type PedidoOrcamento } from "@/lib/pedidoOrcamento";
import { SITUACAO_ORCAMENTO, agruparClientes, situacaoOrcamento, type Cliente, type LinkOrcamento } from "@/lib/comercial";

const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const data = (iso: string) => format(new Date(iso), "dd/MM/yyyy", { locale: ptBR });

export default function Clientes() {
  const { companyId } = useCompany();
  const { can } = usePermissions();
  const navigate = useNavigate();
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState<Cliente | null>(null);

  const carregar = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    const [p, l] = await Promise.all([
      (supabase as any).from("pedidos_orcamento").select("*").eq("company_id", companyId).order("created_at", { ascending: false }).limit(3000),
      (supabase as any).from("orcamento_links")
        .select("id, token, os_id, created_at, expira_em, revogado, total_enviado, respondido_em, decisao, cliente_nome, cliente_documento, justificativa")
        .eq("company_id", companyId).order("created_at", { ascending: false }).limit(3000),
    ]);
    if (p.error) toast({ title: "Não foi possível carregar os pedidos", description: p.error.message, variant: "destructive" });
    const links = (l.data || []) as LinkOrcamento[];
    const osIds = Array.from(new Set(links.map((x) => x.os_id)));
    const os = osIds.length ? await (supabase as any).from("ordens_servico").select("id, codigo_os, titulo").in("id", osIds) : { data: [] };
    const osPorId = new Map<string, any>((os.data || []).map((o: any) => [o.id, o]));
    setClientes(agruparClientes(
      (p.data || []) as PedidoOrcamento[],
      links.map((x) => ({ ...x, codigo_os: osPorId.get(x.os_id)?.codigo_os ?? null, titulo: osPorId.get(x.os_id)?.titulo ?? null })),
    ));
    setLoading(false);
  }, [companyId]);

  useEffect(() => { carregar(); }, [carregar]);

  const filtrados = useMemo(() => {
    const t = busca.trim().toLowerCase();
    if (!t) return clientes;
    return clientes.filter((c) => [c.nome, c.empresa, c.email, c.telefone, c.documento, c.cidade]
      .some((x) => (x || "").toLowerCase().includes(t)));
  }, [clientes, busca]);

  const resumo = useMemo(() => {
    const desde = subDays(new Date(), 30).toISOString();
    return {
      total: clientes.length,
      novos: clientes.filter((c) => {
        const primeiro = [...c.pedidos.map((p) => p.created_at), ...c.orcamentos.map((o) => o.created_at)].sort()[0];
        return primeiro && primeiro >= desde;
      }).length,
      comAprovado: clientes.filter((c) => c.aprovados > 0).length,
      valor: clientes.reduce((s, c) => s + c.valorAprovado, 0),
    };
  }, [clientes]);

  const exportar = () => {
    exportarExcel("clientes", [{
      nome: "Clientes",
      titulo: "Clientes",
      subtitulo: `${filtrados.length} cliente(s)`,
      linhas: filtrados.map((c) => ({
        Nome: c.nome,
        Empresa: c.empresa || "",
        "CPF/CNPJ": c.documento || "",
        Telefone: c.telefone || "",
        "E-mail": c.email || "",
        Cidade: c.cidade || "",
        Endereço: c.endereco || "",
        Pedidos: c.pedidos.length,
        Orçamentos: c.orcamentos.length,
        Aprovados: c.aprovados,
        "Valor aprovado (R$)": Math.round(c.valorAprovado * 100) / 100,
        "Último contato": data(c.ultimoContato),
      })),
    }]);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={["Comercial", "Clientes"]}
        title="Clientes"
        description="Quem já pediu orçamento ou recebeu um orçamento por link, com o histórico de cada um."
        actions={
          <div className="flex gap-2">
            {can("clientes.exportar") && (
              <Button variant="outline" className="gap-1.5" onClick={exportar} disabled={!filtrados.length}><Download className="h-4 w-4" /> Excel</Button>
            )}
            <Button variant="outline" size="icon" onClick={carregar} title="Atualizar"><RefreshCw className="h-4 w-4" /></Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Clientes" value={resumo.total} />
        <StatTile label="Novos (30 dias)" tone="info" value={resumo.novos} />
        <StatTile label="Já aprovaram orçamento" tone="sucesso" value={resumo.comAprovado}
          detalhe={resumo.total ? `${Math.round((resumo.comAprovado / resumo.total) * 100)}% dos clientes` : "—"} />
        <StatTile label="Valor aprovado" tone="roxo" value={reais(resumo.valor)} detalhe="somando todos os clientes" />
      </div>

      <div className="relative sm:w-80">
        <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome, telefone, e-mail, cidade…" className="h-9 pl-8" />
      </div>

      <div className="overflow-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Cliente</TableHead>
              <TableHead className="hidden md:table-cell">Contato</TableHead>
              <TableHead className="hidden lg:table-cell">Cidade</TableHead>
              <TableHead className="w-[90px] text-center">Pedidos</TableHead>
              <TableHead className="hidden w-[110px] text-center sm:table-cell">Orçamentos</TableHead>
              <TableHead className="w-[140px] text-right">Aprovado</TableHead>
              <TableHead className="hidden w-[120px] md:table-cell">Último contato</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? Array.from({ length: 4 }).map((_, i) => (
              <TableRow key={i}><TableCell colSpan={7}><Skeleton className="h-6" /></TableCell></TableRow>
            )) : filtrados.length === 0 ? (
              <TableRow><TableCell colSpan={7}>
                <EmptyState icon={Users} title={busca ? "Ninguém encontrado" : "Nenhum cliente ainda"}
                  description={busca ? "Tente outro termo." : "Os clientes aparecem aqui quando pedem orçamento pelo link ou respondem a um orçamento enviado."} className="py-6" />
              </TableCell></TableRow>
            ) : filtrados.map((c) => (
              <TableRow key={c.chave} className="cursor-pointer" onClick={() => setAberto(c)}>
                <TableCell>
                  <div className="font-medium">{c.nome}</div>
                  <div className="text-xs text-muted-foreground">{c.empresa || c.documento || ""}</div>
                </TableCell>
                <TableCell className="hidden text-xs md:table-cell">
                  <div>{c.telefone || "—"}</div>
                  <div className="text-muted-foreground">{c.email}</div>
                </TableCell>
                <TableCell className="hidden text-sm lg:table-cell">{c.cidade || "—"}</TableCell>
                <TableCell className="text-center tabular-nums">{c.pedidos.length}</TableCell>
                <TableCell className="hidden text-center tabular-nums sm:table-cell">{c.orcamentos.length}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {c.aprovados ? reais(c.valorAprovado) : <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell className="hidden text-xs md:table-cell">{data(c.ultimoContato)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={!!aberto} onOpenChange={(o) => { if (!o) setAberto(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[620px]">
          {aberto && (
            <>
              <DialogHeader>
                <DialogTitle>{aberto.nome}</DialogTitle>
                <DialogDescription>
                  {[aberto.empresa, aberto.documento].filter(Boolean).join(" · ") || "Cliente"} · último contato em {data(aberto.ultimoContato)}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 text-sm">
                <div className="space-y-1.5 rounded-lg border p-3">
                  {aberto.endereco && (
                    <p className="flex items-start gap-1.5 text-muted-foreground">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                      <a href={linkMapa(aberto.endereco)} target="_blank" rel="noopener" className="hover:underline">{aberto.endereco}</a>
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {aberto.telefone && (
                      <Button size="sm" variant="outline" className="gap-1.5" asChild>
                        <a href={`https://wa.me/${telefoneWhatsApp(aberto.telefone)}`} target="_blank" rel="noopener"><MessageCircle className="h-4 w-4" /> {aberto.telefone}</a>
                      </Button>
                    )}
                    {aberto.email && (
                      <Button size="sm" variant="outline" className="gap-1.5" asChild>
                        <a href={`mailto:${aberto.email}`}><Mail className="h-4 w-4" /> {aberto.email}</a>
                      </Button>
                    )}
                    {!aberto.telefone && !aberto.email && <p className="text-xs text-muted-foreground">Sem telefone ou e-mail: o cliente só respondeu um orçamento.</p>}
                  </div>
                </div>

                {aberto.pedidos.length > 0 && (
                  <div>
                    <p className="mb-1.5 font-medium">Pedidos de orçamento</p>
                    <div className="divide-y rounded-lg border">
                      {aberto.pedidos.map((p) => (
                        <div key={p.id} className="flex items-start justify-between gap-3 p-2.5">
                          <div className="min-w-0">
                            <p className="font-mono text-xs text-primary">{p.codigo} · {data(p.created_at)}</p>
                            <p className="line-clamp-2">{p.descricao}</p>
                          </div>
                          <StatusDot tone={STATUS_PEDIDO[p.status].tom} className="shrink-0 text-xs">{STATUS_PEDIDO[p.status].rotulo}</StatusDot>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {aberto.orcamentos.length > 0 && (
                  <div>
                    <p className="mb-1.5 font-medium">Orçamentos enviados</p>
                    <div className="divide-y rounded-lg border">
                      {aberto.orcamentos.map((o) => {
                        const s = situacaoOrcamento(o);
                        return (
                          <button key={o.id} type="button" onClick={() => navigate(`/ordens-servico?os=${o.os_id}`)}
                            className="flex w-full items-start justify-between gap-3 p-2.5 text-left hover:bg-muted/50">
                            <div className="min-w-0">
                              <p className="flex items-center gap-1 font-mono text-xs text-primary"><ClipboardList className="h-3.5 w-3.5" /> {o.codigo_os || "O.S."} · {data(o.created_at)}</p>
                              <p className="line-clamp-1">{o.titulo}</p>
                            </div>
                            <div className="shrink-0 text-right">
                              <p className="font-medium tabular-nums">{reais(Number(o.total_enviado || 0))}</p>
                              <StatusDot tone={SITUACAO_ORCAMENTO[s].tom} className="text-xs">{SITUACAO_ORCAMENTO[s].rotulo}</StatusDot>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
