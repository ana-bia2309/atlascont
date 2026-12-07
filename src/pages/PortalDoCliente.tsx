import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatTile } from "@/components/ui/stat-tile";
import { StatusDot, type StatusTone } from "@/components/ui/status-dot";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertTriangle, Download, FileText, Loader2 } from "@/lib/icons";
import { gerarBoletimMedicaoPDF, moeda, rotuloCompetencia, type Contrato, type Medicao } from "@/lib/medicao";

const FUNCAO = "https://tayxbbpyxbomiatbiirx.supabase.co/functions/v1/portal-cliente";

type ItemOs = { codigo: string; titulo: string; unidade: string; local: string; status: string; prazo: string | null; inicio: string | null; concluida_em: string | null; aberta_em: string };
type Chamado = { codigo: string; aberto_em: string; unidade: string; local: string; equipamento: string | null; descricao: string; status: string; virou_os: boolean };
type Documento = { tipo: string; titulo: string | null; numero: string | null; unidade: string; emissao: string | null; validade: string | null; situacao: string; url: string | null };
type Portal = {
  empresa: { nome: string; logo_url: string | null; telefone: string | null };
  contrato: Contrato;
  unidades: string[];
  resumo: { chamados_abertos: number; os_em_andamento: number; os_concluidas_90: number; pct_prazo_90: number | null };
  chamados: Chamado[];
  os_abertas: ItemOs[];
  os_concluidas: ItemOs[];
  medicoes: Medicao[];
  documentos: Documento[];
  gerado_em: string;
};

const dataBr = (d: string | null | undefined) => (d ? format(parseISO(d.length <= 10 ? d : d.slice(0, 10)), "dd/MM/yyyy") : "—");
const SITUACAO_DOC: Record<string, { label: string; tone: StatusTone }> = {
  vencido: { label: "Vencido", tone: "perigo" },
  vencendo: { label: "Vence em breve", tone: "atencao" },
  em_dia: { label: "Em dia", tone: "sucesso" },
  sem_validade: { label: "Sem validade", tone: "apagado" },
};
const toneStatus = (s: string): StatusTone => {
  const v = s.toLowerCase();
  if (v.includes("conclu") || v.includes("encerr")) return "sucesso";
  if (v.includes("execu") || v.includes("andamento")) return "info";
  if (v.includes("suspen") || v.includes("aguard")) return "atencao";
  return "apagado";
};

