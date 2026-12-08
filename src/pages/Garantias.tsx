import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/use-permissions";
import { toast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusDot } from "@/components/ui/status-dot";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RotateCcw, ShieldCheck, Repeat, Users } from "@/lib/icons";
import { OPCOES_GARANTIA, dataBR, diasRestantes, taxaRetrabalho, textoDias, tomTaxa } from "@/lib/garantias";

type Vigente = { id: string; codigo_os: string | null; titulo: string | null; garantia_ate: string; finalizado_em: string | null; ativo: string | null; ativo_codigo: string | null; quem_fez: string | null };
type Retrabalho = { id: string; codigo_os: string | null; titulo: string | null; status: string; created_at: string; origem_id: string; origem_codigo: string | null; origem_finalizado_em: string | null; ativo: string | null; quem_fez: string | null };
type Ranking = { tipo: "tecnico" | "fornecedor"; nome: string; concluidas: number; retrabalhos: number };
type Reincidente = { ativo_id: string; nome: string; codigo: string | null; local: string | null; qtd: number; ultima: string; ordens: { id: string; codigo_os: string | null; titulo: string | null; status: string; created_at: string }[] };
type Painel = { garantia_padrao_dias: number; vigentes: Vigente[]; retrabalhos: Retrabalho[]; ranking: Ranking[] };

const PERIODOS = [{ v: 90, t: "3 meses" }, { v: 180, t: "6 meses" }, { v: 365, t: "12 meses" }];

