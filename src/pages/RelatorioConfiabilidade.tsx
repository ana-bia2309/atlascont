import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { subMonths } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { toast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/ui/page-header";
import { StatTile } from "@/components/ui/stat-tile";
import { StatusDot, type StatusTone } from "@/components/ui/status-dot";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Activity, Download, Info, Wrench } from "@/lib/icons";
import { exportarExcel } from "@/lib/docStyle";
import {
  calcularConfiabilidade, formatarDuracao, formatarMoeda, formatarPercentual,
  LIMITE_ATENCAO_TROCA, LIMITE_AVALIAR_TROCA,
  type AtivoBase, type IndicadorAtivo, type OSBase, type SituacaoTroca,
} from "@/lib/confiabilidade";

const PERIODOS: Record<string, { label: string; meses: number | null }> = {
  "3": { label: "Últimos 3 meses", meses: 3 },
  "6": { label: "Últimos 6 meses", meses: 6 },
  "12": { label: "Últimos 12 meses", meses: 12 },
  tudo: { label: "Todo o histórico", meses: null },
};

const TROCA: Record<SituacaoTroca, { label: string; tone: StatusTone }> = {
  avaliar: { label: "Avaliar troca", tone: "perigo" },
  atencao: { label: "Atenção", tone: "atencao" },
  ok: { label: "Continuar consertando", tone: "sucesso" },
  sem_valor: { label: "Sem valor de reposição", tone: "apagado" },
};

