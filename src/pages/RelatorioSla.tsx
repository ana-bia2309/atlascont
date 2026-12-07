import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { PageHeader } from "@/components/ui/page-header";
import { StatTile } from "@/components/ui/stat-tile";
import { StatusDot } from "@/components/ui/status-dot";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, CheckCircle2, Clock, Download, MessagesSquare, RefreshCw, Settings2, Timer } from "@/lib/icons";
import { exportarExcel } from "@/lib/docStyle";
import {
  PRIORIDADE_TOM, formatarDuracao, resumirSla, type ChamadoSla, type Grupo, type OsSla,
} from "@/lib/slaPainel";
import { cn } from "@/lib/utils";

const PERIODOS = [
  { value: "mes", label: "Este mês" },
  { value: "1", label: "Últimos 30 dias" },
  { value: "3", label: "Últimos 3 meses" },
  { value: "6", label: "Últimos 6 meses" },
  { value: "12", label: "Último ano" },
];

function periodoDe(valor: string) {
  const fim = new Date();
  if (valor === "mes") return { inicio: new Date(fim.getFullYear(), fim.getMonth(), 1), fim };
  const inicio = new Date(fim);
  if (valor === "1") inicio.setDate(inicio.getDate() - 30);
  else inicio.setMonth(inicio.getMonth() - Number(valor));
  return { inicio, fim };
}

const corPct = (p: number | null) =>
  p === null ? "text-muted-foreground" : p >= 90 ? "text-emerald-700" : p >= 75 ? "text-amber-700" : "text-red-600";

