import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ArrowRight, Cloud, Minus, Plus, Snowflake, Sun, Sunrise, Trash2 } from "@/lib/icons";
import { empresaDoLink } from "@/lib/pedidoOrcamento";
import {
  COMODO_VAZIO, SOL, calcular, descricaoParaOrcamento, formatarBtu, lerArea,
  type Comodo, type Sol,
} from "@/lib/calculadoraBtu";

const ICONE_SOL: Record<Sol, typeof Sun> = { nenhum: Cloud, manha: Sunrise, tarde: Sun };

function Contador({ valor, onMuda, min = 0, max = 30 }: { valor: number; onMuda: (v: number) => void; min?: number; max?: number }) {
  return (
    <div className="mt-1 flex h-11 items-center rounded-md border bg-background">
      <button type="button" className="flex h-full w-11 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-30"
        onClick={() => onMuda(Math.max(min, valor - 1))} disabled={valor <= min} aria-label="Diminuir"><Minus className="h-4 w-4" /></button>
      <span className="flex-1 text-center text-lg font-semibold tabular-nums">{valor}</span>
      <button type="button" className="flex h-full w-11 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-30"
        onClick={() => onMuda(Math.min(max, valor + 1))} disabled={valor >= max} aria-label="Aumentar"><Plus className="h-4 w-4" /></button>
    </div>
  );
}

type ComodoForm = Comodo & { areaTexto: string };

