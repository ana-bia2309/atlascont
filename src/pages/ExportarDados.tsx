import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "@/hooks/use-user-role";
import { useCompany } from "@/hooks/use-company";
import { useAuth } from "@/hooks/useAuth";
import { logActivity } from "@/lib/activity-log";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { CheckCircle2, DatabaseBackup, Download, Loader2, ShieldCheck, TriangleAlert } from "@/lib/icons";
import {
  GRUPOS_EXPORTACAO, type TabelaExportada, linhasPlanilha, nomeAbaUnico, nomeArquivoExportacao,
} from "@/lib/exportarDados";

type Linha = Record<string, unknown>;
type Resultado = { abas: number; linhas: number; arquivo: string; falhas: string[] };

const POR_PAGINA = 1000;
const LIMITE_LINHAS = 200_000;

/** Lê todas as linhas de uma tabela da empresa, de 1.000 em 1.000 */
async function lerTabela(t: TabelaExportada, companyId: string, lidas: Map<string, Linha[]>): Promise<Linha[]> {
  const sb = supabase as any;
  if (t.filha) {
    const ids = (lidas.get(t.filha.pai) || []).map((l) => l.id).filter(Boolean);
    const todas: Linha[] = [];
    for (let i = 0; i < ids.length; i += 100) {
      const { data, error } = await sb.from(t.tabela).select("*").in(t.filha.coluna, ids.slice(i, i + 100));
      if (error) throw error;
      todas.push(...(data || []));
    }
    return todas;
  }
  const todas: Linha[] = [];
  for (let de = 0; de < LIMITE_LINHAS; de += POR_PAGINA) {
    const { data, error } = await sb.from(t.tabela).select("*").eq("company_id", companyId).order("id").range(de, de + POR_PAGINA - 1);
    if (error) throw error;
    todas.push(...(data || []));
    if (!data || data.length < POR_PAGINA) break;
  }
  return todas;
}

/** Planilha com larguras de coluna razoáveis */
function abaComLarguras(linhas: Record<string, string | number>[]) {
  const ws = XLSX.utils.json_to_sheet(linhas);
  const cab = Object.keys(linhas[0] || {});
  ws["!cols"] = cab.map((c) => {
    const maior = Math.max(c.length, ...linhas.slice(0, 200).map((l) => String(l[c] ?? "").length));
    return { wch: Math.min(Math.max(maior + 2, 8), 50) };
  });
  return ws;
}

