import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyModules } from "@/hooks/use-company-modules";
import { toast } from "@/hooks/use-toast";
import { isModuleEnabled } from "@/lib/company-modules";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ClipboardList, DollarSign, Download, Handshake, Mail, MessagesSquare, Star, Wrench } from "@/lib/icons";
import { addPdfFooter, pdfTabela } from "@/lib/docStyle";
import { addPdfHeader, addSectionTitle, getCompanyInfo } from "@/lib/pdfHeader";
import {
  fmtPct, fmtReais, mesAnterior, mesesDisponiveis, percentual, rotuloMes, tempoLegivel, variacao,
  type ResumoMes as Resumo, type Variacao,
} from "@/lib/resumoMes";
import { cn } from "@/lib/utils";

function Indicador({ rotulo, valor, detalhe, v }: { rotulo: string; valor: string; detalhe?: string; v?: Variacao | null }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{rotulo}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{valor}</p>
      {detalhe && <p className="text-xs text-muted-foreground">{detalhe}</p>}
      {v && (
        <p className={cn("mt-1 text-xs font-medium", v.tom === "bom" ? "text-emerald-600 dark:text-emerald-400" : v.tom === "ruim" ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}>
          {v.texto}
        </p>
      )}
    </div>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b py-2 text-sm last:border-0">
      <span className="text-muted-foreground">{rotulo}</span>
      <span className="font-medium tabular-nums">{valor}</span>
    </div>
  );
}