/** O.S. › Garantias e reincidência: serviço que voltou na garantia, quem mais retrabalha e equipamentos que quebram sempre. */
export default function Garantias() {
  const { can } = usePermissions();
  const navigate = useNavigate();
  const [periodo, setPeriodo] = useState(180);
  const [painel, setPainel] = useState<Painel | null>(null);
  const [reincidentes, setReincidentes] = useState<Reincidente[]>([]);
  const [carregando, setCarregando] = useState(true);

  const carregar = useCallback(async () => {
    setCarregando(true);
    const db = supabase as any;
    const [p, r] = await Promise.all([db.rpc("garantias_painel", { p_dias: periodo }), db.rpc("equipamentos_reincidentes", { p_dias: 60, p_minimo: 3 })]);
    if (p.error) toast({ title: "Erro ao carregar", description: p.error.message, variant: "destructive" });
    setPainel(p.data || null);
    setReincidentes(r.data || []);
    setCarregando(false);
  }, [periodo]);
  useEffect(() => { carregar(); }, [carregar]);

  const mudarPadrao = async (v: string) => {
    const { error } = await (supabase as any).rpc("definir_garantia_padrao", { p_dias: Number(v) });
    if (error) { toast({ title: "Não foi possível alterar", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Garantia padrão alterada", description: "Vale para as próximas O.S. concluídas. Dá para mudar em cada O.S." });
    carregar();
  };

  const ranking = useMemo(() => (painel?.ranking || []).map((r) => ({ ...r, taxa: taxaRetrabalho(r.concluidas, r.retrabalhos) })), [painel]);
  const totalConcluidas = ranking.filter((r) => r.tipo === "tecnico").reduce((s, r) => s + r.concluidas, 0);
  const abrirOS = (id: string) => navigate(`/ordens-servico?os=${id}`);

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={["Ordens de Serviço", "Garantias e reincidência"]}
        title="Garantias e reincidência"
        description="Serviço que voltou dentro da garantia (retrabalho), quem mais retrabalha e os equipamentos que quebram sempre."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={String(periodo)} onValueChange={(v) => setPeriodo(Number(v))}>
              <SelectTrigger className="w-[190px]"><SelectValue /></SelectTrigger>
              <SelectContent>{PERIODOS.map((p) => <SelectItem key={p.v} value={String(p.v)}>Últimos {p.t}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        }
      />

      {carregando || !painel ? (
        <div className="grid gap-4 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <Numero titulo="Retrabalhos no período" valor={painel.retrabalhos.length} detalhe={totalConcluidas ? `${taxaRetrabalho(totalConcluidas, painel.retrabalhos.length)}% dos serviços concluídos` : undefined} alerta={painel.retrabalhos.length > 0} />
            <Numero titulo="Equipamentos reincidentes" valor={reincidentes.length} detalhe="3 ou mais O.S. em 60 dias" alerta={reincidentes.length > 0} />
            <Numero titulo="Serviços na garantia agora" valor={painel.vigentes.length} detalhe={`${painel.vigentes.filter((v) => diasRestantes(v.garantia_ate) <= 15).length} acabam em até 15 dias`} />
            <div className="rounded-xl border bg-card p-4">
              <p className="text-xs font-medium text-muted-foreground">Garantia padrão</p>
              {can("garantias.editar") ? (
                <Select value={String(painel.garantia_padrao_dias)} onValueChange={mudarPadrao}>
                  <SelectTrigger className="mt-1.5 h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>{OPCOES_GARANTIA.map((d) => <SelectItem key={d} value={String(d)}>{d === 0 ? "Sem garantia" : textoDias(d)}</SelectItem>)}</SelectContent>
                </Select>
              ) : <p className="mt-1 text-xl font-bold">{textoDias(painel.garantia_padrao_dias)}</p>}
              <p className="mt-1 text-[11px] text-muted-foreground">Dá para mudar em cada O.S.</p>
            </div>
          </div>

          <Tabs defaultValue="retrabalhos">
            <TabsList className="w-full justify-start overflow-x-auto">
              <TabsTrigger value="retrabalhos" className="gap-1.5"><RotateCcw className="h-3.5 w-3.5" /> Retrabalhos ({painel.retrabalhos.length})</TabsTrigger>
              <TabsTrigger value="reincidentes" className="gap-1.5"><Repeat className="h-3.5 w-3.5" /> Equipamentos reincidentes ({reincidentes.length})</TabsTrigger>
              <TabsTrigger value="quem" className="gap-1.5"><Users className="h-3.5 w-3.5" /> Por técnico e empresa</TabsTrigger>
              <TabsTrigger value="vigentes" className="gap-1.5"><ShieldCheck className="h-3.5 w-3.5" /> Na garantia ({painel.vigentes.length})</TabsTrigger>
            </TabsList>

            <TabsContent value="retrabalhos" className="mt-4">
              {painel.retrabalhos.length === 0 ? (
                <EmptyState icon={RotateCcw} title="Nenhum retrabalho no período" description="Quando um equipamento ganha uma O.S. nova enquanto o serviço anterior ainda está na garantia, ela aparece aqui." />
              ) : (
                <Tabela cabecalho={["O.S. nova", "Equipamento", "Voltou da", "Quem fez o serviço anterior", "Situação"]}>
                  {painel.retrabalhos.map((r) => (
                    <TableRow key={r.id} className="cursor-pointer" onClick={() => abrirOS(r.id)}>
                      <TableCell><span className="font-medium">{r.codigo_os || "—"}</span><span className="block text-xs text-muted-foreground">{dataBR(r.created_at)} · {r.titulo || ""}</span></TableCell>
                      <TableCell>{r.ativo || "—"}</TableCell>
                      <TableCell>
                        <button type="button" className="text-primary hover:underline" onClick={(e) => { e.stopPropagation(); abrirOS(r.origem_id); }}>{r.origem_codigo || "O.S."}</button>
                        <span className="block text-xs text-muted-foreground">concluída {dataBR(r.origem_finalizado_em)}</span>
                      </TableCell>
                      <TableCell>{r.quem_fez || "—"}</TableCell>
                      <TableCell>{r.status}</TableCell>
                    </TableRow>
                  ))}
                </Tabela>
              )}
            </TabsContent>

            <TabsContent value="reincidentes" className="mt-4">
              {reincidentes.length === 0 ? (
                <EmptyState icon={Repeat} title="Nenhum equipamento reincidente" description="Aparecem aqui os equipamentos com 3 ou mais O.S. abertas nos últimos 60 dias. Vale investigar a causa ou avaliar a troca." />
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {reincidentes.map((r) => (
                    <div key={r.ativo_id} className="rounded-xl border bg-card p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <button type="button" className="text-left font-semibold hover:underline" onClick={() => navigate(`/ativos/${r.ativo_id}`)}>{r.nome}</button>
                          <p className="text-xs text-muted-foreground">{[r.codigo, r.local].filter(Boolean).join(" · ")}</p>
                        </div>
                        <StatusDot tone={r.qtd >= 5 ? "perigo" : "atencao"}>{r.qtd} O.S. em 60 dias</StatusDot>
                      </div>
                      <div className="mt-3 space-y-1">
                        {r.ordens.slice(0, 5).map((o) => (
                          <button key={o.id} type="button" onClick={() => abrirOS(o.id)} className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-xs hover:bg-muted">
                            <span className="font-medium">{o.codigo_os || "O.S."}</span>
                            <span className="truncate text-muted-foreground">{o.titulo || ""}</span>
                            <span className="ml-auto shrink-0 text-muted-foreground">{dataBR(o.created_at)}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="quem" className="mt-4">
              {ranking.length === 0 ? (
                <EmptyState icon={Users} title="Nenhum serviço concluído no período" description="Quando houver O.S. concluídas com técnico responsável ou empresa terceirizada, a taxa de retrabalho de cada um aparece aqui." />
              ) : (
                <Tabela cabecalho={["Quem", "Tipo", "Serviços concluídos", "Voltaram na garantia", "Taxa de retrabalho"]}>
                  {ranking.map((r) => (
                    <TableRow key={`${r.tipo}-${r.nome}`}>
                      <TableCell className="font-medium">{r.nome}</TableCell>
                      <TableCell className="text-muted-foreground">{r.tipo === "tecnico" ? "Técnico" : "Empresa terceirizada"}</TableCell>
                      <TableCell>{r.concluidas}</TableCell>
                      <TableCell>{r.retrabalhos}</TableCell>
                      <TableCell><StatusDot tone={tomTaxa(r.taxa)}>{r.taxa.toLocaleString("pt-BR")}%</StatusDot></TableCell>
                    </TableRow>
                  ))}
                </Tabela>
              )}
              <p className="mt-2 text-xs text-muted-foreground">Até 5%: normal · de 5% a 15%: atenção · acima de 15%: precisa de conversa ou treinamento.</p>
            </TabsContent>

            <TabsContent value="vigentes" className="mt-4">
              {painel.vigentes.length === 0 ? (
                <EmptyState icon={ShieldCheck} title="Nenhum serviço na garantia" description="As O.S. concluídas com equipamento ficam aqui enquanto a garantia valer." />
              ) : (
                <Tabela cabecalho={["O.S.", "Equipamento", "Quem fez", "Concluída", "Garantia até"]}>
                  {painel.vigentes.map((v) => {
                    const r = diasRestantes(v.garantia_ate);
                    return (
                      <TableRow key={v.id} className="cursor-pointer" onClick={() => abrirOS(v.id)}>
                        <TableCell><span className="font-medium">{v.codigo_os || "—"}</span><span className="block max-w-[260px] truncate text-xs text-muted-foreground">{v.titulo || ""}</span></TableCell>
                        <TableCell>{v.ativo || "—"}{v.ativo_codigo && <span className="block text-xs text-muted-foreground">{v.ativo_codigo}</span>}</TableCell>
                        <TableCell>{v.quem_fez || "—"}</TableCell>
                        <TableCell>{dataBR(v.finalizado_em)}</TableCell>
                        <TableCell><StatusDot tone={r <= 15 ? "atencao" : "sucesso"}>{dataBR(v.garantia_ate)} · {r === 0 ? "hoje" : `${r} d`}</StatusDot></TableCell>
                      </TableRow>
                    );
                  })}
                </Tabela>
              )}
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}

function Numero({ titulo, valor, detalhe, alerta }: { titulo: string; valor: number; detalhe?: string; alerta?: boolean }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs font-medium text-muted-foreground">{titulo}</p>
      <p className={alerta ? "mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400" : "mt-1 text-2xl font-bold"}>{valor}</p>
      {detalhe && <p className="text-[11px] text-muted-foreground">{detalhe}</p>}
    </div>
  );
}

function Tabela({ cabecalho, children }: { cabecalho: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <Table>
        <TableHeader><TableRow>{cabecalho.map((c) => <TableHead key={c}>{c}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{children}</TableBody>
      </Table>
    </div>
  );
}
