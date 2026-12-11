import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/use-permissions";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, TriangleAlert } from "@/lib/icons";
import { TIPOS_GAS, fmtKg, lerKg, normalizarTipoGas, vazamentoRecorrente } from "@/lib/gasRefrigerante";
import { GasRefrigeranteSection } from "./GasRefrigeranteSection";

/** Aba "Gás" da ficha do equipamento: tipo de gás, carga nominal, alerta de vazamento e histórico */
export function GasDoEquipamento({ ativoId }: { ativoId: string }) {
  const { can } = usePermissions();
  const podeEditar = can("ativos.editar");
  const [tipo, setTipo] = useState("");
  const [carga, setCarga] = useState("");
  const [salvo, setSalvo] = useState<{ tipo: string; carga: number | null }>({ tipo: "", carga: null });
  const [salvando, setSalvando] = useState(false);
  const [doze, setDoze] = useState<{ vazamentos: number; recargaKg: number } | null>(null);

  const carregar = useCallback(async () => {
    const sb = supabase as any;
    const desde = new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);
    const [{ data: a }, { data: regs }] = await Promise.all([
      sb.from("ativos").select("gas_tipo, gas_carga_kg").eq("id", ativoId).maybeSingle(),
      sb.from("gas_refrigerante").select("motivo, quantidade_kg").eq("ativo_id", ativoId).eq("operacao", "carga").gt("data", desde),
    ]);
    setSalvo({ tipo: a?.gas_tipo || "", carga: a?.gas_carga_kg ?? null });
    setTipo(a?.gas_tipo || "");
    setCarga(a?.gas_carga_kg != null ? String(a.gas_carga_kg).replace(".", ",") : "");
    const lista = (regs || []) as { motivo: string; quantidade_kg: number }[];
    setDoze({
      vazamentos: lista.filter((r) => r.motivo === "vazamento").length,
      recargaKg: lista.filter((r) => r.motivo !== "instalacao").reduce((s, r) => s + Number(r.quantidade_kg), 0),
    });
  }, [ativoId]);
  useEffect(() => { carregar(); }, [carregar]);

  const salvar = async () => {
    const kg = carga.trim() ? lerKg(carga) : null;
    if (carga.trim() && kg == null) { toast({ title: "Carga nominal inválida", description: "Use kg, por exemplo 1,8.", variant: "destructive" }); return; }
    setSalvando(true);
    const { error } = await (supabase as any).from("ativos").update({ gas_tipo: tipo.trim() ? normalizarTipoGas(tipo) : null, gas_carga_kg: kg }).eq("id", ativoId);
    setSalvando(false);
    if (error) { toast({ title: "Não foi possível salvar", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Dados do gás salvos" });
    carregar();
  };

  const alterado = normalizarTipoGas(tipo) !== normalizarTipoGas(salvo.tipo) || (carga.trim() ? lerKg(carga) : null) !== salvo.carga;
  const alerta = doze && vazamentoRecorrente(doze.vazamentos, doze.recargaKg, salvo.carga);

  return (
    <div className="space-y-4">
      {alerta && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <b>Vazamento recorrente.</b> Nos últimos 12 meses: {doze!.vazamentos} {doze!.vazamentos === 1 ? "recarga" : "recargas"} por vazamento e {fmtKg(doze!.recargaKg)} recarregados
            {salvo.carga ? ` (${Math.round((doze!.recargaKg / salvo.carga) * 100)}% da carga do equipamento)` : ""}. Vale procurar o ponto de vazamento antes da próxima recarga.
          </span>
        </div>
      )}
      <Card><CardContent className="space-y-3 pt-5">
        <h3 className="text-sm font-semibold">Gás do equipamento</h3>
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label>Tipo de gás</Label>
            <Input list="tipos-gas-equip" value={tipo} disabled={!podeEditar} onChange={(e) => setTipo(e.target.value)} placeholder="R-410A" />
            <datalist id="tipos-gas-equip">{TIPOS_GAS.map((t) => <option key={t} value={t} />)}</datalist>
          </div>
          <div className="space-y-1.5">
            <Label>Carga nominal (kg)</Label>
            <Input inputMode="decimal" value={carga} disabled={!podeEditar} onChange={(e) => setCarga(e.target.value)} placeholder="Está na plaqueta" />
          </div>
          {podeEditar && <Button onClick={salvar} disabled={!alterado || salvando}>{salvando && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Salvar</Button>}
        </div>
        <p className="text-xs text-muted-foreground">Com a carga nominal, o Atlas avisa quando as recargas de 12 meses passam de 20% da carga. Sem ela, avisa a partir de 2 recargas por vazamento.</p>
      </CardContent></Card>
      <Card><CardContent className="pt-5">
        <GasRefrigeranteSection ativoId={ativoId} titulo="Cargas e recolhimentos" onMudou={carregar} />
      </CardContent></Card>
    </div>
  );
}
