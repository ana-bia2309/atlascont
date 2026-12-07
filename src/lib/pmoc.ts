/**
 * PMOC — Plano de Manutenção, Operação e Controle (Lei 13.589/2018, Portaria MS 3.523/1998,
 * RE ANVISA 09/2003, ABNT NBR 13971). Atividades padrão e geração dos PDFs.
 */
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { format } from "date-fns";
import { addPdfHeader, addSectionTitle, getCompanyInfo } from "@/lib/pdfHeader";
import { addPdfFooter, DOC_CORES, pdfTabela } from "@/lib/docStyle";

export type FrequenciaPmoc = "mensal" | "trimestral" | "semestral" | "anual";

export const FREQ_LABEL: Record<FrequenciaPmoc, string> = {
  mensal: "Mensal",
  trimestral: "Trimestral",
  semestral: "Semestral",
  anual: "Anual",
};

/** Atividades padrão para equipamentos de ar-condicionado (base: Portaria 3.523 e NBR 13971) */
export const ATIVIDADES_PMOC: { nome: string; frequencia: FrequenciaPmoc; tipo: string }[] = [
  { nome: "Limpar ou substituir os filtros de ar", frequencia: "mensal", tipo: "Limpeza" },
  { nome: "Limpar a bandeja de condensado e desobstruir o dreno", frequencia: "mensal", tipo: "Limpeza" },
  { nome: "Verificar ruídos e vibrações anormais", frequencia: "mensal", tipo: "Inspeção" },
  { nome: "Verificar o funcionamento dos controles e do termostato", frequencia: "mensal", tipo: "Teste" },
  { nome: "Medir a temperatura de insuflamento e de retorno", frequencia: "mensal", tipo: "Medição" },
  { nome: "Limpar a serpentina da unidade evaporadora", frequencia: "trimestral", tipo: "Limpeza" },
  { nome: "Verificar e reapertar as conexões elétricas", frequencia: "trimestral", tipo: "Ajuste" },
  { nome: "Verificar o isolamento térmico das tubulações", frequencia: "trimestral", tipo: "Inspeção" },
  { nome: "Verificar a fixação e o estado dos gabinetes", frequencia: "trimestral", tipo: "Inspeção" },
  { nome: "Limpar a serpentina da unidade condensadora", frequencia: "semestral", tipo: "Limpeza" },
  { nome: "Medir a corrente e a tensão de operação", frequencia: "semestral", tipo: "Medição" },
  { nome: "Verificar pressões e possíveis vazamentos de fluido refrigerante", frequencia: "semestral", tipo: "Inspeção" },
  { nome: "Limpar ventiladores, hélices e turbinas", frequencia: "semestral", tipo: "Limpeza" },
  { nome: "Higienização completa do sistema (incluindo dutos, quando houver)", frequencia: "anual", tipo: "Limpeza" },
  { nome: "Verificar corrosão, pintura e estado geral do equipamento", frequencia: "anual", tipo: "Inspeção" },
];

export type PmocDados = {
  proprietario_nome: string | null;
  proprietario_documento: string | null;
  rt_nome: string | null;
  rt_formacao: string | null;
  rt_registro: string | null;
  rt_art: string | null;
  rt_telefone: string | null;
  rt_email: string | null;
  data_inicio: string | null;
  observacoes: string | null;
};

export type PmocUnidade = { nome: string; endereco?: string | null; cidade?: string | null; estado?: string | null; cep?: string | null };

export type PmocEquipamento = {
  codigo_identificacao: string | null;
  nome: string;
  marca: string | null;
  modelo: string | null;
  capacidade_btu: number | null;
  andar: string | null;
  sala: string | null;
  identificacao_ambiente: string | null;
  area_climatizada: number | null;
  ocupantes_fixos: number | null;
  ocupantes_flutuantes: number | null;
  carga_termica: number | null;
};

export type AnaliseAr = { data_emissao: string | null; data_validade: string | null; numero: string | null; orgao_emissor: string | null } | null;

const fmt = (d: string | null | undefined) => (d ? format(new Date(d.slice(0, 10) + "T00:00:00"), "dd/MM/yyyy") : "—");
const num = (n: number | null | undefined) => (n == null ? "—" : n.toLocaleString("pt-BR"));
const v = (s: string | null | undefined) => (s && s.trim() ? s : "—");

function paragrafo(doc: jsPDF, texto: string, y: number, largura = 190) {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...DOC_CORES.texto);
  const linhas = doc.splitTextToSize(texto, largura);
  doc.text(linhas, 10, y);
  return y + linhas.length * 4.2 + 2;
}

function garantirEspaco(doc: jsPDF, y: number, precisa = 30) {
  if (y + precisa > doc.internal.pageSize.getHeight() - 18) {
    doc.addPage();
    return 18;
  }
  return y;
}

function pares(doc: jsPDF, itens: [string, string][], y: number) {
  autoTable(doc, {
    ...pdfTabela,
    startY: y,
    theme: "plain",
    styles: { ...pdfTabela.styles, cellPadding: 1.6 },
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 55, textColor: DOC_CORES.textoSuave }, 1: { cellWidth: "auto" } },
    body: itens,
  });
  return (doc as any).lastAutoTable.finalY + 9;
}

