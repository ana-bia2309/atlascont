/**
 * Aviso de manutenção para moradores e usuários do prédio: cartaz A4 (PDF para
 * imprimir e pendurar) e imagem para o grupo de WhatsApp, gerados a partir da O.S.
 */

export type Aviso = {
  titulo: string;
  data: string; // yyyy-MM-dd
  inicio: string; // HH:mm
  fim: string; // HH:mm (opcional)
  local: string;
  mensagem: string;
  contato: string;
  organizacao: string; // quem assina (prédio/condomínio ou empresa)
  prestadora: string; // empresa que faz a manutenção
};

const DIAS = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

const hora = (h: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(h.trim());
  if (!m) return "";
  const hh = Number(m[1]);
  return m[2] === "00" ? `${hh}h` : `${hh}h${m[2]}`;
};

/** "Sexta-feira, 12 de dezembro" */
export function dataPorExtenso(data: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(data || "");
  if (!m) return "";
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
}

/** "das 8h às 12h" · "a partir das 8h" · "" */
export function horario(inicio: string, fim: string): string {
  const a = hora(inicio || ""), b = hora(fim || "");
  if (a && b) return `das ${a} às ${b}`;
  if (a) return `a partir das ${a}`;
  return "";
}

export function quandoTexto(a: Pick<Aviso, "data" | "inicio" | "fim">): string {
  return [dataPorExtenso(a.data), horario(a.inicio, a.fim)].filter(Boolean).join(" · ");
}

/** Texto padrão do aviso de acordo com o tipo de serviço */
export function mensagemPadrao(tipoServico: string | null | undefined, equipamento: string | null | undefined): string {
  const eq = (equipamento || "").toLowerCase();
  if (/elevador/.test(eq)) return "O elevador ficará parado durante a manutenção. Por favor, use as escadas ou o outro elevador.";
  if (/bomba|reservat|caixa d/.test(eq) || tipoServico === "Hidráulica") return "Pode haver falta de água ou baixa pressão durante o serviço. Recomendamos separar água para o período.";
  if (tipoServico === "Elétrica" || /quadro|gerador|nobreak/.test(eq)) return "Pode haver falta de energia durante o serviço. Desligue aparelhos sensíveis e evite usar o elevador nesse horário.";
  if (tipoServico === "Climatização" || /split|ar-condicionado|vrf|chiller/.test(eq)) return "O ar-condicionado do local ficará desligado durante a manutenção.";
  if (/port[aã]o|porta/.test(eq)) return "O acesso pelo portão/porta pode ficar restrito durante o serviço. Use a entrada alternativa.";
  return "Nossa equipe fará uma manutenção no local. Pode haver barulho e restrição de passagem durante o serviço.";
}

export function textoWhatsApp(a: Aviso): string {
  const linhas = [
    `🔧 *AVISO DE MANUTENÇÃO*`,
    `*${a.titulo.trim()}*`,
    "",
    quandoTexto(a) ? `📅 ${quandoTexto(a)}` : "",
    a.local.trim() ? `📍 ${a.local.trim()}` : "",
    "",
    a.mensagem.trim(),
    "",
    "Pedimos desculpas pelo transtorno.",
    a.contato.trim() ? `Dúvidas: ${a.contato.trim()}` : "",
    a.organizacao.trim() ? `— ${a.organizacao.trim()}` : "",
  ];
  return linhas.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Quebra o texto em linhas que cabem na largura (medida pela função recebida) */
export function quebrarTexto(texto: string, larguraMax: number, medir: (s: string) => number): string[] {
  const saida: string[] = [];
  for (const paragrafo of texto.split(/\n/)) {
    const palavras = paragrafo.split(/\s+/).filter(Boolean);
    if (!palavras.length) { saida.push(""); continue; }
    let linha = "";
    for (const p of palavras) {
      const teste = linha ? `${linha} ${p}` : p;
      if (medir(teste) <= larguraMax || !linha) linha = teste;
      else { saida.push(linha); linha = p; }
    }
    if (linha) saida.push(linha);
  }
  return saida;
}

type Formato = "a4" | "whatsapp";
const TAMANHO: Record<Formato, { w: number; h: number }> = { a4: { w: 1240, h: 1754 }, whatsapp: { w: 1080, h: 1350 } };

function carregarImagem(url: string): Promise<HTMLImageElement | null> {
  return new Promise((ok) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => ok(img);
    img.onerror = () => ok(null);
    img.src = url;
  });
}

