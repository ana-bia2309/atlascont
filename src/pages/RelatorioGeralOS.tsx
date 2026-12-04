import { useCallback, useEffect, useState, useMemo } from "react";
import { DateInput } from "@/components/ui/date-input";
import { comAtivosVinculados } from "@/lib/os-ativos";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { RefreshCw, Search, X, FileText, Download, Eye, Filter, ClipboardList, SearchX } from "@/lib/icons";
import { EmptyState } from "@/components/ui/empty-state";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { exportarExcel } from "@/lib/docStyle";
import { STATUS_OPTIONS, getStatusTone } from "@/lib/os-status";
import { PageHeader } from "@/components/ui/page-header";
import { StatusDot, type StatusTone } from "@/components/ui/status-dot";

const PRIORIDADE_TONES: Record<string, StatusTone> = {
  "Baixa": "neutro",
  "Média": "info",
  "Alta": "laranja",
  "Crítica": "perigo",
};

type OSRow = {
  id: string;
  codigo_os: string | null;
  titulo: string | null;
  descricao: string | null;
  status: string | null;
  prioridade: string | null;
  origem: string | null;
  created_at: string | null;
  data_inicio: string | null;
  data_termino: string | null;
  finalizado_em: string | null;
  observacoes: string | null;
  responsible_user_id: string | null;
  criado_por: string | null;
  bloco_id: string | null;
  ativo_id: string | null;
  /** todos os ativos da O.S. (vinculados + campo antigo) */
  ativo_ids?: string[];
  custo_total: number | null;
  equipamentos: string | null;
  numero_os_externo: string | null;
  andar: string | null;
  sala: string | null;
};

type Material = {
  id: string;
  os_id: string;
  nome_material: string;
  quantidade: number;
  unidade: string;
  custo_unitario: number;
  custo_total_item: number;
};

type Profile = { id: string; nome: string };
type Bloco = { id: string; nome: string | null };
type Ativo = { id: string; nome: string };

const fmtDate = (d: string | null) => {
  if (!d) return "—";
  try { return format(/^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + "T00:00:00") : new Date(d), "dd/MM/yyyy"); } catch { return "—"; }
};

const fmtDateTime = (d: string | null) => {
  if (!d) return "—";
  try { return format(new Date(d), "dd/MM/yyyy HH:mm"); } catch { return "—"; }
};