export default function PortalDoCliente() {
  const { token } = useParams();
  const [dados, setDados] = useState<Portal | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [baixando, setBaixando] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Portal do cliente";
    fetch(`${FUNCAO}?t=${encodeURIComponent(token || "")}`)
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "Não foi possível abrir o portal.");
        setDados(j);
      })
      .catch((e) => setErro(e.message));
  }, [token]);

  const baixarMedicao = async (m: Medicao) => {
    if (!dados) return;
    setBaixando(m.competencia);
    try {
      await gerarBoletimMedicaoPDF(dados.contrato, m, dados.unidades, { nome: dados.empresa.nome, logoUrl: dados.empresa.logo_url });
    } finally {
      setBaixando(null);
    }
  };

  if (erro) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-center">
        <div className="max-w-sm space-y-2">
          <AlertTriangle className="mx-auto h-8 w-8 text-amber-600" />
          <p className="font-semibold">Portal indisponível</p>
          <p className="text-sm text-muted-foreground">{erro}</p>
        </div>
      </div>
    );
  }
  if (!dados) {
    return <div className="mx-auto max-w-5xl space-y-4 p-4"><Skeleton className="h-20" /><Skeleton className="h-28" /><Skeleton className="h-72" /></div>;
  }

  const { empresa, contrato, resumo } = dados;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-4">
          {empresa.logo_url ? <img src={empresa.logo_url} alt="" className="h-10 w-10 rounded object-contain" /> : null}
          <div className="min-w-0">
            <div className="truncate font-semibold">{empresa.nome}</div>
            <div className="text-xs text-muted-foreground">Portal do cliente</div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 p-4">
        <section className="rounded-xl border bg-card p-5">
          <h1 className="text-xl font-bold tracking-tight">{contrato.cliente_nome}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Contrato {contrato.numero}
            {contrato.data_inicio ? ` · vigência ${dataBr(contrato.data_inicio)} a ${contrato.data_fim ? dataBr(contrato.data_fim) : "indeterminado"}` : ""}
          </p>
          <p className="mt-2 text-sm"><span className="text-muted-foreground">Unidades:</span> {dados.unidades.join(", ")}</p>
        </section>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Chamados em aberto" value={String(resumo.chamados_abertos)} detalhe="Últimos 90 dias" />
          <StatTile label="O.S. em andamento" value={String(resumo.os_em_andamento)} tone="info" />
          <StatTile label="O.S. concluídas" value={String(resumo.os_concluidas_90)} tone="sucesso" detalhe="Últimos 90 dias" />
          <StatTile label="Concluídas no prazo" value={resumo.pct_prazo_90 == null ? "—" : `${resumo.pct_prazo_90.toLocaleString("pt-BR")}%`} tone="roxo" destacar detalhe="Últimos 90 dias" />
        </div>

        <Tabs defaultValue="servicos">
          <TabsList>
            <TabsTrigger value="servicos">Serviços</TabsTrigger>
            <TabsTrigger value="medicoes">Medições ({dados.medicoes.length})</TabsTrigger>
            <TabsTrigger value="documentos">Documentos ({dados.documentos.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="servicos" className="space-y-5">
            <Lista titulo="Em andamento" vazio="Nenhuma O.S. em andamento.">
              {dados.os_abertas.map((o) => (
                <Linha key={o.codigo} titulo={`${o.codigo} — ${o.titulo || ""}`} sub={[o.unidade, o.local, o.prazo ? `prazo ${dataBr(o.prazo)}` : ""].filter(Boolean).join(" · ")} status={o.status} />
              ))}
            </Lista>
            <Lista titulo="Chamados recentes" vazio="Nenhum chamado nos últimos 90 dias.">
              {dados.chamados.map((c) => (
                <Linha key={c.codigo + c.aberto_em} titulo={`${c.codigo ? c.codigo + " — " : ""}${c.descricao}`}
                  sub={[dataBr(c.aberto_em), c.unidade, c.local, c.equipamento].filter(Boolean).join(" · ")} status={c.virou_os ? "Virou O.S." : c.status} />
              ))}
            </Lista>
            <Lista titulo="Concluídas nos últimos 90 dias" vazio="Nenhuma O.S. concluída nos últimos 90 dias.">
              {dados.os_concluidas.map((o) => (
                <Linha key={o.codigo} titulo={`${o.codigo} — ${o.titulo || ""}`}
                  sub={[o.unidade, o.local, `concluída em ${dataBr(o.concluida_em)}`].filter(Boolean).join(" · ")} status={o.status} />
              ))}
            </Lista>
          </TabsContent>

          <TabsContent value="medicoes">
            <Lista titulo="Boletins de medição" vazio="Nenhuma medição fechada ainda.">
              {dados.medicoes.map((m) => (
                <div key={m.competencia} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                  <div>
                    <div className="font-medium">{rotuloCompetencia(m.competencia)}</div>
                    <div className="text-xs text-muted-foreground">Total {moeda(m.valor_total)}</div>
                  </div>
                  <Button variant="outline" size="sm" className="gap-1.5" disabled={baixando === m.competencia} onClick={() => baixarMedicao(m)}>
                    {baixando === m.competencia ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />} Baixar PDF
                  </Button>
                </div>
              ))}
            </Lista>
          </TabsContent>

          <TabsContent value="documentos">
            <Lista titulo="Documentos e laudos" vazio="Nenhum documento cadastrado para estas unidades.">
              {dados.documentos.map((d, i) => (
                <div key={i} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                  <div className="min-w-0">
                    <div className="line-clamp-2 font-medium">{d.tipo}{d.titulo ? ` — ${d.titulo}` : ""}</div>
                    <div className="text-xs text-muted-foreground">
                      {[d.unidade, d.numero ? `nº ${d.numero}` : "", d.validade ? `validade ${dataBr(d.validade)}` : ""].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <StatusDot tone={SITUACAO_DOC[d.situacao]?.tone || "apagado"} className="hidden text-xs sm:inline-flex">{SITUACAO_DOC[d.situacao]?.label}</StatusDot>
                    {d.url ? (
                      <Button asChild variant="outline" size="sm" className="gap-1.5">
                        <a href={d.url} target="_blank" rel="noopener noreferrer"><Download className="h-4 w-4" /> Baixar</a>
                      </Button>
                    ) : <span className="text-xs text-muted-foreground">Sem arquivo</span>}
                  </div>
                </div>
              ))}
            </Lista>
          </TabsContent>
        </Tabs>

        <p className="pb-6 text-center text-xs text-muted-foreground">
          Atualizado em {format(new Date(dados.gerado_em), "dd/MM/yyyy 'às' HH:mm")}
          {empresa.telefone ? ` · Dúvidas: ${empresa.telefone}` : ""}
        </p>
      </main>
    </div>
  );
}

function Lista({ titulo, vazio, children }: { titulo: string; vazio: string; children: React.ReactNode }) {
  const itens = Array.isArray(children) ? children : [children];
  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="border-b px-5 py-3 text-sm font-semibold">{titulo}</div>
      {itens.length === 0 ? <p className="px-5 py-6 text-sm text-muted-foreground">{vazio}</p> : <div className="divide-y">{children}</div>}
    </section>
  );
}

function Linha({ titulo, sub, status }: { titulo: string; sub: string; status: string }) {
  return (
    <div className="flex flex-col gap-1 px-5 py-3 text-sm sm:flex-row sm:items-start sm:justify-between sm:gap-3">
      <div className="min-w-0">
        <div className="line-clamp-2 font-medium">{titulo}</div>
        <div className="text-xs text-muted-foreground">{sub}</div>
      </div>
      <StatusDot tone={toneStatus(status)} className="shrink-0 text-xs">{status}</StatusDot>
    </div>
  );
}
