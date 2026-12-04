/**
 * Padrão visual dos documentos gerados pelo Atlas Control (PDF, Excel e Word).
 *
 * Mesma identidade das telas: roxo-escuro da marca nos cabeçalhos de tabela,
 * linhas alternadas bem claras, bordas finas, textos sem emojis e rodapé
 * "Atlas Control · Gerado em … · Página X de Y".
 *
 * - PDF (jsPDF + autotable): use `pdfTabela` nas opções do autoTable,
 *   `addPdfHeader` (src/lib/pdfHeader.ts) no topo e `addPdfFooter` no final.
 * - Excel: use `exportarExcel` (gera o arquivo já formatado) ou
 *   `estilizarPlanilha` numa planilha montada à mão.
 */
import type jsPDF from "jspdf";
import XLSX from "xlsx-js-style";

// ── Cores (RGB) ──────────────────────────────────────────────────────────────
export const DOC_CORES = {
  primaria: [57, 52, 91] as [number, number, number], // #39345B — roxo-escuro da marca
  primariaSuave: [108, 100, 152] as [number, number, number], // #6C6498 — linhas e detalhes
  texto: [26, 29, 43] as [number, number, number], // #1A1D2B
  textoSuave: [95, 102, 117] as [number, number, number], // #5F6675
  borda: [221, 225, 232] as [number, number, number], // #DDE1E8
  linhaAlternada: [246, 247, 250] as [number, number, number], // #F6F7FA
  fundoDestaque: [236, 234, 246] as [number, number, number], // #ECEAF6 — totais/destaques
};

const hex = (rgb: [number, number, number]) => rgb.map((n) => n.toString(16).padStart(2, "0")).join("").toUpperCase();

// ── PDF ──────────────────────────────────────────────────────────────────────

/** Estilo padrão de tabela para o autoTable. Use: autoTable(doc, { ...pdfTabela, head, body }) */
export const pdfTabela = {
  theme: "grid" as const,
  styles: {
    font: "helvetica",
    fontSize: 8.5,
    cellPadding: 2.4,
    textColor: DOC_CORES.texto,
    lineColor: DOC_CORES.borda,
    lineWidth: 0.1,
    valign: "middle" as const,
  },
  headStyles: {
    fillColor: DOC_CORES.primaria,
    textColor: [255, 255, 255] as [number, number, number],
    fontStyle: "bold" as const,
    fontSize: 8.5,
  },
  alternateRowStyles: {
    fillColor: DOC_CORES.linhaAlternada,
  },
  footStyles: {
    fillColor: DOC_CORES.fundoDestaque,
    textColor: DOC_CORES.primaria,
    fontStyle: "bold" as const,
  },
  margin: { left: 10, right: 10 },
};

/**
 * Rodapé padrão em todas as páginas: linha fina, "Atlas Control · Gerado em …"
 * à esquerda e "Página X de Y" à direita. Chamar no final, antes de salvar.
 * Não faz nada se o documento já tiver um rodapé próprio que você queira manter.
 */
export function addPdfFooter(doc: jsPDF, textoEsquerda?: string) {
  const total = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const gerado = new Date().toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
  const esquerda = textoEsquerda ?? `Atlas Control · Gerado em ${gerado}`;

  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setDrawColor(...DOC_CORES.borda);
    doc.setLineWidth(0.2);
    doc.line(10, pageH - 11, pageW - 10, pageH - 11);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...DOC_CORES.textoSuave);
    doc.text(esquerda, 10, pageH - 6.5);
    doc.text(`Página ${i} de ${total}`, pageW - 10, pageH - 6.5, { align: "right" });
  }
}

// ── Excel ────────────────────────────────────────────────────────────────────

const bordaFina = {
  top: { style: "thin", color: { rgb: hex(DOC_CORES.borda) } },
  bottom: { style: "thin", color: { rgb: hex(DOC_CORES.borda) } },
  left: { style: "thin", color: { rgb: hex(DOC_CORES.borda) } },
  right: { style: "thin", color: { rgb: hex(DOC_CORES.borda) } },
};

const estiloCabecalho = {
  font: { bold: true, color: { rgb: "FFFFFF" }, name: "Calibri", sz: 11 },
  fill: { patternType: "solid", fgColor: { rgb: hex(DOC_CORES.primaria) } },
  alignment: { vertical: "center", horizontal: "left", wrapText: true },
  border: bordaFina,
};