export default function RelatorioGeralOS() {
  const { companyId } = useCompany();
  const [osList, setOsList] = useState<OSRow[]>([]);
  const [materiais, setMateriais] = useState<Material[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [blocos, setBlocos] = useState<Bloco[]>([]);
  const [ativos, setAtivos] = useState<Ativo[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewing, setViewing] = useState<OSRow | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportingWord, setExportingWord] = useState(false);

  const [filterStatus, setFilterStatus] = useState("__all__");
  const [filterTecnico, setFilterTecnico] = useState("__all__");
  const [filterBloco, setFilterBloco] = useState("__all__");
  const [filterAtivo, setFilterAtivo] = useState("__all__");
  const [filterOrigem, setFilterOrigem] = useState("__all__");
  const [filterSearch, setFilterSearch] = useState("");
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");

  const fetchData = useCallback(async () => {
    if (!companyId) { setLoading(false); return; }
    setLoading(true);
    try {
      const [osRes, matRes, profRes, blocoRes, ativoRes] = await Promise.all([
        (supabase as any).from("ordens_servico")
          .select("id, codigo_os, titulo, descricao, status, prioridade, origem, created_at, data_inicio, data_termino, finalizado_em, observacoes, responsible_user_id, criado_por, bloco_id, ativo_id, custo_total, equipamentos, numero_os_externo, andar, sala, natureza_servico")
          .eq("company_id", companyId)
          .eq("arquivada", false)
          .order("created_at", { ascending: false }),
        (supabase as any).from("materiais_os").select("id, os_id, nome_material, quantidade, unidade, custo_unitario, custo_total_item").eq("company_id", companyId),
        (supabase as any).from("profiles").select("id, nome").eq("company_id", companyId).order("nome"),
        (supabase as any).from("blocos").select("id, nome").eq("company_id", companyId).order("nome"),
        (supabase as any).from("ativos").select("id, nome").eq("company_id", companyId).order("nome"),
      ]);
      setOsList(await comAtivosVinculados<OSRow>(osRes?.data || []));
      setMateriais(matRes?.data || []);
      setProfiles(profRes?.data || []);
      setBlocos(blocoRes?.data || []);
      setAtivos(ativoRes?.data || []);
    } catch (err: any) {
      toast({ title: "Erro ao carregar dados", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const profilesMap = useMemo(() => Object.fromEntries(profiles.map(p => [p.id, p.nome])), [profiles]);
  const blocosMap = useMemo(() => Object.fromEntries(blocos.map(b => [b.id, b.nome || "—"])), [blocos]);
  const ativosMap = useMemo(() => Object.fromEntries(ativos.map(a => [a.id, a.nome])), [ativos]);
  const nomesAtivos = (os: OSRow) => (os.ativo_ids || []).map(id => ativosMap[id] || "—").join(", ");
  const materiaisByOs = useMemo(() => {
    const map: Record<string, Material[]> = {};
    materiais.forEach(m => {
      if (!map[m.os_id]) map[m.os_id] = [];
      map[m.os_id].push(m);
    });
    return map;
  }, [materiais]);

  const filtered = useMemo(() => {
    return osList.filter(os => {
      if (filterStatus !== "__all__" && (os.status || "").trim().toLowerCase() !== filterStatus.trim().toLowerCase()) return false;
      if (filterTecnico !== "__all__" && os.responsible_user_id !== filterTecnico) return false;
      if (filterBloco !== "__all__" && os.bloco_id !== filterBloco) return false;
      if (filterAtivo !== "__all__" && !(os.ativo_ids || []).includes(filterAtivo)) return false;
      if (filterOrigem !== "__all__" && os.origem !== filterOrigem) return false;
      
      // -------------------------------------------------------------
      // NOVA LÓGICA DE DATAS: Analisa o ciclo de vida da O.S.
      // -------------------------------------------------------------
      const dataInicio = os.created_at ? os.created_at.slice(0, 10) : "";
      const dataFimRaw = os.finalizado_em || os.data_termino;
      // Se a O.S. não tem data de fim, usamos uma data no futuro distante para mantê-la "aberta" na lógica
      const dataFim = dataFimRaw ? dataFimRaw.slice(0, 10) : "9999-12-31"; 

      // 1. Se a O.S. terminou ANTES da data inicial do filtro, ela fica de fora.
      if (filterDateFrom && dataFim < filterDateFrom) return false;
      
      // 2. Se a O.S. começou DEPOIS da data final do filtro, ela fica de fora.
      if (filterDateTo && dataInicio > filterDateTo) return false;
      // -------------------------------------------------------------

      if (filterSearch.trim()) {
        const q = filterSearch.toLowerCase();
        const match = [os.codigo_os, os.titulo, os.descricao, os.equipamentos]
          .some(f => (f || "").toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [osList, filterStatus, filterTecnico, filterBloco, filterAtivo, filterOrigem, filterSearch, filterDateFrom, filterDateTo]);

  const hasFilters = filterStatus !== "__all__" || filterTecnico !== "__all__" || filterBloco !== "__all__" ||
    filterAtivo !== "__all__" || filterOrigem !== "__all__" || filterSearch.trim() || filterDateFrom || filterDateTo;

  const clearFilters = () => {
    setFilterStatus("__all__"); setFilterTecnico("__all__"); setFilterBloco("__all__");
    setFilterAtivo("__all__"); setFilterOrigem("__all__"); setFilterSearch("");
    setFilterDateFrom(""); setFilterDateTo("");
  };

  const exportExcel = () => {
    const rows = filtered.map(os => ({
      "Código": os.codigo_os || "—",
      "Título": os.titulo || "—",
      "Status": os.status || "—",
      "Prioridade": os.prioridade || "—",
      "Origem": os.origem || "—",
      "Portal do Cliente": os.origem === "Portal do Cliente" ? `Sim (${os.numero_os_externo || ""})` : "Não",
      "Técnico": os.responsible_user_id ? profilesMap[os.responsible_user_id] || "—" : "—",
      "Bloco": os.bloco_id ? blocosMap[os.bloco_id] || "—" : "—",
      "Ativo": nomesAtivos(os) || "—",
      "Data Abertura": fmtDate(os.created_at),
      "Data Início": fmtDate(os.data_inicio),
      "Data Conclusão": fmtDate(os.finalizado_em || os.data_termino),
      "Custo Total (R$)": os.custo_total || 0,
      "Descrição": os.descricao || "—",
      "Observações": os.observacoes || "—",
      "Materiais": (materiaisByOs[os.id] || []).map(m => `${m.nome_material} (${m.quantidade} ${m.unidade})`).join("; ") || "—",
    }));
    const periodo = filterDateFrom || filterDateTo
      ? `Período: ${filterDateFrom ? fmtDate(filterDateFrom) : "início"} a ${filterDateTo ? fmtDate(filterDateTo) : "hoje"}`
      : undefined;
    exportarExcel(`relatorio-os-${format(new Date(), "yyyyMMdd")}.xlsx`, [
      { nome: "Ordens de Serviço", titulo: "Relatório Geral de Ordens de Serviço", subtitulo: periodo, linhas: rows },
    ]);
    toast({ title: "Excel exportado com sucesso!" });
  };

  const exportPDF = async () => {
    setExporting(true);
    try {
      const { generateRelatorioGeralPDF } = await import("@/lib/generateRelatorioGeralPDF");
      await generateRelatorioGeralPDF({
        osList: filtered,
        materiaisByOs,
        blocosMap,
        profilesMap,
        companyId: companyId || "",
        filterDateFrom,
        filterDateTo,
        companyName: "Atlas Control",
      });
      toast({ title: "PDF exportado com sucesso!" });
    } catch (err: any) {
      toast({ title: "Erro ao exportar PDF", description: err.message, variant: "destructive" });
    } finally {
      setExporting(false);
    }
  };

  const exportWord = async () => {
    setExportingWord(true);
    try {
      const { generateRelatorioGeralWord } = await import("@/lib/generateRelatorioGeralWord");
      await generateRelatorioGeralWord({
        osList: filtered,
        materiaisByOs,
        blocosMap,
        profilesMap,
        companyId: companyId || "",
        filterDateFrom,
        filterDateTo,
        companyName: "Atlas Control",
      });
      toast({ title: "Word exportado com sucesso!" });
    } catch (err: any) {
      toast({ title: "Erro ao exportar Word", description: err.message, variant: "destructive" });
    } finally {
      setExportingWord(false);
    }
  };

  const viewingMateriais = viewing ? (materiaisByOs[viewing.id] || []) : [];
  const totalGeral = filtered.reduce((s, os) => s + (os.custo_total || 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={["Relatórios", "Relatório Geral de O.S."]}
        title="Relatório Geral de O.S."
        description={<>{filtered.length} ordens encontradas</>}
        actions={
          <>
            <Button variant="outline" size="icon" onClick={fetchData} title="Atualizar">
              <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            </Button>
            <Button variant="outline" onClick={exportExcel} disabled={filtered.length === 0}>
              <Download className="mr-2 h-4 w-4" /> Excel
            </Button>
            <Button variant="outline" onClick={exportPDF} disabled={filtered.length === 0 || exporting}>
              <FileText className="mr-2 h-4 w-4" /> {exporting ? "Gerando..." : "PDF Completo"}
            </Button>
            <Button variant="outline" onClick={exportWord} disabled={filtered.length === 0 || exportingWord}>
              <FileText className="mr-2 h-4 w-4" /> {exportingWord ? "Gerando..." : "Word"}
            </Button>
          </>
        }
      />

      {/* Filtros */}
      <div className="rounded-lg border bg-card p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <Filter className="h-3.5 w-3.5" /> Filtros
          {hasFilters && (
            <Button variant="ghost" size="sm" className="h-6 px-2 text-xs gap-1" onClick={clearFilters}>
              <X className="h-3 w-3" /> Limpar
            </Button>
          )}
        </div>
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input value={filterSearch} onChange={e => setFilterSearch(e.target.value)} placeholder="Buscar código, título, equipamento..." className="pl-9" />
          </div>
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="w-44"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todos os status</SelectItem>
              {STATUS_OPTIONS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filterTecnico} onValueChange={setFilterTecnico}>
            <SelectTrigger className="w-44"><SelectValue placeholder="Técnico" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todos os técnicos</SelectItem>
              {profiles.map(p => <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filterBloco} onValueChange={setFilterBloco}>
            <SelectTrigger className="w-44"><SelectValue placeholder="Bloco" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todos os blocos</SelectItem>
              {blocos.map(b => <SelectItem key={b.id} value={b.id}>{b.nome}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filterAtivo} onValueChange={setFilterAtivo}>
            <SelectTrigger className="w-44"><SelectValue placeholder="Ativo" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todos os ativos</SelectItem>
              {ativos.map(a => <SelectItem key={a.id} value={a.id}>{a.nome}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filterOrigem} onValueChange={setFilterOrigem}>
            <SelectTrigger className="w-40"><SelectValue placeholder="Origem" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todas</SelectItem>
              <SelectItem value="Corretiva">Corretiva</SelectItem>
              <SelectItem value="Preventiva">Preventiva</SelectItem>
              <SelectItem value="Chamado">Chamado</SelectItem>
              <SelectItem value="Portal do Cliente">Portal do Cliente</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">De</span>
            <DateInput value={filterDateFrom} onChange={e => setFilterDateFrom(e.target.value)} className="w-36 h-9" />
            <span className="text-xs text-muted-foreground">até</span>
            <DateInput value={filterDateTo} onChange={e => setFilterDateTo(e.target.value)} className="w-36 h-9" />
          </div>
        </div>
      </div>

      {/* Resumo */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {([
          { label: "Total filtrado", value: filtered.length },
          { label: "Concluídas", value: filtered.filter(o => o.status === "Concluída").length, tone: "sucesso" },
          { label: "Em aberto", value: filtered.filter(o => !["Concluída","Cancelada"].includes(o.status || "")).length, tone: "atencao" },
          { label: "Custo total", value: `R$ ${totalGeral.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` },
        ] as { label: string; value: number | string; tone?: StatusTone }[]).map(s => (
          <div key={s.label} className="rounded-lg border bg-card p-4">
            {s.tone
              ? <StatusDot tone={s.tone} className="text-xs font-normal text-muted-foreground">{s.label}</StatusDot>
              : <p className="text-xs text-muted-foreground">{s.label}</p>}
            <p className="text-xl font-bold mt-1">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Lista */}
      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10 w-full rounded-md" />)}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={hasFilters ? SearchX : ClipboardList}
          title="Nenhuma O.S. encontrada"
          description={hasFilters ? "Nenhuma ordem de serviço bate com os filtros aplicados." : "Ainda não há ordens de serviço registradas."}
          action={hasFilters ? { label: "Limpar filtros", onClick: clearFilters } : undefined}
        />
      ) : (
        <div className="space-y-2">
          {filtered.map(os => {
            const mats = materiaisByOs[os.id] || [];
            return (
              <div key={os.id} className="rounded-xl border bg-card p-4 hover:bg-muted/20 transition-colors">
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="font-mono text-xs font-semibold text-muted-foreground">{os.codigo_os || "—"}</span>
                      <StatusDot tone={getStatusTone(os.status)} className="text-xs">
                        {os.status || "—"}
                      </StatusDot>
                      {os.prioridade && (
                        <StatusDot tone={PRIORIDADE_TONES[os.prioridade] || "neutro"} className="text-xs">
                          {os.prioridade}
                        </StatusDot>
                      )}
                      {os.origem && os.origem !== "Portal do Cliente" && (
                        <Badge variant="outline" className="text-xs border bg-muted text-muted-foreground">
                          {os.origem}
                        </Badge>
                      )}
                      {os.origem === "Portal do Cliente" && (
                        <Badge variant="outline" className="text-xs border bg-violet-50 text-violet-700 border-violet-200">
                          Portal do Cliente
                        </Badge>
                      )}
                    </div>
                    <p className="font-medium text-sm">{os.titulo || os.equipamentos || "—"}</p>
                    <div className="flex flex-wrap gap-3 mt-1 text-xs text-muted-foreground">
                      {os.responsible_user_id && <span>{profilesMap[os.responsible_user_id] || "—"}</span>}
                      {os.bloco_id && <span>{blocosMap[os.bloco_id] || "—"}</span>}
                      {(os.ativo_ids || []).length > 0 && <span>{nomesAtivos(os)}</span>}
                      <span>Aberta em {fmtDate(os.created_at)}</span>
                      {(os.finalizado_em || os.data_termino) && <span>Concluída em {fmtDate(os.finalizado_em || os.data_termino)}</span>}
                      {mats.length > 0 && <span>{mats.length} material(is)</span>}
                      {os.custo_total > 0 && (
                        <span className="text-primary font-medium">R$ {Number(os.custo_total).toFixed(2)}</span>
                      )}
                    </div>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => setViewing(os)} title="Ver detalhes">
                    <Eye className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Dialog detalhes */}
      <Dialog open={!!viewing} onOpenChange={o => !o && setViewing(null)}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 flex-wrap">
              <span className="font-mono">{viewing?.codigo_os}</span>
              {viewing && <StatusDot tone={getStatusTone(viewing.status)} className="text-xs">{viewing.status}</StatusDot>}
              {viewing?.origem === "Portal do Cliente" && (
                <Badge variant="outline" className="text-xs border bg-violet-50 text-violet-700 border-violet-200">
                  Portal do Cliente
                </Badge>
              )}
            </DialogTitle>
            <DialogDescription>{viewing?.titulo || viewing?.equipamentos || "Detalhes da O.S."}</DialogDescription>
          </DialogHeader>
          {viewing && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div><span className="text-muted-foreground">Técnico:</span> <strong>{viewing.responsible_user_id ? profilesMap[viewing.responsible_user_id] || "—" : "—"}</strong></div>
                <div><span className="text-muted-foreground">Prioridade:</span> <strong>{viewing.prioridade || "—"}</strong></div>
                <div><span className="text-muted-foreground">Bloco:</span> <strong>{viewing.bloco_id ? blocosMap[viewing.bloco_id] || "—" : "—"}</strong></div>
                <div><span className="text-muted-foreground">Ativo:</span> <strong>{nomesAtivos(viewing) || "—"}</strong></div>
                <div><span className="text-muted-foreground">Abertura:</span> <strong>{fmtDateTime(viewing.created_at)}</strong></div>
                <div><span className="text-muted-foreground">Conclusão:</span> <strong>{fmtDate(viewing.finalizado_em || viewing.data_termino)}</strong></div>
                <div><span className="text-muted-foreground">Origem:</span> <strong>{viewing.origem || "—"}</strong></div>
                <div><span className="text-muted-foreground">Custo total:</span> <strong className="text-primary">{viewing.custo_total ? `R$ ${Number(viewing.custo_total).toFixed(2)}` : "—"}</strong></div>
              </div>
              {viewing.descricao && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">Descrição</p>
                  <p className="rounded-lg bg-muted/50 p-3 whitespace-pre-line">{viewing.descricao}</p>
                </div>
              )}
              {viewing.observacoes && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">Observações</p>
                  <p className="rounded-lg bg-muted/50 p-3 whitespace-pre-line">{viewing.observacoes}</p>
                </div>
              )}
              {viewingMateriais.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-2">Materiais utilizados ({viewingMateriais.length})</p>
                  <div className="space-y-1.5">
                    {viewingMateriais.map(m => (
                      <div key={m.id} className="flex items-center justify-between rounded-lg border px-3 py-2 bg-muted/30">
                        <div>
                          <p className="text-sm font-medium">{m.nome_material}</p>
                          <p className="text-xs text-muted-foreground">{m.quantidade} {m.unidade} × R$ {Number(m.custo_unitario).toFixed(2)}</p>
                        </div>
                        <span className="text-sm font-semibold text-primary">R$ {Number(m.custo_total_item).toFixed(2)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between px-3 py-2 font-semibold text-sm border-t">
                      <span>Total materiais</span>
                      <span className="text-primary">R$ {viewingMateriais.reduce((s, m) => s + m.custo_total_item, 0).toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}