/** Página pública: a pessoa descobre quantos BTUs precisa e já pede o orçamento de instalação. */
export default function CalculadoraBtu() {
  const { token = "" } = useParams();
  const [empresa, setEmpresa] = useState<{ nome: string; logo_url: string | null } | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [comodos, setComodos] = useState<ComodoForm[]>([{ ...COMODO_VAZIO, nome: "Quarto", areaTexto: "" }]);

  useEffect(() => {
    document.title = "Calculadora de BTU";
    empresaDoLink(token)
      .then((e) => { setEmpresa(e); if (e) document.title = `Calculadora de BTU — ${e.nome}`; })
      .catch(() => setEmpresa(null))
      .finally(() => setCarregando(false));
  }, [token]);

  const resultado = useMemo(() => calcular(comodos.map((c) => ({ ...c, area: lerArea(c.areaTexto) }))), [comodos]);
  const algumValido = resultado.some((r) => r.btu > 0);

  const muda = (i: number, p: Partial<ComodoForm>) => setComodos((l) => l.map((c, k) => (k === i ? { ...c, ...p } : c)));

  const pedir = () => {
    const params = new URLSearchParams({ tipo: "Climatização", descricao: descricaoParaOrcamento(resultado) });
    window.location.href = `/pedir-orcamento/${token}?${params.toString()}`;
  };

  if (carregando) return <div className="mx-auto max-w-xl space-y-4 p-6"><Skeleton className="h-12" /><Skeleton className="h-96" /></div>;

  return (
    <div className="min-h-screen bg-muted/40">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-4">
          {empresa?.logo_url
            ? <img src={empresa.logo_url} alt="" className="h-10 w-10 rounded-lg border bg-white object-contain" />
            : <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600"><Snowflake className="h-5 w-5" /></span>}
          <div className="min-w-0">
            <div className="truncate font-bold">{empresa?.nome || "Calculadora de BTU"}</div>
            <div className="text-xs text-muted-foreground">Calculadora de ar-condicionado</div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-4 p-4 pb-10">
        <div>
          <h1 className="text-2xl font-bold">Quantos BTUs eu preciso?</h1>
          <p className="text-sm text-muted-foreground">Responda sobre cada ambiente e veja na hora o tamanho certo do ar-condicionado.</p>
        </div>

        {comodos.map((c, i) => {
          const r = resultado[i];
          return (
            <section key={i} className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <Input value={c.nome} onChange={(e) => muda(i, { nome: e.target.value })} placeholder={`Ambiente ${i + 1}`}
                  className="h-9 border-0 bg-transparent px-0 text-base font-semibold shadow-none focus-visible:ring-0" aria-label="Nome do ambiente" />
                {comodos.length > 1 && (
                  <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-muted-foreground" onClick={() => setComodos((l) => l.filter((_, k) => k !== i))} title="Remover ambiente">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>

              <div>
                <Label htmlFor={`area-${i}`}>Tamanho do ambiente (m²)</Label>
                <Input id={`area-${i}`} value={c.areaTexto} inputMode="decimal" placeholder="Ex.: 12  ou  4 x 3"
                  onChange={(e) => muda(i, { areaTexto: e.target.value })} className="mt-1 h-11 text-lg" />
                <p className="mt-1 text-xs text-muted-foreground">
                  {lerArea(c.areaTexto) > 0 && /[x*]/i.test(c.areaTexto)
                    ? <>{c.areaTexto.trim()} = <b className="text-foreground">{lerArea(c.areaTexto).toLocaleString("pt-BR")} m²</b></>
                    : "Não sabe? Meça o comprimento e a largura e escreva assim: 4 x 3."}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Pessoas no ambiente</Label>
                  <Contador valor={c.pessoas} min={1} onMuda={(v) => muda(i, { pessoas: v })} />
                </div>
                <div>
                  <Label>Aparelhos ligados</Label>
                  <Contador valor={c.aparelhos} onMuda={(v) => muda(i, { aparelhos: v })} />
                  <p className="mt-1 text-xs text-muted-foreground">TV, computador, geladeira…</p>
                </div>
              </div>

              <div>
                <Label>Sol no ambiente</Label>
                <div className="mt-1 grid grid-cols-3 gap-2">
                  {(Object.keys(SOL) as Sol[]).map((s) => {
                    const Icone = ICONE_SOL[s];
                    return (
                      <button key={s} type="button" onClick={() => muda(i, { sol: s })}
                        className={cn("flex flex-col items-center gap-1 rounded-lg border p-2.5 text-center text-xs transition-colors",
                          c.sol === s ? "border-primary bg-primary/5 text-primary" : "text-muted-foreground hover:bg-muted")}>
                        <Icone className="h-5 w-5" />
                        <span className="font-medium">{SOL[s].rotulo}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{SOL[c.sol].explicacao}</p>
              </div>

              <div className={cn("rounded-xl p-4 text-center", r.btu > 0 ? "bg-sky-500/10" : "bg-muted")}>
                {r.btu > 0 ? (
                  r.indicada ? (
                    <>
                      <p className="text-sm text-muted-foreground">Aparelho indicado</p>
                      <p className="text-3xl font-bold text-sky-700 dark:text-sky-300">{formatarBtu(r.indicada)}</p>
                      <p className="text-xs text-muted-foreground">O ambiente precisa de cerca de {formatarBtu(r.btu)}</p>
                    </>
                  ) : (
                    <>
                      <p className="text-sm text-muted-foreground">O ambiente precisa de cerca de</p>
                      <p className="text-3xl font-bold text-sky-700 dark:text-sky-300">{formatarBtu(r.btu)}</p>
                      <p className="text-xs text-muted-foreground">É mais do que um aparelho comum: o ideal é dividir em mais de um ou fazer uma visita técnica.</p>
                    </>
                  )
                ) : (
                  <p className="text-sm text-muted-foreground">Informe o tamanho do ambiente para ver o resultado.</p>
                )}
              </div>
            </section>
          );
        })}

        <Button variant="outline" className="w-full gap-1.5" onClick={() => setComodos((l) => [...l, { ...COMODO_VAZIO, nome: `Ambiente ${l.length + 1}`, areaTexto: "" }])}>
          <Plus className="h-4 w-4" /> Calcular outro ambiente
        </Button>

        {empresa && (
          <section className="space-y-3 rounded-2xl border border-primary/20 bg-card p-4 text-center sm:p-5">
            <p className="font-semibold">Quer instalar?</p>
            <p className="text-sm text-muted-foreground">
              Peça o orçamento para a {empresa.nome}. O resultado da calculadora já vai junto, é só completar seus dados.
            </p>
            <Button size="lg" className="w-full gap-1.5" disabled={!algumValido} onClick={pedir}>
              Pedir orçamento de instalação <ArrowRight className="h-4 w-4" />
            </Button>
          </section>
        )}

        <p className="text-center text-xs text-muted-foreground">
          Conta aproximada pela regra prática de mercado (600 a 800 BTUs por m², mais pessoas e aparelhos).
          Pé-direito alto, muitas janelas ou cobertura podem pedir mais: na visita técnica o profissional confirma.
        </p>
      </main>
    </div>
  );
}