export default function RelatorioSla() {
  const { companyId } = useCompany();
  const navigate = useNavigate();
  const [periodo, setPeriodo] = useState("mes");
  const [os, setOs] = useState<OsSla[]>([]);
  const [chamados, setChamados] = useState<ChamadoSla[]>([]);
  const [nomes, setNomes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const carregar = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    // Busca 13 meses para cobrir o maior período e a tendência
    const desde = new Date();
    desde.setMonth(desde.getMonth() - 13);
    const [o, c, p] = await Promise.all([
      (supabase as any).from("ordens_servico")
        .select("id, codigo_os, titulo, status, prioridade, tipo_servico, created_at, sla_prazo_limite, finalizado_em, responsible_user_id")
        .eq("company_id", companyId).eq("arquivada", false)
        .or(`finalizado_em.gte.${desde.toISOString()},status.not.in.(Concluída,Cancelada)`)
        .limit(5000),
      (supabase as any).from("chamados")
        .select("id, codigo, status, prioridade, created_at, analisado_em, sla_resposta_limite, cancelado_em")
        .eq("company_id", companyId).gte("created_at", desde.toISOString()).limit(5000),
      (supabase as any).from("profiles").select("id, nome").eq("company_id", companyId),
    ]);
    setOs(o.data || []);
    setChamados(c.data || []);
    setNomes(Object.fromEntries((p.data || []).map((x: any) => [x.id, x.nome])));
    setLoading(false);
  }, [companyId]);

  useEffect(() => { carregar(); }, [carregar]);

  const r = useMemo(() => resumirSla(os, chamados, periodoDe(periodo)), [os, chamados, periodo]);
  const tecnicos = r.porTecnico.map((g) => ({ ...g, chave: g.chave ? nomes[g.chave] || "—" : "Sem responsável" }));

  const exportar = () => {
    const linha = (g: Grupo) => ({ Concluídas: g.total, "No prazo": g.noPrazo, "% no prazo": g.pct ?? "" });
    exportarExcel(`prazos_sla_${new Date().toISOString().slice(0, 10)}`, [
      { nome: "Por prioridade", titulo: "Prazos (SLA) por prioridade", subtitulo: PERIODOS.find((p) => p.value === periodo)?.label, linhas: r.porPrioridade.map((g) => ({ Prioridade: g.chave, ...linha(g) })) },
      { nome: "Por tipo", linhas: r.porTipo.map((g) => ({ "Tipo de serviço": g.chave, ...linha(g) })) },
      { nome: "Por técnico", linhas: tecnicos.map((g) => ({ Técnico: g.chave, ...linha(g) })) },
      { nome: "Atrasadas agora", linhas: r.abertas.atrasadas.map((o) => ({ "O.S.": o.codigo_os, Título: o.titulo, Prioridade: o.prioridade, Situação: o.status, Atraso: formatarDuracao(o.horas) })) },
      { nome: "Últimos 6 meses", linhas: r.tendencia.map((t) => ({ Mês: t.mes, Concluídas: t.total, "No prazo": t.noPrazo, "% no prazo": t.pct ?? "" })) },
    ]);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={["Relatórios", "Prazos (SLA)"]}
        title="Prazos (SLA)"
        description="Quanto do trabalho foi entregue dentro do prazo combinado para cada prioridade."
        actions={
          <>
            <Select value={periodo} onValueChange={setPeriodo}>
              <SelectTrigger className="h-9 w-44"><SelectValue /></SelectTrigger>
              <SelectContent>{PERIODOS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
            </Select>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={exportar} disabled={loading}><Download className="h-4 w-4" /> Excel</Button>
            <Button variant="outline" size="icon" onClick={carregar}><RefreshCw className="h-4 w-4" /></Button>
            <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => navigate("/regras-prioridade")}><Settings2 className="h-4 w-4" /> Prazos</Button>
          </>
        }
      />

      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatTile
              label="O.S. entregues no prazo"
              icon={CheckCircle2}
              tone={r.os.pct === null ? "neutro" : r.os.pct >= 90 ? "sucesso" : r.os.pct >= 75 ? "atencao" : "perigo"}
              destacar
              value={r.os.pct === null ? "—" : `${r.os.pct.toLocaleString("pt-BR")}%`}
              detalhe={r.os.total ? `${r.os.noPrazo} de ${r.os.total} concluídas` : "Nenhuma O.S. concluída com prazo no período"}
            />
            <StatTile
              label="Atrasadas agora"
              icon={AlertTriangle}
              tone="perigo"
              destacar={r.abertas.atrasadas.length > 0}
              value={r.abertas.atrasadas.length}
              detalhe={`${r.abertas.emRisco.length} perto de vencer · ${r.abertas.total} abertas com prazo`}
            />
            <StatTile
              label="Chamados respondidos no prazo"
              icon={MessagesSquare}
              tone={r.chamados.pct === null ? "neutro" : r.chamados.pct >= 90 ? "sucesso" : "atencao"}
              destacar
              value={r.chamados.pct === null ? "—" : `${r.chamados.pct.toLocaleString("pt-BR")}%`}
              detalhe={r.chamados.tempoMedioHoras !== null ? `Tempo médio de resposta: ${formatarDuracao(r.chamados.tempoMedioHoras)}` : "Nenhum chamado respondido no período"}
            />
            <StatTile
              label="Chamados aguardando resposta"
              icon={Clock}
              tone="atencao"
              destacar={r.chamados.atrasados.length > 0}
              value={r.chamados.aguardando}
              detalhe={r.chamados.atrasados.length ? `${r.chamados.atrasados.length} já passaram do prazo` : "Nenhum atrasado"}
              onClick={() => navigate("/chamados-externos")}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Por prioridade</CardTitle></CardHeader>
              <CardContent><TabelaGrupos grupos={r.porPrioridade} rotulo="Prioridade" comBolinha /></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Últimos 6 meses (% no prazo)</CardTitle></CardHeader>
              <CardContent className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={r.tendencia.map((t) => ({ ...t, pct: t.pct ?? 0 }))}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
                    <XAxis dataKey="mes" tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} unit="%" width={44} />
                    <Tooltip formatter={(v: number, _n, p: any) => [`${v}% (${p.payload.noPrazo} de ${p.payload.total})`, "No prazo"]} />
                    <Bar dataKey="pct" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Por tipo de serviço</CardTitle></CardHeader>
              <CardContent><TabelaGrupos grupos={r.porTipo} rotulo="Tipo" /></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Por técnico responsável</CardTitle></CardHeader>
              <CardContent><TabelaGrupos grupos={tecnicos} rotulo="Técnico" /></CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <ListaAbertas
              titulo="O.S. com prazo estourado"
              vazio="Nenhuma O.S. atrasada. 👏"
              itens={r.abertas.atrasadas}
              texto={(o) => `Atrasada há ${formatarDuracao(o.horas)}`}
              tom="perigo"
              onAbrir={(id) => navigate(`/ordens-servico?os=${id}`)}
            />
            <ListaAbertas
              titulo="O.S. perto de vencer"
              vazio="Nenhuma O.S. perto do prazo."
              itens={r.abertas.emRisco}
              texto={(o) => `Vence em ${formatarDuracao(o.horas)}`}
              tom="atencao"
              onAbrir={(id) => navigate(`/ordens-servico?os=${id}`)}
            />
          </div>

          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
            <Timer className="h-3.5 w-3.5" />
            O prazo de cada O.S. conta a partir da abertura e segue a regra do tipo de serviço (Definições de SLA) ou, se não houver, a regra geral da prioridade. O prazo de resposta do chamado vai até ele ser aceito ou recusado.
          </p>
        </>
      )}
    </div>
  );
}

