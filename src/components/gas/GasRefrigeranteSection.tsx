import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/use-permissions";
import { toast } from "@/hooks/use-toast";
import { logActivity } from "@/lib/activity-log";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { DateInput } from "@/components/ui/date-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader2, Plus, Trash2, Wind } from "@/lib/icons";
import { cn } from "@/lib/utils";
import {
  MOTIVOS_GAS, TIPOS_GAS, fmtKg, lerKg, normalizarTipoGas, rotuloMotivo, rotuloOperacao, type MotivoGas, type Operacao,
} from "@/lib/gasRefrigerante";

type Equip = { id: string; nome: string; codigo: string | null; gas_tipo: string | null };
type Registro = {
  id: string; ativo_id: string; os_id: string | null; data: string; operacao: Operacao; tipo_gas: string;
  quantidade_kg: number; motivo: string; observacao: string | null; registrado_por_nome: string | null;
};

const hoje = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const dataBR = (d: string) => d.slice(0, 10).split("-").reverse().join("/");

/**
 * Registros de gás refrigerante de uma O.S. (osId) ou de um equipamento (ativoId),
 * com o botão para registrar carga ou recolhimento.
 */
export function GasRefrigeranteSection({ osId, ativoId, titulo = "Gás refrigerante", onMudou }: {
  osId?: string; ativoId?: string; titulo?: string; onMudou?: () => void;
}) {
  const { can } = usePermissions();
  const podeEditar = can("painel_os.editar") || can("ativos.editar");
  const [equips, setEquips] = useState<Equip[]>([]);
  const [registros, setRegistros] = useState<Registro[] | null>(null);
  const [aberto, setAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState({ ativo_id: "", operacao: "carga" as Operacao, tipo_gas: "", qtd: "", motivo: "manutencao" as MotivoGas, data: hoje(), observacao: "" });

  const carregar = useCallback(async () => {
    const sb = supabase as any;
    // Equipamentos: o da ficha, ou os da O.S. (principal + vinculados)
    let ids: string[] = [];
    if (ativoId) ids = [ativoId];
    else if (osId) {
      const [{ data: os }, { data: vinc }] = await Promise.all([
        sb.from("ordens_servico").select("ativo_id").eq("id", osId).maybeSingle(),
        sb.from("os_ativos_vinculados").select("ativo_id").eq("os_id", osId),
      ]);
      ids = [os?.ativo_id, ...((vinc || []).map((v: any) => v.ativo_id))].filter(Boolean);
    }
    ids = [...new Set(ids)];
    const { data: eq } = ids.length
      ? await sb.from("ativos").select("id, nome, codigo_identificacao, gas_tipo").in("id", ids)
      : { data: [] };
    setEquips((eq || []).map((e: any) => ({ id: e.id, nome: e.nome, codigo: e.codigo_identificacao, gas_tipo: e.gas_tipo })));
    let q = sb.from("gas_refrigerante").select("*").order("data", { ascending: false }).order("created_at", { ascending: false }).limit(200);
    q = osId ? q.eq("os_id", osId) : q.eq("ativo_id", ativoId);
    const { data } = await q;
    setRegistros(data || []);
  }, [osId, ativoId]);
  useEffect(() => { carregar(); }, [carregar]);

  const nomeEquip = useMemo(() => new Map(equips.map((e) => [e.id, e.codigo ? `${e.nome} (${e.codigo})` : e.nome])), [equips]);
  const motivosDaOperacao = MOTIVOS_GAS.filter((m) => m.operacoes.includes(form.operacao));

  const abrir = () => {
    const primeiro = equips[0];
    setForm({ ativo_id: primeiro?.id || "", operacao: "carga", tipo_gas: primeiro?.gas_tipo || "", qtd: "", motivo: "manutencao", data: hoje(), observacao: "" });
    setAberto(true);
  };

  const salvar = async () => {
    const kg = lerKg(form.qtd);
    const tipo = normalizarTipoGas(form.tipo_gas);
    if (!form.ativo_id) { toast({ title: "Escolha o equipamento", variant: "destructive" }); return; }
    if (tipo.length < 2) { toast({ title: "Informe o tipo de gás", variant: "destructive" }); return; }
    if (kg == null) { toast({ title: "Quantidade inválida", description: "Use kg, por exemplo 0,35.", variant: "destructive" }); return; }
    setSalvando(true);
    const { error } = await (supabase as any).from("gas_refrigerante").insert({
      company_id: null, ativo_id: form.ativo_id, os_id: osId || null, data: form.data || hoje(), operacao: form.operacao,
      tipo_gas: tipo, quantidade_kg: kg, motivo: form.motivo, observacao: form.observacao.trim() || null,
    });
    setSalvando(false);
    if (error) { toast({ title: "Não foi possível registrar", description: error.message, variant: "destructive" }); return; }
    logActivity({ actionType: "criacao", module: "Gás refrigerante", description: `${rotuloOperacao(form.operacao)} de ${fmtKg(kg)} de ${tipo} em ${nomeEquip.get(form.ativo_id) || "equipamento"}` });
    toast({ title: form.operacao === "carga" ? "Carga registrada" : "Recolhimento registrado" });
    setAberto(false);
    carregar();
    onMudou?.();
  };

  const apagar = async (r: Registro) => {
    if (!window.confirm(`Apagar o registro de ${fmtKg(r.quantidade_kg)} de ${r.tipo_gas} de ${dataBR(r.data)}?`)) return;
    const { error } = await (supabase as any).from("gas_refrigerante").delete().eq("id", r.id);
    if (error) { toast({ title: "Não foi possível apagar", description: error.message, variant: "destructive" }); return; }
    carregar();
    onMudou?.();
  };

  const totalCarga = (registros || []).filter((r) => r.operacao === "carga").reduce((s, r) => s + Number(r.quantidade_kg), 0);
  const totalRecolhido = (registros || []).filter((r) => r.operacao === "recolhimento").reduce((s, r) => s + Number(r.quantidade_kg), 0);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground"><Wind className="h-3.5 w-3.5" /> {titulo}</span>
        {podeEditar && (
          <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={abrir} disabled={!equips.length} title={!equips.length ? "Vincule um equipamento à O.S. para registrar o gás" : undefined}>
            <Plus className="h-3.5 w-3.5" /> Registrar gás
          </Button>
        )}
      </div>

      {!registros ? <Skeleton className="h-10 w-full" /> : registros.length === 0 ? (
        <p className="text-sm text-muted-foreground">{osId && !equips.length ? "Sem equipamento vinculado a esta O.S." : "Nenhuma carga ou recolhimento registrado."}</p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">Carregado: <b className="text-foreground">{fmtKg(totalCarga)}</b> · Recolhido: <b className="text-foreground">{fmtKg(totalRecolhido)}</b></p>
          <ul className="divide-y rounded-lg border">
            {registros.map((r) => (
              <li key={r.id} className="flex items-start gap-3 px-3 py-2 text-sm">
                <span className={cn("mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold", r.operacao === "carga" ? "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300")}>
                  {r.operacao === "carga" ? "Carga" : "Recolh."}
                </span>
                <div className="min-w-0 flex-1">
                  <p><b>{fmtKg(r.quantidade_kg)}</b> de {r.tipo_gas} · {rotuloMotivo(r.motivo)}{osId && equips.length > 1 ? ` · ${nomeEquip.get(r.ativo_id) || ""}` : ""}</p>
                  <p className="text-xs text-muted-foreground">{dataBR(r.data)}{r.registrado_por_nome ? ` · ${r.registrado_por_nome}` : ""}{r.observacao ? ` · ${r.observacao}` : ""}</p>
                </div>
                {podeEditar && (
                  <button type="button" onClick={() => apagar(r)} className="shrink-0 text-muted-foreground hover:text-destructive" aria-label="Apagar registro"><Trash2 className="h-4 w-4" /></button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar gás refrigerante</DialogTitle>
            <DialogDescription>Carga é o gás colocado no equipamento; recolhimento é o gás retirado.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {equips.length > 1 && (
              <div className="space-y-1.5">
                <Label>Equipamento</Label>
                <Select value={form.ativo_id} onValueChange={(v) => setForm((f) => ({ ...f, ativo_id: v, tipo_gas: equips.find((e) => e.id === v)?.gas_tipo || f.tipo_gas }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{equips.map((e) => <SelectItem key={e.id} value={e.id}>{nomeEquip.get(e.id)}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              {(["carga", "recolhimento"] as Operacao[]).map((o) => (
                <button key={o} type="button"
                  onClick={() => setForm((f) => ({ ...f, operacao: o, motivo: MOTIVOS_GAS.find((m) => m.valor === f.motivo)?.operacoes.includes(o) ? f.motivo : (o === "carga" ? "manutencao" : "desmontagem") }))}
                  className={cn("rounded-lg border px-3 py-2 text-sm font-medium", form.operacao === o ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted/50")}>
                  {o === "carga" ? "Carga (colocou)" : "Recolhimento (retirou)"}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Tipo de gás</Label>
                <Input list="tipos-gas" value={form.tipo_gas} onChange={(e) => setForm((f) => ({ ...f, tipo_gas: e.target.value }))} placeholder="R-410A" />
                <datalist id="tipos-gas">{TIPOS_GAS.map((t) => <option key={t} value={t} />)}</datalist>
              </div>
              <div className="space-y-1.5">
                <Label>Quantidade (kg)</Label>
                <Input inputMode="decimal" value={form.qtd} onChange={(e) => setForm((f) => ({ ...f, qtd: e.target.value }))} placeholder="0,35" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Motivo</Label>
                <Select value={form.motivo} onValueChange={(v) => setForm((f) => ({ ...f, motivo: v as MotivoGas }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{motivosDaOperacao.map((m) => <SelectItem key={m.valor} value={m.valor}>{m.rotulo}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Data</Label>
                <DateInput value={form.data} onChange={(e) => setForm((f) => ({ ...f, data: e.target.value }))} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Observação</Label>
              <Textarea rows={2} maxLength={500} value={form.observacao} onChange={(e) => setForm((f) => ({ ...f, observacao: e.target.value }))} placeholder="Ex.: vazamento na porca da linha de líquido, corrigido" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAberto(false)}>Cancelar</Button>
            <Button onClick={salvar} disabled={salvando}>{salvando && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Registrar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