/** Documento do PMOC (o plano em si) */
export async function gerarPmocPDF(p: {
  unidade: PmocUnidade;
  dados: PmocDados;
  equipamentos: PmocEquipamento[];
  analiseAr: AnaliseAr;
}) {
  const doc = new jsPDF();
  const empresa = await getCompanyInfo();
  let y = await addPdfHeader(doc, "PMOC — Plano de Manutenção, Operação e Controle", p.unidade.nome, empresa);

  const capacidade = p.equipamentos.reduce((s, e) => s + Number(e.capacidade_btu || 0), 0);
  const area = p.equipamentos.reduce((s, e) => s + Number(e.area_climatizada || 0), 0);

  y = addSectionTitle(doc, "1. Identificação do ambiente climatizado", y + 2);
  y = pares(doc, [
    ["Edificação / unidade", p.unidade.nome],
    ["Endereço", [p.unidade.endereco, p.unidade.cidade && `${p.unidade.cidade}${p.unidade.estado ? "/" + p.unidade.estado : ""}`, p.unidade.cep && `CEP ${p.unidade.cep}`].filter(Boolean).join(" — ") || "—"],
    ["Equipamentos de climatização", String(p.equipamentos.length)],
    ["Capacidade total instalada", capacidade ? `${num(capacidade)} BTU/h (${num(Math.round((capacidade / 12000) * 10) / 10)} TR)` : "—"],
    ["Área climatizada total", area ? `${num(area)} m2` : "—"],
    ["Início da vigência do plano", fmt(p.dados.data_inicio)],
  ], y);

  y = garantirEspaco(doc, y, 40);
  y = addSectionTitle(doc, "2. Proprietário / responsável pelo imóvel", y);
  y = pares(doc, [["Nome / razão social", v(p.dados.proprietario_nome)], ["CPF / CNPJ", v(p.dados.proprietario_documento)]], y);

  y = garantirEspaco(doc, y, 50);
  y = addSectionTitle(doc, "3. Responsável técnico", y);
  y = pares(doc, [
    ["Nome", v(p.dados.rt_nome)],
    ["Formação", v(p.dados.rt_formacao)],
    ["Registro profissional (CREA/CFT)", v(p.dados.rt_registro)],
    ["ART / TRT", v(p.dados.rt_art)],
    ["Contato", [p.dados.rt_telefone, p.dados.rt_email].filter(Boolean).join(" · ") || "—"],
  ], y);

  y = garantirEspaco(doc, y, 40);
  y = addSectionTitle(doc, "4. Ambientes climatizados", y);
  autoTable(doc, {
    ...pdfTabela,
    startY: y,
    head: [["Ambiente", "Andar", "Área (m2)", "Ocup. fixos", "Ocup. flutuantes", "Carga térmica (BTU/h)"]],
    body: p.equipamentos.map((e) => [
      e.identificacao_ambiente || e.sala || "—", e.andar || "—", num(e.area_climatizada), num(e.ocupantes_fixos), num(e.ocupantes_flutuantes), num(e.carga_termica),
    ]),
  });
  y = (doc as any).lastAutoTable.finalY + 6;

  y = garantirEspaco(doc, y, 40);
  y = addSectionTitle(doc, "5. Equipamentos", y);
  autoTable(doc, {
    ...pdfTabela,
    startY: y,
    head: [["Código", "Equipamento", "Marca / modelo", "Capacidade (BTU/h)", "Local"]],
    body: p.equipamentos.map((e) => [
      e.codigo_identificacao || "—", e.nome, [e.marca, e.modelo].filter(Boolean).join(" ") || "—", num(e.capacidade_btu), [e.andar, e.sala].filter(Boolean).join(" · ") || "—",
    ]),
  });
  y = (doc as any).lastAutoTable.finalY + 6;

  y = garantirEspaco(doc, y, 50);
  y = addSectionTitle(doc, "6. Plano de manutenção e periodicidade", y);
  autoTable(doc, {
    ...pdfTabela,
    startY: y,
    head: [["Atividade", "Periodicidade"]],
    body: ATIVIDADES_PMOC.map((a) => [a.nome, FREQ_LABEL[a.frequencia]]),
    columnStyles: { 1: { cellWidth: 32 } },
  });
  y = (doc as any).lastAutoTable.finalY + 6;

  y = garantirEspaco(doc, y, 40);
  y = addSectionTitle(doc, "7. Qualidade do ar interior", y);
  const ar = p.analiseAr;
  y = paragrafo(doc,
    "A qualidade do ar interior é avaliada semestralmente por laboratório, conforme a Resolução RE nº 09/2003 da ANVISA. " +
    (ar
      ? `Última análise: ${fmt(ar.data_emissao)}${ar.numero ? ` (laudo nº ${ar.numero}` + (ar.orgao_emissor ? `, ${ar.orgao_emissor})` : ")") : ""}. Próxima análise até ${fmt(ar.data_validade)}.`
      : "Nenhuma análise registrada até o momento."),
    y);

  y = garantirEspaco(doc, y, 45);
  y = addSectionTitle(doc, "8. Procedimentos em caso de falha", y);
  y = paragrafo(doc,
    "Em caso de falha, ruído anormal, vazamento ou mau cheiro: desligar o equipamento, isolar a área se houver risco, comunicar o " +
    "responsável técnico e registrar uma ordem de serviço corretiva. O equipamento só deve voltar a operar após a correção e o teste " +
    "de funcionamento. Todas as intervenções ficam registradas no sistema, com data, executor e atividades realizadas.",
    y);
  if (p.dados.observacoes) {
    y = garantirEspaco(doc, y, 25);
    y = addSectionTitle(doc, "Observações", y);
    y = paragrafo(doc, p.dados.observacoes, y);
  }

  y = garantirEspaco(doc, y, 30);
  doc.setFontSize(7.5);
  doc.setTextColor(...DOC_CORES.textoSuave);
  doc.text(doc.splitTextToSize("Base legal: Lei nº 13.589/2018; Portaria MS nº 3.523/1998; Resolução ANVISA RE nº 09/2003; ABNT NBR 13971.", 190), 10, y);
  y += 16;

  y = garantirEspaco(doc, y, 30);
  doc.setDrawColor(...DOC_CORES.borda);
  doc.line(15, y, 95, y);
  doc.line(115, y, 195, y);
  doc.setFontSize(8.5);
  doc.setTextColor(...DOC_CORES.texto);
  doc.text(v(p.dados.rt_nome), 55, y + 5, { align: "center" });
  doc.text(`Responsável técnico${p.dados.rt_registro ? ` — ${p.dados.rt_registro}` : ""}`, 55, y + 9.5, { align: "center" });
  doc.text(v(p.dados.proprietario_nome), 155, y + 5, { align: "center" });
  doc.text("Proprietário / responsável pelo imóvel", 155, y + 9.5, { align: "center" });

  addPdfFooter(doc);
  doc.save(`PMOC - ${p.unidade.nome}.pdf`);
}

