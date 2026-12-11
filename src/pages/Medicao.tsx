import { useCallback, useEffect, useMemo, useState } from "react";
import { format, parseISO, startOfMonth, subMonths, addMonths } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { usePermissions } from "@/hooks/use-permissions";
import { toast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/ui/page-header";
import { StatTile } from "@/components/ui/stat-tile";
import { StatusDot } from "@/components/ui/status-dot";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { DateInput } from "@/components/ui/date-input";
import { PortalClienteLink } from "@/components/PortalClienteLink";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  FileSpreadsheet, FileSignature, FileText, Loader2, Lock, LockOpen, Mail, Pencil, Plus, RefreshCw, Save, Send, Trash2, X,
} from "@/lib/icons";
import {
  calcularMedicao, exportarMedicaoExcel, FAIXAS_SUGERIDAS, gerarBoletimMedicaoPDF, lerListaEmails, moeda, periodoDaCompetencia,
  rotuloCompetencia, totalizar, type Contrato, type FaixaImr, type Medicao as MedicaoT,
} from "@/lib/medicao";

type Bloco = { id: string; nome: string };
type Historico = { id: string; competencia: string; valor_total: number; status: string };

const CONTRATO_VAZIO: Omit<Contrato, "id"> = {
  numero: "", cliente_nome: "", cliente_documento: "", objeto: "", valor_mensal: 0, data_inicio: "", data_fim: "",
  bloco_ids: [], cobrar_materiais: true, faixas_imr: [], ativo: true, observacoes: "",
  relatorio_mensal_ativo: false, relatorio_mensal_emails: [],
};

const competenciaPadrao = format(startOfMonth(subMonths(new Date(), 1)), "yyyy-MM-dd");
const opcoesCompetencia = Array.from({ length: 14 }, (_, i) =>
  format(startOfMonth(addMonths(new Date(), 1 - i)), "yyyy-MM-dd"));

