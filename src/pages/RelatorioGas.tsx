import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import * as XLSX from "xlsx";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FileSpreadsheet, TriangleAlert, Wind } from "@/lib/icons";
import { fmtKg, rotuloMotivo, rotuloOperacao } from "@/lib/gasRefrigerante";
import { cn } from "@/lib/utils";

type PorTipo = { tipo: string; carga_kg: number; recolhido_kg: number; registros: number };
type Equip = {
  ativo_id: string; nome: string; codigo: string | null; unidade: string | null; gas_tipo: string | null; carga_nominal_kg: number | null;
  carga_kg: number; recolhido_kg: number; registros: number; ultimo: string | null;
  recargas_vazamento_12m: number; recarga_12m_kg: number; pct_nominal_12m: number | null; alerta: boolean;
};
type Reg = { id: string; data: string; ativo: string; ativo_codigo: string | null; os: string | null; operacao: string; tipo_gas: string; quantidade_kg: number; motivo: string; observacao: string | null; por: string | null };
type Resumo = { por_tipo: PorTipo[]; equipamentos: Equip[]; registros: Reg[] };

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dataBR = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");

const PERIODOS: { valor: string; rotulo: string; faixa: () => [string, string] }[] = [
  { valor: "mes", rotulo: "Este mês", faixa: () => { const h = new Date(); return [iso(new Date(h.getFullYear(), h.getMonth(), 1)), iso(h)]; } },
  { valor: "mes_passado", rotulo: "Mês passado", faixa: () => { const h = new Date(); return [iso(new Date(h.getFullYear(), h.getMonth() - 1, 1)), iso(new Date(h.getFullYear(), h.getMonth(), 0))]; } },
  { valor: "3m", rotulo: "Últimos 3 meses", faixa: () => { const h = new Date(); return [iso(new Date(h.getFullYear(), h.getMonth() - 2, 1)), iso(h)]; } },
  { valor: "12m", rotulo: "Últimos 12 meses", faixa: () => { const h = new Date(); return [iso(new Date(h.getFullYear() - 1, h.getMonth(), h.getDate() + 1)), iso(h)]; } },
  { valor: "ano", rotulo: "Este ano", faixa: () => { const h = new Date(); return [iso(new Date(h.getFullYear(), 0, 1)), iso(h)]; } },
];

