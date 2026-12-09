import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { usePermissions } from "@/hooks/use-permissions";
import { toast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusDot } from "@/components/ui/status-dot";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { FileStack, Loader2, PackageCheck, ShoppingCart } from "@/lib/icons";
import { dataAte, itensParaComprar, quantoComprar, totalEstimado, type ListaCompras as Lista, type Periodo } from "@/lib/listaCompras";

const PERIODOS: { v: Periodo; t: string }[] = [
  { v: "semana", t: "Até o fim desta semana" },
  { v: "proxima", t: "Até o fim da próxima semana" },
  { v: "14", t: "Próximos 14 dias" },
  { v: "30", t: "Próximos 30 dias" },
];
const reais = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const num = (v: number | null | undefined) => (v == null ? "—" : Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 3 }));
const dataBR = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "sem data");
const SEM_MODELO = "__nenhum__";

/** Almoxarifado › Lista de compras: o material das O.S. e preventivas programadas contra o estoque. */
export default function ListaCompras() {
  const { companyId } = useCompany();
  const { can } = usePermissions();
  const navigate = useNavigate();
  const [periodo, setPeriodo] = useState<Periodo>("proxima");
  const [manterMinimo, setManterMinimo] = useState(true);
  const [lista, setLista] = useState<Lista | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [ajustes, setAjustes] = useState<Record<string, number>>({});
  const [modelos, setModelos] = useState<{ id: string; nome: string }[]>([]);
  const [gerando, setGerando] = useState(false);
  const podePedir = can("pedidos_compra.criar");

  const carregar = useCallback(async () => {
    setCarregando(true);
    const { data, error } = await (supabase as any).rpc("lista_compras", { p_ate: dataAte(periodo) });
    if (error) toast({ title: "Erro ao montar a lista", description: error.message, variant: "destructive" });
    setLista(data || null);
    setAjustes({});
    setCarregando(false);
  }, [periodo]);
  useEffect(() => { carregar(); }, [carregar]);

  useEffect(() => {
    if (!companyId) return;
    (supabase as any).rpc("modelos_os_opcoes").then(({ data }: any) => setModelos(((data as any[]) || []).map((m) => ({ id: m.id, nome: m.nome }))));
  }, [companyId]);

  const comprar = useMemo(() => (lista ? itensParaComprar(lista.itens, manterMinimo, ajustes) : []), [lista, manterMinimo, ajustes]);
  const total = totalEstimado(comprar);

  const usarModelo = async (titulo: string, modelo: string) => {
    const { error } = await (supabase as any).rpc("definir_modelo_preventiva", { p_titulo: titulo, p_modelo: modelo === SEM_MODELO ? null : modelo });
    if (error) { toast({ title: "Não foi possível salvar", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Modelo definido", description: `As preventivas "${titulo}" passam a usar os materiais desse modelo.` });
    carregar();
  };

  const gerarPedido = async () => {
    if (!companyId || !comprar.length) return;
    setGerando(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: perfil } = await (supabase as any).from("profiles").select("id").eq("user_id", user?.id).maybeSingle();
      const { data: numData } = await (supabase as any).rpc("next_pedido_numero", { p_company_id: companyId });
      const numero = Array.isArray(numData) ? numData[0] : numData;
      const { data: pedido, error } = await (supabase as any).from("pedidos_compra").insert({
        company_id: companyId, numero, solicitante_id: perfil?.id || null, status: "pendente",
        prazo: lista?.ate || null,
        observacoes: `Gerado pela Lista de compras (${PERIODOS.find((p) => p.v === periodo)?.t.toLowerCase()}, até ${dataBR(lista?.ate || null)}).`,
        updated_at: new Date().toISOString(),
      }).select("id").single();
      if (error) throw error;
      const { error: eItens } = await (supabase as any).from("pedidos_compra_itens").insert(comprar.map((i) => ({
        pedido_id: pedido.id, material_id: i.material_id, nome_material: i.nome, quantidade: i.comprar, unidade: i.unidade || "un",
        observacoes: i.origens.slice(0, 3).map((o) => o.codigo).filter(Boolean).join(", ") || null,
      })));
      if (eItens) throw eItens;
      toast({ title: `Pedido ${numero} criado`, description: `${comprar.length} itens, ${reais(total)} estimados.` });
      navigate("/pedidos-compra");
    } catch (e: any) {
      toast({ title: "Não foi possível criar o pedido", description: e?.message || String(e), variant: "destructive" });
    } finally {
      setGerando(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={["Almoxarifado", "Lista de compras"]}
        title="Lista de compras"
        description="O material que as O.S. e preventivas programadas vão usar, comparado com o estoque e com o que já foi pedido. Mostra só o que falta comprar."
        actions={podePedir ? (
          <Button className="gap-1.5" disabled={!comprar.length || gerando} onClick={gerarPedido}>
            {gerando ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShoppingCart className="h-4 w-4" />} Gerar pedido de compra
          </Button>
        ) : undefined}
      />

      <div className="flex flex-wrap items-center gap-4">
        <Select value={periodo} onValueChange={(v) => setPeriodo(v as Periodo)}>
          <SelectTrigger className="w-[240px]"><SelectValue /></SelectTrigger>
          <SelectContent>{PERIODOS.map((p) => <SelectItem key={p.v} value={p.v}>{p.t}</SelectItem>)}</SelectContent>
        </Select>
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={manterMinimo} onCheckedChange={setManterMinimo} /> Manter o estoque mínimo
        </label>
        {lista && <span className="text-xs text-muted-foreground">Inclui {lista.os} O.S. e {lista.preventivas} preventivas abertas com data até {dataBR(lista.ate)} (as atrasadas também).</span>}
      </div>

      {carregando || !lista ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : (
        <>
          {lista.preventivas_sem_modelo.length > 0 && (
            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-center gap-2 text-sm font-semibold"><FileStack className="h-4 w-4 text-primary" /> Preventivas sem materiais definidos ({lista.preventivas_sem_modelo.length})</div>
              <p className="mt-0.5 text-xs text-muted-foreground">Escolha o Modelo de O.S. de cada uma para os materiais entrarem na lista. Vale para todas as preventivas com o mesmo título, inclusive as próximas.</p>
              <div className="mt-3 space-y-2">
                {lista.preventivas_sem_modelo.map((p) => (
                  <div key={p.titulo} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1 truncate">{p.titulo} <span className="text-xs text-muted-foreground">· {p.qtd}× · próxima {dataBR(p.proxima)}</span></span>
                    {modelos.length > 0 ? (
                      <Select value={SEM_MODELO} onValueChange={(v) => usarModelo(p.titulo, v)}>
                        <SelectTrigger className="h-8 w-[240px] text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value={SEM_MODELO}>Sem materiais</SelectItem>
                          {modelos.map((m) => <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    ) : <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => navigate("/modelos-os")}>Criar Modelos de O.S.</Button>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {lista.itens.length === 0 ? (
            <EmptyState icon={PackageCheck} title="Nenhum material previsto" description="As O.S. do período ainda não têm materiais lançados. Lance os materiais nas O.S. (ou use Modelos de O.S.) para a lista aparecer aqui." />
          ) : (
            <div className="overflow-x-auto rounded-xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Material</TableHead>
                    <TableHead className="text-right">Vai precisar</TableHead>
                    <TableHead className="text-right">Em estoque</TableHead>
                    <TableHead className="text-right">Mínimo</TableHead>
                    <TableHead className="text-right">Já pedido</TableHead>
                    <TableHead className="w-[120px] text-right">Comprar</TableHead>
                    <TableHead className="text-right">Valor estimado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lista.itens.map((i) => {
                    const chave = i.material_id || `nome:${i.nome.toLowerCase()}`;
                    const sugerido = quantoComprar(i, manterMinimo);
                    const qtd = ajustes[chave] ?? sugerido;
                    return (
                      <TableRow key={chave} className={qtd > 0 ? "" : "opacity-60"}>
                        <TableCell>
                          <div className="font-medium">{i.nome}</div>
                          <div className="text-xs text-muted-foreground">
                            {i.codigo ? `${i.codigo} · ` : ""}{i.material_id ? (i.fornecedor || "") : "sem cadastro no estoque"}
                            <Popover>
                              <PopoverTrigger asChild><button type="button" className="ml-1 text-primary hover:underline">{i.origens.length} {i.origens.length === 1 ? "serviço" : "serviços"}</button></PopoverTrigger>
                              <PopoverContent className="w-80 p-2 text-xs">
                                {i.origens.map((o, k) => (
                                  <div key={k} className="flex gap-2 rounded px-1.5 py-1 hover:bg-muted">
                                    <span className="font-medium">{o.codigo || (o.tipo === "os" ? "O.S." : "Preventiva")}</span>
                                    <span className="min-w-0 flex-1 truncate text-muted-foreground">{o.titulo}</span>
                                    <span className="shrink-0">{num(o.qtd)} · {dataBR(o.data)}</span>
                                  </div>
                                ))}
                              </PopoverContent>
                            </Popover>
                          </div>
                        </TableCell>
                        <TableCell className="text-right">{num(i.necessario)} {i.unidade}</TableCell>
                        <TableCell className="text-right">{i.material_id ? num(i.em_estoque ?? 0) : "—"}</TableCell>
                        <TableCell className="text-right">{i.material_id ? num(i.minimo) : "—"}</TableCell>
                        <TableCell className="text-right">{i.ja_pedido ? num(i.ja_pedido) : "—"}</TableCell>
                        <TableCell className="text-right">
                          <Input type="number" min={0} step="any" className="ml-auto h-8 w-[100px] text-right" aria-label={`Comprar ${i.nome}`}
                            value={qtd} onChange={(e) => setAjustes((a) => ({ ...a, [chave]: Math.max(0, Number(e.target.value) || 0) }))} />
                        </TableCell>
                        <TableCell className="text-right">{qtd > 0 && i.valor_unitario ? reais(qtd * i.valor_unitario) : "—"}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-sm">
                {comprar.length ? (
                  <StatusDot tone="atencao">{comprar.length} {comprar.length === 1 ? "item" : "itens"} para comprar</StatusDot>
                ) : <StatusDot tone="sucesso">O estoque e os pedidos em andamento cobrem o período</StatusDot>}
                <span>Total estimado: <b>{reais(total)}</b></span>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
