import { useEffect, useState } from "react";
import { RefreshCw, Sparkles } from "@/lib/icons";
import { Button } from "@/components/ui/button";

const INTERVALO = 5 * 60 * 1000; // confere a cada 5 minutos (e quando a pessoa volta para a aba)

/**
 * "Nova versão disponível — Atualizar": quem está com o Atlas aberto durante uma
 * publicação continuaria na versão antiga até recarregar. Este aviso resolve isso.
 */
export function AvisoNovaVersao() {
  const [nova, setNova] = useState(false);
  const [atualizando, setAtualizando] = useState(false);

  useEffect(() => {
    if (!import.meta.env.PROD) return;
    let ativo = true;
    const conferir = async () => {
      try {
        const r = await fetch(`/version.json?t=${Date.now()}`, { cache: "no-store" });
        if (!r.ok) return;
        const { versao } = await r.json();
        if (ativo && versao && versao !== __APP_VERSION__) setNova(true);
      } catch { /* sem internet: tenta de novo depois */ }
    };
    const aoVoltar = () => { if (document.visibilityState === "visible") conferir(); };
    const t = setInterval(conferir, INTERVALO);
    document.addEventListener("visibilitychange", aoVoltar);
    const primeira = setTimeout(conferir, 20_000);
    return () => { ativo = false; clearInterval(t); clearTimeout(primeira); document.removeEventListener("visibilitychange", aoVoltar); };
  }, []);

  const atualizar = async () => {
    setAtualizando(true);
    let recarregou = false;
    const recarregar = () => { if (!recarregou) { recarregou = true; window.location.reload(); } };
    try {
      // Pede para o "modo aplicativo" baixar a versão nova antes de recarregar
      navigator.serviceWorker?.addEventListener("controllerchange", recarregar);
      const reg = await navigator.serviceWorker?.getRegistration();
      await reg?.update();
    } catch { /* sem modo aplicativo: só recarrega */ }
    setTimeout(recarregar, 3000);
  };

  if (!nova) return null;
  return (
    <div className="fixed inset-x-0 bottom-4 z-[70] flex justify-center px-4" role="status">
      <div className="flex max-w-md items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-lg">
        <Sparkles className="h-5 w-5 shrink-0 text-primary" />
        <p className="text-sm"><span className="font-medium">Saiu uma nova versão do Atlas Control.</span> Atualize para usar as novidades.</p>
        <Button size="sm" className="shrink-0 gap-1.5" onClick={atualizar} disabled={atualizando}>
          <RefreshCw className={atualizando ? "h-4 w-4 animate-spin" : "h-4 w-4"} /> {atualizando ? "Atualizando…" : "Atualizar"}
        </Button>
      </div>
    </div>
  );
}
