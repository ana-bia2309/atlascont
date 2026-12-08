/**
 * Planta baixa interativa: a planta de cada andar com os equipamentos marcados.
 * Verde = tudo certo · Amarelo = O.S. aberta · Vermelho = O.S. atrasada ou equipamento parado.
 */
import { supabase } from "@/integrations/supabase/client";

export type Situacao = "ok" | "os_aberta" | "atrasada" | "parado";

export const SITUACAO: Record<Situacao, { rotulo: string; cor: string; anel: string; texto: string; peso: number }> = {
  ok: { rotulo: "Tudo certo", cor: "#22c55e", anel: "rgba(34,197,94,0.35)", texto: "text-emerald-700 dark:text-emerald-400", peso: 0 },
  os_aberta: { rotulo: "O.S. aberta", cor: "#eab308", anel: "rgba(234,179,8,0.4)", texto: "text-amber-700 dark:text-amber-400", peso: 1 },
  atrasada: { rotulo: "O.S. atrasada", cor: "#ef4444", anel: "rgba(239,68,68,0.4)", texto: "text-red-700 dark:text-red-400", peso: 2 },
  parado: { rotulo: "Equipamento parado", cor: "#dc2626", anel: "rgba(220,38,38,0.45)", texto: "text-red-700 dark:text-red-400", peso: 3 },
};

export type OrdemNoPonto = { id: string; codigo_os: string | null; titulo: string | null; status: string; prazo: string | null; atrasada: boolean };

export type PontoPlanta = {
  ponto_id: string;
  ativo_id: string;
  x: number;
  y: number;
  nome: string;
  codigo: string | null;
  sala: string | null;
  situacao: Situacao;
  os_abertas: number;
  os_atrasadas: number;
  parado: boolean;
  ordens: OrdemNoPonto[];
};

export type Planta = {
  id: string;
  nome: string;
  bloco_id: string | null;
  andar: string | null;
  arquivo_path: string | null;
  imagem_url: string | null;
  largura: number | null;
  altura: number | null;
  ordem: number;
};

export function situacaoValida(s: unknown): Situacao {
  return s === "os_aberta" || s === "atrasada" || s === "parado" ? s : "ok";
}

/** Quantos pontos em cada situação (legenda) */
export function contarSituacoes(pontos: Pick<PontoPlanta, "situacao">[]): Record<Situacao, number> {
  const c: Record<Situacao, number> = { ok: 0, os_aberta: 0, atrasada: 0, parado: 0 };
  for (const p of pontos) c[situacaoValida(p.situacao)]++;
  return c;
}

/** Pior situação entre vários pontos (para resumir uma planta inteira) */
export function piorSituacao(pontos: Pick<PontoPlanta, "situacao">[]): Situacao {
  return pontos.reduce<Situacao>((pior, p) => (SITUACAO[situacaoValida(p.situacao)].peso > SITUACAO[pior].peso ? situacaoValida(p.situacao) : pior), "ok");
}

/** Posição do clique/arraste dentro da planta, em % (0–100), com uma casa decimal */
export function posicaoNaPlanta(clienteX: number, clienteY: number, caixa: { left: number; top: number; width: number; height: number }) {
  const lim = (v: number) => Math.min(100, Math.max(0, Math.round(v * 10) / 10));
  if (caixa.width <= 0 || caixa.height <= 0) return { x: 50, y: 50 };
  return {
    x: lim(((clienteX - caixa.left) / caixa.width) * 100),
    y: lim(((clienteY - caixa.top) / caixa.height) * 100),
  };
}

const norm = (s: string | null | undefined) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

export type AtivoParaPlanta = { id: string; nome: string; codigo_identificacao: string | null; bloco_id: string | null; andar: string | null; sala: string | null };

/**
 * Equipamentos para marcar na planta: tira os já marcados, filtra pela busca e
 * coloca primeiro os do mesmo bloco e andar da planta.
 */
export function ativosParaMarcar(ativos: AtivoParaPlanta[], planta: Pick<Planta, "bloco_id" | "andar">, jaMarcados: Set<string>, busca = ""): AtivoParaPlanta[] {
  const t = norm(busca);
  const nota = (a: AtivoParaPlanta) => {
    let n = 0;
    if (planta.bloco_id && a.bloco_id === planta.bloco_id) n += 2;
    if (planta.andar && norm(a.andar) === norm(planta.andar)) n += 1;
    return n;
  };
  return ativos
    .filter((a) => !jaMarcados.has(a.id))
    .filter((a) => !t || [a.nome, a.codigo_identificacao, a.sala, a.andar].some((v) => norm(v).includes(t)))
    .sort((a, b) => nota(b) - nota(a) || a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Endereço da imagem: arquivo enviado (link temporário) ou imagem de exemplo do site */
export async function enderecoDaPlanta(p: Pick<Planta, "arquivo_path" | "imagem_url">): Promise<string | null> {
  if (p.imagem_url) return p.imagem_url;
  if (!p.arquivo_path) return null;
  const { data } = await supabase.storage.from("plantas").createSignedUrl(p.arquivo_path, 60 * 60);
  return data?.signedUrl || null;
}

/** PDF da planta → imagem PNG da 1ª página (o arquivo guardado é sempre imagem) */
export async function pdfParaImagem(arquivo: File, larguraMax = 2400): Promise<File> {
  const pdfjs: any = await import("pdfjs-dist");
  const worker: any = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: await arquivo.arrayBuffer() }).promise;
  const pagina = await doc.getPage(1);
  const base = pagina.getViewport({ scale: 1 });
  const escala = Math.min(4, larguraMax / base.width);
  const vp = pagina.getViewport({ scale: escala });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(vp.width);
  canvas.height = Math.round(vp.height);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await pagina.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
  const blob: Blob = await new Promise((ok, erro) => canvas.toBlob((b) => (b ? ok(b) : erro(new Error("Falha ao converter o PDF"))), "image/png"));
  return new File([blob], arquivo.name.replace(/\.pdf$/i, "") + ".png", { type: "image/png" });
}

/** Largura e altura da imagem (guardadas para manter a proporção) */
export function medirImagem(arquivo: File): Promise<{ largura: number; altura: number }> {
  return new Promise((ok) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => { ok({ largura: img.naturalWidth, altura: img.naturalHeight }); URL.revokeObjectURL(url); };
    img.onerror = () => { ok({ largura: 0, altura: 0 }); URL.revokeObjectURL(url); };
    img.src = url;
  });
}
