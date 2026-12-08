import { useEffect, useMemo, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PlantaView, LegendaPlanta } from "@/components/planta/PlantaView";
import { SITUACAO, contarSituacoes, situacaoValida, type Situacao } from "@/lib/plantaBaixa";
import { cn } from "@/lib/utils";

type PontoCliente = {
  id: string; x: number; y: number; nome: string; codigo: string | null; sala: string | null; situacao: Situacao;
  ordens: { codigo: string | null; titulo: string | null; status: string; prazo: string | null; atrasada: boolean }[];
};
type PlantaCliente = { id: string; nome: string; unidade: string; andar: string | null; src: string; pontos: PontoCliente[] };

const dataBR = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "sem prazo");

/** Portal do cliente › Planta: os equipamentos das unidades na planta, com a cor da situação (só para ver). */
export function PlantasCliente({ buscar }: { buscar: (query: string) => Promise<any> }) {
  const [plantas, setPlantas] = useState<PlantaCliente[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [atualId, setAtualId] = useState<string | null>(null);
  const [selecionado, setSelecionado] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    buscar("plantas=1")
      .then((d) => {
        if (!vivo) return;
        const lista = ((d?.plantas || []) as PlantaCliente[]).map((p) => ({ ...p, pontos: p.pontos.map((x) => ({ ...x, situacao: situacaoValida(x.situacao) })) }));
        setPlantas(lista);
        setAtualId(lista[0]?.id || null);
      })
      .catch((e) => { if (vivo) setErro(e.message); });
    return () => { vivo = false; };
  }, [buscar]);

  const atual = plantas?.find((p) => p.id === atualId) || null;
  const ponto = atual?.pontos.find((p) => p.id === selecionado) || null;
  const problemas = useMemo(() => (atual?.pontos || []).filter((p) => p.situacao !== "ok").sort((a, b) => SITUACAO[b.situacao].peso - SITUACAO[a.situacao].peso), [atual]);

  if (erro) return <div className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">{erro}</div>;
  if (!plantas) return <Skeleton className="h-80 rounded-xl" />;
  if (!plantas.length || !atual) return <div className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">Nenhuma planta disponível.</div>;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {plantas.length > 1 && (
          <Select value={atual.id} onValueChange={(v) => { setAtualId(v); setSelecionado(null); }}>
            <SelectTrigger className="w-[280px]"><SelectValue /></SelectTrigger>
            <SelectContent>{plantas.map((p) => <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>)}</SelectContent>
          </Select>
        )}
        <LegendaPlanta contagem={contarSituacoes(atual.pontos)} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <PlantaView
          src={atual.src}
          selecionado={selecionado}
          pinos={atual.pontos.map((p) => ({ id: p.id, x: p.x, y: p.y, situacao: p.situacao, titulo: p.nome, rotulo: p.codigo }))}
          onClicarPino={setSelecionado}
          onClicarPlanta={() => setSelecionado(null)}
        />
        <div className="space-y-2">
          {ponto ? (
            <div className="rounded-xl border bg-card p-4 text-sm">
              <div className="font-semibold">{ponto.nome}</div>
              <div className="text-xs text-muted-foreground">{[ponto.codigo, ponto.sala].filter(Boolean).join(" · ")}</div>
              <div className={cn("mt-2 flex items-center gap-1.5 font-medium", SITUACAO[ponto.situacao].texto)}>
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: SITUACAO[ponto.situacao].cor }} /> {SITUACAO[ponto.situacao].rotulo}
              </div>
              {ponto.ordens.map((o, i) => (
                <div key={i} className="mt-2 rounded-lg border px-2.5 py-1.5 text-xs">
                  <span className="font-semibold">{o.codigo}</span> · {o.status}
                  {o.titulo && <span className="block truncate text-muted-foreground">{o.titulo}</span>}
                  <span className={cn("block", o.atrasada ? "font-medium text-destructive" : "text-muted-foreground")}>{o.atrasada ? "Atrasada · " : ""}prazo {dataBR(o.prazo)}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border bg-card p-4 text-sm">
              <p className="font-semibold">Precisa de atenção</p>
              {problemas.length === 0 ? <p className="mt-1 text-muted-foreground">Tudo certo nesta planta.</p> : problemas.map((p) => (
                <button key={p.id} type="button" onClick={() => setSelecionado(p.id)} className="mt-2 flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs hover:bg-muted">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: SITUACAO[p.situacao].cor }} />
                  <span className="truncate">{p.nome}</span>
                  <span className="ml-auto shrink-0 text-muted-foreground">{SITUACAO[p.situacao].rotulo}</span>
                </button>
              ))}
              <p className="mt-3 text-xs text-muted-foreground">Toque num ponto para ver o equipamento.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
