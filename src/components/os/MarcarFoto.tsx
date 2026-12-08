import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ArrowUpRight, Circle, Pencil, Undo2, Trash2, Loader2 } from "@/lib/icons";
import { CORES_MARCACAO, desenhar, tamanhoFinal, type Ferramenta, type Forma, type Ponto } from "@/lib/marcarFoto";
import { cn } from "@/lib/utils";

const FERRAMENTAS: { k: Ferramenta; rotulo: string; icone: typeof Pencil }[] = [
  { k: "seta", rotulo: "Seta", icone: ArrowUpRight },
  { k: "circulo", rotulo: "Círculo", icone: Circle },
  { k: "livre", rotulo: "Desenho livre", icone: Pencil },
];

/**
 * Janela "Marcar na foto": antes de enviar, a pessoa pode desenhar setas, círculos
 * ou traços para mostrar onde está o problema. "Enviar sem marcar" usa a foto original.
 */
export function MarcarFoto({ arquivo, onCancelar, onConfirmar }: {
  arquivo: File | null;
  onCancelar: () => void;
  onConfirmar: (arquivo: File) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const caixaRef = useRef<HTMLDivElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [escala, setEscala] = useState(1);
  const [formas, setFormas] = useState<Forma[]>([]);
  const [ferramenta, setFerramenta] = useState<Ferramenta>("seta");
  const [cor, setCor] = useState(CORES_MARCACAO[0].valor);
  const [gerando, setGerando] = useState(false);
  const desenhando = useRef<Forma | null>(null);

  // Carrega a foto escolhida
  useEffect(() => {
    setFormas([]); setImg(null);
    if (!arquivo) return;
    const url = URL.createObjectURL(arquivo);
    const i = new Image();
    i.onload = () => setImg(i);
    i.src = url;
    return () => URL.revokeObjectURL(url);
  }, [arquivo]);

  // Ajusta a escala para a foto caber na janela
  const ajustar = useCallback(() => {
    if (!img || !caixaRef.current || !canvasRef.current) return;
    const maxW = caixaRef.current.clientWidth;
    const maxH = Math.max(240, window.innerHeight * 0.55);
    const e = Math.min(1, maxW / img.naturalWidth, maxH / img.naturalHeight);
    setEscala(e);
    canvasRef.current.width = Math.round(img.naturalWidth * e);
    canvasRef.current.height = Math.round(img.naturalHeight * e);
  }, [img]);

  useEffect(() => { ajustar(); window.addEventListener("resize", ajustar); return () => window.removeEventListener("resize", ajustar); }, [ajustar]);

  const redesenhar = useCallback((extra?: Forma | null) => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx || !img) return;
    desenhar(ctx, img, { w: img.naturalWidth, h: img.naturalHeight }, extra ? [...formas, extra] : formas, escala);
  }, [img, formas, escala]);

  useEffect(() => { redesenhar(); }, [redesenhar]);

  const ponto = (e: React.PointerEvent<HTMLCanvasElement>): Ponto => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - r.left) / escala, y: (e.clientY - r.top) / escala };
  };

  const inicio = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = ponto(e);
    desenhando.current = { tipo: ferramenta, cor, pontos: [p, p] };
    redesenhar(desenhando.current);
  };
  const mover = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const f = desenhando.current;
    if (!f) return;
    const p = ponto(e);
    f.pontos = f.tipo === "livre" ? [...f.pontos, p] : [f.pontos[0], p];
    redesenhar(f);
  };
  const fim = () => {
    const f = desenhando.current;
    desenhando.current = null;
    if (!f) return;
    const [a, b] = [f.pontos[0], f.pontos[f.pontos.length - 1]];
    const tamanho = Math.hypot(b.x - a.x, b.y - a.y);
    if (f.tipo !== "livre" && tamanho < 8 / escala) { redesenhar(); return; } // toque sem arrastar
    setFormas((l) => [...l, f]);
  };

  const confirmar = async () => {
    if (!arquivo) return;
    if (!img || formas.length === 0) { onConfirmar(arquivo); return; }
    setGerando(true);
    const t = tamanhoFinal(img.naturalWidth, img.naturalHeight);
    const c = document.createElement("canvas");
    c.width = t.largura; c.height = t.altura;
    desenhar(c.getContext("2d")!, img, { w: img.naturalWidth, h: img.naturalHeight }, formas, t.fator);
    c.toBlob((blob) => {
      setGerando(false);
      if (!blob) { onConfirmar(arquivo); return; }
      const nome = arquivo.name.replace(/\.[^.]+$/, "") + "-marcada.jpg";
      onConfirmar(new File([blob], nome, { type: "image/jpeg" }));
    }, "image/jpeg", 0.88);
  };

  return (
    <Dialog open={!!arquivo} onOpenChange={(o) => { if (!o && !gerando) onCancelar(); }}>
      <DialogContent className="max-h-[96vh] overflow-y-auto sm:max-w-[760px]">
        <DialogHeader>
          <DialogTitle>Marcar na foto</DialogTitle>
          <DialogDescription>Desenhe para mostrar onde está o problema. Se não precisar, envie sem marcar.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 rounded-lg bg-muted p-1">
            {FERRAMENTAS.map(({ k, rotulo, icone: Icone }) => (
              <button key={k} type="button" title={rotulo} onClick={() => setFerramenta(k)}
                className={cn("flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm", ferramenta === k ? "bg-card text-primary shadow-sm" : "text-muted-foreground")}>
                <Icone className="h-4 w-4" /><span className="hidden sm:inline">{rotulo}</span>
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            {CORES_MARCACAO.map((c) => (
              <button key={c.valor} type="button" title={c.nome} onClick={() => setCor(c.valor)}
                className={cn("h-7 w-7 rounded-full border-2", cor === c.valor ? "border-primary ring-2 ring-primary/30" : "border-border")}
                style={{ background: c.valor }} />
            ))}
          </div>
          <div className="ml-auto flex gap-1">
            <Button size="sm" variant="ghost" className="gap-1" onClick={() => setFormas((l) => l.slice(0, -1))} disabled={!formas.length}><Undo2 className="h-4 w-4" /> Desfazer</Button>
            <Button size="sm" variant="ghost" className="gap-1" onClick={() => setFormas([])} disabled={!formas.length}><Trash2 className="h-4 w-4" /> Limpar</Button>
          </div>
        </div>

        <div ref={caixaRef} className="flex w-full justify-center rounded-lg bg-muted/40">
          {!img ? <div className="flex h-60 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div> : (
            <canvas ref={canvasRef} className="max-w-full touch-none cursor-crosshair rounded"
              onPointerDown={inicio} onPointerMove={mover} onPointerUp={fim} onPointerCancel={fim} />
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onCancelar} disabled={gerando}>Cancelar</Button>
          <Button variant="outline" onClick={() => arquivo && onConfirmar(arquivo)} disabled={gerando}>Enviar sem marcar</Button>
          <Button onClick={confirmar} disabled={gerando || !img} className="gap-1.5">
            {gerando && <Loader2 className="h-4 w-4 animate-spin" />} {formas.length ? "Usar foto marcada" : "Enviar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
