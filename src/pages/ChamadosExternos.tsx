import { useCallback, useEffect, useMemo, useState } from "react";
import { DateInput } from "@/components/ui/date-input";
import { PlantaMiniMapa } from "@/components/planta/PlantaMiniMapa";
import { PageHeader } from "@/components/ui/page-header";
import { StatusDot, type StatusTone } from "@/components/ui/status-dot";
import { useCompany } from "@/hooks/use-company";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useRealtime } from "@/hooks/use-realtime";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/use-permissions";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { MessagesSquare, Search, RefreshCw, Eye, X, Check, Loader2, Filter, Trash2, Sparkles } from "@/lib/icons";
import { PRIORIDADES, PRIORIDADE_TOM, situacaoResposta } from "@/lib/slaPainel";
import { useSearchParams } from "react-router-dom";
import { ConversaChamado } from "@/components/ConversaChamado";
import { MessageCircle } from "@/lib/icons";

type ChamadoExterno = {
  id: string;
  codigo: string;
  status: string;
  ativo_id: string | null;
  ativo_nome: string | null;
  ativo_codigo: string | null;
  bloco_id: string | null;
  bloco_nome: string | null;
  andar: string | null;
  sala: string | null;
  area: string | null;
  ambiente: string | null;
  descricao_problema: string;
  solicitante_id: string | null;
  solicitante_nome: string | null;
  responsavel_id: string | null;
  os_id: string | null;
  justificativa_recusa: string | null;
  analisado_em: string | null;
  analisado_por: string | null;
  analisado_por_nome: string | null;
  created_at: string;
  canal?: string | null;
  telefone?: string | null;
  ramal?: string | null;
  foto_path?: string | null;
  cancelado_em?: string | null;
  avaliacao?: number | null;
  avaliacao_comentario?: string | null;
  prioridade?: string | null;
  prioridade_origem?: string | null;
  sla_resposta_limite?: string | null;
  tipo_servico_sugerido?: string | null;
  equipe_visto_em?: string | null;
  ia_motivo?: string | null;
  ia_fonte?: string | null;
};

type Apoio = { chamado_id: string; comentario: string | null; created_at: string; nome: string | null };

type Complemento = { id: string; texto: string | null; foto_path: string | null; autor_nome: string | null; created_at: string };

const STATUS_LABELS: Record<string, string> = {
  "Em análise": "Em análise",
  "Encerrado": "Encerrado",
};

const statusColor = (s: string) => {
  switch (s) {
    case "Em análise": return "bg-amber-500/15 text-amber-700 border-amber-500/30";
    case "Encerrado": return "bg-zinc-200 text-zinc-700 border-zinc-300";
    default: return "bg-muted text-muted-foreground border-border";
  }
};

// Resultado dentro do status "Encerrado": Aprovado (gerou O.S.) ou Recusado (com justificativa)
const getResultado = (c: { status: string; os_id: string | null; justificativa_recusa: string | null; cancelado_em?: string | null }) => {
  if (c.status !== "Encerrado") return null;
  if (c.os_id) return "Aprovado";
  if (c.cancelado_em) return "Cancelado";
  if (c.justificativa_recusa) return "Recusado";
  return null;
};

const resultadoColor = (r: string) => {
  switch (r) {
    case "Aprovado": return "bg-emerald-500/15 text-emerald-700 border-emerald-500/30";
    case "Recusado": return "bg-red-500/15 text-red-700 border-red-500/30";
    case "Cancelado": return "bg-zinc-200 text-zinc-700 border-zinc-300";
    default: return "bg-muted text-muted-foreground border-border";
  }
};

// Cor da bolinha de situação (lista de chamados)
const situacaoTone = (status: string, resultado: string | null): StatusTone => {
  if (resultado === "Aprovado") return "sucesso";
  if (resultado === "Recusado") return "perigo";
  if (status === "Em análise") return "atencao";
  return "neutro";
};