export default function RelatorioConfiabilidade() {
  const { companyId } = useCompany();
  const navigate = useNavigate();
  const [periodo, setPeriodo] = useState("6");
  const [loading, setLoading] = useState(true);
  const [ativos, setAtivos] = useState<AtivoBase[]>([]);
  const [ordens, setOrdens] = useState<OSBase[]>([]);
  const [vinculos, setVinculos] = useState<{ os_id: string; ativo_id: string }[]>([]);
  const [gastos, setGastos] = useState<{ os_id: string | null; valor: number | null }[]>([]);
  const [blocos, setBlocos] = useState<Record<string, string>>({});

  const carregar = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    const db = supabase as any;
    const [a, o, v, g, b] = await Promise.all([
      db.from("ativos").select("id, nome, codigo_identificacao, categoria, bloco_id, valor_reposicao, status").eq("company_id", companyId),
      db.from("ordens_servico").select("id, ativo_id, origem, status, created_at, finalizado_em, custo_total").eq("company_id", companyId),
      db.from("os_ativos_vinculados").select("os_id, ativo_id").eq("company_id", companyId),
      db.from("gastos").select("os_id, valor").eq("company_id", companyId).not("os_id", "is", null),
      db.from("blocos").select("id, nome").eq("company_id", companyId),
    ]);
    const erro = [a, o, v, g, b].find((r) => r.error)?.error;
    if (erro) toast({ title: "Erro ao carregar indicadores", description: erro.message, variant: "destructive" });
    setAtivos(((a.data || []) as any[]).filter((x) => !(x.status || "").toLowerCase().startsWith("exclu")));
    setOrdens(o.data || []);
    setVinculos((v.data || []).filter((x: any) => x.os_id && x.ativo_id));
    setGastos(g.data || []);
    setBlocos(Object.fromEntries((b.data || []).map((x: any) => [x.id, x.nome])));
    setLoading(false);
  }, [companyId]);

  useEffect(() => { carregar(); }, [carregar]);

  const resumo = useMemo(() => {
    const fim = new Date();
    const meses = PERIODOS[periodo].meses;
    let inicio = meses ? subMonths(fim, meses) : new Date(Math.min(...ordens.map((o) => +new Date(o.created_at)), +subMonths(fim, 1)));
    if (isNaN(+inicio)) inicio = subMonths(fim, 1);
    return calcularConfiabilidade({ ativos, ordens, vinculos, gastos, inicio, fim });
  }, [ativos, ordens, vinculos, gastos, periodo]);

  const ranking = useMemo(
    () => [...resumo.porAtivo].filter((p) => p.falhas > 0 || p.custoPeriodo > 0)
      .sort((x, y) => y.falhas - x.falhas || y.custoPeriodo - x.custoPeriodo),
    [resumo],
  );

  const troca = useMemo(() => {
    const ordem: SituacaoTroca[] = ["avaliar", "atencao", "ok"];
    return resumo.porAtivo
      .filter((p) => p.situacaoTroca !== "sem_valor")
      .sort((x, y) => ordem.indexOf(x.situacaoTroca) - ordem.indexOf(y.situacaoTroca) || (y.razaoTroca || 0) - (x.razaoTroca || 0));
  }, [resumo]);
  const semValor = resumo.porAtivo.filter((p) => p.situacaoTroca === "sem_valor").length;

  const nomeAtivo = (p: IndicadorAtivo) => (
    <div className="min-w-0">
      <div className="truncate font-medium">{p.ativo.nome}</div>
      <div className="truncate text-xs text-muted-foreground">
        {[p.ativo.codigo_identificacao, p.ativo.bloco_id ? blocos[p.ativo.bloco_id] : null].filter(Boolean).join(" · ") || "—"}
      </div>
    </div>
  );

  const exportar = () => {
    const linhas = resumo.porAtivo
      .sort((x, y) => y.falhas - x.falhas)
      .map((p) => ({
        Equipamento: p.ativo.nome,
        Código: p.ativo.codigo_identificacao || "",
        Unidade: p.ativo.bloco_id ? blocos[p.ativo.bloco_id] || "" : "",
        Categoria: p.ativo.categoria || "",
        Falhas: p.falhas,
        "Tempo médio entre falhas": formatarDuracao(p.mtbfHoras),
        "Tempo médio de reparo": formatarDuracao(p.mttrHoras),
        Disponibilidade: formatarPercentual(p.disponibilidade),
        "Custo no período (R$)": Math.round(p.custoPeriodo * 100) / 100,
        "Custo acumulado (R$)": Math.round(p.custoAcumulado * 100) / 100,
        "Valor de reposição (R$)": p.ativo.valor_reposicao ?? "",
        "Trocar ou consertar": TROCA[p.situacaoTroca].label,
      }));
    exportarExcel("confiabilidade-equipamentos", [
      { nome: "Confiabilidade", titulo: "Confiabilidade dos equipamentos", subtitulo: PERIODOS[periodo].label, linhas },
    ]);
  };

  return (
    <div>
      <PageHeader
        className="mb-6"
        title="Confiabilidade dos equipamentos"
        description="Quais equipamentos mais falham, quanto tempo levam para voltar a funcionar e quando vale mais a pena trocar do que consertar."
        actions={
          <>
            <Select value={periodo} onValueChange={setPeriodo}>
              <SelectTrigger className="h-9 w-[180px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(PERIODOS).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" className="gap-2" onClick={exportar} disabled={loading}>
              <Download className="h-4 w-4" /> Excel
            </Button>
          </>
        }
      />

      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">{[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-24" />)}</div>
          <Skeleton className="h-72" />
        </div>
      ) : ativos.length === 0 ? (
        <EmptyState icon={Activity} title="Nenhum equipamento cadastrado" description="Cadastre equipamentos e vincule-os às O.S. para ver os indicadores." />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <StatTile label="Falhas no período" value={resumo.falhas} tone="perigo" detalhe="O.S. corretivas" />
            <StatTile label="Tempo médio entre falhas" value={formatarDuracao(resumo.mtbfHoras)} tone="info" detalhe="por equipamento (MTBF)" />
            <StatTile label="Tempo médio de reparo" value={formatarDuracao(resumo.mttrHoras)} tone="atencao" detalhe="da abertura à conclusão (MTTR)" />
            <StatTile label="Disponibilidade média" value={formatarPercentual(resumo.disponibilidadeMedia)} tone="sucesso" detalhe="tempo funcionando" />
            <StatTile label="Custo de manutenção" value={formatarMoeda(resumo.custoPeriodo)} tone="roxo" detalhe="materiais, serviços e gastos" />
          </div>

          <section className="rounded-xl border bg-card">
            <div className="flex flex-wrap items-end justify-between gap-2 border-b px-5 py-4">
              <div>
                <h2 className="text-lg font-semibold">Equipamentos que mais falham</h2>
                <p className="text-sm text-muted-foreground">Ordenados pelo número de falhas no período.</p>
              </div>
            </div>
            {ranking.length === 0 ? (
              <EmptyState icon={Wrench} title="Nenhuma falha no período" className="py-10" />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Equipamento</TableHead>
                      <TableHead className="text-right">Falhas</TableHead>
                      <TableHead className="text-right">Entre falhas</TableHead>
                      <TableHead className="text-right">Reparo</TableHead>
                      <TableHead className="text-right">Disponibilidade</TableHead>
                      <TableHead className="text-right">Custo no período</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ranking.slice(0, 20).map((p) => (
                      <TableRow key={p.ativo.id} className="cursor-pointer" onClick={() => navigate(`/ativos/${p.ativo.id}`)}>
                        <TableCell className="max-w-[320px]">{nomeAtivo(p)}</TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">{p.falhas}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatarDuracao(p.mtbfHoras)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatarDuracao(p.mttrHoras)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatarPercentual(p.disponibilidade)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatarMoeda(p.custoPeriodo)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>

          <section className="rounded-xl border bg-card">
            <div className="border-b px-5 py-4">
              <h2 className="text-lg font-semibold">Trocar ou continuar consertando?</h2>
              <p className="text-sm text-muted-foreground">
                Compara tudo o que já foi gasto com o equipamento com o valor de um novo. A partir de{" "}
                {Math.round(LIMITE_ATENCAO_TROCA * 100)}% vale ficar de olho; a partir de {Math.round(LIMITE_AVALIAR_TROCA * 100)}% vale avaliar a troca.
              </p>
            </div>
            {troca.length === 0 ? (
              <EmptyState
                icon={Info}
                title="Informe o valor de reposição dos equipamentos"
                description='No cadastro do equipamento, preencha "Valor de reposição" (quanto custaria um novo). Com isso, o sistema compara com o gasto acumulado.'
                className="py-10"
              />
            ) : (
              <div className="divide-y">
                {troca.slice(0, 20).map((p) => {
                  const pct = Math.min(1, p.razaoTroca || 0);
                  const t = TROCA[p.situacaoTroca];
                  return (
                    <button
                      key={p.ativo.id}
                      type="button"
                      onClick={() => navigate(`/ativos/${p.ativo.id}`)}
                      className="grid w-full grid-cols-1 items-center gap-3 px-5 py-3 text-left hover:bg-muted/40 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1.6fr)_190px]"
                    >
                      {nomeAtivo(p)}
                      <div className="min-w-0">
                        <div className="h-2 overflow-hidden rounded-full bg-muted">
                          <div
                            className={p.situacaoTroca === "avaliar" ? "h-full bg-red-600" : p.situacaoTroca === "atencao" ? "h-full bg-amber-500" : "h-full bg-emerald-600"}
                            style={{ width: `${Math.max(2, pct * 100)}%` }}
                          />
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground tabular-nums">
                          {formatarMoeda(p.custoAcumulado)} gastos de {formatarMoeda(Number(p.ativo.valor_reposicao || 0))} ({formatarPercentual(p.razaoTroca)})
                        </div>
                      </div>
                      <StatusDot tone={t.tone}>{t.label}</StatusDot>
                    </button>
                  );
                })}
              </div>
            )}
            {semValor > 0 && troca.length > 0 && (
              <p className="border-t px-5 py-3 text-xs text-muted-foreground">
                {semValor} equipamento{semValor === 1 ? "" : "s"} sem valor de reposição informado não aparece{semValor === 1 ? "" : "m"} aqui.
              </p>
            )}
          </section>

          <p className="text-xs leading-relaxed text-muted-foreground">
            <strong>Como calculamos:</strong> falha é toda O.S. corretiva (não preventiva) aberta no período e não cancelada.
            Tempo médio de reparo é a média entre a abertura e a conclusão dessas O.S. Tempo médio entre falhas é o período dividido
            pelo número de falhas. Disponibilidade = entre falhas ÷ (entre falhas + reparo). Uma O.S. com vários equipamentos tem o
            custo dividido entre eles.
          </p>
        </div>
      )}
    </div>
  );
}
