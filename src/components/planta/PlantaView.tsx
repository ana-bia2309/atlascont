import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { cn } from "@/lib/utils";
import { SITUACAO, posicaoNaPlanta, situacaoValida, type Situacao } from "@/lib/plantaBaixa";

export type PinoPlanta = { id: string; x: number; y: number; situacao: Situacao; titulo: string; rotulo?: string | null; /** Cor própria (ex.: azul "você está aqui") */ cor?: string };

type Props = {
  src: string;
  pinos: PinoPlanta[];
  /** Pino em destaque (pisca e fica maior) */
  destaque?: string | null;
  selecionado?: string | null;
  /** Permite arrastar os pinos */
  editavel?: boolean;
  /** Clique num lugar vazio da planta (para marcar um equipamento novo) */
  onClicarPlanta?: (pos: { x: number; y: number }) => void;
  onClicarPino?: (id: string) => void;
  onMoverPino?: (id: string, pos: { x: number; y: number }) => void;
  /** Mostra o código do equipamento ao lado do pino */
  mostrarRotulos?: boolean;
  tamanho?: "normal" | "pequeno" | "grande";
  className?: string;
  cursorMarcar?: boolean;
};

/** Imagem da planta com os equipamentos marcados (pinos coloridos pela situação). */
export function PlantaView({
  src, pinos, destaque, selecionado, editavel, onClicarPlanta, onClicarPino, onMoverPino, mostrarRotulos,
  tamanho = "normal", className, cursorMarcar,
}: Props) {
  const caixaRef = useRef<HTMLDivElement>(null);
  const [arrastando, setArrastando] = useState<{ id: string; x: number; y: number; moveu: boolean } | null>(null);
  const [erroImagem, setErroImagem] = useState(false);

  const pos = (e: { clientX: number; clientY: number }) => {
    const r = caixaRef.current!.getBoundingClientRect();
    return posicaoNaPlanta(e.clientX, e.clientY, r);
  };

  const iniciar = (e: ReactPointerEvent, pino: PinoPlanta) => {
    e.stopPropagation();
    if (!editavel) return;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    setArrastando({ id: pino.id, x: pino.x, y: pino.y, moveu: false });
  };
  const mover = (e: ReactPointerEvent) => {
    if (!arrastando) return;
    const p = pos(e);
    setArrastando({ ...arrastando, ...p, moveu: true });
  };
  const soltar = (e: ReactPointerEvent, pino: PinoPlanta) => {
    e.stopPropagation();
    if (!arrastando) return;
    if (arrastando.moveu) onMoverPino?.(pino.id, { x: arrastando.x, y: arrastando.y });
    else onClicarPino?.(pino.id);
    setArrastando(null);
  };

  const raio = tamanho === "pequeno" ? 9 : tamanho === "grande" ? 18 : 13;

  return (
    <div
      ref={caixaRef}
      className={cn("relative w-full select-none overflow-hidden rounded-lg border bg-white", cursorMarcar && "cursor-crosshair", className)}
      onClick={(e) => { if (onClicarPlanta && !arrastando) onClicarPlanta(pos(e)); }}
      onPointerMove={mover}
    >
      {erroImagem ? (
        <div className="flex aspect-[3/2] items-center justify-center p-6 text-center text-sm text-muted-foreground">Não foi possível carregar a imagem da planta.</div>
      ) : (
        <img src={src} alt="Planta baixa" draggable={false} className="block h-auto w-full" onError={() => setErroImagem(true)} />
      )}
      {pinos.map((p) => {
        const base = SITUACAO[situacaoValida(p.situacao)];
        const s = p.cor ? { ...base, cor: p.cor, anel: `${p.cor}66` } : base;
        const atual = arrastando?.id === p.id ? arrastando : p;
        const emDestaque = destaque === p.id;
        const r = emDestaque ? raio * 1.3 : raio;
        return (
          <button
            key={p.id}
            type="button"
            title={p.titulo}
            aria-label={`${p.titulo} — ${s.rotulo}`}
            className={cn("absolute -translate-x-1/2 -translate-y-1/2 touch-none", editavel ? "cursor-grab active:cursor-grabbing" : "cursor-pointer")}
            style={{ left: `${atual.x}%`, top: `${atual.y}%`, zIndex: emDestaque || selecionado === p.id ? 3 : 2 }}
            onPointerDown={(e) => iniciar(e, p)}
            onPointerUp={(e) => soltar(e, p)}
            onClick={(e) => { e.stopPropagation(); if (!editavel) onClicarPino?.(p.id); }}
          >
            {(emDestaque || p.situacao !== "ok") && (
              <span className="absolute inset-0 m-auto animate-ping rounded-full" style={{ width: r * 2, height: r * 2, background: s.anel }} />
            )}
            <span
              className="relative block rounded-full border-2 border-white shadow-md"
              style={{
                width: r * 2, height: r * 2, background: s.cor,
                boxShadow: selecionado === p.id ? `0 0 0 3px ${s.cor}55, 0 0 0 5px hsl(var(--primary))` : undefined,
              }}
            />
            {mostrarRotulos && p.rotulo && (
              <span className="pointer-events-none absolute left-full top-1/2 ml-1 -translate-y-1/2 whitespace-nowrap rounded bg-background/90 px-1 text-[10px] font-semibold text-foreground shadow-sm">
                {p.rotulo}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function LegendaPlanta({ contagem, className }: { contagem?: Record<Situacao, number>; className?: string }) {
  const itens: Situacao[] = ["ok", "os_aberta", "atrasada", "parado"];
  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground", className)}>
      {itens.map((k) => (
        <span key={k} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: SITUACAO[k].cor }} />
          {SITUACAO[k].rotulo}{contagem ? ` (${contagem[k]})` : ""}
        </span>
      ))}
    </div>
  );
}
