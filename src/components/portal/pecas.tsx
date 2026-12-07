import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Camera, X, Download, Share, Plus } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

/** Foto guardada em pasta privada: gera um link temporário para exibir. */
export function FotoAssinada({ bucket, path, alt, className }: { bucket: "chamados-fotos" | "anexos-os"; path: string; alt: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let ativo = true;
    supabase.storage.from(bucket).createSignedUrl(path, 3600).then(({ data }) => {
      if (ativo) setUrl(data?.signedUrl ?? null);
    });
    return () => { ativo = false; };
  }, [bucket, path]);
  if (!url) return <div className={cn("bg-muted animate-pulse rounded-lg", className)} />;
  return (
    <a href={url} target="_blank" rel="noopener" className="block">
      <img src={url} alt={alt} className={cn("rounded-lg border object-cover bg-muted", className)} />
    </a>
  );
}

/** Escolher ou tirar uma foto, com miniatura. */
export function CampoFoto({ arquivo, onChange, obrigatoria, rotulo = "Foto do problema" }: {
  arquivo: File | null; onChange: (f: File | null) => void; obrigatoria?: boolean; rotulo?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!arquivo) { setPreview(null); return; }
    const u = URL.createObjectURL(arquivo);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [arquivo]);

  return (
    <div>
      <p className="text-sm font-medium mb-1.5">
        {rotulo} {obrigatoria ? <span className="text-destructive">*</span> : <span className="text-muted-foreground font-normal">(opcional)</span>}
      </p>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onChange(f); e.target.value = ""; }}
      />
      {preview ? (
        <div className="relative w-full max-w-xs">
          <img src={preview} alt="Foto escolhida" className="h-40 w-full rounded-xl border object-cover" />
          <button
            type="button"
            onClick={() => onChange(null)}
            className="absolute top-2 right-2 h-8 w-8 rounded-full bg-black/60 text-white flex items-center justify-center"
            aria-label="Remover foto"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="w-full rounded-xl border-2 border-dashed border-border hover:border-primary/50 hover:bg-primary/5 transition-colors py-5 flex flex-col items-center gap-1.5 text-sm text-muted-foreground"
        >
          <span className="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">
            <Camera className="h-5 w-5" />
          </span>
          <span className="font-medium text-foreground">Tirar ou escolher foto</span>
          <span className="text-xs">Ajuda o técnico a chegar com a peça certa</span>
        </button>
      )}
    </div>
  );
}

// ─── Instalar no celular (atalho na tela inicial) ───────────────────────────

type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let eventoGuardado: EventoInstalar | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); eventoGuardado = e as EventoInstalar; });
}

const jaInstalado = () =>
  typeof window !== "undefined" &&
  (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as any).standalone === true);
const ehIphone = () => typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent);

export function useInstalarApp() {
  const [evento, setEvento] = useState<EventoInstalar | null>(eventoGuardado);
  const [instalado, setInstalado] = useState(jaInstalado());
  useEffect(() => {
    const pegar = (e: Event) => { e.preventDefault(); eventoGuardado = e as EventoInstalar; setEvento(eventoGuardado); };
    const feito = () => { setInstalado(true); setEvento(null); };
    window.addEventListener("beforeinstallprompt", pegar);
    window.addEventListener("appinstalled", feito);
    return () => { window.removeEventListener("beforeinstallprompt", pegar); window.removeEventListener("appinstalled", feito); };
  }, []);
  return { podeMostrar: !instalado, evento, iphone: ehIphone() };
}

export function BotaoInstalar({ className, variante = "outline" }: { className?: string; variante?: "outline" | "ghost" | "default" }) {
  const { podeMostrar, evento } = useInstalarApp();
  const [ajuda, setAjuda] = useState(false);
  if (!podeMostrar) return null;
  const instalar = async () => {
    if (evento) {
      await evento.prompt();
      await evento.userChoice.catch(() => null);
      eventoGuardado = null;
    } else {
      setAjuda(true);
    }
  };
  return (
    <>
      <Button type="button" variant={variante} className={cn("gap-2", className)} onClick={instalar}>
        <Download className="h-4 w-4" /> Instalar no celular
      </Button>
      <Dialog open={ajuda} onOpenChange={setAjuda}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Colocar o portal na tela do celular</DialogTitle>
            <DialogDescription>Assim você abre chamados com um toque, como um aplicativo.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            <div>
              <p className="font-semibold mb-1">iPhone (Safari)</p>
              <ol className="list-decimal pl-5 space-y-1 text-muted-foreground">
                <li>Toque em <Share className="inline h-4 w-4 -mt-0.5" /> <b className="text-foreground">Compartilhar</b>, na barra de baixo.</li>
                <li>Escolha <b className="text-foreground">Adicionar à Tela de Início</b> <Plus className="inline h-4 w-4 -mt-0.5" />.</li>
              </ol>
            </div>
            <div>
              <p className="font-semibold mb-1">Android (Chrome)</p>
              <ol className="list-decimal pl-5 space-y-1 text-muted-foreground">
                <li>Toque nos <b className="text-foreground">três pontinhos</b> no canto de cima.</li>
                <li>Escolha <b className="text-foreground">Instalar aplicativo</b> ou <b className="text-foreground">Adicionar à tela inicial</b>.</li>
              </ol>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
