import { useState, useEffect, useCallback, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { StatusDot, type StatusTone } from "@/components/ui/status-dot";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { RefreshCw, Search, ShoppingCart, Package, PackageCheck, Clock, Filter, Trash2, Eye, FileText, X } from "@/lib/icons";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

type PedidoItem = {
  id: string;
  nome_material: string;
  quantidade: number;
  unidade: string;
  observacoes: string | null;
};

type Pedido = {
  id: string;
  numero: string | null;
  solicitante_id: string | null;
  responsavel_id: string | null;
  prazo: string | null;
  status: string;
  observacoes: string | null;
  created_at: string;
  solicitante_nome?: string;
  responsavel_nome?: string;
  estoque_entrada_por?: string | null;
  estoque_entrada_em?: string | null;
  estoque_entrada_por_nome?: string | null;
  itens: PedidoItem[];
};

// label (com emoji) continua sendo usado só no PDF; na tela usa-se text + tone (bolinha)
const STATUS_OPTIONS: { value: string; label: string; text: string; tone: StatusTone }[] = [
  { value: "pendente", label: "🟡 Pendente", text: "Pendente", tone: "atencao" },
  { value: "em_compra", label: "🔵 Em Compra", text: "Em Compra", tone: "info" },
  { value: "comprado", label: "🟢 Comprado", text: "Comprado", tone: "sucesso" },
  { value: "recebido", label: "✅ Armazenado", text: "Armazenado", tone: "sucesso" },
  { value: "cancelado", label: "🔴 Cancelado", text: "Cancelado", tone: "apagado" },
];

export default function PedidosRecebidos() {
  const { companyId } = useCompany();
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteNumero, setConfirmDeleteNumero] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [filterStatus, setFilterStatus] = useState("todos");
  const [filterSearch, setFilterSearch] = useState("");
  const [selected, setSelected] = useState<Pedido | null>(null);
  const [novoStatus, setNovoStatus] = useState("");
  const [statusDialog, setStatusDialog] = useState(false);
  const [saving, setSaving] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPedido, setDrawerPedido] = useState<Pedido | null>(null);
  const [companyNome, setCompanyNome] = useState("Atlas Control");
  const [entradaPedido, setEntradaPedido] = useState<Pedido | null>(null);
  const [entradaSaving, setEntradaSaving] = useState(false);

  useEffect(() => {
    if (!companyId) return;
    (supabase as any).from("companies").select("nome").eq("id", companyId).single()
      .then(({ data }: any) => { if (data?.nome) setCompanyNome(data.nome); });
  }, [companyId]);

  const fetchData = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    try {
      const [pedidosRes, profilesRes] = await Promise.all([
        (supabase as any).from("pedidos_compra")
          .select("*, pedidos_compra_itens(*)")
          .eq("company_id", companyId)
          .order("created_at", { ascending: false }),
        (supabase as any).from("profiles").select("id, nome").eq("company_id", companyId),
      ]);
      const profilesMap: Record<string, string> = {};
      (profilesRes.data || []).forEach((p: any) => { profilesMap[p.id] = p.nome; });
      setPedidos((pedidosRes.data || []).map((p: any) => ({
        ...p,
        solicitante_nome: profilesMap[p.solicitante_id] || "—",
        responsavel_nome: profilesMap[p.responsavel_id] || "—",
        estoque_entrada_por_nome: p.estoque_entrada_por ? (profilesMap[p.estoque_entrada_por] || "—") : null,
        itens: p.pedidos_compra_itens || [],
      })));
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const filtered = useMemo(() => {
    return pedidos.filter(p => {
      if (filterStatus !== "todos" && p.status !== filterStatus) return false;
      if (filterSearch.trim()) {
        const q = filterSearch.toLowerCase();
        if (!(p.numero || "").toLowerCase().includes(q) &&
            !(p.solicitante_nome || "").toLowerCase().includes(q) &&
            !(p.responsavel_nome || "").toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [pedidos, filterStatus, filterSearch]);

  const stats = useMemo(() => ({
    total: pedidos.length,
    pendentes: pedidos.filter(p => p.status === "pendente").length,
    em_compra: pedidos.filter(p => p.status === "em_compra").length,
    recebidos: pedidos.filter(p => p.status === "recebido").length,
  }), [pedidos]);

  const handleUpdateStatus = async () => {
    if (!selected || !novoStatus) return;
    setSaving(true);
    try {
      await (supabase as any).from("pedidos_compra")
        .update({ status: novoStatus, updated_at: new Date().toISOString() })
        .eq("id", selected.id);
      toast({ title: "Status atualizado!" });
      setStatusDialog(false); setSelected(null); setNovoStatus("");
      if (drawerPedido?.id === selected.id) setDrawerPedido(prev => prev ? { ...prev, status: novoStatus } : null);
      fetchData();
    } catch (e: any) {
      toast({ title: "Erro ao atualizar", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDarEntradaEstoque = async () => {
    if (!entradaPedido) return;
    setEntradaSaving(true);
    try {
      const { data, error } = await (supabase as any).rpc("dar_entrada_estoque_pedido", {
        p_pedido_id: entradaPedido.id,
      });
      if (error) throw error;
      toast({
        title: "Entrada no estoque realizada com sucesso.",
        description: `O pedido ${data?.numero || entradaPedido.numero} foi atualizado para "Armazenado".`,
      });
      setEntradaPedido(null);
      if (drawerPedido?.id === entradaPedido.id) setDrawerOpen(false);
      fetchData();
    } catch (e: any) {
      toast({
        title: "Não foi possível realizar a entrada no estoque. Nenhum item foi alterado.",
        description: e.message,
        variant: "destructive",
      });
    } finally {
      setEntradaSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDeleteId) return;
    setDeleting(true);
    try {
      await (supabase as any).from("pedidos_compra_itens").delete().eq("pedido_id", confirmDeleteId);
      await (supabase as any).from("pedidos_compra").delete().eq("id", confirmDeleteId);
      toast({ title: `Pedido ${confirmDeleteNumero} excluído` });
      setConfirmDeleteId(null);
      if (drawerOpen && drawerPedido?.id === confirmDeleteId) setDrawerOpen(false);
      fetchData();
    } catch (e: any) {
      toast({ title: "Erro ao excluir", description: e.message, variant: "destructive" });
    } finally {
      setDeleting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const opt = STATUS_OPTIONS.find(o => o.value === status);
    return <StatusDot tone={opt?.tone || "neutro"}>{opt?.text || status}</StatusDot>;
  };

  const gerarPDF = (p: Pedido) => {
    const numero = p.numero || `PED-${p.id.slice(0, 6).toUpperCase()}`;
    const dataEmissao = format(new Date(), "dd/MM/yyyy HH:mm", { locale: ptBR });
    const statusOpt = STATUS_OPTIONS.find(o => o.value === p.status);
    const itensHtml = (p.itens || []).map((item, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td style="font-weight:600;">${item.nome_material}</td>
        <td style="text-align:center;">${item.quantidade}</td>
        <td style="text-align:center;">${item.unidade}</td>
        <td style="color:#5F6675;">${item.observacoes || "—"}</td>
      </tr>`).join("");
    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"/><title>Pedido ${numero}</title>
<style>* { margin:0; padding:0; box-sizing:border-box; } body { font-family:Arial,Helvetica,sans-serif; color:#1A1D2B; background:#fff; padding:40px; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
.header { display:flex; justify-content:space-between; align-items:flex-start; border-bottom:2px solid #39345B; padding-bottom:16px; margin-bottom:24px; }
.brand-name { font-size:20px; font-weight:700; color:#39345B; } .brand-sub { font-size:12px; color:#5F6675; margin-top:2px; }
.doc-numero { font-size:18px; font-weight:700; color:#39345B; text-align:right; } .doc-data { font-size:11px; color:#5F6675; text-align:right; margin-top:2px; }
.section { margin-bottom:22px; } .section-title { font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:.04em; color:#39345B; margin-bottom:8px; padding-bottom:4px; border-bottom:1px solid #DDE1E8; }
.info-grid { display:grid; grid-template-columns:1fr 1fr 1fr; gap:14px; } .info-item label { font-size:11px; color:#5F6675; display:block; }
.info-item span { font-size:13px; font-weight:600; } .status-badge { padding:2px 10px; border-radius:999px; font-size:11px; font-weight:600; background:#ECEAF6; color:#39345B; }
.obs { background:#F6F7FA; border:1px solid #DDE1E8; border-radius:4px; padding:10px 12px; font-size:13px; }
table { width:100%; border-collapse:collapse; border:1px solid #DDE1E8; } thead tr { background:#39345B; }
thead th { padding:8px 10px; text-align:left; font-size:11px; font-weight:700; color:#fff; border:1px solid #39345B; }
tbody td { padding:7px 10px; font-size:12.5px; border:1px solid #DDE1E8; } tbody tr:nth-child(even) { background:#F6F7FA; }
.footer { margin-top:36px; padding-top:10px; border-top:1px solid #DDE1E8; display:flex; justify-content:space-between; }
.footer-left, .footer-right { font-size:10px; color:#5F6675; } @media print { body { padding:20px; } }</style></head>
<body><div class="header"><div><div class="brand-name">${companyNome}</div><div class="brand-sub">Atlas Control · Pedido de Compra</div></div>
<div><div class="doc-numero">${numero}</div><div class="doc-data">Emitido em ${dataEmissao}</div></div></div>
<div class="section"><div class="section-title">Informações Gerais</div><div class="info-grid">
<div class="info-item"><label>Solicitante</label><span>${p.solicitante_nome || "—"}</span></div>
<div class="info-item"><label>Responsável</label><span>${p.responsavel_nome || "—"}</span></div>
<div class="info-item"><label>Status</label><span class="status-badge">${statusOpt?.text || p.status}</span></div>
<div class="info-item"><label>Criado em</label><span>${format(new Date(p.created_at), "dd/MM/yyyy", { locale: ptBR })}</span></div>
<div class="info-item"><label>Prazo</label><span>${p.prazo ? format(new Date(p.prazo + "T00:00:00"), "dd/MM/yyyy") : "—"}</span></div>
<div class="info-item"><label>Total de Itens</label><span>${(p.itens || []).length} item(s)</span></div></div></div>
${p.observacoes ? `<div class="section"><div class="section-title">Observações</div><div class="obs">${p.observacoes}</div></div>` : ""}
<div class="section"><div class="section-title">Itens do Pedido</div>
<table><thead><tr><th style="width:40px">#</th><th>Material</th><th style="width:80px;text-align:center">Qtd</th><th style="width:80px;text-align:center">Un.</th><th>Obs.</th></tr></thead>
<tbody>${itensHtml}</tbody></table></div>
<div class="footer"><div class="footer-left">Atlas Control · Gerado em ${dataEmissao}</div>
<div class="footer-right">${numero} · ${(p.itens || []).length} item(s)</div></div></body></html>`;
    const win = window.open("", "_blank");
    if (!win) { toast({ title: "Popup bloqueado", variant: "destructive" }); return; }
    win.document.write(html); win.document.close(); win.focus();
    setTimeout(() => { win.print(); }, 500);
  };

  const gerarExcel = (pedidosList: Pedido[]) => {
    const rows = [
      ["Número", "Solicitante", "Responsável", "Prazo", "Status", "Itens", "Data"],
      ...pedidosList.map(p => [
        p.numero || "",
        p.solicitante_nome || "",
        p.responsavel_nome || "",
        p.prazo ? format(new Date(p.prazo + "T00:00:00"), "dd/MM/yyyy") : "",
        p.status,
        String((p.itens || []).length),
        format(new Date(p.created_at), "dd/MM/yyyy"),
      ])
    ];
    const csv = rows.map(r => r.map(c => `"${c}"`).join(";")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pedidos_${format(new Date(), "yyyyMMdd")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={["Almoxarifado", "Pedidos Recebidos"]}
        title="Pedidos Recebidos"
        description="Acompanhe e gerencie todos os pedidos de compra."
        actions={
          <>
            <Button variant="outline" onClick={() => gerarExcel(filtered)}>
              <FileText className="h-4 w-4 mr-2" /> Exportar Excel
            </Button>
            <Button variant="outline" size="icon" onClick={fetchData}>
              <RefreshCw className="h-4 w-4" />
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card><CardHeader className="pb-1 pt-4 px-4"><CardTitle className="text-xs text-muted-foreground">Total</CardTitle></CardHeader>
          <CardContent className="px-4 pb-4"><span className="text-3xl font-bold">{stats.total}</span></CardContent></Card>
        <Card><CardHeader className="pb-1 pt-4 px-4"><CardTitle className="text-xs font-medium text-muted-foreground"><StatusDot tone="atencao" className="text-xs font-medium text-muted-foreground">Pendentes</StatusDot></CardTitle></CardHeader>
          <CardContent className="px-4 pb-4"><span className="text-3xl font-bold">{stats.pendentes}</span></CardContent></Card>
        <Card><CardHeader className="pb-1 pt-4 px-4"><CardTitle className="text-xs font-medium text-muted-foreground"><StatusDot tone="info" className="text-xs font-medium text-muted-foreground">Em Compra</StatusDot></CardTitle></CardHeader>
          <CardContent className="px-4 pb-4"><span className="text-3xl font-bold">{stats.em_compra}</span></CardContent></Card>
        <Card><CardHeader className="pb-1 pt-4 px-4"><CardTitle className="text-xs font-medium text-muted-foreground"><StatusDot tone="sucesso" className="text-xs font-medium text-muted-foreground">Armazenados</StatusDot></CardTitle></CardHeader>
          <CardContent className="px-4 pb-4"><span className="text-3xl font-bold">{stats.recebidos}</span></CardContent></Card>
      </div>

      <div className="flex flex-wrap gap-3 rounded-lg border bg-card p-4">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Filter className="h-3.5 w-3.5" /> Filtros:
        </div>
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input value={filterSearch} onChange={e => setFilterSearch(e.target.value)}
            placeholder="Número, solicitante, responsável..." className="pl-9 h-9" />
        </div>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-[160px] h-9"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos</SelectItem>
            {STATUS_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.text}</SelectItem>)}
          </SelectContent>
        </Select>
        {(filterStatus !== "todos" || filterSearch) && (
          <Button variant="ghost" size="sm" onClick={() => { setFilterStatus("todos"); setFilterSearch(""); }}>
            Limpar filtros
          </Button>
        )}
        <span className="ml-auto text-xs text-muted-foreground self-center">{filtered.length} resultado(s)</span>
      </div>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full rounded-md" />
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-md" />
          ))}
        </div>
      ) :
        filtered.length === 0 ? (
          <EmptyState icon={ShoppingCart} title="Nenhum pedido encontrado" />
        ) : (
          <div className="rounded-lg border bg-card overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="">Número</TableHead>
                  <TableHead className="">Solicitante</TableHead>
                  <TableHead className="">Responsável</TableHead>
                  <TableHead className="">Prazo</TableHead>
                  <TableHead className="">Itens</TableHead>
                  <TableHead className="">Status</TableHead>
                  <TableHead className="">Data</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map(p => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono font-semibold text-primary">{p.numero || `PED-${p.id.slice(0, 6).toUpperCase()}`}</TableCell>
                    <TableCell>{p.solicitante_nome}</TableCell>
                    <TableCell>{p.responsavel_nome}</TableCell>
                    <TableCell>{p.prazo ? format(new Date(p.prazo + "T00:00:00"), "dd/MM/yyyy") : "—"}</TableCell>
                    <TableCell><span className="text-xs bg-muted px-2 py-0.5 rounded-full">{(p.itens || []).length} item(s)</span></TableCell>
                    <TableCell>{getStatusBadge(p.status)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{format(new Date(p.created_at), "dd/MM/yyyy", { locale: ptBR })}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7" title="Visualizar" onClick={() => { setDrawerPedido(p); setDrawerOpen(true); }}><Eye className="h-3.5 w-3.5" /></Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7" title="Baixar PDF" onClick={() => gerarPDF(p)}><FileText className="h-3.5 w-3.5" /></Button>
                        {p.status === "comprado" ? (
                          <Button variant="ghost" size="sm" className="h-7 text-xs text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800 gap-1"
                            onClick={() => setEntradaPedido(p)}>
                            <PackageCheck className="h-3.5 w-3.5" /> Dar Entrada no Estoque
                          </Button>
                        ) : p.status === "recebido" ? (
                          <span className="text-xs text-muted-foreground px-2 flex items-center gap-1">
                            <PackageCheck className="h-3.5 w-3.5" /> Entrada realizada
                          </span>
                        ) : null}
                        <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => { setSelected(p); setNovoStatus(p.status); setStatusDialog(true); }}>Atualizar Status</Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:bg-destructive/10" title="Excluir"
                          onClick={() => { setConfirmDeleteId(p.id); setConfirmDeleteNumero(p.numero || `PED-${p.id.slice(0,6).toUpperCase()}`); }}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )
      }

      {/* Drawer */}
      {drawerOpen && drawerPedido && (
        <div className="fixed inset-0 z-50 flex">
          <div className="flex-1 bg-black/40" onClick={() => setDrawerOpen(false)} />
          <div className="w-full max-w-lg bg-background shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <div className="flex items-center gap-3">
                <ShoppingCart className="h-5 w-5 text-primary" />
                <div>
                  <p className="font-mono font-bold text-lg text-primary">{drawerPedido.numero || `PED-${drawerPedido.id.slice(0, 6).toUpperCase()}`}</p>
                  <p className="text-xs text-muted-foreground">Criado em {format(new Date(drawerPedido.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={() => gerarPDF(drawerPedido)}>
                  <FileText className="h-3.5 w-3.5" /> PDF
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setDrawerOpen(false)}><X className="h-4 w-4" /></Button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="flex items-center justify-between flex-wrap gap-2">
                {getStatusBadge(drawerPedido.status)}
                <div className="flex items-center gap-2">
                  {drawerPedido.status === "comprado" && (
                    <Button variant="outline" size="sm" className="h-7 text-xs text-emerald-700 border-emerald-200 hover:bg-emerald-50 gap-1"
                      onClick={() => setEntradaPedido(drawerPedido)}>
                      <PackageCheck className="h-3.5 w-3.5" /> Dar Entrada no Estoque
                    </Button>
                  )}
                  <Button variant="outline" size="sm" className="h-7 text-xs"
                    onClick={() => { setSelected(drawerPedido); setNovoStatus(drawerPedido.status); setStatusDialog(true); }}>
                    Atualizar Status
                  </Button>
                </div>
              </div>
              {drawerPedido.status === "recebido" && drawerPedido.estoque_entrada_em && (
                <div className="rounded-md bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
                  Entrada no estoque realizada{drawerPedido.estoque_entrada_por_nome ? ` por ${drawerPedido.estoque_entrada_por_nome}` : ""} em {format(new Date(drawerPedido.estoque_entrada_em), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}.
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1"><p className="text-xs text-muted-foreground">Solicitante</p><p className="text-sm font-medium">{drawerPedido.solicitante_nome}</p></div>
                <div className="space-y-1"><p className="text-xs text-muted-foreground">Responsável</p><p className="text-sm font-medium">{drawerPedido.responsavel_nome}</p></div>
                <div className="space-y-1"><p className="text-xs text-muted-foreground">Prazo</p><p className="text-sm font-medium">{drawerPedido.prazo ? format(new Date(drawerPedido.prazo + "T00:00:00"), "dd/MM/yyyy") : "—"}</p></div>
                <div className="space-y-1"><p className="text-xs text-muted-foreground">Total de Itens</p><p className="text-sm font-medium">{(drawerPedido.itens || []).length} item(s)</p></div>
              </div>
              {drawerPedido.observacoes && (
                <div className="rounded-md bg-muted/50 border p-3"><p className="text-xs font-semibold text-muted-foreground mb-1">Observações</p><p className="text-sm">{drawerPedido.observacoes}</p></div>
              )}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">Itens do Pedido</p>
                <div className="rounded-md border overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50">
                      <tr>
                        <th className="text-left px-3 py-2 text-xs font-semibold text-muted-foreground">Material</th>
                        <th className="text-center px-3 py-2 text-xs font-semibold text-muted-foreground w-20">Qtd</th>
                        <th className="text-center px-3 py-2 text-xs font-semibold text-muted-foreground w-16">Un.</th>
                        <th className="text-left px-3 py-2 text-xs font-semibold text-muted-foreground">Obs.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(drawerPedido.itens || []).map((item, idx) => (
                        <tr key={idx} className="border-t">
                          <td className="px-3 py-2.5 font-medium">{item.nome_material}</td>
                          <td className="px-3 py-2.5 text-center">{item.quantidade}</td>
                          <td className="px-3 py-2.5 text-center text-muted-foreground">{item.unidade}</td>
                          <td className="px-3 py-2.5 text-muted-foreground text-xs">{item.observacoes || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dialog Status */}
      <Dialog open={statusDialog} onOpenChange={o => { if (!o) { setStatusDialog(false); setSelected(null); } }}>
        <DialogContent className="sm:max-w-[380px]">
          <DialogHeader><DialogTitle>Atualizar Status</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">Pedido: <strong>{selected?.numero}</strong></p>
            <Select value={novoStatus} onValueChange={setNovoStatus}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{STATUS_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.text}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStatusDialog(false)}>Cancelar</Button>
            <Button onClick={handleUpdateStatus} disabled={saving}>{saving ? "Salvando..." : "Salvar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Dar Entrada no Estoque */}
      <Dialog open={!!entradaPedido} onOpenChange={o => { if (!o && !entradaSaving) setEntradaPedido(null); }}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader><DialogTitle>Dar entrada no estoque</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-muted-foreground">Deseja realmente dar entrada no estoque dos itens deste pedido?</p>
            <div className="rounded-md bg-muted/50 border p-3 text-sm space-y-1">
              <p><span className="text-muted-foreground">Pedido:</span> <strong className="font-mono">{entradaPedido?.numero}</strong></p>
              <p><span className="text-muted-foreground">Itens:</span> <strong>{(entradaPedido?.itens || []).length} item(s)</strong></p>
            </div>
            <div className="rounded-md bg-blue-50 border border-blue-200 p-3 text-xs text-blue-800">
              O estoque de cada material será atualizado com a quantidade do pedido e o status mudará para "Armazenado".
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEntradaPedido(null)} disabled={entradaSaving}>Cancelar</Button>
            <Button onClick={handleDarEntradaEstoque} disabled={entradaSaving}>
              {entradaSaving ? "Processando..." : "Confirmar entrada"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Confirmar Exclusão */}
      <Dialog open={!!confirmDeleteId} onOpenChange={o => { if (!o) setConfirmDeleteId(null); }}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader><DialogTitle>Confirmar exclusão</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-muted-foreground">Tem certeza que deseja excluir o pedido <strong>{confirmDeleteNumero}</strong>?</p>
            <div className="rounded-md bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
              Esta ação não pode ser desfeita.
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDeleteId(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>{deleting ? "Excluindo..." : "Excluir"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}