/** Desenha o cartaz num canvas (A4 a 150 dpi, ou 1080×1350 para WhatsApp) */
export async function desenharAviso(a: Aviso, formato: Formato, logoUrl?: string | null): Promise<HTMLCanvasElement> {
  const { w, h } = TAMANHO[formato];
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d")!;
  const k = w / 1240; // escala
  const fonte = (peso: number, px: number) => `${peso} ${Math.round(px * k)}px Inter, "Segoe UI", Arial, sans-serif`;
  const margem = 90 * k;
  const largura = w - margem * 2;

  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h);
  // Faixa do topo
  const faixa = (formato === "a4" ? 300 : 260) * k;
  ctx.fillStyle = "#f59e0b"; ctx.fillRect(0, 0, w, faixa);
  ctx.fillStyle = "#1f2937";
  for (let x = -faixa; x < w + faixa; x += 70 * k) {
    ctx.beginPath(); ctx.moveTo(x, faixa); ctx.lineTo(x + 35 * k, faixa); ctx.lineTo(x + 35 * k + 24 * k, faixa - 24 * k); ctx.lineTo(x + 24 * k, faixa - 24 * k); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = "#111827"; ctx.textBaseline = "alphabetic"; ctx.textAlign = "center";
  ctx.font = fonte(800, 96); ctx.fillText("⚠ AVISO", w / 2, faixa * 0.47);
  ctx.font = fonte(700, 54); ctx.fillText("MANUTENÇÃO PROGRAMADA", w / 2, faixa * 0.47 + 78 * k);

  let y = faixa + 120 * k;
  ctx.textAlign = "left";
  // Título
  ctx.fillStyle = "#111827"; ctx.font = fonte(800, formato === "a4" ? 76 : 70);
  for (const l of quebrarTexto(a.titulo.trim() || "Manutenção", largura, (s) => ctx.measureText(s).width).slice(0, 3)) { ctx.fillText(l, margem, y); y += 88 * k; }
  y += 24 * k;

  // Quando e onde
  const caixa = (rotulo: string, valor: string) => {
    if (!valor) return;
    ctx.fillStyle = "#6b7280"; ctx.font = fonte(700, 30); ctx.fillText(rotulo.toUpperCase(), margem, y); y += 56 * k;
    ctx.fillStyle = "#111827"; ctx.font = fonte(600, 50);
    for (const l of quebrarTexto(valor, largura, (s) => ctx.measureText(s).width).slice(0, 2)) { ctx.fillText(l, margem, y); y += 62 * k; }
    y += 30 * k;
  };
  caixa("Quando", quandoTexto(a));
  caixa("Onde", a.local.trim());

  // Mensagem
  ctx.fillStyle = "#fef3c7";
  ctx.font = fonte(500, 42);
  const linhasMsg = quebrarTexto(a.mensagem.trim(), largura - 60 * k, (s) => ctx.measureText(s).width).slice(0, formato === "a4" ? 8 : 6);
  const altMsg = linhasMsg.length * 56 * k + 60 * k;
  ctx.beginPath(); ctx.roundRect(margem, y, largura, altMsg, 24 * k); ctx.fill();
  ctx.fillStyle = "#78350f"; y += 70 * k;
  for (const l of linhasMsg) { ctx.fillText(l, margem + 30 * k, y); y += 56 * k; }
  y += 50 * k;
  ctx.fillStyle = "#374151"; ctx.font = fonte(500, 38); ctx.fillText("Pedimos desculpas pelo transtorno.", margem, y);

  // Rodapé: quem assina, contato e quem faz a manutenção (uma informação por linha)
  const base = h - 60 * k;
  const linhasRodape: { t: string; peso: number; px: number; cor: string }[] = [
    { t: a.organizacao.trim() || a.prestadora.trim(), peso: 700, px: 36, cor: "#111827" },
    { t: a.contato.trim() ? `Dúvidas: ${a.contato.trim()}` : "", peso: 500, px: 30, cor: "#4b5563" },
    { t: a.prestadora.trim() && a.prestadora.trim() !== a.organizacao.trim() ? `Manutenção: ${a.prestadora.trim()}` : "", peso: 500, px: 30, cor: "#6b7280" },
  ].filter((l) => l.t);
  const altRodape = linhasRodape.length * 46 * k;
  ctx.strokeStyle = "#e5e7eb"; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.moveTo(margem, base - altRodape - 50 * k); ctx.lineTo(w - margem, base - altRodape - 50 * k); ctx.stroke();
  let xTexto = margem;
  const logo = logoUrl ? await carregarImagem(logoUrl) : null;
  if (logo) {
    const alt = Math.min(110 * k, altRodape + 10 * k), larg = Math.min(260 * k, (logo.width / logo.height) * alt);
    ctx.drawImage(logo, margem, base - altRodape + 4 * k, larg, alt);
    xTexto = margem + larg + 30 * k;
  }
  const disponivel = w - margem - xTexto;
  let yr = base - altRodape + 40 * k;
  for (const l of linhasRodape) {
    let px = l.px;
    ctx.font = fonte(l.peso, px);
    while (px > 18 && ctx.measureText(l.t).width > disponivel) { px -= 1; ctx.font = fonte(l.peso, px); }
    ctx.fillStyle = l.cor; ctx.fillText(l.t, xTexto, yr);
    yr += 46 * k;
  }
  return c;
}

