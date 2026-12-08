/**
 * Marcar nas fotos: desenha setas, círculos e traços sobre a imagem.
 * As formas guardam coordenadas da imagem original (pixels), então o mesmo
 * desenho serve para a tela (reduzida) e para o arquivo final (tamanho real).
 */
export type Ponto = { x: number; y: number };
export type Ferramenta = "seta" | "circulo" | "livre";
export type Forma = { tipo: Ferramenta; cor: string; pontos: Ponto[] };

export const CORES_MARCACAO = [
  { nome: "Vermelho", valor: "#EF4444" },
  { nome: "Amarelo", valor: "#FACC15" },
  { nome: "Verde", valor: "#22C55E" },
  { nome: "Branco", valor: "#FFFFFF" },
];

/** Espessura do traço proporcional ao tamanho da foto (fica visível em foto grande e pequena) */
export const espessura = (largura: number, altura: number) => Math.max(3, Math.round(Math.max(largura, altura) / 160));

/** Tamanho final do arquivo: no máximo 2000 px no lado maior (mantém a proporção) */
export function tamanhoFinal(largura: number, altura: number, max = 2000) {
  const fator = Math.min(1, max / Math.max(largura, altura));
  return { largura: Math.round(largura * fator), altura: Math.round(altura * fator), fator };
}

/** Pontas da seta: os dois traços que formam a "cabeça" */
export function cabecaSeta(de: Ponto, para: Ponto, tamanho: number): [Ponto, Ponto] {
  const ang = Math.atan2(para.y - de.y, para.x - de.x);
  const abertura = Math.PI / 7;
  return [
    { x: para.x - tamanho * Math.cos(ang - abertura), y: para.y - tamanho * Math.sin(ang - abertura) },
    { x: para.x - tamanho * Math.cos(ang + abertura), y: para.y - tamanho * Math.sin(ang + abertura) },
  ];
}

/** Desenha a foto e as marcações no canvas, numa escala (1 = tamanho real da foto) */
export function desenhar(ctx: CanvasRenderingContext2D, img: CanvasImageSource, natural: { w: number; h: number }, formas: Forma[], escala: number) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.drawImage(img, 0, 0, natural.w * escala, natural.h * escala);
  const lw = espessura(natural.w, natural.h) * escala;
  for (const f of formas) {
    if (f.pontos.length < 2 && f.tipo !== "livre") continue;
    ctx.strokeStyle = f.cor;
    ctx.lineWidth = lw;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // contorno escuro discreto para a marcação aparecer em fundo claro e escuro
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = lw * 0.8;
    const p = f.pontos.map((pt) => ({ x: pt.x * escala, y: pt.y * escala }));
    ctx.beginPath();
    if (f.tipo === "livre") {
      p.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    } else if (f.tipo === "seta") {
      const [a, b] = [p[0], p[p.length - 1]];
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      const [c1, c2] = cabecaSeta(a, b, lw * 4.5);
      ctx.moveTo(b.x, b.y); ctx.lineTo(c1.x, c1.y);
      ctx.moveTo(b.x, b.y); ctx.lineTo(c2.x, c2.y);
    } else {
      const [a, b] = [p[0], p[p.length - 1]];
      ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2 || 1, Math.abs(b.y - a.y) / 2 || 1, 0, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
}
