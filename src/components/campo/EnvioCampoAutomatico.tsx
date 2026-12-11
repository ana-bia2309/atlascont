import { useEffect } from "react";
import { toast } from "@/hooks/use-toast";
import { resumoFila } from "@/lib/modoCampo";
import { enviarFila, lerFila } from "@/lib/modoCampoArmazenamento";

/**
 * Alterações do Modo campo que ficaram no celular (ex.: a pessoa saiu e entrou de novo)
 * são enviadas sozinhas assim que ela abre o sistema com internet.
 */
export function EnvioCampoAutomatico({ userId }: { userId: string | null | undefined }) {
  useEffect(() => {
    if (!userId) return;
    let vivo = true;
    const tentar = async () => {
      try {
        const fila = await lerFila(userId);
        if (!vivo || resumoFila(fila).pendentes === 0) return;
        const r = await enviarFila(userId);
        if (!vivo) return;
        if (r.enviados > 0) {
          toast({
            title: "Modo campo",
            description: r.enviados === 1 ? "1 alteração feita sem internet foi enviada." : `${r.enviados} alterações feitas sem internet foram enviadas.`,
          });
        }
        r.mensagens.forEach((m) => toast({ title: m }));
        if (r.recusados > 0) {
          toast({ title: "Modo campo", description: "Algumas alterações não foram aceitas. Abra o Modo campo para ver o motivo.", variant: "destructive" });
        }
      } catch { /* navegador sem armazenamento: nada a enviar */ }
    };
    void tentar();
    window.addEventListener("online", tentar);
    return () => { vivo = false; window.removeEventListener("online", tentar); };
  }, [userId]);
  return null;
}