function FotoChamado({ path, titulo = "Foto enviada:" }: { path: string; titulo?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let ativo = true;
    supabase.storage.from("chamados-fotos").createSignedUrl(path, 3600).then(({ data }) => {
      if (ativo) setUrl(data?.signedUrl ?? null);
    });
    return () => { ativo = false; };
  }, [path]);
  if (!url) return null;
  return (
    <div>
      <div className="font-semibold mb-1">{titulo}</div>
      <a href={url} target="_blank" rel="noopener">
        <img src={url} alt="Foto do problema" className="max-h-60 rounded-md border object-contain" />
      </a>
    </div>
  );
}

export default function ChamadosExternos() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { companyId } = useCompany();
  const { session } = useAuth();
  const { can } = usePermissions();
  const podeVer = can("chamados_externos.visualizar");
  const podeAnalisar = can("chamados_externos.analisar");

  const [chamados, setChamados] = useState<ChamadoExterno[]>([]);
  const [osCodes, setOsCodes] = useState<Record<string, string>>({});
  const [apoios, setApoios] = useState<Record<string, Apoio[]>>({});
  // Última mensagem do solicitante em cada chamado (para marcar "mensagem nova")
  const [ultimaMsg, setUltimaMsg] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [profileNome, setProfileNome] = useState<string | null>(null);

  const [filterStatus, setFilterStatus] = useState("Em análise");
  const [filterCodigo, setFilterCodigo] = useState("");
  const [filterEquipamento, setFilterEquipamento] = useState("");
  const [filterDataInicio, setFilterDataInicio] = useState("");
  const [filterDataFim, setFilterDataFim] = useState("");
  const [filterResultado, setFilterResultado] = useState("__all__");

  const [analyzing, setAnalyzing] = useState<ChamadoExterno | null>(null);
  const [complementos, setComplementos] = useState<Complemento[]>([]);
  useEffect(() => {
    setComplementos([]);
    if (!analyzing?.id) return;
    let ativo = true;
    (supabase as any).from("chamados_complementos")
      .select("id, texto, foto_path, autor_nome, created_at")
      .eq("chamado_id", analyzing.id).order("created_at")
      .then(({ data }: { data: Complemento[] | null }) => { if (ativo) setComplementos(data || []); });
    return () => { ativo = false; };
  }, [analyzing?.id]);
  const [deleteTarget, setDeleteTarget] = useState<ChamadoExterno | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [refusing, setRefusing] = useState(false);
  const [justificativa, setJustificativa] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const uid = session?.user?.id;
    if (!uid) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from("profiles").select("id, nome").eq("user_id", uid).maybeSingle();
      if (!cancelled && data) {
        setProfileId(data.id);
        setProfileNome(data.nome);
      }
    })();
    return () => { cancelled = true; };
  }, [session?.user?.id]);