const pct = (v: number | null | undefined) => (v == null ? "—" : `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);

export default function Medicao() {
  const { companyId } = useCompany();
  const { can } = usePermissions();
  const podeEditar = can("medicao.editar");
  const podeFechar = can("medicao.fechar");
  const podeExportar = can("medicao.exportar");

  const [carregando, setCarregando] = useState(true);
  const [contratos, setContratos] = useState<Contrato[]>([]);
  const [blocos, setBlocos] = useState<Bloco[]>([]);
  const [contratoId, setContratoId] = useState<string>("");
  const [competencia, setCompetencia] = useState(competenciaPadrao);

  const [medicao, setMedicao] = useState<MedicaoT | null>(null);
  const [salva, setSalva] = useState(false);
  const [alterada, setAlterada] = useState(false);
  const [calculando, setCalculando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [historico, setHistorico] = useState<Historico[]>([]);
  const [confirmarFechar, setConfirmarFechar] = useState(false);

  const [sheetAberto, setSheetAberto] = useState(false);
  const [editando, setEditando] = useState<Contrato | null>(null);

  const contrato = useMemo(() => contratos.find((c) => c.id === contratoId) || null, [contratos, contratoId]);
  const nomesUnidades = useMemo(() => Object.fromEntries(blocos.map((b) => [b.id, b.nome])), [blocos]);
  const unidadesDoContrato = useMemo(
    () => (contrato?.bloco_ids?.length ? contrato.bloco_ids.map((id) => nomesUnidades[id]).filter(Boolean) : []),
    [contrato, nomesUnidades]);
  const fechada = medicao?.status === "fechada";
  const somenteLeitura = fechada || !podeEditar;

  const carregarBase = useCallback(async () => {
    if (!companyId) return;
    const [c, b] = await Promise.all([
      supabase.from("contratos").select("*").eq("company_id", companyId).order("ativo", { ascending: false }).order("numero"),
      supabase.from("blocos").select("id, nome").eq("company_id", companyId).order("nome"),
    ]);
    const lista = (c.data || []).map((x) => ({ ...x, faixas_imr: (x.faixas_imr as unknown as FaixaImr[]) || [] })) as Contrato[];
    setContratos(lista);
    setBlocos(b.data || []);
    setContratoId((atual) => (atual && lista.some((x) => x.id === atual) ? atual : lista.find((x) => x.ativo)?.id || lista[0]?.id || ""));
    setCarregando(false);
  }, [companyId]);

  useEffect(() => { carregarBase(); }, [carregarBase]);

  /** Lê os dados do sistema e calcula a medição (mantendo as escolhas de `anterior`) */
  const calcular = useCallback(async (ct: Contrato, comp: string, anterior: MedicaoT | null) => {
    const { inicio, fim } = periodoDaCompetencia(comp);
    let qOs = supabase.from("ordens_servico")
      .select("id, codigo_os, titulo, bloco_id, finalizado_em, prazo")
      .eq("company_id", companyId!).eq("arquivada", false).eq("status", "Concluída")
      .gte("finalizado_em", `${inicio}T00:00:00`).lte("finalizado_em", `${fim}T23:59:59`);
    let qPrev = supabase.from("ordens_preventivas")
      .select("status, data_inicio, finalizado_em")
      .eq("company_id", companyId!)
      .or(`and(data_inicio.gte.${inicio},data_inicio.lte.${fim}),and(finalizado_em.gte.${inicio}T00:00:00,finalizado_em.lte.${fim}T23:59:59)`);
    if (ct.bloco_ids?.length) {
      qOs = qOs.in("bloco_id", ct.bloco_ids);
      qPrev = qPrev.in("bloco_id", ct.bloco_ids);
    }
    const [osRes, prevRes] = await Promise.all([qOs, qPrev]);
    const os = osRes.data || [];
    const ids = os.map((o) => o.id);
    const [mat, aval] = ids.length
      ? await Promise.all([
          supabase.from("materiais_os").select("os_id, custo_total_item").in("os_id", ids),
          supabase.from("avaliacoes_os").select("os_id, nota_geral").in("os_id", ids).eq("rascunho", false),
        ])
      : [{ data: [] as { os_id: string; custo_total_item: number | null }[] }, { data: [] as { os_id: string; nota_geral: number | null }[] }];
    const somaPorOs: Record<string, number> = {};
    (mat.data || []).forEach((m) => { somaPorOs[m.os_id] = (somaPorOs[m.os_id] || 0) + Number(m.custo_total_item || 0); });
    return calcularMedicao({
      contrato: ct,
      competencia: comp,
      os: os.map((o) => ({ ...o, valor: somaPorOs[o.id] || 0 })),
      notasAvaliacao: (aval.data || []).map((a) => a.nota_geral).filter((n): n is number => n != null).map(Number),
      preventivas: prevRes.data || [],
      nomesUnidades,
      anterior,
    });
  }, [companyId, nomesUnidades]);

  const carregarMedicao = useCallback(async () => {
    if (!contrato || !companyId) { setMedicao(null); return; }
    setCalculando(true);
    const [salvaRes, histRes] = await Promise.all([
      supabase.from("medicoes").select("*").eq("contrato_id", contrato.id).eq("competencia", competencia).maybeSingle(),
      supabase.from("medicoes").select("id, competencia, valor_total, status").eq("contrato_id", contrato.id).order("competencia", { ascending: false }).limit(24),
    ]);
    setHistorico(histRes.data || []);
    if (salvaRes.data) {
      setMedicao(salvaRes.data as unknown as MedicaoT);
      setSalva(true);
    } else {
      setMedicao(await calcular(contrato, competencia, null));
      setSalva(false);
    }
    setAlterada(false);
    setCalculando(false);
  }, [contrato, competencia, companyId, calcular]);

  useEffect(() => { carregarMedicao(); }, [carregarMedicao]);

  const mudar = (fn: (m: MedicaoT) => MedicaoT) => {
    setMedicao((m) => (m ? totalizar(fn(m)) : m));
    setAlterada(true);
  };

  const atualizarComSistema = async () => {
    if (!contrato || !medicao) return;
    setCalculando(true);
    const nova = await calcular(contrato, competencia, medicao);
    setMedicao(nova);
    setAlterada(true);
    setCalculando(false);
    toast({ title: "Medição atualizada", description: "Valores recalculados com os dados atuais do sistema." });
  };

  const meuNome = async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return null;
    const { data } = await supabase.from("profiles").select("nome").eq("user_id", u.user.id).maybeSingle();
    return data?.nome || u.user.email || null;
  };

  const salvar = async (status?: "rascunho" | "fechada") => {
    if (!medicao || !contrato) return;
    setSalvando(true);
    const payload = {
      company_id: companyId!,
      contrato_id: contrato.id,
      competencia: medicao.competencia,
      periodo_inicio: medicao.periodo_inicio,
      periodo_fim: medicao.periodo_fim,
      valor_fixo: medicao.valor_fixo,
      valor_eventuais: medicao.valor_eventuais,
      imr: medicao.imr,
      desconto_imr_pct: medicao.desconto_imr_pct,
      valor_desconto_imr: medicao.valor_desconto_imr,
      outros_descontos: medicao.outros_descontos,
      valor_total: medicao.valor_total,
      itens_os: medicao.itens_os as unknown as never,
      descontos: medicao.descontos.filter((d) => d.descricao.trim() || Number(d.valor)) as unknown as never,
      indicadores: medicao.indicadores as unknown as never,
      observacoes: medicao.observacoes || null,
      status: status || medicao.status,
      fechada_por_nome: status === "fechada" ? await meuNome() : medicao.fechada_por_nome ?? null,
    };
    const res = medicao.id
      ? await supabase.from("medicoes").update(payload).eq("id", medicao.id).select().single()
      : await supabase.from("medicoes").insert(payload).select().single();
    setSalvando(false);
    if (res.error) { toast({ title: "Não foi possível salvar", description: res.error.message, variant: "destructive" }); return; }
    toast({ title: status === "fechada" ? "Medição fechada" : "Medição salva" });
    await carregarMedicao();
  };

  const reabrir = async () => {
    if (!medicao?.id) return;
    const { error } = await supabase.from("medicoes").update({ status: "rascunho" }).eq("id", medicao.id);
    if (error) { toast({ title: "Não foi possível reabrir", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Medição reaberta", description: "Agora ela pode ser alterada." });
    await carregarMedicao();
  };

  const excluir = async () => {
    if (!medicao?.id) return;
    const { error } = await supabase.from("medicoes").delete().eq("id", medicao.id);
    if (error) { toast({ title: "Não foi possível excluir", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Medição excluída" });
    await carregarMedicao();
  };

  const baixarPdf = async () => {
    if (!contrato || !medicao) return;
    try { await gerarBoletimMedicaoPDF(contrato, medicao, unidadesDoContrato); }
    catch (e) { toast({ title: "Erro ao gerar o PDF", description: (e as Error).message, variant: "destructive" }); }
  };

  const abrirContrato = (c: Contrato | null) => { setEditando(c); setSheetAberto(true); };

  if (carregando) {
    return <div className="space-y-3"><Skeleton className="h-16" /><Skeleton className="h-28" /><Skeleton className="h-64" /></div>;
  }

  return (
    <div>
      <PageHeader
        className="mb-6"
        title="Medição Mensal"
        description="Boletim de medição por contrato: valor fixo, serviços eventuais das O.S. do mês e descontos por desempenho."
        actions={podeEditar && contratos.length > 0 ? (
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => abrirContrato(null)}><Plus className="h-4 w-4" /> Novo contrato</Button>
        ) : undefined}
      />

      {contratos.length === 0 ? (
        <EmptyState
          icon={FileSignature}
          title="Nenhum contrato cadastrado"
          description="Cadastre o contrato com o cliente (valor mensal, unidades atendidas e regras de desconto) para gerar a medição de cada mês."
          action={podeEditar ? { label: "Cadastrar contrato", onClick: () => abrirContrato(null) } : undefined}
        />
      ) : (
        <div className="space-y-5">
          {/* Seleção */}
          <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
            <div className="min-w-[240px] flex-1 space-y-1.5">
              <Label>Contrato</Label>
              <Select value={contratoId} onValueChange={setContratoId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {contratos.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.numero} — {c.cliente_nome}{c.ativo ? "" : " (encerrado)"}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-[200px] space-y-1.5">
              <Label>Competência</Label>
              <Select value={competencia} onValueChange={setCompetencia}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {opcoesCompetencia.map((c) => <SelectItem key={c} value={c}>{rotuloCompetencia(c)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {contrato && podeEditar && (
              <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => abrirContrato(contrato)}><Pencil className="h-4 w-4" /> Editar contrato</Button>
            )}
            {contrato && contrato.ativo && <PortalClienteLink contratoId={contrato.id} clienteNome={contrato.cliente_nome} podeEditar={podeEditar} />}
          </div>

          {!medicao || calculando ? (
            <div className="space-y-3"><Skeleton className="h-28" /><Skeleton className="h-64" /></div>
          ) : (
            <>
              {/* Situação + ações */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm">
                  {fechada ? (
                    <StatusDot tone="sucesso">
                      Fechada{medicao.fechada_em ? ` em ${format(new Date(medicao.fechada_em), "dd/MM/yyyy")}` : ""}{medicao.fechada_por_nome ? ` por ${medicao.fechada_por_nome}` : ""}
                    </StatusDot>
                  ) : salva ? (
                    <StatusDot tone="atencao">Rascunho salvo{alterada ? " · alterações não salvas" : ""}</StatusDot>
                  ) : (
                    <StatusDot tone="apagado">Prévia calculada agora — ainda não salva</StatusDot>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {!fechada && podeEditar && (
                    <Button variant="ghost" size="sm" className="gap-1.5" onClick={atualizarComSistema}><RefreshCw className="h-4 w-4" /> Atualizar com o sistema</Button>
                  )}
                  {podeExportar && (
                    <>
                      <Button variant="outline" size="sm" className="gap-1.5" onClick={() => contrato && exportarMedicaoExcel(contrato, medicao)}><FileSpreadsheet className="h-4 w-4" /> Excel</Button>
                      <Button variant="outline" size="sm" className="gap-1.5" onClick={baixarPdf}><FileText className="h-4 w-4" /> Boletim PDF</Button>
                    </>
                  )}
                  {!fechada && podeEditar && (
                    <Button variant="outline" size="sm" className="gap-1.5" disabled={salvando || (salva && !alterada)} onClick={() => salvar("rascunho")}>
                      {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar rascunho
                    </Button>
                  )}
                  {!fechada && podeFechar && (
                    <Button size="sm" className="gap-1.5" disabled={salvando} onClick={() => setConfirmarFechar(true)}><Lock className="h-4 w-4" /> Fechar medição</Button>
                  )}
                  {fechada && podeFechar && (
                    <Button variant="outline" size="sm" className="gap-1.5" onClick={reabrir}><LockOpen className="h-4 w-4" /> Reabrir</Button>
                  )}
                </div>
              </div>

              {/* Totais */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatTile label="Valor fixo" value={moeda(medicao.valor_fixo)}
                  detalhe={medicao.indicadores.dias_cobrados < medicao.indicadores.dias_mes ? `Proporcional: ${medicao.indicadores.dias_cobrados} de ${medicao.indicadores.dias_mes} dias` : "Mês completo"} />
                <StatTile label="Serviços eventuais" value={moeda(medicao.valor_eventuais)} tone="info"
                  detalhe={contrato?.cobrar_materiais ? `${medicao.itens_os.filter((i) => i.incluida).length} O.S. com materiais/serviços` : "Contrato não cobra à parte"} />
                <StatTile label="Descontos" value={moeda(medicao.valor_desconto_imr + medicao.outros_descontos)} tone={medicao.valor_desconto_imr + medicao.outros_descontos > 0 ? "perigo" : "neutro"}
                  destacar={medicao.valor_desconto_imr + medicao.outros_descontos > 0}
                  detalhe={medicao.desconto_imr_pct > 0 ? `IMR ${pct(medicao.imr)} → ${pct(medicao.desconto_imr_pct)} do fixo` : "Sem desconto por IMR"} />
                <StatTile label="Total a faturar" value={moeda(medicao.valor_total)} tone="roxo" destacar detalhe={rotuloCompetencia(medicao.competencia)} />
              </div>

              {/* Indicadores */}
              <section className="rounded-xl border bg-card">
                <div className="border-b px-5 py-3 text-sm font-semibold">Desempenho no mês</div>
                <div className="grid gap-x-6 gap-y-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
                  <Indicador titulo="O.S. no prazo" valor={pct(medicao.indicadores.pct_prazo)} base={`${medicao.indicadores.os_no_prazo} de ${medicao.indicadores.os_com_prazo} com prazo · ${medicao.indicadores.os_concluidas} concluídas`} />
                  <Indicador titulo="Avaliação dos serviços" valor={pct(medicao.indicadores.pct_avaliacao)} base={`${medicao.indicadores.avaliacoes} avaliação(ões)`} />
                  <Indicador titulo="Preventivas executadas" valor={pct(medicao.indicadores.pct_preventivas)} base={`${medicao.indicadores.preventivas_executadas} de ${medicao.indicadores.preventivas_previstas} previstas`} />
                  <Indicador titulo="IMR" valor={pct(medicao.imr)}
                    base={contrato?.faixas_imr?.length ? `Faixa do contrato: ${pct(medicao.desconto_imr_pct)} de desconto` : "Contrato sem faixas de desconto"} />
                </div>
              </section>

              {/* Eventuais */}
              {contrato?.cobrar_materiais && (
                <section className="overflow-hidden rounded-xl border bg-card">
                  <div className="flex items-center justify-between border-b px-5 py-3">
                    <div className="text-sm font-semibold">Serviços eventuais — O.S. concluídas com materiais ou serviços</div>
                    <div className="text-sm font-semibold tabular-nums">{moeda(medicao.valor_eventuais)}</div>
                  </div>
                  {medicao.itens_os.length === 0 ? (
                    <p className="px-5 py-6 text-sm text-muted-foreground">Nenhuma O.S. com materiais ou serviços concluída neste mês.</p>
                  ) : (
                    <div className="divide-y">
                      {medicao.itens_os.map((i) => (
                        <label key={i.os_id} className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-5 py-2.5 text-sm hover:bg-muted/30">
                          <Checkbox checked={i.incluida} disabled={somenteLeitura}
                            onCheckedChange={(v) => mudar((m) => ({ ...m, itens_os: m.itens_os.map((x) => x.os_id === i.os_id ? { ...x, incluida: !!v } : x) }))} />
                          <div className={i.incluida ? "min-w-0" : "min-w-0 opacity-50"}>
                            <div className="truncate"><span className="font-medium">{i.codigo_os}</span> — {i.titulo || "Sem título"}</div>
                            <div className="text-xs text-muted-foreground">{i.unidade || "—"} · concluída em {i.concluida_em ? format(parseISO(i.concluida_em), "dd/MM/yyyy") : "—"}</div>
                          </div>
                          <div className={i.incluida ? "font-medium tabular-nums" : "tabular-nums text-muted-foreground line-through"}>{moeda(i.valor)}</div>
                        </label>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Outros descontos e observações */}
              <div className="grid gap-5 lg:grid-cols-2">
                <section className="rounded-xl border bg-card">
                  <div className="flex items-center justify-between border-b px-5 py-3">
                    <div className="text-sm font-semibold">Outros descontos (glosas)</div>
                    {!somenteLeitura && (
                      <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs"
                        onClick={() => mudar((m) => ({ ...m, descontos: [...m.descontos, { descricao: "", valor: 0 }] }))}>
                        <Plus className="h-3.5 w-3.5" /> Adicionar
                      </Button>
                    )}
                  </div>
                  <div className="space-y-2 p-5">
                    {medicao.descontos.length === 0 && <p className="text-sm text-muted-foreground">Nenhum desconto manual.</p>}
                    {medicao.descontos.map((d, k) => (
                      <div key={k} className="flex gap-2">
                        <Input placeholder="Motivo (ex.: falta de funcionário em 12/11)" value={d.descricao} disabled={somenteLeitura}
                          onChange={(e) => mudar((m) => ({ ...m, descontos: m.descontos.map((x, j) => j === k ? { ...x, descricao: e.target.value } : x) }))} />
                        <Input type="number" min={0} step="0.01" className="w-32" value={d.valor || ""} disabled={somenteLeitura} placeholder="R$"
                          onChange={(e) => mudar((m) => ({ ...m, descontos: m.descontos.map((x, j) => j === k ? { ...x, valor: Number(e.target.value) } : x) }))} />
                        {!somenteLeitura && (
                          <Button variant="ghost" size="icon" title="Remover"
                            onClick={() => mudar((m) => ({ ...m, descontos: m.descontos.filter((_, j) => j !== k) }))}><X className="h-4 w-4" /></Button>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
                <section className="rounded-xl border bg-card">
                  <div className="border-b px-5 py-3 text-sm font-semibold">Observações do boletim</div>
                  <div className="p-5">
                    <Textarea rows={4} value={medicao.observacoes || ""} disabled={somenteLeitura}
                      placeholder="Aparece no boletim em PDF (ex.: ocorrências do mês, combinados com o fiscal)."
                      onChange={(e) => mudar((m) => ({ ...m, observacoes: e.target.value }))} />
                  </div>
                </section>
              </div>

              {salva && !fechada && podeEditar && (
                <div className="flex justify-end">
                  <Button variant="ghost" size="sm" className="gap-1.5 text-destructive hover:text-destructive" onClick={excluir}><Trash2 className="h-4 w-4" /> Excluir rascunho</Button>
                </div>
              )}

              {/* Histórico */}
              {historico.length > 0 && (
                <section className="rounded-xl border bg-card">
                  <div className="border-b px-5 py-3 text-sm font-semibold">Medições deste contrato</div>
                  <div className="divide-y">
                    {historico.map((h) => (
                      <button key={h.id} type="button" onClick={() => setCompetencia(h.competencia)}
                        className={`grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 px-5 py-2.5 text-left text-sm hover:bg-muted/30 ${h.competencia === competencia ? "bg-muted/40" : ""}`}>
                        <span className="font-medium">{rotuloCompetencia(h.competencia)}</span>
                        <StatusDot tone={h.status === "fechada" ? "sucesso" : "atencao"} className="text-xs">{h.status === "fechada" ? "Fechada" : "Rascunho"}</StatusDot>
                        <span className="w-32 text-right tabular-nums">{moeda(h.valor_total)}</span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      )}

      <AlertDialog open={confirmarFechar} onOpenChange={setConfirmarFechar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Fechar a medição de {rotuloCompetencia(competencia)}?</AlertDialogTitle>
            <AlertDialogDescription>
              O valor de {moeda(medicao?.valor_total)} fica registrado e a medição não pode mais ser alterada.
              Se precisar corrigir depois, quem tem permissão pode reabrir.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => salvar("fechada")}>Fechar medição</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ContratoSheet
        aberto={sheetAberto}
        onAbertoChange={setSheetAberto}
        contrato={editando}
        blocos={blocos}
        onSalvo={async (id) => { await carregarBase(); setContratoId(id); }}
        onExcluido={async () => { setContratoId(""); await carregarBase(); }}
      />
    </div>
  );
}

function Indicador({ titulo, valor, base }: { titulo: string; valor: string; base: string }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{titulo}</div>
      <div className="text-xl font-semibold tabular-nums">{valor}</div>
      <div className="text-xs text-muted-foreground">{base}</div>
    </div>
  );
}

function ContratoSheet({ aberto, onAbertoChange, contrato, blocos, onSalvo, onExcluido }: {
  aberto: boolean;
  onAbertoChange: (v: boolean) => void;
  contrato: Contrato | null;
  blocos: Bloco[];
  onSalvo: (id: string) => void;
  onExcluido: () => void;
}) {
  const { companyId } = useCompany();
  const [form, setForm] = useState<Omit<Contrato, "id">>({ ...CONTRATO_VAZIO });
  const [salvando, setSalvando] = useState(false);
  const [textoEmails, setTextoEmails] = useState("");
  const [enviando, setEnviando] = useState(false);
  const emails = lerListaEmails(textoEmails);
  const emailsSalvos = (contrato?.relatorio_mensal_emails || []).join(",");

  useEffect(() => {
    if (!aberto) return;
    setForm(contrato ? { ...CONTRATO_VAZIO, ...contrato, faixas_imr: contrato.faixas_imr || [] } : { ...CONTRATO_VAZIO, faixas_imr: [...FAIXAS_SUGERIDAS] });
    setTextoEmails((contrato?.relatorio_mensal_emails || []).join("\n"));
  }, [aberto, contrato]);

  const enviarAgora = async () => {
    if (!contrato) return;
    setEnviando(true);
    const { data, error } = await (supabase as any).rpc("enviar_relatorio_contrato_agora", { p_contrato: contrato.id });
    setEnviando(false);
    if (error) { toast({ title: "Não foi possível enviar", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Relatório enviado", description: `O relatório do mês passado foi para ${data} ${data === 1 ? "e-mail" : "e-mails"}. Chega em alguns instantes.` });
  };

  const set = <K extends keyof Omit<Contrato, "id">>(k: K, v: Omit<Contrato, "id">[K]) => setForm((f) => ({ ...f, [k]: v }));

  const salvar = async () => {
    if (!form.numero.trim() || !form.cliente_nome.trim()) {
      toast({ title: "Preencha o número do contrato e o cliente", variant: "destructive" });
      return;
    }
    if (emails.invalidos.length) {
      toast({ title: "Confira os e-mails do relatório", description: `Não parecem e-mails: ${emails.invalidos.join(", ")}`, variant: "destructive" });
      return;
    }
    if (form.relatorio_mensal_ativo && emails.validos.length === 0) {
      toast({ title: "Informe pelo menos um e-mail para o relatório do mês", variant: "destructive" });
      return;
    }
    setSalvando(true);
    const payload = {
      company_id: companyId!,
      numero: form.numero.trim(),
      cliente_nome: form.cliente_nome.trim(),
      cliente_documento: form.cliente_documento || null,
      objeto: form.objeto || null,
      valor_mensal: Number(form.valor_mensal) || 0,
      data_inicio: form.data_inicio || null,
      data_fim: form.data_fim || null,
      bloco_ids: form.bloco_ids,
      cobrar_materiais: form.cobrar_materiais,
      faixas_imr: form.faixas_imr.filter((f) => f.min !== null && !Number.isNaN(Number(f.min))) as unknown as never,
      ativo: form.ativo,
      observacoes: form.observacoes || null,
      relatorio_mensal_ativo: !!form.relatorio_mensal_ativo,
      relatorio_mensal_emails: emails.validos,
    };
    const res = contrato
      ? await supabase.from("contratos").update(payload).eq("id", contrato.id).select("id").single()
      : await supabase.from("contratos").insert(payload).select("id").single();
    setSalvando(false);
    if (res.error) { toast({ title: "Não foi possível salvar", description: res.error.message, variant: "destructive" }); return; }
    toast({ title: contrato ? "Contrato atualizado" : "Contrato cadastrado" });
    onAbertoChange(false);
    onSalvo(res.data.id);
  };

  const excluir = async () => {
    if (!contrato) return;
    if (!window.confirm(`Excluir o contrato ${contrato.numero}? As medições em rascunho dele também serão apagadas.`)) return;
    const { error } = await supabase.from("contratos").delete().eq("id", contrato.id);
    if (error) {
      toast({ title: "Não foi possível excluir", description: error.message.includes("fechada") ? "Este contrato tem medições fechadas. Marque-o como encerrado em vez de excluir." : error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Contrato excluído" });
    onAbertoChange(false);
    onExcluido();
  };

  return (
    <Sheet open={aberto} onOpenChange={onAbertoChange}>
      <SheetContent className="w-full overflow-y-auto bg-card sm:max-w-[600px]">
        <SheetHeader>
          <SheetTitle>{contrato ? `Contrato ${contrato.numero}` : "Novo contrato"}</SheetTitle>
          <SheetDescription>Os dados aparecem no boletim de medição. O valor fixo é cobrado proporcionalmente nos meses de início e fim.</SheetDescription>
        </SheetHeader>

        <div className="mt-5 space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label>Número do contrato *</Label><Input value={form.numero} onChange={(e) => set("numero", e.target.value)} placeholder="012/2026" /></div>
            <div className="space-y-1.5"><Label>Valor fixo mensal (R$)</Label><Input type="number" min={0} step="0.01" value={form.valor_mensal || ""} onChange={(e) => set("valor_mensal", Number(e.target.value))} /></div>
            <div className="space-y-1.5"><Label>Cliente (contratante) *</Label><Input value={form.cliente_nome} onChange={(e) => set("cliente_nome", e.target.value)} /></div>
            <div className="space-y-1.5"><Label>CPF / CNPJ do cliente</Label><Input value={form.cliente_documento || ""} onChange={(e) => set("cliente_documento", e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Início da vigência</Label><DateInput value={form.data_inicio || ""} onChange={(e) => set("data_inicio", e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Fim da vigência</Label><DateInput value={form.data_fim || ""} onChange={(e) => set("data_fim", e.target.value)} /></div>
          </div>
          <div className="space-y-1.5"><Label>Objeto</Label><Textarea rows={2} value={form.objeto || ""} onChange={(e) => set("objeto", e.target.value)} placeholder="Ex.: manutenção predial preventiva e corretiva com mão de obra residente" /></div>

          <div className="space-y-2">
            <Label>Unidades atendidas</Label>
            <p className="text-xs text-muted-foreground">Sem nenhuma marcada, o contrato vale para todas as unidades.</p>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {blocos.map((b) => (
                <label key={b.id} className="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted/30">
                  <Checkbox checked={form.bloco_ids.includes(b.id)}
                    onCheckedChange={(v) => set("bloco_ids", v ? [...form.bloco_ids, b.id] : form.bloco_ids.filter((x) => x !== b.id))} />
                  <span className="truncate">{b.nome}</span>
                </label>
              ))}
            </div>
          </div>

          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border p-3">
            <div>
              <div className="text-sm font-medium">Cobrar materiais e serviços das O.S. à parte</div>
              <div className="text-xs text-muted-foreground">Soma na medição o que foi lançado em "Materiais e Serviços" das O.S. concluídas no mês.</div>
            </div>
            <Switch checked={form.cobrar_materiais} onCheckedChange={(v) => set("cobrar_materiais", v)} />
          </label>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Desconto por desempenho (IMR)</Label>
              <div className="flex gap-1">
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => set("faixas_imr", [...FAIXAS_SUGERIDAS])}>Usar sugeridas</Button>
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => set("faixas_imr", [...form.faixas_imr, { min: 0, desconto: 0 }])}><Plus className="mr-1 h-3.5 w-3.5" /> Faixa</Button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">Desconto aplicado sobre o valor fixo conforme o IMR do mês. Deixe sem faixas se o contrato não prevê desconto.</p>
            {form.faixas_imr.length === 0 ? (
              <p className="rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground">Sem desconto por IMR.</p>
            ) : (
              <div className="space-y-1.5">
                {form.faixas_imr.map((f, k) => (
                  <div key={k} className="flex items-center gap-2 text-sm">
                    <span className="shrink-0 whitespace-nowrap text-muted-foreground">IMR a partir de</span>
                    <Input type="number" min={0} max={100} className="w-20" value={f.min}
                      onChange={(e) => set("faixas_imr", form.faixas_imr.map((x, j) => j === k ? { ...x, min: Number(e.target.value) } : x))} />
                    <span className="shrink-0 whitespace-nowrap text-muted-foreground">% → desconto de</span>
                    <Input type="number" min={0} max={100} step="0.5" className="w-20" value={f.desconto}
                      onChange={(e) => set("faixas_imr", form.faixas_imr.map((x, j) => j === k ? { ...x, desconto: Number(e.target.value) } : x))} />
                    <span className="text-muted-foreground">%</span>
                    <Button variant="ghost" size="icon" className="ml-auto h-8 w-8" onClick={() => set("faixas_imr", form.faixas_imr.filter((_, j) => j !== k))}><X className="h-4 w-4" /></Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-lg border p-3">
            <label className="flex cursor-pointer items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-1.5 text-sm font-medium"><Mail className="h-4 w-4 text-primary" /> Enviar o relatório do mês por e-mail</div>
                <div className="text-xs text-muted-foreground">Todo dia 1º às 8h20, o cliente recebe os números do mês anterior (O.S., prazo, preventivas, chamados e avaliação) e a lista de serviços concluídos.</div>
              </div>
              <Switch checked={!!form.relatorio_mensal_ativo} onCheckedChange={(v) => set("relatorio_mensal_ativo", v)} />
            </label>
            {form.relatorio_mensal_ativo && (
              <div className="space-y-1.5">
                <Label>Quem recebe</Label>
                <Textarea rows={3} value={textoEmails} onChange={(e) => setTextoEmails(e.target.value)} placeholder={"sindico@condominio.com.br\nadministradora@exemplo.com.br"} />
                <p className={`text-xs ${emails.invalidos.length ? "text-destructive" : "text-muted-foreground"}`}>
                  {emails.invalidos.length
                    ? `Confira: ${emails.invalidos.join(", ")}`
                    : `${emails.validos.length} ${emails.validos.length === 1 ? "e-mail" : "e-mails"} (um por linha ou separados por vírgula, até 20).`}
                </p>
                <p className="text-xs text-muted-foreground">Para o botão do e-mail abrir o relatório completo com o PDF, gere o link do portal deste contrato.</p>
                {contrato && (
                  <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={enviarAgora}
                    disabled={enviando || !contrato.relatorio_mensal_emails?.length || emailsSalvos !== emails.validos.join(",")}>
                    {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Enviar agora o relatório do mês passado
                  </Button>
                )}
                {contrato && emailsSalvos !== emails.validos.join(",") && (
                  <p className="text-xs text-muted-foreground">Salve o contrato para poder enviar para esses e-mails.</p>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5"><Label>Observações</Label><Textarea rows={2} value={form.observacoes || ""} onChange={(e) => set("observacoes", e.target.value)} /></div>

          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border p-3">
            <div className="text-sm font-medium">Contrato vigente</div>
            <Switch checked={form.ativo} onCheckedChange={(v) => set("ativo", v)} />
          </label>

          <div className="flex flex-wrap justify-between gap-2 border-t pt-4">
            {contrato ? <Button variant="ghost" className="gap-1.5 text-destructive hover:text-destructive" onClick={excluir}><Trash2 className="h-4 w-4" /> Excluir</Button> : <span />}
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => onAbertoChange(false)}>Cancelar</Button>
              <Button onClick={salvar} disabled={salvando}>{salvando ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}Salvar contrato</Button>
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

