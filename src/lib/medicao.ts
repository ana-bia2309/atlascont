/**
 * Medição mensal por contrato: cálculo do boletim (valor fixo + serviços
 * eventuais − descontos por IMR − outros descontos), PDF e Excel.
 */
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { endOfMonth, format, getDaysInMonth, parseISO, startOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import { addPdfHeader, addSectionTitle, getCompanyInfo, type PdfCompanyInfo } from "@/lib/pdfHeader";
import { addPdfFooter, DOC_CORES, exportarExcel, pdfTabela } from "@/lib/docStyle";

export type FaixaImr = { min: number; desconto: number };

export type Contrato = {
  id: string;
  numero: string;
  cliente_nome: string;
  cliente_documento: string | null;
  objeto: string | null;
  valor_mensal: number;
  data_inicio: string | null;
  data_fim: string | null;
  bloco_ids: string[];
  cobrar_materiais: boolean;
  faixas_imr: FaixaImr[];
  ativo: boolean;
  observacoes: string | null;
  /** Relatório do mês enviado sozinho por e-mail ao cliente (dia 1º) */
  relatorio_mensal_ativo?: boolean;
  relatorio_mensal_emails?: string[];
};

/** Faixas sugeridas: IMR a partir de 90% sem desconto; abaixo disso, desconto crescente sobre o valor fixo */
export const FAIXAS_SUGERIDAS: FaixaImr[] = [
  { min: 90, desconto: 0 },
  { min: 80, desconto: 2 },
  { min: 70, desconto: 5 },
  { min: 0, desconto: 10 },
];

export type ItemOs = {
  os_id: string;
  codigo_os: string | null;
  titulo: string | null;
  unidade: string | null;
  concluida_em: string | null;
  valor: number;
  incluida: boolean;
};

export type Desconto = { descricao: string; valor: number };

export type Indicadores = {
  os_concluidas: number;
  os_com_prazo: number;
  os_no_prazo: number;
  pct_prazo: number | null;
  avaliacoes: number;
  pct_avaliacao: number | null;
  preventivas_previstas: number;
  preventivas_executadas: number;
  pct_preventivas: number | null;
  dias_cobrados: number;
  dias_mes: number;
};

export type Medicao = {
  id?: string;
  contrato_id: string;
  competencia: string; // yyyy-MM-01
  periodo_inicio: string;
  periodo_fim: string;
  valor_fixo: number;
  valor_eventuais: number;
  imr: number | null;
  desconto_imr_pct: number;
  valor_desconto_imr: number;
  outros_descontos: number;
  valor_total: number;
  itens_os: ItemOs[];
  descontos: Desconto[];
  indicadores: Indicadores;
  status: "rascunho" | "fechada";
  fechada_em?: string | null;
  fechada_por_nome?: string | null;
  observacoes: string | null;
};

export type OsBruta = {
  id: string; codigo_os: string | null; titulo: string | null; bloco_id: string | null;
  finalizado_em: string | null; prazo: string | null; valor: number;
};
export type PreventivaBruta = { status: string | null; data_inicio: string | null; finalizado_em: string | null };

const r2 = (n: number) => Math.round(n * 100) / 100;

export function periodoDaCompetencia(competencia: string) {
  const ini = startOfMonth(parseISO(competencia));
  return { inicio: format(ini, "yyyy-MM-dd"), fim: format(endOfMonth(ini), "yyyy-MM-dd") };
}

export function rotuloCompetencia(competencia: string) {
  const s = format(parseISO(competencia), "MMMM 'de' yyyy", { locale: ptBR });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Desconto (%) da faixa em que o IMR cai. Sem faixas ou sem IMR: 0. */
export function descontoPorImr(imr: number | null, faixas: FaixaImr[]) {
  if (imr == null || !faixas?.length) return 0;
  const ordenadas = [...faixas].sort((a, b) => b.min - a.min);
  const f = ordenadas.find((x) => imr >= x.min);
  return f ? Number(f.desconto) || 0 : 0;
}

/** Dias do mês em que o contrato estava vigente (para cobrar o valor fixo proporcional) */
function diasVigentes(contrato: Contrato, inicio: string, fim: string) {
  const a = contrato.data_inicio && contrato.data_inicio > inicio ? contrato.data_inicio : inicio;
  const b = contrato.data_fim && contrato.data_fim < fim ? contrato.data_fim : fim;
  if (a > b) return 0;
  return Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 86400000) + 1;
}

/** Monta a medição a partir dos dados do sistema. `anterior` preserva escolhas já feitas (O.S. desmarcadas, descontos, observações). */
export function calcularMedicao(p: {
  contrato: Contrato;
  competencia: string;
  os: OsBruta[];
  notasAvaliacao: number[];
  preventivas: PreventivaBruta[];
  nomesUnidades: Record<string, string>;
  anterior?: Medicao | null;
}): Medicao {
  const { contrato, competencia } = p;
  const { inicio, fim } = periodoDaCompetencia(competencia);
  const diasMes = getDaysInMonth(parseISO(competencia));
  const dias = diasVigentes(contrato, inicio, fim);
  const valorFixo = r2(Number(contrato.valor_mensal || 0) * (dias / diasMes));

  const comPrazo = p.os.filter((o) => o.prazo);
  const noPrazo = comPrazo.filter((o) => o.finalizado_em && o.finalizado_em.slice(0, 10) <= (o.prazo as string).slice(0, 10));
  const pctPrazo = comPrazo.length ? (noPrazo.length / comPrazo.length) * 100 : null;
  const pctAval = p.notasAvaliacao.length ? (p.notasAvaliacao.reduce((s, n) => s + n, 0) / p.notasAvaliacao.length / 5) * 100 : null;
  const imr = pctPrazo != null && pctAval != null ? (pctPrazo + pctAval) / 2 : pctPrazo ?? pctAval;

  const previstas = p.preventivas.filter((x) => x.data_inicio && x.data_inicio.slice(0, 10) >= inicio && x.data_inicio.slice(0, 10) <= fim);
  const executadas = p.preventivas.filter((x) => x.status === "Concluída" && x.finalizado_em && x.finalizado_em.slice(0, 10) >= inicio && x.finalizado_em.slice(0, 10) <= fim);

  const excluidasAntes = new Set((p.anterior?.itens_os || []).filter((i) => !i.incluida).map((i) => i.os_id));
  const itens: ItemOs[] = p.os
    .filter((o) => o.valor > 0)
    .sort((a, b) => (a.finalizado_em || "").localeCompare(b.finalizado_em || ""))
    .map((o) => ({
      os_id: o.id,
      codigo_os: o.codigo_os,
      titulo: o.titulo,
      unidade: o.bloco_id ? p.nomesUnidades[o.bloco_id] || null : null,
      concluida_em: o.finalizado_em,
      valor: r2(o.valor),
      incluida: contrato.cobrar_materiais && !excluidasAntes.has(o.id),
    }));

  const descontos = p.anterior?.descontos || [];
  const descontoPct = descontoPorImr(imr == null ? null : Math.round(imr * 10) / 10, contrato.faixas_imr);

  return totalizar({
    id: p.anterior?.id,
    contrato_id: contrato.id,
    competencia,
    periodo_inicio: inicio,
    periodo_fim: fim,
    valor_fixo: valorFixo,
    valor_eventuais: 0,
    imr: imr == null ? null : Math.round(imr * 10) / 10,
    desconto_imr_pct: descontoPct,
    valor_desconto_imr: 0,
    outros_descontos: 0,
    valor_total: 0,
    itens_os: itens,
    descontos,
    indicadores: {
      os_concluidas: p.os.length,
      os_com_prazo: comPrazo.length,
      os_no_prazo: noPrazo.length,
      pct_prazo: pctPrazo == null ? null : Math.round(pctPrazo * 10) / 10,
      avaliacoes: p.notasAvaliacao.length,
      pct_avaliacao: pctAval == null ? null : Math.round(pctAval * 10) / 10,
      preventivas_previstas: previstas.length,
      preventivas_executadas: executadas.length,
      pct_preventivas: previstas.length ? Math.round((executadas.length / previstas.length) * 1000) / 10 : null,
      dias_cobrados: dias,
      dias_mes: diasMes,
    },
    status: p.anterior?.status || "rascunho",
    observacoes: p.anterior?.observacoes ?? null,
  });
}

/** Recalcula os totais depois de marcar/desmarcar O.S. ou mexer nos descontos */
export function totalizar(m: Medicao): Medicao {
  const eventuais = r2(m.itens_os.filter((i) => i.incluida).reduce((s, i) => s + Number(i.valor || 0), 0));
  const descImr = r2((m.valor_fixo * Number(m.desconto_imr_pct || 0)) / 100);
  const outros = r2(m.descontos.reduce((s, d) => s + (Number(d.valor) || 0), 0));
  return {
    ...m,
    valor_eventuais: eventuais,
    valor_desconto_imr: descImr,
    outros_descontos: outros,
    valor_total: r2(Math.max(0, m.valor_fixo + eventuais - descImr - outros)),
  };
}

export const moeda = (v: number | null | undefined) =>
  Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v: number | null | undefined) => (v == null ? "—" : `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);
const data = (d: string | null | undefined) => (d ? format(parseISO(d.length <= 10 ? d : d.slice(0, 10)), "dd/MM/yyyy") : "—");

// ── PDF ──────────────────────────────────────────────────────────────────────

/** `empresaInfo` permite gerar o boletim fora do sistema (portal do cliente, sem login). */
export async function gerarBoletimMedicaoPDF(contrato: Contrato, m: Medicao, unidades: string[], empresaInfo?: PdfCompanyInfo) {
  const doc = new jsPDF();
  const empresa = empresaInfo || (await getCompanyInfo());
  const comp = rotuloCompetencia(m.competencia);
  let y = await addPdfHeader(doc, "Boletim de Medição", `Contrato ${contrato.numero} — ${comp}`, empresa);

  if (m.status !== "fechada") {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(180, 83, 9);
    doc.text("PRÉVIA — medição ainda não fechada", 10, y);
    y += 6;
  }

  y = addSectionTitle(doc, "1. Contrato", y + 2);
  autoTable(doc, {
    ...pdfTabela,
    startY: y,
    theme: "plain",
    styles: { ...pdfTabela.styles, cellPadding: 1.6 },
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 48, textColor: DOC_CORES.textoSuave }, 1: { cellWidth: "auto" } },
    body: [
      ["Contratante", [contrato.cliente_nome, contrato.cliente_documento].filter(Boolean).join(" — ")],
      ["Contrato", contrato.numero],
      ["Objeto", contrato.objeto || "—"],
      ["Vigência", `${data(contrato.data_inicio)} a ${contrato.data_fim ? data(contrato.data_fim) : "indeterminado"}`],
      ["Unidades atendidas", unidades.join(", ") || "Todas"],
      ["Período medido", `${data(m.periodo_inicio)} a ${data(m.periodo_fim)}`],
    ],
  });
  y = fimTabela(doc) + 8;

  y = addSectionTitle(doc, "2. Resumo da medição", y);
  const fixoDesc = m.indicadores.dias_cobrados < m.indicadores.dias_mes
    ? `Valor fixo mensal (proporcional: ${m.indicadores.dias_cobrados} de ${m.indicadores.dias_mes} dias)`
    : "Valor fixo mensal";
  const linhas: string[][] = [[fixoDesc, moeda(m.valor_fixo)]];
  if (contrato.cobrar_materiais) linhas.push([`Serviços eventuais — materiais e serviços das O.S. (${m.itens_os.filter((i) => i.incluida).length})`, moeda(m.valor_eventuais)]);
  if (m.valor_desconto_imr > 0) linhas.push([`(-) Desconto por desempenho — IMR de ${pct(m.imr)}: ${pct(m.desconto_imr_pct)} sobre o valor fixo`, `- ${moeda(m.valor_desconto_imr)}`]);
  m.descontos.filter((d) => Number(d.valor) > 0).forEach((d) => linhas.push([`(-) ${d.descricao || "Desconto"}`, `- ${moeda(d.valor)}`]));
  autoTable(doc, {
    ...pdfTabela,
    startY: y,
    head: [["Descrição", "Valor"]],
    body: linhas,
    foot: [["Valor total da medição", moeda(m.valor_total)]],
    columnStyles: { 1: { halign: "right", cellWidth: 40 } },
    footStyles: { ...pdfTabela.footStyles, halign: "right" },
    didParseCell: (d) => { if (d.section === "foot" && d.column.index === 0) d.cell.styles.halign = "left"; },
  });
  y = fimTabela(doc) + 8;

  y = garantirEspaco(doc, y, 50);
  y = addSectionTitle(doc, "3. Indicadores de desempenho do mês", y);
  const ind = m.indicadores;
  autoTable(doc, {
    ...pdfTabela,
    startY: y,
    head: [["Indicador", "Resultado", "Base"]],
    body: [
      ["O.S. concluídas no mês", String(ind.os_concluidas), "—"],
      ["O.S. concluídas dentro do prazo", pct(ind.pct_prazo), `${ind.os_no_prazo} de ${ind.os_com_prazo} com prazo definido`],
      ["Avaliação dos serviços", pct(ind.pct_avaliacao), `${ind.avaliacoes} avaliação(ões)`],
      ["Preventivas executadas", pct(ind.pct_preventivas), `${ind.preventivas_executadas} executada(s) de ${ind.preventivas_previstas} prevista(s)`],
      ["IMR — Instrumento de Medição de Resultado", pct(m.imr), "Média entre prazo e avaliação"],
    ],
    columnStyles: { 1: { halign: "center", cellWidth: 28 }, 2: { cellWidth: 70 } },
  });
  y = fimTabela(doc) + 4;
  if (contrato.faixas_imr?.length) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...DOC_CORES.textoSuave);
    const faixas = [...contrato.faixas_imr].sort((a, b) => b.min - a.min).map((f) => `IMR ≥ ${f.min}%: ${f.desconto}%`).join(" · ");
    doc.text(doc.splitTextToSize(`Faixas de desconto do contrato (sobre o valor fixo): ${faixas.replace(/≥/g, ">=")}`, 190), 10, y + 2);
    y += 8;
  }
  y += 4;

  const incluidas = m.itens_os.filter((i) => i.incluida);
  if (contrato.cobrar_materiais && incluidas.length) {
    y = garantirEspaco(doc, y, 40);
    y = addSectionTitle(doc, "4. Serviços eventuais (O.S. concluídas no mês)", y);
    autoTable(doc, {
      ...pdfTabela,
      startY: y,
      head: [["O.S.", "Serviço", "Unidade", "Concluída em", "Valor"]],
      body: incluidas.map((i) => [i.codigo_os || "—", i.titulo || "—", i.unidade || "—", data(i.concluida_em), moeda(i.valor)]),
      foot: [["", "", "", "Total", moeda(m.valor_eventuais)]],
      columnStyles: { 0: { cellWidth: 24 }, 2: { cellWidth: 48 }, 3: { cellWidth: 26 }, 4: { halign: "right", cellWidth: 28 } },
      rowPageBreak: "avoid",
      showFoot: "lastPage",
      footStyles: { ...pdfTabela.footStyles, halign: "right" },
    });
    y = fimTabela(doc) + 8;
  }

  if (m.observacoes) {
    y = garantirEspaco(doc, y, 25);
    y = addSectionTitle(doc, "Observações", y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...DOC_CORES.texto);
    const t = doc.splitTextToSize(m.observacoes, 190);
    doc.text(t, 10, y);
    y += t.length * 4.2 + 6;
  }

  if (m.status === "fechada" && m.fechada_em) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...DOC_CORES.textoSuave);
    doc.text(`Medição fechada em ${format(new Date(m.fechada_em), "dd/MM/yyyy 'às' HH:mm")}${m.fechada_por_nome ? ` por ${m.fechada_por_nome}` : ""}.`, 10, y);
    y += 6;
  }

  y = garantirEspaco(doc, y + 14, 30);
  doc.setDrawColor(...DOC_CORES.borda);
  doc.line(15, y, 95, y);
  doc.line(115, y, 195, y);
  doc.setFontSize(8.5);
  doc.setTextColor(...DOC_CORES.texto);
  doc.text(empresa?.nome || "Contratada", 55, y + 5, { align: "center" });
  doc.text("Contratada", 55, y + 9.5, { align: "center" });
  doc.text(contrato.cliente_nome, 155, y + 5, { align: "center" });
  doc.text("Contratante — fiscal do contrato", 155, y + 9.5, { align: "center" });

  addPdfFooter(doc);
  doc.save(`Boletim de Medição - ${contrato.numero.replace(/[\\/]/g, "-")} - ${format(parseISO(m.competencia), "MM-yyyy")}.pdf`);
}

const fimTabela = (doc: jsPDF) => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

function garantirEspaco(doc: jsPDF, y: number, precisa = 30) {
  if (y + precisa > doc.internal.pageSize.getHeight() - 18) {
    doc.addPage();
    return 18;
  }
  return y;
}

// ── Excel ────────────────────────────────────────────────────────────────────

export function exportarMedicaoExcel(contrato: Contrato, m: Medicao) {
  const comp = rotuloCompetencia(m.competencia);
  const resumo: Record<string, unknown>[] = [
    { Item: "Valor fixo mensal", Valor: m.valor_fixo },
    { Item: "Serviços eventuais", Valor: m.valor_eventuais },
    { Item: `Desconto por IMR (${pct(m.desconto_imr_pct)})`, Valor: -m.valor_desconto_imr },
    ...m.descontos.map((d) => ({ Item: d.descricao || "Desconto", Valor: -Number(d.valor || 0) })),
    { Item: "Total da medição", Valor: m.valor_total },
  ];
  exportarExcel(`Medição ${contrato.numero.replace(/[\\/]/g, "-")} ${format(parseISO(m.competencia), "MM-yyyy")}`, [
    { nome: "Resumo", titulo: `Boletim de Medição — Contrato ${contrato.numero}`, subtitulo: `${contrato.cliente_nome} · ${comp}`, linhas: resumo },
    {
      nome: "O.S. eventuais",
      titulo: "Serviços eventuais",
      subtitulo: comp,
      linhas: m.itens_os.map((i) => ({
        "O.S.": i.codigo_os, Serviço: i.titulo, Unidade: i.unidade, "Concluída em": data(i.concluida_em), Valor: i.valor, Incluída: i.incluida ? "Sim" : "Não",
      })),
    },
  ]);
}

/** Lista de e-mails digitada (um por linha, ou separados por vírgula ou ponto e vírgula) */
export function lerListaEmails(texto: string): { validos: string[]; invalidos: string[] } {
  const partes = (texto || "").split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);
  const validos: string[] = [];
  const invalidos: string[] = [];
  for (const e of partes) {
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) { if (!validos.includes(e)) validos.push(e); }
    else if (!invalidos.includes(e)) invalidos.push(e);
  }
  return { validos: validos.slice(0, 20), invalidos };
}