export type ExecucaoPmoc = {
  codigo_op: string | null;
  titulo: string | null;
  prazo: string | null;
  status: string | null;
  finalizado_em: string | null;
  executor: string | null;
  equipamentos: string | null;
  atividades_total: number;
  atividades_feitas: number;
};

/** Relatório de execução do PMOC num período */
export async function gerarRelatorioExecucaoPmocPDF(p: {
  unidade: PmocUnidade;
  dados: PmocDados;
  inicio: string;
  fim: string;
  execucoes: ExecucaoPmoc[];
}) {
  const doc = new jsPDF();
  const empresa = await getCompanyInfo();
  let y = await addPdfHeader(doc, "PMOC — Relatório de execução", `${p.unidade.nome} · ${fmt(p.inicio)} a ${fmt(p.fim)}`, empresa);

  const concluidas = p.execucoes.filter((e) => (e.status || "").toLowerCase().startsWith("conclu"));
  const noPrazo = concluidas.filter((e) => e.prazo && e.finalizado_em && e.finalizado_em.slice(0, 10) <= e.prazo);
  y = pares(doc, [
    ["Responsável técnico", [p.dados.rt_nome, p.dados.rt_registro, p.dados.rt_art && `ART ${p.dados.rt_art}`].filter(Boolean).join(" · ") || "—"],
    ["Manutenções previstas no período", String(p.execucoes.length)],
    ["Concluídas", `${concluidas.length}${p.execucoes.length ? ` (${Math.round((concluidas.length / p.execucoes.length) * 100)}%)` : ""}`],
    ["Concluídas dentro do prazo", String(noPrazo.length)],
    ["Pendentes", String(p.execucoes.length - concluidas.length)],
  ], y + 2);

  y = addSectionTitle(doc, "Manutenções do período", y);
  autoTable(doc, {
    ...pdfTabela,
    startY: y,
    head: [["Código", "Manutenção", "Previsto", "Concluído em", "Executado por", "Atividades", "Situação"]],
    body: p.execucoes.map((e) => [
      e.codigo_op || "—",
      e.titulo || "—",
      fmt(e.prazo),
      e.finalizado_em ? fmt(e.finalizado_em) : "—",
      e.executor || "—",
      `${e.atividades_feitas}/${e.atividades_total}`,
      e.status || "—",
    ]),
    styles: { ...pdfTabela.styles, fontSize: 7.8 },
    columnStyles: { 1: { cellWidth: 52 } },
  });
  y = (doc as any).lastAutoTable.finalY + 12;

  y = garantirEspaco(doc, y, 25);
  doc.setDrawColor(...DOC_CORES.borda);
  doc.line(60, y, 150, y);
  doc.setFontSize(8.5);
  doc.setTextColor(...DOC_CORES.texto);
  doc.text(v(p.dados.rt_nome), 105, y + 5, { align: "center" });
  doc.text("Responsável técnico", 105, y + 9.5, { align: "center" });

  addPdfFooter(doc);
  doc.save(`PMOC - execução - ${p.unidade.nome}.pdf`);
}