/** Relatório de gás refrigerante: quanto foi carregado e recolhido, por tipo e por equipamento, e onde há vazamento recorrente. */
export default function RelatorioGas() {
  const [periodo, setPeriodo] = useState("12m");
  const [dados, setDados] = useState<Resumo | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ini, fim] = useMemo(() => PERIODOS.find((p) => p.valor === periodo)!.faixa(), [periodo]);

  useEffect(() => {
    let vivo = true;
    setDados(null); setErro(null);
    (supabase as any).rpc("gas_refrigerante_resumo", { p_ini: ini, p_fim: fim }).then(({ data, error }: any) => {
      if (!vivo) return;
      if (error) setErro(error.message); else setDados(data);
    });
    return () => { vivo = false; };
  }, [ini, fim]);

  const totalCarga = (dados?.por_tipo || []).reduce((s, t) => s + Number(t.carga_kg), 0);
  const totalRecolhido = (dados?.por_tipo || []).reduce((s, t) => s + Number(t.recolhido_kg), 0);
  const alertas = (dados?.equipamentos || []).filter((e) => e.alerta);

  const exportar = () => {
    if (!dados) return;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dados.por_tipo.map((t) => ({
      "Tipo de gás": t.tipo, "Carregado (kg)": Number(t.carga_kg), "Recolhido (kg)": Number(t.recolhido_kg), Registros: t.registros,
    }))), "Por tipo de gás");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dados.equipamentos.map((e) => ({
      Equipamento: e.nome, Código: e.codigo || "", Unidade: e.unidade || "", "Gás": e.gas_tipo || "", "Carga nominal (kg)": e.carga_nominal_kg ?? "",
      "Carregado no período (kg)": Number(e.carga_kg), "Recolhido no período (kg)": Number(e.recolhido_kg),
      "Recargas por vazamento (12 meses)": e.recargas_vazamento_12m, "Recarregado em 12 meses (kg)": Number(e.recarga_12m_kg),
      "% da carga nominal (12 meses)": e.pct_nominal_12m ?? "", "Vazamento recorrente": e.alerta ? "Sim" : "Não",
    }))), "Por equipamento");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dados.registros.map((r) => ({
      Data: dataBR(r.data), Equipamento: r.ativo, Código: r.ativo_codigo || "", "O.S.": r.os || "", Operação: rotuloOperacao(r.operacao),
      "Tipo de gás": r.tipo_gas, "Quantidade (kg)": Number(r.quantidade_kg), Motivo: rotuloMotivo(r.motivo), Observação: r.observacao || "", "Registrado por": r.por || "",
    }))), "Registros");
    XLSX.writeFile(wb, `gas-refrigerante-${ini}-a-${fim}.xlsx`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gás refrigerante"
        description="Quanto gás foi colocado e retirado dos equipamentos, por tipo e por equipamento, e onde há sinal de vazamento recorrente. Registre as cargas nos detalhes da O.S. ou na ficha do equipamento (aba Gás)."
        actions={
          <div className="flex flex-wrap gap-2">
            <Select value={periodo} onValueChange={setPeriodo}>
              <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>{PERIODOS.map((p) => <SelectItem key={p.valor} value={p.valor}>{p.rotulo}</SelectItem>)}</SelectContent>
            </Select>
            <Button variant="outline" className="gap-1.5" disabled={!dados?.registros.length} onClick={exportar}><FileSpreadsheet className="h-4 w-4" /> Excel</Button>
          </div>
        }
      />

      {erro && <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{erro}</p>}

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { r: "Gás carregado", v: dados ? fmtKg(totalCarga) : null, n: `${dataBR(ini)} a ${dataBR(fim)}` },
          { r: "Gás recolhido", v: dados ? fmtKg(totalRecolhido) : null, n: "retirado dos equipamentos" },
          { r: "Vazamento recorrente", v: dados ? String(alertas.length) : null, n: alertas.length === 1 ? "equipamento nos últimos 12 meses" : "equipamentos nos últimos 12 meses" },
        ].map((c) => (
          <div key={c.r} className="rounded-xl border bg-card p-4">
            <p className="text-sm text-muted-foreground">{c.r}</p>
            {c.v == null ? <Skeleton className="mt-2 h-7 w-20" /> : <p className={cn("mt-1 text-2xl font-semibold tabular-nums", c.r.startsWith("Vaz") && alertas.length > 0 && "text-amber-700 dark:text-amber-400")}>{c.v}</p>}
            <p className="text-xs text-muted-foreground">{c.n}</p>
          </div>
        ))}
      </div>

      {dados && dados.por_tipo.length > 0 && (
        <section className="rounded-xl border bg-card p-5">
          <h2 className="mb-3 font-semibold">Por tipo de gás</h2>
          <div className="space-y-2.5">
            {dados.por_tipo.map((t) => {
              const max = Math.max(...dados.por_tipo.map((x) => Number(x.carga_kg) + Number(x.recolhido_kg)), 0.001);
              return (
                <div key={t.tipo} className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-3 text-sm">
                  <span className="font-medium">{t.tipo}</span>
                  <div className="flex h-3 overflow-hidden rounded-full bg-muted">
                    <div className="bg-sky-500" style={{ width: `${(Number(t.carga_kg) / max) * 100}%` }} />
                    <div className="bg-emerald-500" style={{ width: `${(Number(t.recolhido_kg) / max) * 100}%` }} />
                  </div>
                  <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">{fmtKg(t.carga_kg)} carregado · {fmtKg(t.recolhido_kg)} recolhido</span>
                </div>
              );
            })}
          </div>
          <p className="mt-3 flex gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-sky-500" /> Carga</span><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-emerald-500" /> Recolhimento</span></p>
        </section>
      )}

      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="border-b px-5 py-3"><h2 className="font-semibold">Por equipamento</h2></div>
        {!dados ? <div className="space-y-2 p-4"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
          : dados.equipamentos.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-5 py-10 text-center text-sm text-muted-foreground">
              <Wind className="h-6 w-6" />
              Nenhuma carga ou recolhimento registrado neste período.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Equipamento</TableHead>
                    <TableHead>Gás</TableHead>
                    <TableHead className="text-right">Carregado</TableHead>
                    <TableHead className="text-right">Recolhido</TableHead>
                    <TableHead className="text-right">Últimos 12 meses</TableHead>
                    <TableHead>Situação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dados.equipamentos.map((e) => (
                    <TableRow key={e.ativo_id}>
                      <TableCell>
                        <Link to={`/ativos/${e.ativo_id}`} className="font-medium hover:underline">{e.nome}</Link>
                        <div className="text-xs text-muted-foreground">{[e.codigo, e.unidade].filter(Boolean).join(" · ") || "—"}</div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{e.gas_tipo || "—"}{e.carga_nominal_kg ? <div className="text-xs text-muted-foreground">carga {fmtKg(e.carga_nominal_kg)}</div> : null}</TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">{fmtKg(e.carga_kg)}</TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">{fmtKg(e.recolhido_kg)}</TableCell>
                      <TableCell className="whitespace-nowrap text-right text-xs tabular-nums">
                        {fmtKg(e.recarga_12m_kg)} recarregado{e.pct_nominal_12m != null ? ` (${e.pct_nominal_12m.toLocaleString("pt-BR")}%)` : ""}
                        <div className="text-muted-foreground">{e.recargas_vazamento_12m} por vazamento</div>
                      </TableCell>
                      <TableCell>
                        {e.alerta
                          ? <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200"><TriangleAlert className="h-3 w-3" /> Vazamento recorrente</span>
                          : <span className="text-xs text-muted-foreground">Normal</span>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        <p className="border-t px-5 py-2.5 text-xs text-muted-foreground">
          Vazamento recorrente: 2 ou mais recargas por vazamento em 12 meses, ou recargas que somam 20% ou mais da carga nominal do equipamento (preencha a carga na aba Gás da ficha).
        </p>
      </section>

      {dados && dados.registros.length > 0 && (
        <section className="overflow-hidden rounded-xl border bg-card">
          <div className="border-b px-5 py-3"><h2 className="font-semibold">Registros do período ({dados.registros.length})</h2></div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead><TableHead>Equipamento</TableHead><TableHead>O.S.</TableHead><TableHead>Operação</TableHead>
                  <TableHead className="text-right">Quantidade</TableHead><TableHead>Motivo</TableHead><TableHead>Por</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dados.registros.slice(0, 200).map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap">{dataBR(r.data)}</TableCell>
                    <TableCell>{r.ativo}</TableCell>
                    <TableCell className="whitespace-nowrap">{r.os || "—"}</TableCell>
                    <TableCell>{rotuloOperacao(r.operacao)}</TableCell>
                    <TableCell className="whitespace-nowrap text-right tabular-nums">{fmtKg(r.quantidade_kg)} {r.tipo_gas}</TableCell>
                    <TableCell>{rotuloMotivo(r.motivo)}</TableCell>
                    <TableCell className="text-muted-foreground">{r.por || "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {dados.registros.length > 200 && <p className="border-t px-5 py-2.5 text-xs text-muted-foreground">Mostrando os 200 mais recentes. O Excel traz todos.</p>}
        </section>
      )}
    </div>
  );
}
