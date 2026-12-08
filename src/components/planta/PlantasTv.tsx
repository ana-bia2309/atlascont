import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { PlantaView, LegendaPlanta } from "@/components/planta/PlantaView";
import { SITUACAO, contarSituacoes, enderecoDaPlanta, situacaoValida, type Planta, type PontoPlanta } from "@/lib/plantaBaixa";

const TROCA_MS = 30_000; // cada planta fica 30 s na tela

/** Modo TV: as plantas passam uma de cada vez, com os pontos coloridos e a lista do que precisa de atenção. */
export function PlantasTv({ companyId, atualizarEm }: { companyId: string | null; atualizarEm: number }) {
  const [plantas, setPlantas] = useState<Planta[]>([]);
  const [indice, setIndice] = useState(0);
  const [src, setSrc] = useState<string | null>(null);
  const [pontos, setPontos] = useState<PontoPlanta[]>([]);
  const [carregou, setCarregou] = useState(false);

  useEffect(() => {
    if (!companyId) return;
    (supabase as any).from("plantas").select("*").eq("company_id", companyId).order("ordem").order("nome")
      .then(({ data }: any) => { setPlantas(data || []); setCarregou(true); });
  }, [companyId]);

  useEffect(() => {
    if (plantas.length < 2) return;
    const t = setInterval(() => setIndice((i) => (i + 1) % plantas.length), TROCA_MS);
    return () => clearInterval(t);
  }, [plantas.length]);

  const atual = plantas[indice % Math.max(1, plantas.length)];

  const carregarPontos = useCallback(async () => {
    if (!atual) return;
    const { data } = await (supabase as any).rpc("planta_situacao", { p_planta: atual.id });
    setPontos(((data as any[]) || []).map((p) => ({ ...p, x: Number(p.x), y: Number(p.y), situacao: situacaoValida(p.situacao), ordens: p.ordens || [] })));
  }, [atual]);

  useEffect(() => {
    let vivo = true;
    if (!atual) return;
    enderecoDaPlanta(atual).then((u) => { if (vivo) setSrc(u); });
    carregarPontos();
    return () => { vivo = false; };
  }, [atual, carregarPontos]);

  // O Modo TV recarrega os dados a cada minuto: os pontos acompanham
  useEffect(() => { carregarPontos(); }, [atualizarEm, carregarPontos]);

  const problemas = useMemo(
    () => pontos.filter((p) => p.situacao !== "ok").sort((a, b) => SITUACAO[b.situacao].peso - SITUACAO[a.situacao].peso),
    [pontos],
  );

  if (!carregou) return <div className="flex flex-1 items-center justify-center text-2xl text-zinc-500">Carregando as plantas…</div>;
  if (!atual) return <div className="flex flex-1 items-center justify-center text-2xl text-zinc-500">Nenhuma planta cadastrada. Cadastre em Cadastros › Planta baixa.</div>;

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-h-0 flex-col rounded-2xl bg-white/[0.04] p-4">
        <div className="mb-3 flex items-center gap-3">
          <p className="truncate text-2xl font-semibold">{atual.nome}</p>
          {plantas.length > 1 && (
            <div className="ml-auto flex gap-1.5">
              {plantas.map((p, i) => <span key={p.id} className={cn("h-2.5 w-2.5 rounded-full", i === indice ? "bg-white" : "bg-white/25")} />)}
            </div>
          )}
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center">
          {src && (
            <div style={{ width: `min(100%, calc((100vh - 340px) * ${atual.largura && atual.altura ? atual.largura / atual.altura : 1.5}))` }}>
              <PlantaView src={src} tamanho="grande" mostrarRotulos pinos={pontos.map((p) => ({ id: p.ponto_id, x: p.x, y: p.y, situacao: p.situacao, titulo: p.nome, rotulo: p.codigo }))} />
            </div>
          )}
        </div>
        <LegendaPlanta contagem={contarSituacoes(pontos)} className="mt-3 text-base text-zinc-300" />
      </div>
      <div className="flex min-h-0 flex-col rounded-2xl bg-white/[0.04] p-4">
        <p className="mb-3 text-xl font-semibold">Precisa de atenção nesta planta</p>
        {problemas.length === 0 ? (
          <p className="text-lg text-zinc-400">Tudo certo por aqui 👍</p>
        ) : (
          <div className="space-y-2 overflow-hidden">
            {problemas.slice(0, 8).map((p) => (
              <div key={p.ponto_id} className={cn("rounded-xl px-4 py-2.5", p.situacao === "os_aberta" ? "bg-amber-500/10 ring-1 ring-amber-500/30" : "bg-red-500/10 ring-1 ring-red-500/30")}>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: SITUACAO[p.situacao].cor }} />
                  <span className="font-mono text-base text-zinc-400">{p.codigo}</span>
                  <span className={cn("ml-auto text-base font-semibold", p.situacao === "os_aberta" ? "text-amber-300" : "text-red-300")}>{SITUACAO[p.situacao].rotulo}</span>
                </div>
                <p className="truncate text-lg font-medium">{p.nome}</p>
                {p.ordens[0] && <p className="truncate text-base text-zinc-400">{p.ordens[0].codigo_os} · {p.ordens[0].titulo || p.ordens[0].status}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