const fetchData = useCallback(async () => {
  if (!companyId) {
    setLoading(false);
    return;
  }
  setLoading(true);

  const { data, error } = await (supabase as any)
    .from("chamados")
    .select("*")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[ChamadosExternos] erro:", error);
    toast({ title: "Erro ao carregar chamados", description: error.message, variant: "destructive" });
  } else {
    console.log("[ChamadosExternos] dados:", data, "companyId:", companyId);
    const list = (data || []) as ChamadoExterno[];
    setChamados(list);
    // Quem disse "eu também tenho esse problema" pelo portal
    const { data: ap } = await (supabase as any).from("chamados_apoios")
      .select("chamado_id, comentario, created_at, profiles(nome)").eq("company_id", companyId).order("created_at");
    const porChamado: Record<string, Apoio[]> = {};
    for (const a of (ap || []) as any[]) {
      (porChamado[a.chamado_id] ||= []).push({ chamado_id: a.chamado_id, comentario: a.comentario, created_at: a.created_at, nome: a.profiles?.nome ?? null });
    }
    setApoios(porChamado);
    const { data: msgs } = await (supabase as any).from("chamados_complementos")
      .select("chamado_id, created_at").eq("company_id", companyId).eq("autor_tipo", "solicitante");
    const ult: Record<string, string> = {};
    for (const m of (msgs || []) as { chamado_id: string; created_at: string }[]) {
      if (!ult[m.chamado_id] || m.created_at > ult[m.chamado_id]) ult[m.chamado_id] = m.created_at;
    }
    setUltimaMsg(ult);
      // Load codigo_os for chamados that have os_id
      const osIds = Array.from(new Set(list.map((c) => c.os_id).filter(Boolean) as string[]));
      if (osIds.length > 0) {
        const { data: osList } =
  await (supabase as any)
          .from("ordens_servico")
          .select("id, codigo_os")
          .eq("company_id", companyId)
          .in("id", osIds);
        const map: Record<string, string> = {};
        (osList || []).forEach((o: any) => { if (o.codigo_os) map[o.id] = o.codigo_os; });
        setOsCodes(map);
      } else {
        setOsCodes({});
      }
    }
    setLoading(false);
  }, [companyId]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await (supabase as any).from("chamados").delete().eq("id", deleteTarget.id);
    if (error) {
      toast({ title: "Erro ao excluir chamado", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Chamado excluído" });
      fetchData();
    }
    setDeleting(false);
    setDeleteTarget(null);
  };

  useEffect(() => { fetchData(); }, [fetchData]);
  useRealtime(
  ["chamados" as any],
  fetchData,
  companyId
);

  const filtered = useMemo(() => {
    return chamados.filter((c) => {
      if (filterStatus !== "__all__" && c.status !== filterStatus) return false;
      if (filterCodigo.trim() && !c.codigo.toLowerCase().includes(filterCodigo.trim().toLowerCase())) return false;
      if (filterEquipamento.trim()) {
        const term = filterEquipamento.trim().toLowerCase();
        const hay = `${c.ativo_nome || ""} ${c.ativo_codigo || ""}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      if (filterDataInicio) {
        if (new Date(c.created_at) < new Date(filterDataInicio + "T00:00:00")) return false;
      }
      if (filterDataFim) {
        if (new Date(c.created_at) > new Date(filterDataFim + "T23:59:59")) return false;
      }
      if (filterResultado !== "__all__") {
        const r = getResultado(c);
        if (filterResultado === "__none__") {
          if (r !== null) return false;
        } else if (r !== filterResultado) {
          return false;
        }
      }
      return true;
    }).sort((a, b) => {
      // Os que aguardam resposta primeiro, do prazo mais curto para o mais longo
      const aa = a.status === "Em análise" ? 0 : 1;
      const bb = b.status === "Em análise" ? 0 : 1;
      if (aa !== bb) return aa - bb;
      if (aa === 0) return (a.sla_resposta_limite || "").localeCompare(b.sla_resposta_limite || "");
      return b.created_at.localeCompare(a.created_at);
    });
  }, [chamados, filterStatus, filterCodigo, filterEquipamento, filterDataInicio, filterDataFim, filterResultado]);

  // Link direto: /chamados-externos?chamado=<id>
  useEffect(() => {
    const id = searchParams.get("chamado");
    if (!id || !chamados.length) return;
    const c = chamados.find((x) => x.id === id);
    if (c) setAnalyzing(c);
    searchParams.delete("chamado");
    setSearchParams(searchParams, { replace: true });
  }, [chamados, searchParams, setSearchParams]);

  const mudarPrioridade = async (c: ChamadoExterno, prioridade: string) => {
    const { data, error } = await (supabase as any).from("chamados")
      .update({ prioridade, prioridade_origem: "manual" })
      .eq("id", c.id).eq("company_id", companyId)
      .select("prioridade, prioridade_origem, sla_resposta_limite").single();
    if (error) {
      toast({ title: "Erro ao mudar a prioridade", description: error.message, variant: "destructive" });
      return;
    }
    const atualizado = { ...c, ...data };
    setChamados((prev) => prev.map((x) => (x.id === c.id ? atualizado : x)));
    setAnalyzing((prev) => (prev && prev.id === c.id ? atualizado : prev));
    toast({ title: `Prioridade: ${prioridade}` });
  };

  const [sugerindo, setSugerindo] = useState(false);
  const pedirSugestao = async (c: ChamadoExterno) => {
    setSugerindo(true);
    const { data, error } = await supabase.functions.invoke("classificar-chamado", { body: { chamado_id: c.id } });
    setSugerindo(false);
    if (error || data?.error) {
      toast({ title: "Não consegui gerar a sugestão", description: data?.error || error?.message, variant: "destructive" });
      return;
    }
    const atualizado = {
      ...c,
      prioridade: data.prioridade_aplicada ? data.prioridade : c.prioridade,
      prioridade_origem: data.prioridade_aplicada ? "ia" : c.prioridade_origem,
      tipo_servico_sugerido: data.tipo_servico,
      ia_motivo: data.motivo,
      ia_fonte: data.fonte,
    };
    setChamados((prev) => prev.map((x) => (x.id === c.id ? atualizado : x)));
    setAnalyzing((prev) => (prev && prev.id === c.id ? atualizado : prev));
    fetchData();
  };

  const handleAprovar = (c: ChamadoExterno) => {
    if (!podeAnalisar) {
      toast({ title: "Sem permissão", description: "Você não pode analisar chamados.", variant: "destructive" });
      return;
    }
    // Pre-fill OS form via sessionStorage and navigate to OS create
 const prefill = {
  chamado_externo_id: c.id,
  chamado_externo_codigo: c.codigo,
  ativo_id: c.ativo_id || "",
  bloco_id: c.bloco_id || "",
  andar: c.andar || "",
  sala: c.sala || "",
  descricao: c.descricao_problema || "",
  titulo: `Chamado ${c.codigo} — ${c.ativo_nome || ""}`.trim(),
  prioridade: c.prioridade || "Média",
  tipo_servico: c.tipo_servico_sugerido || "",
  numero_os_externo: c.codigo,
  origem: "Portal do Cliente",
  };
    sessionStorage.setItem("chamado_externo_prefill", JSON.stringify(prefill));
    setAnalyzing(null);
    navigate("/ordens-servico?criar=true&origem=chamado_externo");
  };

  const handleRecusar = async () => {
    if (!analyzing) return;
    if (!justificativa.trim()) {
      toast({ title: "Justificativa obrigatória", description: "Preencha o motivo da recusa.", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    const { error } = await (supabase as any)
  .from("chamados")
  .update({
    status: "Encerrado",
    justificativa_recusa: justificativa.trim(),
    analisado_em: new Date().toISOString(),
    analisado_por: profileId,
    analisado_por_nome: profileNome,
  })
  .eq("id", analyzing.id)
  .eq("company_id", companyId);
    setSubmitting(false);
    if (error) {
      toast({ title: "Erro ao recusar chamado", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Chamado recusado", description: `${analyzing.codigo} foi encerrado.` });
    setRefusing(false);
    setJustificativa("");
    setAnalyzing(null);
    fetchData();
  };

  if (!podeVer) {
    return (
      <div className="p-4">
        <Alert variant="destructive">
          <AlertTitle>Sem permissão</AlertTitle>
          <AlertDescription>Você não tem permissão para acessar Chamados Externos.</AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <PageHeader
        breadcrumb={["Ordens de Serviço", "Chamados Externos"]}
        title="Chamados Externos"
        description="Chamados abertos por solicitantes. Analise, aprove ou recuse antes de gerar uma O.S."
        actions={
          <Button variant="outline" size="sm" onClick={fetchData} className="gap-1.5">
            <RefreshCw className="h-3.5 w-3.5" /> Atualizar
          </Button>
        }
      />

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={filterCodigo}
            onChange={(e) => setFilterCodigo(e.target.value)}
            placeholder="Buscar código (C-0001…)"
            className="pl-7 h-9 w-44"
          />
        </div>
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={filterEquipamento}
            onChange={(e) => setFilterEquipamento(e.target.value)}
            placeholder="Equipamento / código"
            className="pl-7 h-9 w-52"
          />
        </div>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="h-9 w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">Todos os status</SelectItem>
            <SelectItem value="Em análise">Em análise</SelectItem>
            <SelectItem value="Encerrado">Encerrado</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterResultado} onValueChange={setFilterResultado}>
          <SelectTrigger className="h-9 w-44"><SelectValue placeholder="Resultado" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">Todos os resultados</SelectItem>
            <SelectItem value="Aprovado">Aprovado</SelectItem>
            <SelectItem value="Recusado">Recusado</SelectItem>
            <SelectItem value="Cancelado">Cancelado pelo solicitante</SelectItem>
            <SelectItem value="__none__">Sem análise</SelectItem>
          </SelectContent>
        </Select>
        <div className="flex items-center gap-1">
          <span className="text-xs text-muted-foreground">De</span>
          <DateInput value={filterDataInicio} onChange={(e) => setFilterDataInicio(e.target.value)} className="h-9 w-36" />
          <span className="text-xs text-muted-foreground">até</span>
          <DateInput value={filterDataFim} onChange={(e) => setFilterDataFim(e.target.value)} className="h-9 w-36" />
        </div>
        {(filterCodigo || filterEquipamento || filterDataInicio || filterDataFim || filterResultado !== "__all__" || filterStatus !== "Em análise") && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setFilterCodigo(""); setFilterEquipamento("");
              setFilterDataInicio(""); setFilterDataFim("");
              setFilterResultado("__all__"); setFilterStatus("Em análise");
            }}
            className="h-9 gap-1 text-xs"
          >
            <X className="h-3.5 w-3.5" /> Limpar
          </Button>
        )}
        <span className="text-xs text-muted-foreground ml-auto">
          {filtered.length} de {chamados.length}
        </span>
      </div>

      {/* Table */}
      <div className="rounded-lg border bg-card overflow-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[110px]">Código</TableHead>
              <TableHead>Equipamento</TableHead>
              <TableHead className="hidden md:table-cell">Local</TableHead>
              <TableHead>Solicitante</TableHead>
              <TableHead className="w-[140px]">Data</TableHead>
              <TableHead className="w-[170px]">Prioridade e prazo</TableHead>
              <TableHead className="w-[150px]">Situação</TableHead>
              <TableHead className="w-[130px]">O.S.</TableHead>
              <TableHead className="w-[120px] text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}><TableCell colSpan={9} className="py-3"><Skeleton className="h-6 w-full" /></TableCell></TableRow>
              ))
            ) : filtered.length === 0 ? (
              <TableRow><TableCell colSpan={9}><EmptyState icon={MessagesSquare} title="Nenhum chamado encontrado" className="py-6" /></TableCell></TableRow>
            ) : filtered.map((c) => {
              const resultado = getResultado(c);
              const osCode = c.os_id ? osCodes[c.os_id] : null;
              return (
              <TableRow key={c.id}>
                <TableCell className="font-mono font-medium text-primary">
                  {c.codigo}
                  {ultimaMsg[c.id] && (!c.equipe_visto_em || ultimaMsg[c.id] > c.equipe_visto_em) && (
                    <div className="flex items-center gap-1 font-sans text-[11px] font-medium text-orange-600"><MessageCircle className="h-3 w-3" /> mensagem nova</div>
                  )}
                </TableCell>
                <TableCell>
                  <div>{c.ativo_nome || "—"}</div>
                  {c.ativo_codigo && <div className="text-[11px] text-muted-foreground font-mono">{c.ativo_codigo}</div>}
                </TableCell>
                <TableCell className="hidden md:table-cell text-xs text-muted-foreground">
                  {[c.bloco_nome, c.andar, c.sala].filter(Boolean).join(" / ") || "—"}
                </TableCell>
                <TableCell className="text-xs">
                  {c.solicitante_nome || "—"}
                  {(apoios[c.id]?.length ?? 0) > 0 && (
                    <div className="text-[11px] font-medium text-primary">+{apoios[c.id].length} também afetado{apoios[c.id].length > 1 ? "s" : ""}</div>
                  )}
                </TableCell>
                <TableCell className="text-xs">
                  {format(new Date(c.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                </TableCell>
                <TableCell>
                  <StatusDot tone={PRIORIDADE_TOM[c.prioridade || ""] || "neutro"} className="text-xs">{c.prioridade || "—"}</StatusDot>
                  {(() => {
                    const sr = situacaoResposta(c);
                    return sr ? <div className={`text-[11px] ${sr.atrasado ? "text-red-600 font-medium" : sr.urgente ? "text-amber-700" : "text-muted-foreground"}`}>{sr.texto}</div> : null;
                  })()}
                </TableCell>
                <TableCell>
                  {/* Uma situação só: "Em análise" ou, quando encerrado, o resultado */}
                  <StatusDot tone={situacaoTone(c.status, resultado)}>
                    {resultado || STATUS_LABELS[c.status] || c.status}
                  </StatusDot>
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {osCode ? osCode : <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1.5">
                    <Button
                      size="sm"
                      variant={c.status === "Em análise" ? "default" : "outline"}
                      onClick={() => setAnalyzing(c)}
                      className="gap-1.5"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {c.status === "Em análise" ? "Analisar" : "Detalhes"}
                    </Button>
                    {can("chamados_externos.analisar") && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setDeleteTarget(c)}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            );})}
          </TableBody>
        </Table>
      </div>

      {/* Analyze dialog */}
      <Dialog open={!!analyzing} onOpenChange={(o) => { if (!o) { setAnalyzing(null); setRefusing(false); setJustificativa(""); } }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessagesSquare className="h-5 w-5 text-primary" />
              Chamado {analyzing?.codigo}
            </DialogTitle>
            <DialogDescription>Análise do chamado externo</DialogDescription>
          </DialogHeader>

          {analyzing && (
            <div className="space-y-4 text-sm">
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-sm">Dados do equipamento</CardTitle></CardHeader>
                <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
                  <div><span className="font-semibold">Equipamento:</span> {analyzing.ativo_nome || "—"}</div>
                  <div><span className="font-semibold">Código:</span> {analyzing.ativo_codigo || "—"}</div>
                  <div><span className="font-semibold">Unidade:</span> {analyzing.bloco_nome || "—"}</div>
                  <div><span className="font-semibold">Localização:</span> {[analyzing.andar, analyzing.sala].filter(Boolean).join(" / ") || "—"}</div>
                  <div><span className="font-semibold">Área:</span> {analyzing.area || "—"}</div>
                  <div><span className="font-semibold">Ambiente:</span> {analyzing.ambiente || "—"}</div>
                </CardContent>
              </Card>
              {analyzing.ativo_id && <PlantaMiniMapa ativoId={analyzing.ativo_id} />}

              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-sm">Dados do chamado</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  <div><span className="font-semibold">Solicitante:</span> {analyzing.solicitante_nome || "—"}
                    {analyzing.canal === "qr" && (
                      <Badge variant="outline" className="ml-2 align-middle text-[11px]">Aberto pelo QR code</Badge>
                    )}
                    {analyzing.canal === "portal" && (
                      <Badge variant="outline" className="ml-2 align-middle text-[11px]">Aberto pelo portal</Badge>
                    )}
                  </div>
                  {(apoios[analyzing.id]?.length ?? 0) > 0 && (
                    <div className="rounded-md border p-2 space-y-1">
                      <div className="font-semibold">Também afetados ({apoios[analyzing.id].length}):</div>
                      {apoios[analyzing.id].map((a, i) => (
                        <div key={i} className="text-xs">
                          <span className="font-medium">{a.nome || "Solicitante"}</span>
                          <span className="text-muted-foreground"> · {format(new Date(a.created_at), "dd/MM HH:mm", { locale: ptBR })}</span>
                          {a.comentario && <span className="text-muted-foreground"> — “{a.comentario}”</span>}
                        </div>
                      ))}
                    </div>
                  )}
                  {(analyzing.telefone || analyzing.ramal) && (
                    <div><span className="font-semibold">Contato:</span> {[analyzing.telefone, analyzing.ramal && `ramal ${analyzing.ramal}`].filter(Boolean).join(" · ")}</div>
                  )}
                  <div><span className="font-semibold">Aberto em:</span> {format(new Date(analyzing.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">Prioridade:</span>
                    {analyzing.status === "Em análise" && podeAnalisar ? (
                      <Select value={analyzing.prioridade || "Média"} onValueChange={(v) => mudarPrioridade(analyzing, v)}>
                        <SelectTrigger className="h-8 w-32"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {PRIORIDADES.map((p) => (
                            <SelectItem key={p} value={p}><StatusDot tone={PRIORIDADE_TOM[p]}>{p}</StatusDot></SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <StatusDot tone={PRIORIDADE_TOM[analyzing.prioridade || ""] || "neutro"}>{analyzing.prioridade || "—"}</StatusDot>
                    )}
                    {analyzing.prioridade_origem === "ia" && (
                      <Badge variant="outline" className="gap-1 text-[11px]">
                        <Sparkles className="h-3 w-3" /> {analyzing.ia_fonte === "palavras" ? "sugerida automaticamente" : "sugerida pela IA"}
                      </Badge>
                    )}
                    {(() => {
                      const sr = situacaoResposta(analyzing);
                      return sr ? <StatusDot tone={sr.tom} className="text-xs">{sr.texto}</StatusDot> : null;
                    })()}
                  </div>
                  {(analyzing.ia_motivo || analyzing.tipo_servico_sugerido || (analyzing.status === "Em análise" && podeAnalisar)) && (
                    <div className="rounded-md border border-primary/20 bg-primary/5 p-2 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold flex items-center gap-1"><Sparkles className="h-3.5 w-3.5 text-primary" /> Triagem automática</span>
                        {analyzing.status === "Em análise" && podeAnalisar && (
                          <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={sugerindo} onClick={() => pedirSugestao(analyzing)}>
                            {sugerindo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : analyzing.ia_motivo ? "Pedir nova sugestão" : "Pedir sugestão"}
                          </Button>
                        )}
                      </div>
                      {analyzing.tipo_servico_sugerido && <div>Tipo de serviço sugerido: <strong>{analyzing.tipo_servico_sugerido}</strong></div>}
                      {analyzing.ia_motivo && <div className="text-muted-foreground">{analyzing.ia_motivo}</div>}
                      {!analyzing.ia_motivo && <div className="text-muted-foreground">Ainda sem sugestão para este chamado.</div>}
                      <div className="text-[11px] text-muted-foreground">É só uma sugestão: confira antes de aceitar. A prioridade pode ser trocada acima.</div>
                    </div>
                  )}
                  <div>
                    <div className="font-semibold mb-1">Descrição do problema:</div>
                    <div className="rounded-md border bg-muted/40 p-2 whitespace-pre-wrap">{analyzing.descricao_problema}</div>
                  </div>
                  {analyzing.foto_path && <FotoChamado path={analyzing.foto_path} />}
                  <div className="space-y-1">
                    <div className="font-semibold">Conversa com o solicitante:</div>
                    {analyzing.solicitante_id ? (
                      <ConversaChamado
                        chamadoId={analyzing.id}
                        solicitanteNome={analyzing.solicitante_nome}
                        podeResponder={podeAnalisar || can("chamados_os.visualizar")}
                        encerrado={!!analyzing.cancelado_em || (analyzing.status === "Encerrado" && !analyzing.os_id)}
                        onMudou={() => setChamados((prev) => prev.map((x) => x.id === analyzing.id ? { ...x, equipe_visto_em: new Date().toISOString() } : x))}
                      />
                    ) : (
                      <>
                        {complementos.map((k) => (
                          <div key={k.id} className="rounded-md border p-2 space-y-1">
                            <div className="text-xs text-muted-foreground">
                              {format(new Date(k.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}{k.autor_nome ? ` · ${k.autor_nome}` : ""}
                            </div>
                            {k.texto && <div className="whitespace-pre-wrap">{k.texto}</div>}
                            {k.foto_path && <FotoChamado path={k.foto_path} titulo="" />}
                          </div>
                        ))}
                        <p className="text-xs text-muted-foreground">Aberto sem login (pelo QR Code): a pessoa não acompanha pelo portal. Para falar com ela, use o contato acima.</p>
                      </>
                    )}
                  </div>
                  {analyzing.avaliacao ? (
                    <div><span className="font-semibold">Avaliação do solicitante:</span> {"★".repeat(analyzing.avaliacao)}{"☆".repeat(5 - analyzing.avaliacao)}
                      {analyzing.avaliacao_comentario && <span className="text-muted-foreground"> — {analyzing.avaliacao_comentario}</span>}
                    </div>
                  ) : null}
                  {analyzing.status !== "Em análise" && (() => {
                    const resultado = getResultado(analyzing);
                    const osCode = analyzing.os_id ? osCodes[analyzing.os_id] : null;
                    return (
                      <>
                        <div className="pt-1 flex flex-wrap items-center gap-1">
                          <span className="font-semibold">Status:</span>{" "}
                          <Badge variant="outline" className={statusColor(analyzing.status)}>{analyzing.status}</Badge>
                          {resultado && (
                            <Badge variant="outline" className={resultadoColor(resultado)}>{resultado}</Badge>
                          )}
                        </div>
                        {analyzing.analisado_por_nome && (
                          <div className="text-xs text-muted-foreground">
                            Analisado por <strong>{analyzing.analisado_por_nome}</strong>{" "}
                            {analyzing.analisado_em && `em ${format(new Date(analyzing.analisado_em), "dd/MM/yyyy HH:mm", { locale: ptBR })}`}
                          </div>
                        )}
                        {resultado === "Aprovado" && (
                          <div className="rounded-md border bg-emerald-50 dark:bg-emerald-950/30 p-2 text-emerald-900 dark:text-emerald-200">
                            <div className="text-xs font-semibold">Ordem de Serviço gerada</div>
                            <div className="font-mono text-sm">{osCode || analyzing.os_id}</div>
                          </div>
                        )}
                        {analyzing.justificativa_recusa && (
                          <div>
                            <div className="font-semibold mb-1">Justificativa da recusa:</div>
                            <div className="rounded-md border bg-red-50 dark:bg-red-950/30 p-2 whitespace-pre-wrap text-red-900 dark:text-red-200">
                              {analyzing.justificativa_recusa}
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </CardContent>
              </Card>

              {analyzing.status === "Em análise" && refusing && (
                <div>
                  <label className="text-sm font-medium block mb-1">
                    Justificativa da recusa <span className="text-destructive">*</span>
                  </label>
                  <Textarea
                    rows={3}
                    placeholder="Explique por que este chamado está sendo recusado..."
                    value={justificativa}
                    onChange={(e) => setJustificativa(e.target.value)}
                    maxLength={1000}
                  />
                  <div className="text-[11px] text-muted-foreground mt-1 text-right">{justificativa.length}/1000</div>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="gap-2">
            {analyzing?.status === "Em análise" && podeAnalisar ? (
              refusing ? (
                <>
                  <Button variant="outline" onClick={() => { setRefusing(false); setJustificativa(""); }} disabled={submitting}>
                    Voltar
                  </Button>
                  <Button variant="destructive" onClick={handleRecusar} disabled={submitting || !justificativa.trim()}>
                    {submitting ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Recusando…</> : <><X className="h-4 w-4 mr-2" /> Confirmar recusa</>}
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="outline" onClick={() => setAnalyzing(null)}>Fechar</Button>
                  <Button variant="destructive" onClick={() => setRefusing(true)} className="gap-1.5">
                    <X className="h-4 w-4" /> Recusar
                  </Button>
                  <Button onClick={() => analyzing && handleAprovar(analyzing)} className="gap-1.5">
                    <Check className="h-4 w-4" /> Aprovar e abrir O.S.
                  </Button>
                </>
              )
            ) : (
              <Button variant="outline" onClick={() => setAnalyzing(null)}>Fechar</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir chamado?</AlertDialogTitle>
            <AlertDialogDescription>
              O chamado <strong>{deleteTarget?.codigo}</strong> será excluído permanentemente. Essa ação não pode ser desfeita.
              {deleteTarget?.os_id && " A O.S. já gerada a partir dele não será afetada."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleting}>
              {deleting ? "Excluindo..." : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