function Barras({ itens, formatar }: { itens: { nome: string; valor: number }[]; formatar: (v: number) => string }) {
  const max = Math.max(...itens.map((i) => i.valor), 1);
  if (!itens.length) return <p className="py-2 text-sm text-muted-foreground">Nada no mês.</p>;
  return (
    <div className="space-y-2">
      {itens.map((i) => (
        <div key={i.nome}>
          <div className="flex justify-between gap-2 text-sm"><span className="truncate">{i.nome}</span><span className="shrink-0 tabular-nums text-muted-foreground">{formatar(i.valor)}</span></div>
          <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-primary/70" style={{ width: `${(i.valor / max) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  );
}

function Secao({ titulo, icone: Icone, children }: { titulo: string; icone: typeof Wrench; children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="space-y-3 p-5">
        <h2 className="flex items-center gap-2 font-semibold"><Icone className="h-4 w-4 text-primary" /> {titulo}</h2>
        {children}
      </CardContent>
    </Card>
  );
}

/** Resumo do mês para o gestor: os números do mês, comparados com o mês anterior, com PDF. */
export default function ResumoMes() {
  const { modules } = useCompanyModules();
  const opcoes = mesesDisponiveis();
  const [mes, setMes] = useState(opcoes[1].valor); // padrão: mês passado (já fechado)
  const [atual, setAtual] = useState<Resumo | null>(null);
  const [anterior, setAnterior] = useState<Resumo | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const comercial = isModuleEnabled(modules, "comercial");

  const carregar = useCallback(async () => {
    setCarregando(true);
    const [a, b] = await Promise.all([
      (supabase as any).rpc("resumo_do_mes", { p_mes: mes }),
      (supabase as any).rpc("resumo_do_mes", { p_mes: mesAnterior(mes) }),
    ]);
    if (a.error) toast({ title: "Não foi possível carregar o resumo", description: a.error.message, variant: "destructive" });
    setAtual(a.data ?? null);
    setAnterior(b.data ?? null);
    setCarregando(false);
  }, [mes]);

  useEffect(() => { carregar(); }, [carregar]);

  const pctPrazo = (r: Resumo | null) => (r ? percentual(r.os_no_prazo, r.os_com_prazo) : null);
  const pctPrev = (r: Resumo | null) => (r ? percentual(r.preventivas_executadas, r.preventivas_previstas) : null);
  const pctResp = (r: Resumo | null) => (r ? percentual(r.chamados_respondidos_no_prazo, r.chamados_respondidos_com_prazo) : null);

  const baixarPdf = async () => {
    if (!atual) return;
    setGerandoPdf(true);
    try {
      const doc = new jsPDF();
      const empresa = await getCompanyInfo();
      let y = await addPdfHeader(doc, `Resumo de ${rotuloMes(mes)}`, empresa.nome, empresa);
      const comp = (rot: string, a: string, b: string) => [rot, a, b];
      const r = atual;
      const p = anterior;
      const linhas = [
        comp("O.S. abertas", String(r.os_abertas), p ? String(p.os_abertas) : "—"),
        comp("O.S. concluídas", String(r.os_concluidas), p ? String(p.os_concluidas) : "—"),
        comp("Concluídas no prazo", `${fmtPct(pctPrazo(r))} (${r.os_no_prazo} de ${r.os_com_prazo})`, p ? fmtPct(pctPrazo(p)) : "—"),
        comp("Tempo médio para concluir", tempoLegivel(r.tempo_medio_horas), p ? tempoLegivel(p.tempo_medio_horas) : "—"),
        comp("Preventivas executadas", `${r.preventivas_executadas} de ${r.preventivas_previstas} previstas`, p ? `${p.preventivas_executadas} de ${p.preventivas_previstas}` : "—"),
        comp("Chamados recebidos", `${r.chamados}${r.chamados_qr ? ` (${r.chamados_qr} pelo QR Code)` : ""}`, p ? String(p.chamados) : "—"),
        comp("Chamados respondidos no prazo", fmtPct(pctResp(r)), p ? fmtPct(pctResp(p)) : "—"),
        comp("Materiais e serviços aplicados", fmtReais(r.custo_materiais), p ? fmtReais(p.custo_materiais) : "—"),
        comp("Gastos lançados", fmtReais(r.gastos_total), p ? fmtReais(p.gastos_total) : "—"),
        comp("Avaliação média", r.avaliacao_media ? `${Number(r.avaliacao_media).toLocaleString("pt-BR")} de 5 (${r.avaliacoes})` : "—", p?.avaliacao_media ? `${Number(p.avaliacao_media).toLocaleString("pt-BR")} de 5` : "—"),
        ...(comercial ? [
          comp("Pedidos de orçamento recebidos", String(r.pedidos_orcamento), p ? String(p.pedidos_orcamento) : "—"),
          comp("Orçamentos aprovados", `${r.orcamentos_aprovados} (${fmtReais(r.orcamentos_valor_aprovado)})`, p ? `${p.orcamentos_aprovados} (${fmtReais(p.orcamentos_valor_aprovado)})` : "—"),
        ] : []),
      ];
      autoTable(doc, { ...pdfTabela, startY: addSectionTitle(doc, "Indicadores do mês", y), head: [["Indicador", rotuloMes(mes), rotuloMes(mesAnterior(mes))]], body: linhas });
      const proxima = (titulo: string) => {
        y = (doc as any).lastAutoTable.finalY + 10;
        if (y > 250) { doc.addPage(); y = 20; }
        return addSectionTitle(doc, titulo, y);
      };
      if (r.os_por_tipo.length) autoTable(doc, { ...pdfTabela, startY: proxima("O.S. abertas por tipo de serviço"), head: [["Tipo", "O.S."]], body: r.os_por_tipo.map((t) => [t.nome, String(t.qtd)]) });
      if (r.ativos_mais_os.length) autoTable(doc, { ...pdfTabela, startY: proxima("Equipamentos com mais O.S."), head: [["Equipamento", "Código", "O.S."]], body: r.ativos_mais_os.map((a) => [a.nome, a.codigo || "", String(a.qtd)]) });
      if (r.gastos_por_tipo.length) autoTable(doc, { ...pdfTabela, startY: proxima("Gastos por tipo"), head: [["Tipo", "Valor"]], body: r.gastos_por_tipo.map((g) => [g.nome, fmtReais(g.valor)]) });
      addPdfFooter(doc);
      doc.save(`resumo-${mes.slice(0, 7)}.pdf`);
    } catch (e) {
      toast({ title: "Não foi possível gerar o PDF", description: (e as Error).message, variant: "destructive" });
    } finally {
      setGerandoPdf(false);
    }
  };

  const r = atual;
  const p = anterior;

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={["Relatórios", "Resumo do mês"]}
        title="Resumo do mês"
        description="Os principais números do mês em uma página, comparados com o mês anterior. Bom para mandar ao gestor ou ao cliente."
        actions={
          <div className="flex flex-wrap gap-2">
            <Select value={mes} onValueChange={setMes}>
              <SelectTrigger className="w-[230px]"><SelectValue /></SelectTrigger>
              <SelectContent>{opcoes.map((o) => <SelectItem key={o.valor} value={o.valor}>{o.rotulo}</SelectItem>)}</SelectContent>
            </Select>
            <Button className="gap-1.5" onClick={baixarPdf} disabled={!r || gerandoPdf}><Download className="h-4 w-4" /> {gerandoPdf ? "Gerando…" : "Baixar PDF"}</Button>
          </div>
        }
      />

      {carregando || !r ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
            <Indicador rotulo="O.S. concluídas" valor={String(r.os_concluidas)} detalhe={`${r.os_abertas} abertas no mês`} v={variacao(r.os_concluidas, p?.os_concluidas ?? null, { maiorMelhor: true })} />
            <Indicador rotulo="No prazo" valor={fmtPct(pctPrazo(r))} detalhe={r.os_com_prazo ? `${r.os_no_prazo} de ${r.os_com_prazo} com prazo` : "nenhuma com prazo"} v={variacao(pctPrazo(r), pctPrazo(p), { maiorMelhor: true, pontos: true })} />
            <Indicador rotulo="Preventivas" valor={fmtPct(pctPrev(r))} detalhe={`${r.preventivas_executadas} executadas, ${r.preventivas_previstas} previstas`} v={variacao(pctPrev(r), pctPrev(p), { maiorMelhor: true, pontos: true })} />
            <Indicador rotulo="Chamados" valor={String(r.chamados)} detalhe={r.chamados_qr ? `${r.chamados_qr} pelo QR Code` : "recebidos no mês"} v={variacao(r.chamados, p?.chamados ?? null)} />
            <Indicador rotulo="Custo aplicado" valor={fmtReais(r.custo_materiais + r.gastos_total)} detalhe="materiais, serviços e gastos" v={variacao(r.custo_materiais + r.gastos_total, p ? p.custo_materiais + p.gastos_total : null, { maiorMelhor: false, moeda: true })} />
            <Indicador rotulo="Avaliação" valor={r.avaliacao_media ? `${Number(r.avaliacao_media).toLocaleString("pt-BR")}/5` : "—"} detalhe={`${r.avaliacoes} avaliação(ões)`} v={variacao(r.avaliacao_media, p?.avaliacao_media ?? null, { maiorMelhor: true })} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Secao titulo="Ordens de serviço" icone={ClipboardList}>
              <div>
                <Linha rotulo="Abertas no mês" valor={r.os_abertas} />
                <Linha rotulo="Concluídas" valor={r.os_concluidas} />
                <Linha rotulo="Concluídas no prazo" valor={`${fmtPct(pctPrazo(r))} (${r.os_no_prazo} de ${r.os_com_prazo})`} />
                <Linha rotulo="Tempo médio para concluir" valor={tempoLegivel(r.tempo_medio_horas)} />
                <Linha rotulo="Canceladas" valor={r.os_canceladas} />
              </div>
              <p className="pt-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Abertas por tipo de serviço</p>
              <Barras itens={r.os_por_tipo.map((t) => ({ nome: t.nome, valor: t.qtd }))} formatar={(v) => `${v} O.S.`} />
            </Secao>

            <Secao titulo="Equipamentos que mais deram trabalho" icone={Wrench}>
              <Barras itens={r.ativos_mais_os.map((a) => ({ nome: `${a.nome}${a.codigo ? ` (${a.codigo})` : ""}`, valor: a.qtd }))} formatar={(v) => `${v} O.S.`} />
              <p className="text-xs text-muted-foreground">Equipamentos com mais O.S. abertas no mês. Vale olhar a <Link to="/confiabilidade" className="text-primary hover:underline">confiabilidade</Link> deles.</p>
            </Secao>

            <Secao titulo="Custos" icone={DollarSign}>
              <div>
                <Linha rotulo="Materiais e serviços das O.S. concluídas" valor={fmtReais(r.custo_materiais)} />
                <Linha rotulo="Gastos lançados" valor={fmtReais(r.gastos_total)} />
              </div>
              <p className="pt-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Gastos por tipo</p>
              <Barras itens={r.gastos_por_tipo.map((g) => ({ nome: g.nome, valor: Number(g.valor) }))} formatar={fmtReais} />
            </Secao>

            <Secao titulo="Chamados" icone={MessagesSquare}>
              <Linha rotulo="Recebidos" valor={r.chamados} />
              <Linha rotulo="Pelo QR Code" valor={r.chamados_qr} />
              <Linha rotulo="Viraram O.S." valor={r.chamados_viraram_os} />
              <Linha rotulo="Respondidos no prazo" valor={`${fmtPct(pctResp(r))}${r.chamados_respondidos_com_prazo ? ` (${r.chamados_respondidos_no_prazo} de ${r.chamados_respondidos_com_prazo})` : ""}`} />
            </Secao>

            {comercial && (
              <Secao titulo="Comercial" icone={Handshake}>
                <Linha rotulo="Pedidos de orçamento recebidos" valor={r.pedidos_orcamento} />
                <Linha rotulo="Orçamentos enviados" valor={r.orcamentos_enviados} />
                <Linha rotulo="Orçamentos aprovados" valor={r.orcamentos_aprovados} />
                <Linha rotulo="Valor aprovado" valor={fmtReais(r.orcamentos_valor_aprovado)} />
              </Secao>
            )}

            <Secao titulo="Satisfação" icone={Star}>
              <Linha rotulo="Avaliação média" valor={r.avaliacao_media ? `${Number(r.avaliacao_media).toLocaleString("pt-BR")} de 5` : "—"} />
              <Linha rotulo="O.S. avaliadas" valor={r.avaliacoes} />
            </Secao>
          </div>

          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Mail className="h-3.5 w-3.5 shrink-0" />
            <span>Este resumo também vai por e-mail para os administradores todo dia 1, com os números do mês anterior
              (<Link to="/emails-automaticos" className="text-primary hover:underline">E-mails automáticos</Link>).</span>
          </p>
        </>
      )}
    </div>
  );
}