const nomeArquivo = (a: Aviso, ext: string) =>
  `Aviso ${a.titulo}`.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9 _-]/g, "").trim().slice(0, 60) + `.${ext}`;

function baixar(url: string, nome: string) {
  const link = document.createElement("a");
  link.href = url; link.download = nome; document.body.appendChild(link); link.click(); link.remove();
}

export async function baixarAvisoPDF(a: Aviso, logoUrl?: string | null) {
  const canvas = await desenharAviso(a, "a4", logoUrl);
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, 297);
  pdf.save(nomeArquivo(a, "pdf"));
}

export async function baixarAvisoImagem(a: Aviso, logoUrl?: string | null) {
  const canvas = await desenharAviso(a, "whatsapp", logoUrl);
  baixar(canvas.toDataURL("image/png"), nomeArquivo(a, "png"));
}

/** Compartilha a imagem direto (celular) quando o navegador permite; senão baixa */
export async function compartilharAvisoImagem(a: Aviso, logoUrl?: string | null): Promise<"compartilhado" | "baixado"> {
  const canvas = await desenharAviso(a, "whatsapp", logoUrl);
  const blob: Blob | null = await new Promise((ok) => canvas.toBlob(ok, "image/png"));
  if (blob && typeof navigator !== "undefined" && "canShare" in navigator) {
    const arquivo = new File([blob], nomeArquivo(a, "png"), { type: "image/png" });
    try {
      if (navigator.canShare?.({ files: [arquivo] })) {
        await navigator.share({ files: [arquivo], text: textoWhatsApp(a) });
        return "compartilhado";
      }
    } catch { /* cancelou ou não suportado */ }
  }
  baixar(canvas.toDataURL("image/png"), nomeArquivo(a, "png"));
  return "baixado";
}
