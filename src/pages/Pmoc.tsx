import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format, subMonths } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { usePermissions } from "@/hooks/use-permissions";
import { toast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/ui/page-header";
import { StatusDot } from "@/components/ui/status-dot";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { DateInput } from "@/components/ui/date-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Building2, ChevronRight, Download, FileText, Loader2, Wind, Wrench } from "@/lib/icons";
import { SITUACAO_DOC, situacaoDocumento } from "@/lib/documentos";
import {
  ATIVIDADES_PMOC, FREQ_LABEL, gerarPmocPDF, gerarRelatorioExecucaoPmocPDF,
  type FrequenciaPmoc, type PmocDados, type PmocEquipamento,
} from "@/lib/pmoc";

const TIPO_ANALISE_AR = "Análise da qualidade do ar (PMOC)";

type Bloco = { id: string; nome: string; endereco: string | null; cidade: string | null; estado: string | null; cep: string | null };
type PmocRow = PmocDados & { id: string; bloco_id: string };
type Ativo = PmocEquipamento & { id: string; bloco_id: string | null };
type Doc = { bloco_id: string | null; data_emissao: string | null; data_validade: string | null; alertar_dias: number | null; numero: string | null; orgao_emissor: string | null };

const VAZIO: PmocDados = {
  proprietario_nome: "", proprietario_documento: "", rt_nome: "", rt_formacao: "", rt_registro: "", rt_art: "",
  rt_telefone: "", rt_email: "", data_inicio: "", observacoes: "",
};

const ehClimatizacao = (a: { categoria?: string | null }) => (a.categoria || "").toLowerCase().startsWith("climatiza");

export default function Pmoc() {
  const { companyId } = useCompany();
  const { can } = usePermissions();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [blocos, setBlocos] = useState<Bloco[]>([]);
  const [pmocs, setPmocs] = useState<PmocRow[]>([]);
  const [ativos, setAtivos] = useState<Ativo[]>([]);
  const [analises, setAnalises] = useState<Doc[]>([]);
  const [planos, setPlanos] = useState<{ id: string; pmoc_id: string; frequencia: string }[]>([]);
  const [tecnicos, setTecnicos] = useState<{ id: string; nome: string }[]>([]);

  const [aberto, setAberto] = useState<Bloco | null>(null);
  const [form, setForm] = useState<PmocDados>({ ...VAZIO });
  const [salvando, setSalvando] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [baixando, setBaixando] = useState<"" | "pmoc" | "execucao">("");
  const [responsavelPlanos, setResponsavelPlanos] = useState("nenhum");
  const [relInicio, setRelInicio] = useState(format(subMonths(new Date(), 6), "yyyy-MM-dd"));
  const [relFim, setRelFim] = useState(format(new Date(), "yyyy-MM-dd"));

  const podeEditar = can("pmoc.editar");

  const carregar = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    const db = supabase as any;
    const [b, p, a, d, pl, t] = await Promise.all([
      db.from("blocos").select("id, nome, endereco, cidade, estado, cep").eq("company_id", companyId).order("nome"),
      db.from("pmoc_planos").select("*").eq("company_id", companyId),
      db.from("ativos").select("id, bloco_id, categoria, status, codigo_identificacao, nome, marca, modelo, capacidade_btu, andar, sala, identificacao_ambiente, area_climatizada, ocupantes_fixos, ocupantes_flutuantes, carga_termica").eq("company_id", companyId),
      db.from("documentos_prediais").select("bloco_id, data_emissao, data_validade, alertar_dias, numero, orgao_emissor").eq("company_id", companyId).eq("tipo", TIPO_ANALISE_AR),
      db.from("planos_manutencao").select("id, pmoc_id, frequencia").eq("company_id", companyId).not("pmoc_id", "is", null),
      db.from("profiles").select("id, nome").eq("company_id", companyId).eq("status", "ativo").order("nome"),
    ]);
    const erro = [b, p, a].find((r) => r.error)?.error;
    if (erro) toast({ title: "Erro ao carregar o PMOC", description: erro.message, variant: "destructive" });
    setBlocos(b.data || []);
    setPmocs(p.data || []);
    setAtivos(((a.data || []) as any[]).filter((x) => ehClimatizacao(x) && !(x.status || "").toLowerCase().startsWith("exclu")));
    setAnalises(d.data || []);
    setPlanos(pl.data || []);
    setTecnicos(t.data || []);
    setLoading(false);
  }, [companyId]);

  useEffect(() => { carregar(); }, [carregar]);

  const pmocDe = (blocoId: string) => pmocs.find((p) => p.bloco_id === blocoId) || null;
  const equipamentosDe = (blocoId: string) => ativos.filter((a) => a.bloco_id === blocoId);
  const ultimaAnalise = (blocoId: string) =>
    analises.filter((d) => d.bloco_id === blocoId).sort((x, y) => (y.data_emissao || "").localeCompare(x.data_emissao || ""))[0] || null;
  const planosDe = (pmocId: string | undefined) => (pmocId ? planos.filter((p) => p.pmoc_id === pmocId) : []);

  const linhas = useMemo(() => blocos.map((b) => ({ b, pmoc: pmocDe(b.id), equipamentos: equipamentosDe(b.id).length })), [blocos, pmocs, ativos]);
  // eslint-disable-line react-hooks/exhaustive-deps

  const abrir = (b: Bloco) => {
    const p = pmocDe(b.id);
    setForm(p ? {
      proprietario_nome: p.proprietario_nome || "", proprietario_documento: p.proprietario_documento || "",
      rt_nome: p.rt_nome || "", rt_formacao: p.rt_formacao || "", rt_registro: p.rt_registro || "", rt_art: p.rt_art || "",
      rt_telefone: p.rt_telefone || "", rt_email: p.rt_email || "", data_inicio: p.data_inicio || "", observacoes: p.observacoes || "",
    } : { ...VAZIO, data_inicio: format(new Date(), "yyyy-MM-dd") });
    setAberto(b);
  };

  const campo = (k: keyof PmocDados) => ({
    value: (form[k] as string) || "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value })),
    disabled: !podeEditar,
  });

  const salvar = async (): Promise<PmocRow | null> => {
    if (!aberto || !companyId) return null;
    setSalvando(true);
    const payload: any = {};
    (Object.keys(VAZIO) as (keyof PmocDados)[]).forEach((k) => { payload[k] = (form[k] as string)?.trim?.() ? (form[k] as string).trim() : null; });
    const existente = pmocDe(aberto.id);
    const db = supabase as any;
    const res = existente
      ? await db.from("pmoc_planos").update(payload).eq("id", existente.id).select().single()
      : await db.from("pmoc_planos").insert({ ...payload, company_id: companyId, bloco_id: aberto.id }).select().single();
    setSalvando(false);
    if (res.error) { toast({ title: "Não foi possível salvar", description: res.error.message, variant: "destructive" }); return null; }
    toast({ title: "Dados do PMOC salvos" });
    await carregar();
    return res.data as PmocRow;
  };

  /** Cria (ou completa) um plano de manutenção por periodicidade, com os equipamentos de climatização da unidade */
  const gerarPlanos = async () => {
    if (!aberto || !companyId) return;
    const equipamentos = equipamentosDe(aberto.id);
    if (equipamentos.length === 0) { toast({ title: "Nenhum equipamento de climatização nesta unidade", variant: "destructive" }); return; }
    setGerando(true);
    try {
      const pmoc = pmocDe(aberto.id) || (await salvar());
      if (!pmoc) return;
      const db = supabase as any;
      const freqs: FrequenciaPmoc[] = ["mensal", "trimestral", "semestral", "anual"];
      let criados = 0;
      for (const freq of freqs) {
        let plano = planosDe(pmoc.id).find((p) => p.frequencia === freq);
        if (!plano) {
          const { data, error } = await db.from("planos_manutencao").insert({
            nome: `PMOC ${FREQ_LABEL[freq].toLowerCase()} — ${aberto.nome}`,
            descricao: "Plano gerado pelo PMOC (Lei 13.589/2018).",
            status: "ativo",
            frequencia: freq,
            prioridade: "Média",
            bloco_id: aberto.id,
            tipo_servico: "Climatização",
            tipo_atividade: "Inspeção",
            responsavel_id: responsavelPlanos !== "nenhum" ? responsavelPlanos : null,
            automatico: true,
            data_inicio: form.data_inicio || format(new Date(), "yyyy-MM-dd"),
            company_id: companyId,
            pmoc_id: pmoc.id,
          }).select("id, pmoc_id, frequencia").single();
          if (error) throw new Error(error.message);
          plano = data;
          criados++;
          const atividades = ATIVIDADES_PMOC.filter((a) => a.frequencia === freq).map((a, i) => ({
            plano_id: plano!.id, nome: a.nome, frequencia: freq, prioridade: "Média", tipo_servico: "Climatização",
            tipo_atividade: a.tipo, ordem: i, company_id: companyId,
            responsavel_id: responsavelPlanos !== "nenhum" ? responsavelPlanos : null,
          }));
          const r = await db.from("plano_atividades").insert(atividades);
          if (r.error) throw new Error(r.error.message);
        }
        const { data: jaVinculados } = await db.from("plano_ativos").select("ativo_id").eq("plano_id", plano!.id);
        const ja = new Set((jaVinculados || []).map((x: any) => x.ativo_id));
        const novos = equipamentos.filter((e) => !ja.has(e.id)).map((e) => ({ plano_id: plano!.id, ativo_id: e.id, company_id: companyId }));
        if (novos.length) {
          const r = await db.from("plano_ativos").insert(novos);
          if (r.error) throw new Error(r.error.message);
        }
      }
      toast({
        title: criados ? `${criados} plano${criados === 1 ? "" : "s"} de manutenção criado${criados === 1 ? "" : "s"}` : "Planos atualizados",
        description: "As ordens preventivas serão geradas automaticamente a partir da data de início.",
      });
      await carregar();
    } catch (e: any) {
      toast({ title: "Não foi possível gerar os planos", description: e?.message, variant: "destructive" });
    } finally {
      setGerando(false);
    }
  };

  const baixarPmoc = async () => {
    if (!aberto) return;
    setBaixando("pmoc");
    try {
      const a = ultimaAnalise(aberto.id);
      await gerarPmocPDF({
        unidade: aberto,
        dados: form,
        equipamentos: equipamentosDe(aberto.id).sort((x, y) => (x.codigo_identificacao || "").localeCompare(y.codigo_identificacao || "")),
        analiseAr: a,
      });
    } catch (e: any) {
      toast({ title: "Não foi possível gerar o PDF", description: e?.message, variant: "destructive" });
    } finally { setBaixando(""); }
  };

  const baixarExecucao = async () => {
    if (!aberto) return;
    const pmoc = pmocDe(aberto.id);
    const ids = planosDe(pmoc?.id).map((p) => p.id);
    if (!ids.length) { toast({ title: "Gere os planos de manutenção do PMOC primeiro", variant: "destructive" }); return; }
    setBaixando("execucao");
    try {
      const db = supabase as any;
      const { data: prevs } = await db.from("manutencao_preventiva").select("id").in("plano_id", ids);
      const prevIds = (prevs || []).map((p: any) => p.id);
      let ops: any[] = [];
      if (prevIds.length) {
        const r = await db.from("ordens_preventivas")
          .select("id, codigo_op, titulo, prazo, status, finalizado_em, finalizado_por, responsible_user_id, equipamentos")
          .in("preventiva_id", prevIds).gte("prazo", relInicio).lte("prazo", relFim).order("prazo");
        ops = r.data || [];
      }
      const opIds = ops.map((o) => o.id);
      const ativs: any[] = opIds.length
        ? ((await db.from("atividades_ordem_preventiva").select("ordem_preventiva_id, concluido").in("ordem_preventiva_id", opIds)).data || [])
        : [];
      const nomes = new Map(tecnicos.map((t) => [t.id, t.nome]));
      await gerarRelatorioExecucaoPmocPDF({
        unidade: aberto,
        dados: form,
        inicio: relInicio,
        fim: relFim,
        execucoes: ops.map((o) => {
          const lista = ativs.filter((a) => a.ordem_preventiva_id === o.id);
          return {
            codigo_op: o.codigo_op, titulo: o.titulo, prazo: o.prazo, status: o.status, finalizado_em: o.finalizado_em,
            executor: nomes.get(o.finalizado_por) || nomes.get(o.responsible_user_id) || null, equipamentos: o.equipamentos,
            atividades_total: lista.length, atividades_feitas: lista.filter((a) => a.concluido).length,
          };
        }),
      });
    } catch (e: any) {
      toast({ title: "Não foi possível gerar o relatório", description: e?.message, variant: "destructive" });
    } finally { setBaixando(""); }
  };

  const situacaoAr = (blocoId: string) => {
    const a = ultimaAnalise(blocoId);
    if (!a) return { label: "Sem análise registrada", tone: "apagado" as const };
    return SITUACAO_DOC[situacaoDocumento(a)];
  };

  const rtCompleto = (p: PmocRow | null) => !!(p?.rt_nome && p?.rt_registro && p?.rt_art);

  return (
    <div>
      <PageHeader
        className="mb-6"
        title="PMOC"
        description="Plano de Manutenção, Operação e Controle dos sistemas de ar-condicionado, exigido pela Lei 13.589/2018 em prédios de uso público e coletivo."
      />

      {loading ? (
        <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}</div>
      ) : blocos.length === 0 ? (
        <EmptyState icon={Building2} title="Nenhuma unidade cadastrada" description="Cadastre as unidades de manutenção (prédios) para montar o PMOC de cada uma." />
      ) : (
        <div className="space-y-3">
          {linhas.map(({ b, pmoc, equipamentos }) => {
            const ar = situacaoAr(b.id);
            const nPlanos = planosDe(pmoc?.id).length;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => abrir(b)}
                className="grid w-full grid-cols-1 items-center gap-3 rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary/40 hover:bg-muted/30 md:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,1fr))_auto]"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold">{b.nome}</div>
                  <div className="text-xs text-muted-foreground">
                    {equipamentos} equipamento{equipamentos === 1 ? "" : "s"} de climatização
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Plano</div>
                  <StatusDot tone={!pmoc ? "apagado" : rtCompleto(pmoc) ? "sucesso" : "atencao"} className="text-sm">
                    {!pmoc ? "Não configurado" : rtCompleto(pmoc) ? "Configurado" : "Faltam dados do RT"}
                  </StatusDot>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Manutenções</div>
                  <StatusDot tone={nPlanos ? "sucesso" : "apagado"} className="text-sm">
                    {nPlanos ? `${nPlanos} plano${nPlanos === 1 ? "" : "s"} ativo${nPlanos === 1 ? "" : "s"}` : "Não geradas"}
                  </StatusDot>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Qualidade do ar</div>
                  <StatusDot tone={ar.tone} className="text-sm">{ar.label}</StatusDot>
                </div>
                <ChevronRight className="hidden h-4 w-4 text-muted-foreground md:block" />
              </button>
            );
          })}
        </div>
      )}

      <Sheet open={!!aberto} onOpenChange={(o) => !o && setAberto(null)}>
        <SheetContent className="w-full overflow-y-auto bg-card sm:max-w-[640px]">
          {aberto && (() => {
            const equipamentos = equipamentosDe(aberto.id);
            const pmoc = pmocDe(aberto.id);
            const nPlanos = planosDe(pmoc?.id).length;
            const ar = ultimaAnalise(aberto.id);
            return (
              <div className="space-y-6">
                <SheetHeader>
                  <SheetTitle>PMOC — {aberto.nome}</SheetTitle>
                  <SheetDescription>Preencha os dados, gere os planos de manutenção e baixe o documento.</SheetDescription>
                </SheetHeader>

                <section className="space-y-3">
                  <h3 className="text-sm font-semibold">Proprietário / responsável pelo imóvel</h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5"><Label>Nome ou razão social</Label><Input {...campo("proprietario_nome")} /></div>
                    <div className="space-y-1.5"><Label>CPF ou CNPJ</Label><Input {...campo("proprietario_documento")} /></div>
                  </div>
                </section>

                <section className="space-y-3">
                  <h3 className="text-sm font-semibold">Responsável técnico</h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5"><Label>Nome *</Label><Input {...campo("rt_nome")} /></div>
                    <div className="space-y-1.5"><Label>Formação</Label><Input {...campo("rt_formacao")} placeholder="Ex.: Engenheiro mecânico" /></div>
                    <div className="space-y-1.5"><Label>Registro (CREA/CFT) *</Label><Input {...campo("rt_registro")} /></div>
                    <div className="space-y-1.5"><Label>ART / TRT *</Label><Input {...campo("rt_art")} /></div>
                    <div className="space-y-1.5"><Label>Telefone</Label><Input {...campo("rt_telefone")} /></div>
                    <div className="space-y-1.5"><Label>E-mail</Label><Input {...campo("rt_email")} /></div>
                  </div>
                </section>

                <section className="space-y-3">
                  <h3 className="text-sm font-semibold">Vigência e observações</h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Início do plano</Label>
                      <DateInput value={form.data_inicio} onChange={(e) => setForm((f) => ({ ...f, data_inicio: e.target.value }))} disabled={!podeEditar} />
                    </div>
                  </div>
                  <Textarea rows={2} placeholder="Observações que devem constar no PMOC" {...campo("observacoes")} />
                  {podeEditar && (
                    <Button onClick={salvar} disabled={salvando}>
                      {salvando ? <><Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Salvando…</> : "Salvar dados"}
                    </Button>
                  )}
                </section>

                <section className="space-y-2 rounded-lg border p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold"><Wind className="h-4 w-4 text-primary" /> Equipamentos de climatização ({equipamentos.length})</div>
                  {equipamentos.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Nenhum equipamento com categoria "Climatização" nesta unidade. Cadastre-os em Ativos (com área, ocupantes e carga térmica, que vão para o PMOC).
                    </p>
                  ) : (
                    <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
                      {equipamentos.map((e) => (
                        <li key={e.id} className="flex justify-between gap-3">
                          <span className="truncate">{e.codigo_identificacao ? `${e.codigo_identificacao} — ` : ""}{e.nome}</span>
                          <span className="shrink-0 tabular-nums text-muted-foreground">{e.capacidade_btu ? `${e.capacidade_btu.toLocaleString("pt-BR")} BTU/h` : ""}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="space-y-3 rounded-lg border p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold"><Wrench className="h-4 w-4 text-primary" /> Manutenções do PMOC</div>
                  <p className="text-sm text-muted-foreground">
                    Cria 4 planos de manutenção (mensal, trimestral, semestral e anual) com as {ATIVIDADES_PMOC.length} atividades padrão
                    para todos os equipamentos acima. As ordens preventivas passam a ser geradas sozinhas, e a execução fica registrada para o relatório.
                    {nPlanos > 0 && ` Já existem ${nPlanos} plano${nPlanos === 1 ? "" : "s"}: gerar de novo só inclui equipamentos novos.`}
                  </p>
                  {podeEditar && (
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="min-w-[220px] flex-1 space-y-1.5">
                        <Label>Técnico responsável pelas manutenções</Label>
                        <Select value={responsavelPlanos} onValueChange={setResponsavelPlanos}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="nenhum">Definir depois</SelectItem>
                            {tecnicos.map((t) => <SelectItem key={t.id} value={t.id}>{t.nome}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <Button variant="outline" onClick={gerarPlanos} disabled={gerando || equipamentos.length === 0}>
                        {gerando ? <><Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Gerando…</> : nPlanos ? "Atualizar planos" : "Gerar planos de manutenção"}
                      </Button>
                    </div>
                  )}
                  {nPlanos > 0 && (
                    <Button variant="link" className="h-auto p-0 text-sm" onClick={() => navigate("/preventivas")}>Ver em Planos de Manutenção</Button>
                  )}
                </section>

                <section className="space-y-2 rounded-lg border p-4">
                  <div className="text-sm font-semibold">Qualidade do ar (análise semestral)</div>
                  <p className="text-sm text-muted-foreground">
                    {ar
                      ? <>Última análise em {ar.data_emissao ? format(new Date(ar.data_emissao + "T00:00:00"), "dd/MM/yyyy") : "—"}; próxima até {ar.data_validade ? format(new Date(ar.data_validade + "T00:00:00"), "dd/MM/yyyy") : "—"}. </>
                      : "Nenhuma análise registrada. "}
                    Os laudos ficam em Documentos e Vencimentos, com o tipo "{TIPO_ANALISE_AR}".
                  </p>
                  <Button variant="link" className="h-auto p-0 text-sm" onClick={() => navigate("/documentos")}>Abrir Documentos e Vencimentos</Button>
                </section>

                <section className="space-y-3 rounded-lg border p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold"><FileText className="h-4 w-4 text-primary" /> Documentos</div>
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={baixarPmoc} disabled={!!baixando || !can("pmoc.exportar") && !podeEditar} className="gap-1.5">
                      {baixando === "pmoc" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar PMOC (PDF)
                    </Button>
                  </div>
                  <div className="flex flex-wrap items-end gap-2 border-t pt-3">
                    <div className="space-y-1.5"><Label>Relatório de execução — de</Label><DateInput value={relInicio} onChange={(e) => setRelInicio(e.target.value)} /></div>
                    <div className="space-y-1.5"><Label>até</Label><DateInput value={relFim} onChange={(e) => setRelFim(e.target.value)} /></div>
                    <Button variant="outline" onClick={baixarExecucao} disabled={!!baixando} className="gap-1.5">
                      {baixando === "execucao" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Relatório de execução
                    </Button>
                  </div>
                  {!rtCompleto(pmoc) && (
                    <p className="text-xs text-muted-foreground">Preencha nome, registro e ART do responsável técnico para o PMOC sair completo.</p>
                  )}
                </section>
              </div>
            );
          })()}
        </SheetContent>
      </Sheet>
    </div>
  );
}
