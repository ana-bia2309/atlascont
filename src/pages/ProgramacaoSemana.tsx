import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { addDays, format } from "date-fns";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { toast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CalendarRange, ChevronLeft, ChevronRight, Download, MessageCircle } from "@/lib/icons";
import { addPdfFooter, pdfTabela } from "@/lib/docStyle";
import { addPdfHeader, getCompanyInfo } from "@/lib/pdfHeader";
import { inicioDaSemana, montarProgramacao, textoWhatsApp, type ItemProgramacao, type ProgramacaoTecnico } from "@/lib/programacaoSemana";
import { cn } from "@/lib/utils";

const COR_PRIORIDADE: Record<string, string> = {
  "Crítica": "border-l-red-500", Alta: "border-l-orange-500", "Média": "border-l-sky-500", Baixa: "border-l-zinc-400",
};

type Acesso = { id: string; tipo: string; item_id: string; situacao: "confirmado" | "outro_horario"; sugestao: string | null; observacao: string | null; nome: string | null; respondido_em: string; visto_em: string | null };

function Item({ i, onAbrir, acesso }: { i: ItemProgramacao; onAbrir: () => void; acesso?: Acesso }) {
  return (
    <button type="button" onClick={onAbrir}
      className={cn("w-full rounded-md border border-l-4 bg-card px-2 py-1.5 text-left text-xs hover:bg-muted/50", COR_PRIORIDADE[i.prioridade || ""] || "border-l-zinc-300")}>
      <p className="font-mono text-[11px] text-muted-foreground">{i.codigo}{i.tipo === "preventiva" ? " · preventiva" : ""}</p>
      <p className="line-clamp-2 font-medium">{i.titulo}</p>
      {i.local && <p className="truncate text-muted-foreground">{i.local}</p>}
      {acesso && (
        <p className={cn("mt-0.5 truncate font-medium", acesso.situacao === "confirmado" ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400")}
          title={[acesso.sugestao, acesso.observacao, acesso.nome].filter(Boolean).join(" · ")}>
          {acesso.situacao === "confirmado" ? "✓ Acesso confirmado" : `↻ Cliente pediu: ${acesso.sugestao || "outro horário"}`}
        </p>
      )}
    </button>
  );
}

/** Ordens de Serviço › Programação da semana: o que cada técnico tem para fazer, com PDF e WhatsApp. */
export default function ProgramacaoSemana() {
  const { companyId } = useCompany();
  const navigate = useNavigate();
  const [semana, setSemana] = useState(inicioDaSemana(new Date()));
  const [itens, setItens] = useState<ItemProgramacao[]>([]);
  const [tecnicos, setTecnicos] = useState<{ id: string; nome: string }[]>([]);
  const [filtro, setFiltro] = useState("__todos__");
  const [carregando, setCarregando] = useState(true);
  // Respostas do cliente pelo portal (confirmou o acesso / pediu outro horário)
  const [acessos, setAcessos] = useState<Map<string, Acesso>>(new Map());

  const carregar = useCallback(async () => {
    if (!companyId) return;
    setCarregando(true);
    const db = supabase as any;
    const [os, op, pr, bl] = await Promise.all([
      db.from("ordens_servico").select("id, codigo_os, titulo, status, prioridade, data_inicio, prazo, data_termino, bloco_id, ativo_ambiente, sala, responsible_user_id")
        .eq("company_id", companyId).eq("arquivada", false).not("status", "in", '("Concluída","Cancelada")').limit(2000),
      db.from("ordens_preventivas").select("id, codigo_op, titulo, status, prioridade, data_inicio, prazo, data_termino, bloco_id, sala, responsible_user_id")
        .eq("company_id", companyId).not("status", "in", '("Concluída","Cancelada")').limit(2000),
      db.from("profiles").select("id, nome").eq("company_id", companyId).order("nome"),
      db.from("blocos").select("id, nome").eq("company_id", companyId),
    ]);
    if (os.error) toast({ title: "Não foi possível carregar", description: os.error.message, variant: "destructive" });
    const bloco = new Map<string, string>((bl.data || []).map((b: any) => [b.id, b.nome]));
    const osIds = (os.data || []).map((o: any) => o.id);
    const resp = new Map<string, string[]>();
    for (let i = 0; i < osIds.length; i += 300) {
      const { data } = await db.from("os_responsaveis").select("os_id, profile_id").in("os_id", osIds.slice(i, i + 300));
      for (const r of data || []) resp.set(r.os_id, [...(resp.get(r.os_id) || []), r.profile_id]);
    }
    const local = (...p: (string | null | undefined)[]) => p.filter(Boolean).join(" · ") || null;
    setItens([
      ...(os.data || []).map((o: any): ItemProgramacao => ({
        id: o.id, tipo: "os", codigo: o.codigo_os, titulo: o.titulo, local: local(bloco.get(o.bloco_id), o.ativo_ambiente || o.sala),
        prioridade: o.prioridade, status: o.status, data_inicio: o.data_inicio, prazo: o.prazo, data_termino: o.data_termino,
        responsaveis: resp.get(o.id) || (o.responsible_user_id ? [o.responsible_user_id] : []),
      })),
      ...(op.data || []).map((p: any): ItemProgramacao => ({
        id: p.id, tipo: "preventiva", codigo: p.codigo_op, titulo: p.titulo, local: local(bloco.get(p.bloco_id), p.sala),
        prioridade: p.prioridade, status: p.status, data_inicio: p.data_inicio, prazo: p.prazo, data_termino: p.data_termino,
        responsaveis: p.responsible_user_id ? [p.responsible_user_id] : [],
      })),
    ]);
    setTecnicos(((pr.data || []) as { id: string; nome: string }[]).filter((t) => t.nome && t.nome !== "Visitante"));
    const { data: ac } = await db.from("agenda_acesso").select("id, tipo, item_id, situacao, sugestao, observacao, nome, respondido_em, visto_em").eq("company_id", companyId).limit(1000);
    setAcessos(new Map(((ac || []) as Acesso[]).map((a) => [`${a.tipo}:${a.item_id}`, a])));
    setCarregando(false);
  }, [companyId]);

  useEffect(() => { carregar(); }, [carregar]);

  const programacao = useMemo(() => {
    const todos = montarProgramacao(itens, tecnicos, semana);
    return filtro === "__todos__" ? todos : todos.filter((p) => p.tecnicoId === filtro);
  }, [itens, tecnicos, semana, filtro]);

  const seg = new Date(`${semana}T12:00:00`);
  const rotuloSemana = `${format(seg, "dd/MM")} a ${format(addDays(seg, 6), "dd/MM/yyyy")}`;
  const mudarSemana = (dias: number) => setSemana(format(addDays(seg, dias), "yyyy-MM-dd"));

  // Pedidos de outro horário ainda não vistos pela equipe
  const pedidosHorario = useMemo(() => [...acessos.values()]
    .filter((a) => a.situacao === "outro_horario" && !a.visto_em)
    .map((a) => ({ a, item: itens.find((i) => i.id === a.item_id && i.tipo === a.tipo) }))
    .filter((x) => x.item), [acessos, itens]);
  const marcarVisto = async (a: Acesso) => {
    const { error } = await (supabase as any).rpc("agenda_acesso_visto", { p_id: a.id });
    if (error) { toast({ title: "Não foi possível marcar", description: error.message, variant: "destructive" }); return; }
    setAcessos((m) => new Map(m).set(`${a.tipo}:${a.item_id}`, { ...a, visto_em: new Date().toISOString() }));
  };

  const abrir = (i: ItemProgramacao) => navigate(i.tipo === "os" ? `/ordens-servico?os=${i.id}` : "/ordens-preventivas");

  const pdf = async (lista: ProgramacaoTecnico[]) => {
    if (!lista.length) return;
    const doc = new jsPDF({ orientation: "landscape" });
    const empresa = await getCompanyInfo();
    for (let k = 0; k < lista.length; k++) {
      const p = lista[k];
      if (k > 0) doc.addPage();
      const y = await addPdfHeader(doc, `Programação da semana — ${p.nome}`, `Semana de ${rotuloSemana}`, empresa);
      const linhas: string[][] = [];
      const add = (grupo: string, i: ItemProgramacao) => linhas.push([grupo, i.codigo || "", i.titulo || "", i.local || "", i.prioridade || "", ""]);
      p.atrasadas.forEach((i) => add("Atrasada", i));
      p.dias.forEach((d) => d.itens.forEach((i) => add(d.rotulo, i)));
      p.semData.forEach((i) => add("Sem data", i));
      autoTable(doc, {
        ...pdfTabela,
        startY: y + 2,
        head: [["Dia", "Código", "Serviço", "Local", "Prioridade", "Feito"]],
        body: linhas,
        columnStyles: { 0: { cellWidth: 38 }, 1: { cellWidth: 28 }, 3: { cellWidth: 55 }, 4: { cellWidth: 24 }, 5: { cellWidth: 16 } },
      });
    }
    addPdfFooter(doc);
    doc.save(`programacao-${semana}${lista.length === 1 ? `-${lista[0].nome.split(" ")[0].toLowerCase()}` : ""}.pdf`);
  };

  const totalSemana = programacao.reduce((s, p) => s + p.total, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={["Ordens de Serviço", "Programação da semana"]}
        title="Programação da semana"
        description="O que cada técnico tem para fazer de segunda a domingo. Imprima ou mande pelo WhatsApp."
        actions={<Button className="gap-1.5" onClick={() => pdf(programacao)} disabled={!programacao.length}><Download className="h-4 w-4" /> PDF {filtro === "__todos__" ? "de todos" : ""}</Button>}
      />

      {pedidosHorario.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/40">
          <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">Clientes pediram outro horário ({pedidosHorario.length})</p>
          <p className="text-xs text-amber-800/80 dark:text-amber-200/70">Pelo portal do cliente. Remarque a data na O.S./preventiva: o cliente recebe a nova data na agenda dele.</p>
          <div className="mt-2 space-y-1.5">
            {pedidosHorario.map(({ a, item }) => (
              <div key={a.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-background px-3 py-2 text-sm">
                <button type="button" className="font-medium hover:underline" onClick={() => abrir(item!)}>{item!.codigo} · {item!.titulo}</button>
                <span className="text-muted-foreground">sugeriu <b className="text-foreground">{a.sugestao}</b>{a.nome ? ` (${a.nome})` : ""}{a.observacao ? ` — ${a.observacao}` : ""}</span>
                <Button size="sm" variant="ghost" className="ml-auto h-7 text-xs" onClick={() => marcarVisto(a)}>Ok, visto</Button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-1 rounded-lg border bg-card p-1">
          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => mudarSemana(-7)} title="Semana anterior"><ChevronLeft className="h-4 w-4" /></Button>
          <span className="min-w-[170px] text-center text-sm font-medium">{rotuloSemana}</span>
          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => mudarSemana(7)} title="Próxima semana"><ChevronRight className="h-4 w-4" /></Button>
        </div>
        {semana !== inicioDaSemana(new Date()) && <Button size="sm" variant="ghost" onClick={() => setSemana(inicioDaSemana(new Date()))}>Esta semana</Button>}
        <Select value={filtro} onValueChange={setFiltro}>
          <SelectTrigger className="h-9 sm:ml-auto sm:w-64"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__todos__">Todos os técnicos</SelectItem>
            {tecnicos.map((t) => <SelectItem key={t.id} value={t.id}>{t.nome}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {carregando ? <Skeleton className="h-64" /> : programacao.length === 0 ? (
        <EmptyState icon={CalendarRange} title="Nada programado nesta semana" description="Aparecem aqui as O.S. e preventivas em aberto que têm técnico responsável e data de início, prazo ou término na semana." />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{totalSemana} serviço(s) para {programacao.length} técnico(s). Cor da borda = prioridade.</p>
          {programacao.map((p) => (
            <Card key={p.tecnicoId}>
              <CardContent className="space-y-3 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">{p.nome}</p>
                  <span className="text-sm text-muted-foreground">{p.total} serviço(s){p.atrasadas.length ? ` · ${p.atrasadas.length} atrasado(s)` : ""}</span>
                  <div className="ml-auto flex gap-2">
                    <Button size="sm" variant="outline" className="gap-1.5" onClick={() => pdf([p])}><Download className="h-4 w-4" /> PDF</Button>
                    <Button size="sm" variant="outline" className="gap-1.5" asChild>
                      <a href={`https://wa.me/?text=${encodeURIComponent(textoWhatsApp(p, rotuloSemana))}`} target="_blank" rel="noopener"><MessageCircle className="h-4 w-4" /> WhatsApp</a>
                    </Button>
                  </div>
                </div>

                {(p.atrasadas.length > 0 || p.semData.length > 0) && (
                  <div className="grid gap-3 md:grid-cols-2">
                    {p.atrasadas.length > 0 && (
                      <div className="space-y-1.5 rounded-lg bg-red-500/5 p-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-red-600 dark:text-red-400">Atrasadas</p>
                        {p.atrasadas.map((i) => <Item key={i.id} i={i} onAbrir={() => abrir(i)} acesso={acessos.get(`${i.tipo}:${i.id}`)} />)}
                      </div>
                    )}
                    {p.semData.length > 0 && (
                      <div className="space-y-1.5 rounded-lg bg-muted/50 p-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Sem data definida</p>
                        {p.semData.map((i) => <Item key={i.id} i={i} onAbrir={() => abrir(i)} acesso={acessos.get(`${i.tipo}:${i.id}`)} />)}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-7">
                  {p.dias.map((d) => (
                    <div key={d.data} className={cn("min-h-[64px] space-y-1.5 rounded-lg border p-2", d.data === format(new Date(), "yyyy-MM-dd") && "border-primary/50 bg-primary/5")}>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{d.rotulo}</p>
                      {d.itens.length === 0 ? <p className="text-xs text-muted-foreground/60">—</p> : d.itens.map((i) => <Item key={i.id} i={i} onAbrir={() => abrir(i)} acesso={acessos.get(`${i.tipo}:${i.id}`)} />)}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </>
      )}
    </div>
  );
}
