import { useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { XLSX as XLSXEstilo, estilizarPlanilha, exportarExcel } from "@/lib/docStyle";
import { logActivity } from "@/lib/activity-log";
import {
  AlertTriangle, ArrowLeft, CheckCircle2, Download, FileSpreadsheet, Loader2, Upload, XCircle,
} from "@/lib/icons";
import {
  CAMPOS_ATIVO, analisarPlanilha, emLotes, normalizar,
  type LinhaAnalisada, type ResultadoAnalise, type UnidadeExistente,
} from "@/lib/importarAtivos";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Chamado ao terminar uma importação com pelo menos um equipamento gravado */
  onConcluido: () => void;
};

type Etapa = "arquivo" | "revisao" | "gravando" | "fim";
type Falha = { linha: number; nome: string; motivo: string };

const ACAO_LABEL: Record<LinhaAnalisada["acao"], string> = {
  novo: "Novo",
  atualizar: "Atualizar",
  erro: "Com erro",
};

export function ImportarAtivos({ open, onOpenChange, onConcluido }: Props) {
  const [etapa, setEtapa] = useState<Etapa>("arquivo");
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [unidades, setUnidades] = useState<UnidadeExistente[]>([]);
  const [codigos, setCodigos] = useState<Map<string, string>>(new Map());
  const [pavimentos, setPavimentos] = useState<{ nome: string; bloco_id: string | null }[]>([]);
  const [ativosAtuais, setAtivosAtuais] = useState<Record<string, unknown>[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [arquivo, setArquivo] = useState<string>("");
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [criarUnidades, setCriarUnidades] = useState(true);
  const [filtro, setFiltro] = useState<"todos" | "erro" | "novo" | "atualizar">("todos");
  const [progresso, setProgresso] = useState(0);
  const [falhas, setFalhas] = useState<Falha[]>([]);
  const [gravados, setGravados] = useState({ novos: 0, atualizados: 0, unidades: 0 });
  const inputRef = useRef<HTMLInputElement>(null);

  // Carrega o que já existe na empresa sempre que a janela abre
  useEffect(() => {
    if (!open) return;
    setEtapa("arquivo"); setRows([]); setArquivo(""); setFalhas([]); setProgresso(0); setFiltro("todos");
    (async () => {
      setCarregando(true);
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const { data: prof } = await (supabase as any).from("profiles").select("company_id").eq("user_id", user.id).single();
        const cid = prof?.company_id as string | undefined;
        if (!cid) return;
        setCompanyId(cid);
        const [b, a, p] = await Promise.all([
          (supabase as any).from("blocos").select("id, nome, codigo").eq("company_id", cid),
          (supabase as any).from("ativos").select("*").eq("company_id", cid),
          (supabase as any).from("pavimentos").select("nome, bloco_id").eq("company_id", cid),
        ]);
        setUnidades(b.data || []);
        setPavimentos(p.data || []);
        const lista = (a.data || []) as any[];
        const mapa = new Map<string, string>();
        for (const x of lista) if (x.codigo_identificacao) mapa.set(String(x.codigo_identificacao).toLowerCase(), x.id);
        setCodigos(mapa);
        setAtivosAtuais(lista.filter((x) => x.status !== "inativo"));
      } finally {
        setCarregando(false);
      }
    })();
  }, [open]);

  const analise: ResultadoAnalise | null = useMemo(
    () => (rows.length ? analisarPlanilha(rows, { unidades, codigosExistentes: codigos, criarUnidades }) : null),
    [rows, unidades, codigos, criarUnidades],
  );

  const linhasFiltradas = useMemo(() => {
    if (!analise) return [];
    return filtro === "todos" ? analise.linhas : analise.linhas.filter((l) => l.acao === filtro);
  }, [analise, filtro]);

  const nomeUnidade = (id: unknown) => unidades.find((u) => u.id === id)?.nome || "";

  /** Planilha modelo: aba para preencher, aba de instruções e aba com as unidades cadastradas */
  const baixarModelo = (comAtuais: boolean) => {
    const titulos = CAMPOS_ATIVO.map((c) => (c.obrigatorio ? `${c.titulo} *` : c.titulo));
    const linhas: unknown[][] = comAtuais
      ? ativosAtuais.map((a) => CAMPOS_ATIVO.map((c) => {
          if (c.campo === "bloco") return nomeUnidade(a.bloco_id);
          if (c.campo === "status") return a.status === "manutenção" ? "Manutenção" : a.status === "inativo" ? "Inativo" : "Ativo";
          if (c.campo === "data_instalacao" && a.data_instalacao) {
            const [y, m, d] = String(a.data_instalacao).split("-");
            return `${d}/${m}/${y}`;
          }
          return a[c.campo] ?? "";
        }))
      : [CAMPOS_ATIVO.map((c) => c.exemplo)];

    const wb = XLSXEstilo.utils.book_new();
    const ws = XLSXEstilo.utils.aoa_to_sheet([titulos, ...linhas]);
    estilizarPlanilha(ws, 0);
    ws["!cols"] = titulos.map((t) => ({ wch: Math.max(t.length + 4, 14) }));
    XLSXEstilo.utils.book_append_sheet(wb, ws, "Equipamentos");

    const instr = XLSXEstilo.utils.aoa_to_sheet([
      ["Coluna", "O que preencher", "Exemplo"],
      ...CAMPOS_ATIVO.map((c) => [c.obrigatorio ? `${c.titulo} *` : c.titulo, c.ajuda || "Opcional.", c.exemplo]),
      [],
      ["Dicas", "Uma linha por equipamento. Pode apagar as colunas que não usar. Linhas vazias são ignoradas.", ""],
      ["", "Se o Código já existir no sistema, a linha atualiza o equipamento (só os campos preenchidos).", ""],
      ["", "Antes de gravar, o sistema mostra o que vai acontecer em cada linha.", ""],
    ]);
    estilizarPlanilha(instr, 0);
    instr["!cols"] = [{ wch: 26 }, { wch: 80 }, { wch: 26 }];
    XLSXEstilo.utils.book_append_sheet(wb, instr, "Instruções");

    const un = XLSXEstilo.utils.aoa_to_sheet([
      ["Unidade", "Código"],
      ...(unidades.length ? unidades.map((u) => [u.nome || "", u.codigo || ""]) : [["(nenhuma cadastrada)", ""]]),
    ]);
    estilizarPlanilha(un, 0);
    XLSXEstilo.utils.book_append_sheet(wb, un, "Unidades cadastradas");

    XLSXEstilo.writeFile(wb, comAtuais ? "equipamentos_atuais.xlsx" : "modelo_equipamentos.xlsx");
  };

  const lerArquivo = (file: File) => {
    setArquivo(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const wb = XLSX.read(new Uint8Array(ev.target?.result as ArrayBuffer), { type: "array", cellDates: true });
        // Usa a aba "Equipamentos" do modelo, se existir; senão a primeira
        const nomeAba = wb.SheetNames.find((n) => normalizar(n) === "equipamentos") || wb.SheetNames[0];
        const dados = XLSX.utils.sheet_to_json(wb.Sheets[nomeAba], { defval: "", raw: true }) as Record<string, unknown>[];
        if (!dados.length) {
          toast({ title: "Planilha vazia", description: "Não encontrei nenhuma linha abaixo do cabeçalho.", variant: "destructive" });
          return;
        }
        if (dados.length > 5000) {
          toast({ title: "Planilha muito grande", description: "Importe no máximo 5.000 linhas por vez.", variant: "destructive" });
          return;
        }
        setRows(dados);
        setEtapa("revisao");
      } catch {
        toast({ title: "Não consegui ler o arquivo", description: "Envie um arquivo .xlsx, .xls ou .csv.", variant: "destructive" });
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const gravar = async () => {
    if (!analise || !companyId) return;
    const validas = analise.linhas.filter((l) => l.acao !== "erro");
    if (!validas.length) return;
    setEtapa("gravando");
    setProgresso(0);
    const erros: Falha[] = [];
    let novos = 0, atualizados = 0, unidadesCriadas = 0;
    const total = validas.length + (analise.unidadesNovas.length ? 1 : 0);
    let feitos = 0;
    const avancar = (n: number) => { feitos += n; setProgresso(Math.round((feitos / total) * 100)); };

    // 1. Unidades que ainda não existem
    const idDaUnidadeNova = new Map<string, string>();
    if (analise.unidadesNovas.length) {
      const { data, error } = await (supabase as any).from("blocos")
        .insert(analise.unidadesNovas.map((nome) => ({ company_id: companyId, nome, status: "Ativo" })))
        .select("id, nome");
      if (!error) {
        for (const u of data || []) idDaUnidadeNova.set(normalizar(u.nome), u.id);
        unidadesCriadas = (data || []).length;
      }
      avancar(1);
    }

    const montar = (l: LinhaAnalisada) => {
      const payload: Record<string, unknown> = { ...l.dados };
      if (l.unidadeNova) {
        const id = idDaUnidadeNova.get(normalizar(l.unidadeNova));
        if (id) payload.bloco_id = id;
      }
      return payload;
    };

    // 2. Pavimentos novos (o cadastro de pavimentos alimenta a lista do formulário)
    const conhecidos = new Set(pavimentos.map((p) => `${p.bloco_id || ""}|${normalizar(p.nome)}`));
    const pavNovos = new Map<string, { company_id: string; bloco_id: string | null; nome: string }>();
    for (const l of validas) {
      const p = montar(l);
      const nome = String(p.area_pavimento || "").trim();
      if (!nome) continue;
      const chave = `${p.bloco_id || ""}|${normalizar(nome)}`;
      if (!conhecidos.has(chave) && !pavNovos.has(chave)) pavNovos.set(chave, { company_id: companyId, bloco_id: (p.bloco_id as string) || null, nome });
    }
    if (pavNovos.size) await (supabase as any).from("pavimentos").insert(Array.from(pavNovos.values()));

    // 3. Equipamentos novos, em lotes de 50
    for (const lote of emLotes(validas.filter((l) => l.acao === "novo"), 50)) {
      const { error } = await (supabase as any).from("ativos").insert(lote.map((l) => ({ ...montar(l), company_id: companyId })));
      if (!error) { novos += lote.length; avancar(lote.length); continue; }
      // Se o lote falhar, tenta um por um para achar a linha com problema
      for (const l of lote) {
        const r = await (supabase as any).from("ativos").insert({ ...montar(l), company_id: companyId });
        if (r.error) erros.push({ linha: l.linha, nome: l.nome, motivo: traduzirErro(r.error.message) });
        else novos++;
        avancar(1);
      }
    }

    // 4. Atualizações, 10 de cada vez
    for (const lote of emLotes(validas.filter((l) => l.acao === "atualizar"), 10)) {
      const res = await Promise.all(lote.map((l) =>
        (supabase as any).from("ativos").update(montar(l)).eq("id", l.ativoId).eq("company_id", companyId)));
      res.forEach((r: any, i: number) => {
        if (r.error) erros.push({ linha: lote[i].linha, nome: lote[i].nome, motivo: traduzirErro(r.error.message) });
        else atualizados++;
      });
      avancar(lote.length);
    }

    setFalhas(erros);
    setGravados({ novos, atualizados, unidades: unidadesCriadas });
    setProgresso(100);
    setEtapa("fim");
    if (novos + atualizados > 0) {
      logActivity({
        actionType: "criacao",
        module: "Ativos",
        description: `Importação por planilha (${arquivo}): ${novos} novo(s), ${atualizados} atualizado(s)${unidadesCriadas ? `, ${unidadesCriadas} unidade(s) cadastrada(s)` : ""}`,
      });
      onConcluido();
    }
  };

  const baixarRelatorio = () => {
    if (!analise) return;
    const falhaPorLinha = new Map(falhas.map((f) => [f.linha, f.motivo]));
    exportarExcel(`importacao_equipamentos_${new Date().toISOString().slice(0, 10)}`, [{
      nome: "Resultado",
      titulo: "Importação de equipamentos",
      subtitulo: arquivo,
      linhas: analise.linhas.map((l) => {
        const falhou = falhaPorLinha.get(l.linha);
        return {
          Linha: l.linha,
          Equipamento: l.nome,
          Código: l.codigo || "",
          Resultado: etapa === "fim"
            ? (l.acao === "erro" || falhou ? "Não importado" : l.acao === "novo" ? "Cadastrado" : "Atualizado")
            : ACAO_LABEL[l.acao],
          Motivo: [...l.problemas, falhou].filter(Boolean).join("; "),
        };
      }),
    }]);
  };

  const fechar = (v: boolean) => { if (etapa !== "gravando") onOpenChange(v); };

  return (
    <Dialog open={open} onOpenChange={fechar}>
      <DialogContent className="sm:max-w-[860px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><FileSpreadsheet className="h-5 w-5 text-primary" /> Importar equipamentos por planilha</DialogTitle>
          <DialogDescription>
            {etapa === "arquivo" && "Cadastre ou atualize muitos equipamentos de uma vez. Nada é gravado antes da revisão."}
            {etapa === "revisao" && `Revise o que vai acontecer com cada linha de ${arquivo}.`}
            {etapa === "gravando" && "Gravando… não feche esta janela."}
            {etapa === "fim" && "Importação concluída."}
          </DialogDescription>
        </DialogHeader>

        {etapa === "arquivo" && (
          <div className="space-y-4">
            <div className="rounded-lg border p-4 space-y-2">
              <p className="text-sm font-medium">1. Baixe a planilha modelo</p>
              <p className="text-xs text-muted-foreground">
                Ela já vem com as colunas certas, uma aba de instruções e a lista das suas unidades.
                Se você já tem uma planilha própria, pode usá-la: o sistema reconhece títulos parecidos (ex.: "Cód.", "Fabricante", "BTU").
              </p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" className="gap-1.5" onClick={() => baixarModelo(false)} disabled={carregando}>
                  <Download className="h-4 w-4" /> Planilha modelo
                </Button>
                {ativosAtuais.length > 0 && (
                  <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => baixarModelo(true)}>
                    <Download className="h-4 w-4" /> Meus {ativosAtuais.length} equipamentos nesse formato (para editar em massa)
                  </Button>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) lerArquivo(f); }}
              disabled={carregando}
              className="w-full rounded-lg border-2 border-dashed p-8 text-center hover:bg-muted/40 transition-colors disabled:opacity-50"
            >
              {carregando ? <Loader2 className="h-6 w-6 mx-auto animate-spin text-muted-foreground" /> : <Upload className="h-6 w-6 mx-auto text-muted-foreground" />}
              <p className="mt-2 text-sm font-medium">2. Envie a planilha preenchida</p>
              <p className="text-xs text-muted-foreground">Clique ou arraste o arquivo aqui (.xlsx, .xls ou .csv)</p>
            </button>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) lerArquivo(f); e.target.value = ""; }}
            />
          </div>
        )}

        {etapa === "revisao" && analise && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              <Resumo label="Novos" valor={analise.totais.novos} cor="text-emerald-700" />
              <Resumo label="Serão atualizados" valor={analise.totais.atualizar} cor="text-blue-700" />
              <Resumo label="Com erro (não entram)" valor={analise.totais.erros} cor={analise.totais.erros ? "text-red-600" : "text-muted-foreground"} />
            </div>

            <label className="flex items-start gap-2 text-sm cursor-pointer">
              <Checkbox checked={criarUnidades} onCheckedChange={(v) => setCriarUnidades(!!v)} className="mt-0.5" />
              <span>
                Cadastrar automaticamente as unidades que ainda não existem
                {analise.unidadesNovas.length > 0 && (
                  <span className="block text-xs text-muted-foreground">Serão cadastradas: {analise.unidadesNovas.join(", ")}</span>
                )}
              </span>
            </label>

            {analise.colunasIgnoradas.length > 0 && (
              <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200 dark:border-amber-900">
                <AlertTriangle className="inline h-3.5 w-3.5 mr-1" />
                Colunas que não reconheci e serão ignoradas: <strong>{analise.colunasIgnoradas.join(", ")}</strong>
              </div>
            )}
            {!analise.colunasReconhecidas.some((c) => c.titulo === "Nome") && (
              <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                Não encontrei a coluna <strong>Nome</strong>. Confira se a primeira linha da planilha tem os títulos das colunas.
              </div>
            )}

            <Tabs value={filtro} onValueChange={(v) => setFiltro(v as typeof filtro)}>
              <TabsList>
                <TabsTrigger value="todos">Todas ({analise.linhas.length})</TabsTrigger>
                <TabsTrigger value="erro">Com erro ({analise.totais.erros})</TabsTrigger>
                <TabsTrigger value="novo">Novos ({analise.totais.novos})</TabsTrigger>
                <TabsTrigger value="atualizar">Atualizar ({analise.totais.atualizar})</TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="rounded-md border max-h-[320px] overflow-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-muted">
                  <tr>
                    <th className="px-2 py-1.5 text-left font-medium w-12">Linha</th>
                    <th className="px-2 py-1.5 text-left font-medium">Equipamento</th>
                    <th className="px-2 py-1.5 text-left font-medium">Unidade</th>
                    <th className="px-2 py-1.5 text-left font-medium w-24">O que acontece</th>
                    <th className="px-2 py-1.5 text-left font-medium">Observação</th>
                  </tr>
                </thead>
                <tbody>
                  {linhasFiltradas.slice(0, 300).map((l) => (
                    <tr key={l.linha} className="border-t align-top">
                      <td className="px-2 py-1.5 text-muted-foreground">{l.linha}</td>
                      <td className="px-2 py-1.5">
                        <span className="font-medium">{l.nome}</span>
                        {l.codigo && <span className="ml-1 font-mono text-muted-foreground">{l.codigo}</span>}
                      </td>
                      <td className="px-2 py-1.5">{l.unidadeNova || nomeUnidade(l.dados.bloco_id) || "—"}</td>
                      <td className="px-2 py-1.5">
                        <Badge variant="outline" className={
                          l.acao === "erro" ? "border-red-300 text-red-700" : l.acao === "novo" ? "border-emerald-300 text-emerald-700" : "border-blue-300 text-blue-700"
                        }>{ACAO_LABEL[l.acao]}</Badge>
                      </td>
                      <td className="px-2 py-1.5">
                        {l.problemas.map((p) => <p key={p} className="text-red-700">{p}</p>)}
                        {l.avisos.map((p) => <p key={p} className="text-muted-foreground">{p}</p>)}
                      </td>
                    </tr>
                  ))}
                  {linhasFiltradas.length === 0 && (
                    <tr><td colSpan={5} className="px-2 py-6 text-center text-muted-foreground">Nenhuma linha neste filtro.</td></tr>
                  )}
                </tbody>
              </table>
              {linhasFiltradas.length > 300 && (
                <p className="p-2 text-center text-xs text-muted-foreground">Mostrando 300 de {linhasFiltradas.length}. Baixe a lista para ver todas.</p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => setEtapa("arquivo")}>
                  <ArrowLeft className="h-4 w-4" /> Trocar arquivo
                </Button>
                <Button variant="outline" size="sm" className="gap-1.5" onClick={baixarRelatorio}>
                  <Download className="h-4 w-4" /> Baixar esta lista
                </Button>
              </div>
              <Button onClick={gravar} disabled={analise.totais.novos + analise.totais.atualizar === 0}>
                Importar {analise.totais.novos + analise.totais.atualizar} equipamento(s)
              </Button>
            </div>
          </div>
        )}

        {etapa === "gravando" && (
          <div className="py-8 space-y-3">
            <Progress value={progresso} />
            <p className="text-center text-sm text-muted-foreground">{progresso}%</p>
          </div>
        )}

        {etapa === "fim" && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-lg border p-4">
              {falhas.length === 0 && (analise?.totais.erros ?? 0) === 0
                ? <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
                : <AlertTriangle className="h-6 w-6 text-amber-500 shrink-0" />}
              <div className="text-sm space-y-1">
                <p><strong>{gravados.novos}</strong> equipamento(s) cadastrado(s) e <strong>{gravados.atualizados}</strong> atualizado(s).</p>
                {gravados.unidades > 0 && <p>{gravados.unidades} unidade(s) nova(s) cadastrada(s).</p>}
                {((analise?.totais.erros ?? 0) + falhas.length) > 0 && (
                  <p className="text-red-700 flex items-center gap-1">
                    <XCircle className="h-4 w-4" /> {(analise?.totais.erros ?? 0) + falhas.length} linha(s) não entraram. Baixe o relatório para ver o motivo, corrija e importe de novo só essas.
                  </p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" className="gap-1.5" onClick={baixarRelatorio}><Download className="h-4 w-4" /> Relatório da importação</Button>
              <Button onClick={() => onOpenChange(false)}>Fechar</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Resumo({ label, valor, cor }: { label: string; valor: number; cor: string }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`text-2xl font-semibold ${cor}`}>{valor}</p>
    </div>
  );
}

function traduzirErro(msg: string): string {
  if (/duplicate key|unique/i.test(msg)) return "Código já usado por outro equipamento";
  if (/row-level security|permission/i.test(msg)) return "Sem permissão para gravar";
  if (/invalid input syntax/i.test(msg)) return "Valor inválido em algum campo";
  return msg;
}