const estiloCelula = (alternada: boolean) => ({
  font: { name: "Calibri", sz: 11, color: { rgb: hex(DOC_CORES.texto) } },
  ...(alternada ? { fill: { patternType: "solid", fgColor: { rgb: hex(DOC_CORES.linhaAlternada) } } } : {}),
  alignment: { vertical: "top", wrapText: false },
  border: bordaFina,
});

/**
 * Aplica o padrão Atlas numa planilha já montada: cabeçalho roxo com texto
 * branco, linhas alternadas, bordas finas, larguras de coluna automáticas e
 * filtro no cabeçalho.
 * @param linhaCabecalho índice (0 = primeira linha) da linha de títulos das colunas
 */
export function estilizarPlanilha(ws: XLSX.WorkSheet, linhaCabecalho = 0) {
  if (!ws["!ref"]) return ws;
  const range = XLSX.utils.decode_range(ws["!ref"]);
  const larguras: number[] = [];

  for (let r = linhaCabecalho; r <= range.e.r; r++) {
    for (let c = range.s.c; c <= range.e.c; c++) {
      const ref = XLSX.utils.encode_cell({ r, c });
      const cell = ws[ref];
      if (!cell) continue;
      cell.s = r === linhaCabecalho ? estiloCabecalho : estiloCelula((r - linhaCabecalho) % 2 === 0);
      const texto = cell.v == null ? "" : String(cell.w ?? cell.v);
      const maior = Math.max(...texto.split("\n").map((l) => l.length));
      larguras[c] = Math.max(larguras[c] ?? 0, maior);
    }
  }

  ws["!cols"] = larguras.map((w) => ({ wch: Math.min(Math.max((w || 8) + 2, 8), 60) }));
  ws["!rows"] = ws["!rows"] || [];
  ws["!rows"][linhaCabecalho] = { hpt: 22 };
  ws["!autofilter"] = {
    ref: XLSX.utils.encode_range({ s: { r: linhaCabecalho, c: range.s.c }, e: { r: range.e.r, c: range.e.c } }),
  };
  return ws;
}

export type AbaExcel = {
  /** Nome da aba (máx. 31 caracteres) */
  nome: string;
  /** Linhas da tabela: cada objeto vira uma linha, as chaves viram os títulos das colunas */
  linhas: Record<string, unknown>[];
  /** Título opcional mostrado acima da tabela (ex.: "Relatório de Estoque") */
  titulo?: string;
  /** Linha de informação abaixo do título (ex.: período, filtros) */
  subtitulo?: string;
};

/**
 * Gera e baixa um arquivo .xlsx no padrão Atlas.
 * Com `titulo`, as duas primeiras linhas trazem o título e "Gerado em … · Atlas Control".
 */
export function exportarExcel(nomeArquivo: string, abas: AbaExcel[]) {
  const wb = XLSX.utils.book_new();
  const gerado = new Date().toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  });

  for (const aba of abas) {
    let ws: XLSX.WorkSheet;
    let linhaCabecalho = 0;
    if (aba.titulo) {
      const info = [aba.subtitulo, `Gerado em ${gerado} · Atlas Control`].filter(Boolean).join(" · ");
      ws = XLSX.utils.aoa_to_sheet([[aba.titulo], [info], []]);
      XLSX.utils.sheet_add_json(ws, aba.linhas, { origin: "A4" });
      linhaCabecalho = 3;
      if (ws.A1) ws.A1.s = { font: { bold: true, sz: 14, color: { rgb: hex(DOC_CORES.primaria) }, name: "Calibri" } };
      if (ws.A2) ws.A2.s = { font: { sz: 10, color: { rgb: hex(DOC_CORES.textoSuave) }, name: "Calibri" } };
    } else {
      ws = XLSX.utils.json_to_sheet(aba.linhas);
    }
    if (aba.linhas.length === 0 && !aba.titulo) ws = XLSX.utils.aoa_to_sheet([["Sem dados"]]);
    estilizarPlanilha(ws, linhaCabecalho);
    XLSX.utils.book_append_sheet(wb, ws, aba.nome.slice(0, 31));
  }

  const nome = nomeArquivo.endsWith(".xlsx") ? nomeArquivo : `${nomeArquivo}.xlsx`;
  XLSX.writeFile(wb, nome);
}

export { XLSX };