function TabelaGrupos({ grupos, rotulo, comBolinha }: { grupos: Grupo[]; rotulo: string; comBolinha?: boolean }) {
  if (!grupos.length) return <p className="py-6 text-center text-sm text-muted-foreground">Nada concluído no período.</p>;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-xs text-muted-foreground">
          <th className="py-1 text-left font-medium">{rotulo}</th>
          <th className="py-1 text-right font-medium">Concluídas</th>
          <th className="py-1 text-right font-medium">No prazo</th>
          <th className="py-1 text-right font-medium w-36">%</th>
        </tr>
      </thead>
      <tbody>
        {grupos.map((g) => (
          <tr key={g.chave} className="border-t">
            <td className="py-1.5">{comBolinha ? <StatusDot tone={PRIORIDADE_TOM[g.chave] || "neutro"}>{g.chave}</StatusDot> : g.chave}</td>
            <td className="py-1.5 text-right tabular-nums">{g.total}</td>
            <td className="py-1.5 text-right tabular-nums">{g.noPrazo}</td>
            <td className="py-1.5">
              <div className="flex items-center justify-end gap-2">
                <div className="h-1.5 w-16 rounded-full bg-muted overflow-hidden">
                  <div className={cn("h-full", (g.pct ?? 0) >= 90 ? "bg-emerald-500" : (g.pct ?? 0) >= 75 ? "bg-amber-500" : "bg-red-500")} style={{ width: `${g.pct ?? 0}%` }} />
                </div>
                <span className={cn("tabular-nums font-medium w-12 text-right", corPct(g.pct))}>{g.pct === null ? "—" : `${Math.round(g.pct)}%`}</span>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ListaAbertas({ titulo, vazio, itens, texto, tom, onAbrir }: {
  titulo: string; vazio: string; itens: (OsSla & { horas: number })[]; texto: (o: OsSla & { horas: number }) => string;
  tom: "perigo" | "atencao"; onAbrir: (id: string) => void;
}) {
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm">{titulo} ({itens.length})</CardTitle></CardHeader>
      <CardContent className="space-y-1 max-h-[320px] overflow-auto">
        {itens.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">{vazio}</p>}
        {itens.map((o) => (
          <button key={o.id} onClick={() => onAbrir(o.id)} className="w-full text-left rounded-md px-2 py-1.5 hover:bg-muted/60 flex items-center justify-between gap-2">
            <span className="min-w-0">
              <span className="font-mono text-xs text-primary mr-2">{o.codigo_os}</span>
              <span className="text-sm truncate">{o.titulo || o.tipo_servico || "—"}</span>
              {o.prioridade && <span className="ml-2 text-xs text-muted-foreground">{o.prioridade}</span>}
            </span>
            <StatusDot tone={tom} className="text-xs shrink-0">{texto(o)}</StatusDot>
          </button>
        ))}
      </CardContent>
    </Card>
  );
}
