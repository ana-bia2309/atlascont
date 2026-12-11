import { useEffect, useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusDot } from "@/components/ui/status-dot";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { Download, Loader2 } from "@/lib/icons";
import { addPdfHeader, addSectionTitle } from "@/lib/pdfHeader";
import { addPdfFooter, pdfTabela } from "@/lib/docStyle";
import { fmtPct, mesAnterior, mesesDisponiveis, percentual, rotuloMes, tempoLegivel, variacao, type Variacao } from "@/lib/resumoMes";
import { cn } from "@/lib/utils";

export type ResumoContrato = {
  competencia: string;
  os_abertas: number; os_concluidas: number; os_com_prazo: number; os_no_prazo: number; tempo_medio_horas: number | null;
  os_por_tipo: { nome: string; qtd: number }[];
  ativos_mais_os: { nome: string; codigo: string | null; qtd: number }[];
  chamados: number; chamados_viraram_os: number; chamados_respondidos_com_prazo: number; chamados_respondidos_no_prazo: number;
  preventivas_previstas: number; preventivas_executadas: number;
  avaliacao_media: number | null; avaliacoes: number;
  servicos: { codigo: string | null; titulo: string | null; unidade: string | null; tipo: string; concluida_em: string; no_prazo: boolean | null }[];
};

const dataBR = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");
const pctPrazo = (r: ResumoContrato) => percentual(r.os_no_prazo, r.os_com_prazo);
const pctPrev = (r: ResumoContrato) => percentual(r.preventivas_executadas, r.preventivas_previstas);
const pctResp = (r: ResumoContrato) => percentual(r.chamados_respondidos_no_prazo, r.chamados_respondidos_com_prazo);

