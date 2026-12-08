import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { Copy, FileDown, ImageDown, Loader2, Share2 } from "@/lib/icons";
import { baixarAvisoImagem, baixarAvisoPDF, compartilharAvisoImagem, desenharAviso, textoWhatsApp, type Aviso } from "@/lib/avisoManutencao";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  inicial: Aviso;
  logoUrl?: string | null;
};

/** "Aviso para moradores": edita o texto, mostra a prévia e baixa o cartaz (PDF A4) ou a imagem para WhatsApp. */
export function AvisoManutencaoDialog({ open, onOpenChange, inicial, logoUrl }: Props) {
  const [a, setA] = useState<Aviso>(inicial);
  const [previa, setPrevia] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  useEffect(() => { if (open) setA(inicial); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open]);

  // Prévia (atualiza meio segundo depois de parar de digitar)
  useEffect(() => {
    if (!open) return;
    let vivo = true;
    const t = setTimeout(async () => {
      try {
        const c = await desenharAviso(a, "a4", logoUrl);
        if (vivo) setPrevia(c.toDataURL("image/jpeg", 0.8));
      } catch { /* navegador sem canvas */ }
    }, 400);
    return () => { vivo = false; clearTimeout(t); };
  }, [a, open, logoUrl]);

  const campo = (k: keyof Aviso) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setA({ ...a, [k]: e.target.value });

  const executar = async (qual: string, fn: () => Promise<unknown>) => {
    if (!a.titulo.trim()) { toast({ title: "Escreva o título do aviso", variant: "destructive" }); return; }
    setOcupado(qual);
    try { await fn(); } catch (e: any) { toast({ title: "Não foi possível gerar", description: e?.message || String(e), variant: "destructive" }); }
    finally { setOcupado(null); }
  };

  const copiar = async () => {
    try { await navigator.clipboard.writeText(textoWhatsApp(a)); toast({ title: "Texto copiado", description: "Cole no grupo do WhatsApp junto com a imagem." }); }
    catch { toast({ title: "Não foi possível copiar", variant: "destructive" }); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[94vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Aviso de manutenção para moradores</DialogTitle>
          <DialogDescription>Ajuste o texto e baixe o cartaz para imprimir (A4) ou a imagem para mandar no grupo do WhatsApp.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-3">
            <div>
              <Label>Título</Label>
              <Input value={a.titulo} maxLength={90} onChange={campo("titulo")} placeholder="Ex.: Manutenção do elevador social 1" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div><Label>Dia</Label><Input type="date" value={a.data} onChange={campo("data")} /></div>
              <div><Label>Das</Label><Input type="time" value={a.inicio} onChange={campo("inicio")} /></div>
              <div><Label>Até</Label><Input type="time" value={a.fim} onChange={campo("fim")} /></div>
            </div>
            <div>
              <Label>Onde</Label>
              <Input value={a.local} maxLength={120} onChange={campo("local")} placeholder="Ex.: Torre A — garagem" />
            </div>
            <div>
              <Label>O que muda para quem está no prédio</Label>
              <Textarea rows={3} value={a.mensagem} maxLength={400} onChange={campo("mensagem")} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><Label>Quem assina</Label><Input value={a.organizacao} maxLength={80} onChange={campo("organizacao")} placeholder="Ex.: Administração do condomínio" /></div>
              <div><Label>Contato para dúvidas</Label><Input value={a.contato} maxLength={80} onChange={campo("contato")} placeholder="Telefone ou portaria" /></div>
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button className="gap-1.5" disabled={!!ocupado} onClick={() => executar("pdf", () => baixarAvisoPDF(a, logoUrl))}>
                {ocupado === "pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />} Cartaz A4 (PDF)
              </Button>
              <Button variant="outline" className="gap-1.5" disabled={!!ocupado} onClick={() => executar("img", () => baixarAvisoImagem(a, logoUrl))}>
                {ocupado === "img" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageDown className="h-4 w-4" />} Imagem para WhatsApp
              </Button>
              <Button variant="outline" className="gap-1.5 sm:hidden" disabled={!!ocupado} onClick={() => executar("share", async () => {
                const r = await compartilharAvisoImagem(a, logoUrl);
                if (r === "baixado") toast({ title: "Imagem baixada" });
              })}>
                <Share2 className="h-4 w-4" /> Compartilhar
              </Button>
              <Button variant="ghost" className="gap-1.5" onClick={copiar}><Copy className="h-4 w-4" /> Copiar texto</Button>
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium text-muted-foreground">Prévia</p>
            {previa ? <img src={previa} alt="Prévia do cartaz" className="w-full rounded-lg border shadow-sm" /> : <div className="aspect-[1/1.414] w-full animate-pulse rounded-lg bg-muted" />}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
