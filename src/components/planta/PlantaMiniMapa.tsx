import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { MapPin } from "@/lib/icons";
import { enderecoDaPlanta } from "@/lib/plantaBaixa";
import { PlantaView } from "@/components/planta/PlantaView";

type Local = { planta_id: string; nome: string; arquivo_path: string | null; imagem_url: string | null; x: number; y: number };

/**
 * "Onde fica": mostra a planta com o equipamento piscando.
 * Não aparece nada se o equipamento ainda não foi marcado em nenhuma planta.
 */
export function PlantaMiniMapa({ ativoId, titulo = "Onde fica" }: { ativoId: string | null | undefined; titulo?: string }) {
  const [local, setLocal] = useState<Local | null>(null);
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    setLocal(null); setSrc(null);
    if (!ativoId) return;
    (async () => {
      const { data } = await (supabase as any).rpc("planta_do_ativo", { p_ativo: ativoId });
      const l = (data as Local[] | null)?.[0];
      if (!ativo || !l) return;
      const url = await enderecoDaPlanta(l);
      if (!ativo || !url) return;
      setLocal(l); setSrc(url);
    })();
    return () => { ativo = false; };
  }, [ativoId]);

  if (!local || !src) return null;
  return (
    <div className="rounded-lg border bg-muted/20 p-3">
      <div className="mb-2 flex items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1.5 font-medium"><MapPin className="h-3.5 w-3.5 text-primary" /> {titulo}: {local.nome}</span>
        <Link to={`/plantas?planta=${local.planta_id}&ativo=${ativoId}`} className="text-primary hover:underline">Abrir planta</Link>
      </div>
      <div className="mx-auto max-w-md">
        <PlantaView src={src} tamanho="pequeno" destaque="aqui" pinos={[{ id: "aqui", x: Number(local.x), y: Number(local.y), situacao: "ok", cor: "#3b82f6", titulo: "Equipamento" }]} />
      </div>
    </div>
  );
}