/** Portal do cliente › Relatório do mês: os números do contrato no mês, com PDF para apresentar. */
export function RelatorioMesCliente({ buscar, cliente, empresa, mesInicial }: {
  buscar: (query: string) => Promise<any>;
  /** Mês que abre selecionado (AAAA-MM), por exemplo vindo do link do e-mail */
  mesInicial?: string | null;
  cliente: string;
  empresa: { nome: string; logo_url: string | null };
}) {
  const meses = mesesDisponiveis(new Date(), 12);
  const [mes, setMes] = useState(() => {
    const pedido = mesInicial && meses.find((m) => m.valor.startsWith(mesInicial));
    return pedido ? pedido.valor : meses[1]?.valor || meses[0].valor; // mês passado (o atual ainda não fechou)
  });
  const [dados, setDados] = useState<{ atual: ResumoContrato; anterior: ResumoContrato | null } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [gerando, setGerando] = useState(false);

  useEffect(() => {
    let vivo = true;
    setDados(null); setErro(null);
    buscar(`resumo=${mes.slice(0, 7)}`).then((d) => { if (vivo) setDados(d); }).catch((e) => { if (vivo) setErro(e.message); });
    return () => { vivo = false; };
  }, [mes, buscar]);

  const r = dados?.atual;
  const p = dados?.anterior || null;

  const baixarPdf = async () => {
    if (!r) return;
    setGerando(true);
    try {
      const doc = new jsPDF();
      let y = await addPdfHeader(doc, `Relatório de ${rotuloMes(mes)}`, cliente, { nome: empresa.nome, logoUrl: empresa.logo_url });
      const linhas = [
        ["O.S. concluídas", String(r.os_concluidas), p ? String(p.os_concluidas) : "—"],
        ["Concluídas no prazo", `${fmtPct(pctPrazo(r))} (${r.os_no_prazo} de ${r.os_com_prazo})`, p ? fmtPct(pctPrazo(p)) : "—"],
        ["Tempo médio para concluir", tempoLegivel(r.tempo_medio_horas), p ? tempoLegivel(p.tempo_medio_horas) : "—"],
        ["Preventivas executadas", `${r.preventivas_executadas} de ${r.preventivas_previstas} previstas`, p ? `${p.preventivas_executadas} de ${p.preventivas_previstas}` : "—"],
        ["Chamados recebidos", String(r.chamados), p ? String(p.chamados) : "—"],
        ["Chamados respondidos no prazo", fmtPct(pctResp(r)), p ? fmtPct(pctResp(p)) : "—"],
        ["O.S. abertas no mês", String(r.os_abertas), p ? String(p.os_abertas) : "—"],
        ["Avaliação média dos serviços", r.avaliacao_media ? `${Number(r.avaliacao_media).toLocaleString("pt-BR")} de 5 (${r.avaliacoes})` : "—", p?.avaliacao_media ? `${Number(p.avaliacao_media).toLocaleString("pt-BR")} de 5` : "—"],
      ];
      autoTable(doc, { ...pdfTabela, startY: addSectionTitle(doc, "Indicadores do mês", y), head: [["Indicador", rotuloMes(mes), rotuloMes(mesAnterior(mes))]], body: linhas });
      const proxima = (titulo: string) => {
        y = (doc as any).lastAutoTable.finalY + 10;
        if (y > 250) { doc.addPage(); y = 20; }
        return addSectionTitle(doc, titulo, y);
      };
      if (r.os_por_tipo.length) autoTable(doc, { ...pdfTabela, startY: proxima("O.S. por tipo de serviço"), head: [["Tipo", "O.S."]], body: r.os_por_tipo.map((t) => [t.nome, String(t.qtd)]) });
      if (r.ativos_mais_os.length) autoTable(doc, { ...pdfTabela, startY: proxima("Equipamentos com mais O.S."), head: [["Equipamento", "Código", "O.S."]], body: r.ativos_mais_os.map((a) => [a.nome, a.codigo || "", String(a.qtd)]) });
      if (r.servicos.length) autoTable(doc, {
        ...pdfTabela, startY: proxima("Serviços concluídos no mês"),
        head: [["Data", "Tipo", "Código", "Serviço", "Unidade", "No prazo"]],
        body: r.servicos.map((s) => [dataBR(s.concluida_em), s.tipo, s.codigo || "", s.titulo || "", s.unidade || "", s.no_prazo == null ? "—" : s.no_prazo ? "Sim" : "Não"]),
      });
      addPdfFooter(doc, `${empresa.nome} · ${cliente}`);
      doc.save(`relatorio-${mes.slice(0, 7)}.pdf`);
    } catch (e) {
      toast({ title: "Não foi possível gerar o PDF", description: (e as Error).message, variant: "destructive" });
    } finally {
      setGerando(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={mes} onValueChange={setMes}>
          <SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
          <SelectContent>{meses.map((m) => <SelectItem key={m.valor} value={m.valor}>{m.rotulo}</SelectItem>)}</SelectContent>
        </Select>
        <Button className="gap-1.5 sm:ml-auto" onClick={baixarPdf} disabled={!r || gerando}>
          {gerando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar PDF
        </Button>
      </div>

      {erro ? (
        <div className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">{erro}</div>
      ) : !r ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card rotulo="O.S. concluídas" valor={String(r.os_concluidas)} v={variacao(r.os_concluidas, p?.os_concluidas ?? null, { maiorMelhor: true })} />
            <Card rotulo="Concluídas no prazo" valor={fmtPct(pctPrazo(r))} detalhe={`${r.os_no_prazo} de ${r.os_com_prazo}`} v={variacao(pctPrazo(r), p ? pctPrazo(p) : null, { pontos: true, maiorMelhor: true })} />
            <Card rotulo="Preventivas executadas" valor={`${r.preventivas_executadas}/${r.preventivas_previstas}`} detalhe={fmtPct(pctPrev(r))} v={variacao(pctPrev(r), p ? pctPrev(p) : null, { pontos: true, maiorMelhor: true })} />
            <Card rotulo="Avaliação média" valor={r.avaliacao_media ? Number(r.avaliacao_media).toLocaleString("pt-BR") : "—"} detalhe={r.avaliacoes ? `${r.avaliacoes} avaliações` : "sem avaliações"} />
            <Card rotulo="Chamados recebidos" valor={String(r.chamados)} detalhe={`${r.chamados_viraram_os} viraram O.S.`} />
            <Card rotulo="Respondidos no prazo" valor={fmtPct(pctResp(r))} />
            <Card rotulo="Tempo médio para concluir" valor={tempoLegivel(r.tempo_medio_horas)} v={variacao(r.tempo_medio_horas, p?.tempo_medio_horas ?? null, { maiorMelhor: false })} />
            <Card rotulo="O.S. abertas no mês" valor={String(r.os_abertas)} />
          </div>

          <section className="overflow-hidden rounded-xl border bg-card">
            <div className="border-b px-5 py-3 text-sm font-semibold">Serviços concluídos em {rotuloMes(mes)} ({r.servicos.length})</div>
            {r.servicos.length === 0 ? (
              <p className="px-5 py-6 text-center text-sm text-muted-foreground">Nenhum serviço concluído neste mês.</p>
            ) : (
              <div className="divide-y">
                {r.servicos.map((s, i) => (
                  <div key={`${s.codigo}-${i}`} className="flex flex-col gap-1 px-5 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{s.codigo ? `${s.codigo} — ` : ""}{s.titulo || s.tipo}</div>
                      <div className="text-xs text-muted-foreground">{[s.tipo, s.unidade, `concluída em ${dataBR(s.concluida_em)}`].filter(Boolean).join(" · ")}</div>
                    </div>
                    {s.no_prazo != null && <StatusDot tone={s.no_prazo ? "sucesso" : "atencao"} className="shrink-0 text-xs">{s.no_prazo ? "No prazo" : "Fora do prazo"}</StatusDot>}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function Card({ rotulo, valor, detalhe, v }: { rotulo: string; valor: string; detalhe?: string; v?: Variacao | null }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs font-medium text-muted-foreground">{rotulo}</p>
      <p className="mt-1 text-2xl font-bold">{valor}</p>
      <div className="flex flex-wrap gap-x-2 text-[11px]">
        {detalhe && <span className="text-muted-foreground">{detalhe}</span>}
        {v && <span className={cn(v.tom === "bom" ? "text-emerald-600" : v.tom === "ruim" ? "text-red-600" : "text-muted-foreground")}>{v.texto}</span>}
      </div>
    </div>
  );
}