/** Para o administrador: baixa todos os dados da empresa numa planilha só (uma aba por assunto). */
export default function ExportarDados() {
  const { role, loading: carregandoPerfil } = useUserRole();
  const { companyId } = useCompany();
  const { session } = useAuth();
  const admin = role === "administrador";
  const [empresa, setEmpresa] = useState("");
  const [grupos, setGrupos] = useState<Set<string>>(() => new Set(GRUPOS_EXPORTACAO.map((g) => g.id)));
  const [andamento, setAndamento] = useState<{ atual: number; total: number; aba: string } | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  useEffect(() => {
    if (!companyId) return;
    (supabase as any).from("companies").select("name").eq("id", companyId).maybeSingle()
      .then(({ data }: any) => setEmpresa(data?.name || ""));
  }, [companyId]);

  const tabelas = useMemo(() => GRUPOS_EXPORTACAO.filter((g) => grupos.has(g.id)).flatMap((g) => g.tabelas), [grupos]);
  const alternar = (id: string) => setGrupos((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const exportar = async () => {
    if (!companyId || !tabelas.length) return;
    setResultado(null);
    const lidas = new Map<string, Linha[]>();
    const usados = new Set<string>(["leia-me"]);
    const wb = XLSX.utils.book_new();
    const resumo: (string | number)[][] = [];
    const falhas: string[] = [];
    let totalLinhas = 0;

    // Mães primeiro (as tabelas "filhas" precisam dos ids delas)
    const paisNecessarios = new Set(tabelas.filter((t) => t.filha).map((t) => t.filha!.pai));
    for (let i = 0; i < tabelas.length; i++) {
      const t = tabelas[i];
      setAndamento({ atual: i + 1, total: tabelas.length, aba: t.aba });
      try {
        const linhas = await lerTabela(t, companyId, lidas);
        if (paisNecessarios.has(t.tabela)) lidas.set(t.tabela, linhas);
        const planilha = linhasPlanilha(linhas);
        const nome = nomeAbaUnico(t.aba, usados);
        XLSX.utils.book_append_sheet(wb, planilha.length ? abaComLarguras(planilha) : XLSX.utils.aoa_to_sheet([["Nenhum registro."]]), nome);
        resumo.push([nome, linhas.length]);
        totalLinhas += linhas.length;
      } catch {
        falhas.push(t.aba);
        resumo.push([t.aba, "não foi possível ler"]);
      }
    }

    const agora = new Date();
    const leiaMe = XLSX.utils.aoa_to_sheet([
      ["Atlas Control — dados exportados"],
      [],
      ["Empresa", empresa || "—"],
      ["Gerado em", agora.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })],
      ["Por", session?.user?.email || "—"],
      [],
      ["Aba", "Registros"],
      ...resumo,
      [],
      ["Observações"],
      ["Fotos e anexos: o arquivo traz só os nomes. Os arquivos continuam guardados no Atlas Control."],
      ["Datas e horas estão no horário de Brasília. Chaves de acesso e links privados não são exportados."],
      ["Este arquivo contém dados pessoais (nomes, e-mails, telefones, CPF). Guarde com cuidado, conforme a LGPD."],
    ]);
    leiaMe["!cols"] = [{ wch: 34 }, { wch: 22 }];
    XLSX.utils.book_append_sheet(wb, leiaMe, "Leia-me");
    // Leia-me como primeira aba
    wb.SheetNames = ["Leia-me", ...wb.SheetNames.filter((n) => n !== "Leia-me")];

    const arquivo = nomeArquivoExportacao(empresa, agora);
    XLSX.writeFile(wb, arquivo, { compression: true });
    logActivity({ actionType: "acesso", module: "Exportar dados", description: `Exportou os dados da empresa (${resumo.length} abas, ${totalLinhas} registros)` });
    setAndamento(null);
    setResultado({ abas: resumo.length - falhas.length, linhas: totalLinhas, arquivo, falhas });
  };

  if (!carregandoPerfil && !admin) {
    return (
      <div className="space-y-6">
        <PageHeader title="Exportar dados" description="Baixe todos os dados da empresa numa planilha." />
        <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">Só administradores podem exportar os dados da empresa.</p>
      </div>
    );
  }

  const ocupado = !!andamento;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Exportar dados"
        description="Baixe todos os dados da empresa numa planilha do Excel, com uma aba para cada assunto. Serve como cópia de segurança e para levar os dados para outro sistema."
      />

      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
          <h2 className="font-semibold">O que vai no arquivo</h2>
          <div className="flex gap-3 text-sm">
            <button type="button" className="text-primary hover:underline disabled:opacity-50" disabled={ocupado} onClick={() => setGrupos(new Set(GRUPOS_EXPORTACAO.map((g) => g.id)))}>Marcar tudo</button>
            <button type="button" className="text-muted-foreground hover:underline disabled:opacity-50" disabled={ocupado} onClick={() => setGrupos(new Set())}>Desmarcar tudo</button>
          </div>
        </div>
        <div className="grid gap-px bg-border sm:grid-cols-2">
          {GRUPOS_EXPORTACAO.map((g) => (
            <label key={g.id} className="flex cursor-pointer items-start gap-3 bg-card px-5 py-3.5 hover:bg-muted/40">
              <Checkbox className="mt-0.5" checked={grupos.has(g.id)} disabled={ocupado} onCheckedChange={() => alternar(g.id)} />
              <span className="min-w-0">
                <span className="block text-sm font-medium">{g.nome}</span>
                <span className="block text-xs text-muted-foreground">{g.descricao}</span>
              </span>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-4">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5" /> Só os dados da sua empresa. Chaves de acesso e links privados ficam de fora.
          </p>
          <Button className="gap-1.5" disabled={!tabelas.length || ocupado || !companyId} onClick={exportar}>
            {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar planilha (.xlsx)
          </Button>
        </div>
      </section>

      {andamento && (
        <section className="rounded-xl border bg-card p-5">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="flex items-center gap-2"><DatabaseBackup className="h-4 w-4 text-primary" /> Lendo {andamento.aba}…</span>
            <span className="tabular-nums text-muted-foreground">{andamento.atual} de {andamento.total}</span>
          </div>
          <Progress value={(andamento.atual / andamento.total) * 100} />
          <p className="mt-2 text-xs text-muted-foreground">Não feche esta tela. Empresas com muitos registros podem levar alguns minutos.</p>
        </section>
      )}

      {resultado && (
        <section className="rounded-xl border bg-card p-5">
          <p className="flex items-center gap-2 font-medium"><CheckCircle2 className="h-5 w-5 text-emerald-600" /> Planilha baixada</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {resultado.abas} abas e {resultado.linhas.toLocaleString("pt-BR")} registros no arquivo <span className="font-medium text-foreground">{resultado.arquivo}</span>. Procure na pasta de downloads.
          </p>
          {resultado.falhas.length > 0 && (
            <p className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              Não foi possível ler: {resultado.falhas.join(", ")}. O resto do arquivo está completo. Tente de novo mais tarde para essas partes.
            </p>
          )}
        </section>
      )}

      <p className="text-xs text-muted-foreground">
        O arquivo tem dados pessoais da equipe e dos clientes (nomes, e-mails, telefones, CPF). Guarde num lugar seguro e não envie para quem não precisa, conforme a LGPD.
      </p>
    </div>
  );
}
