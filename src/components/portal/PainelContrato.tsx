import { useState } from "react";
import { format, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { StatTile } from "@/components/ui/stat-tile";
import { StatusDot, type StatusTone } from "@/components/ui/status-dot";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Download, FileText, Loader2, Megaphone } from "@/lib/icons";
import { AvisoManutencaoDialog } from "@/components/AvisoManutencaoDialog";
import { mensagemPadrao } from "@/lib/avisoManutencao";
import { AgendaCliente, type RespostaAcesso } from "@/components/portal/AgendaCliente";
import type { ItemAgenda } from "@/lib/agendaCliente";
import { RelatorioMesCliente } from "@/components/portal/RelatorioMesCliente";
import { PlantasCliente } from "@/components/portal/PlantasCliente";
import { gerarBoletimMedicaoPDF, moeda, rotuloCompetencia, type Contrato, type Medicao } from "@/lib/medicao";

/** Painel de um contrato: usado no link sem login (/cliente/:token) e pelo gestor dentro do portal de chamados. */
export type ItemOs = { codigo: string; titulo: string; unidade: string; local: string; status: string; prazo: string | null; inicio: string | null; concluida_em: string | null; aberta_em: string };
export type Chamado = { codigo: string; aberto_em: string; unidade: string; local: string; equipamento: string | null; descricao: string; status: string; virou_os: boolean; solicitante?: string | null };
export type Documento = { tipo: string; titulo: string | null; numero: string | null; unidade: string; emissao: string | null; validade: string | null; situacao: string; url: string | null };
export type OrcamentoPendente = { codigo_os: string; titulo: string | null; unidade: string; total: number; enviado_em: string; expira_em: string; caminho: string };
export type Solicitante = { nome: string; email: string; chamados: number; ultimo: string | null; convidado_em: string | null };
export type Portal = {
  empresa: { nome: string; logo_url: string | null; telefone: string | null };
  contrato: Contrato;
  unidades: string[];
  resumo: { chamados_abertos: number; os_em_andamento: number; os_concluidas_90: number; pct_prazo_90: number | null };
  chamados: Chamado[];
  os_abertas: ItemOs[];
  os_concluidas: ItemOs[];
  /** Preventivas e visitas dos próximos 45 dias */
  agenda?: ItemAgenda[];
  /** Há planta baixa das unidades do contrato */
  tem_plantas?: boolean;
  medicoes: Medicao[];
  documentos: Documento[];
  gerado_em: string;
  gestor?: boolean;
  orcamentos_pendentes?: OrcamentoPendente[];
  solicitantes?: Solicitante[];
};

export const dataBr = (d: string | null | undefined) => (d ? format(parseISO(d.length <= 10 ? d : d.slice(0, 10)), "dd/MM/yyyy") : "—");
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

export type AbaExtra = { valor: string; rotulo: string; conteudo: React.ReactNode };

export function PainelContrato({ dados, abasExtras = [], aba, onAbaChange, onResponderAcesso, buscar, mesRelatorio }: {
  dados: Portal; abasExtras?: AbaExtra[]; aba?: string; onAbaChange?: (v: string) => void;
  /** Mês que o Relatório do mês abre selecionado (AAAA-MM) */
  mesRelatorio?: string | null;
  /** Confirmar acesso / pedir outro horário na agenda (sem isso, a agenda só mostra) */
  onResponderAcesso?: (r: RespostaAcesso) => Promise<void>;
  /** Busca extra no portal (relatório do mês, plantas): recebe a query, ex. "resumo=2026-11" */
  buscar?: (query: string) => Promise<any>;
}) {
  const [abaInterna, setAbaInterna] = useState("servicos");
  const abaAtual = aba ?? abaInterna;
  const mudarAba = onAbaChange ?? setAbaInterna;
  const [baixando, setBaixando] = useState<string | null>(null);
  // "Aviso para moradores" de uma O.S. em andamento
  const [avisoDe, setAvisoDe] = useState<ItemOs | null>(null);
  const baixarMedicao = async (m: Medicao) => {
    setBaixando(m.competencia);
    try {
      await gerarBoletimMedicaoPDF(dados.contrato, m, dados.unidades, { nome: dados.empresa.nome, logoUrl: dados.empresa.logo_url });
    } finally {
      setBaixando(null);
    }
  };
  const { contrato, resumo } = dados;

  return (
    <>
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

        <Tabs value={abaAtual} onValueChange={mudarAba}>
          <TabsList className="h-auto flex-wrap justify-start">
            <TabsTrigger value="servicos">Serviços</TabsTrigger>
            {dados.agenda && <TabsTrigger value="agenda">Agenda ({dados.agenda.length})</TabsTrigger>}
            {buscar && <TabsTrigger value="relatorio">Relatório do mês</TabsTrigger>}
            {buscar && dados.tem_plantas && <TabsTrigger value="planta">Planta</TabsTrigger>}
            <TabsTrigger value="medicoes">Medições ({dados.medicoes.length})</TabsTrigger>
            <TabsTrigger value="documentos">Documentos ({dados.documentos.length})</TabsTrigger>
            {abasExtras.map((a) => <TabsTrigger key={a.valor} value={a.valor}>{a.rotulo}</TabsTrigger>)}
          </TabsList>

          <TabsContent value="servicos" className="space-y-5">
            <Lista titulo="Em andamento" vazio="Nenhuma O.S. em andamento.">
              {dados.os_abertas.map((o) => (
                <Linha key={o.codigo} titulo={`${o.codigo} — ${o.titulo || ""}`} sub={[o.unidade, o.local, o.prazo ? `prazo ${dataBr(o.prazo)}` : ""].filter(Boolean).join(" · ")} status={o.status}
                  acao={<Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs" title="Cartaz e imagem para avisar os moradores" onClick={() => setAvisoDe(o)}><Megaphone className="h-3.5 w-3.5" /> Avisar moradores</Button>} />
              ))}
            </Lista>
            <Lista titulo="Chamados recentes" vazio="Nenhum chamado nos últimos 90 dias.">
              {dados.chamados.map((c) => (
                <Linha key={c.codigo + c.aberto_em} titulo={`${c.codigo ? c.codigo + " — " : ""}${c.descricao}`}
                  sub={[dataBr(c.aberto_em), c.unidade, c.local, c.equipamento, c.solicitante ? `por ${c.solicitante}` : ""].filter(Boolean).join(" · ")} status={c.virou_os ? "Virou O.S." : c.status} />
              ))}
            </Lista>
            <Lista titulo="Concluídas nos últimos 90 dias" vazio="Nenhuma O.S. concluída nos últimos 90 dias.">
              {dados.os_concluidas.map((o) => (
                <Linha key={o.codigo} titulo={`${o.codigo} — ${o.titulo || ""}`}
                  sub={[o.unidade, o.local, `concluída em ${dataBr(o.concluida_em)}`].filter(Boolean).join(" · ")} status={o.status} />
              ))}
            </Lista>
          </TabsContent>

          {dados.agenda && (
            <TabsContent value="agenda">
              <AgendaCliente itens={dados.agenda} onResponder={onResponderAcesso} />
            </TabsContent>
          )}

          {buscar && (
            <TabsContent value="relatorio">
              {abaAtual === "relatorio" && <RelatorioMesCliente buscar={buscar} cliente={contrato.cliente_nome} empresa={dados.empresa} mesInicial={mesRelatorio} />}
            </TabsContent>
          )}
          {buscar && dados.tem_plantas && (
            <TabsContent value="planta">
              {abaAtual === "planta" && <PlantasCliente buscar={buscar} />}
            </TabsContent>
          )}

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
          {abasExtras.map((a) => <TabsContent key={a.valor} value={a.valor}>{a.conteudo}</TabsContent>)}
        </Tabs>
        {avisoDe && (
          <AvisoManutencaoDialog
            open={!!avisoDe}
            onOpenChange={(v) => { if (!v) setAvisoDe(null); }}
            logoUrl={dados.empresa.logo_url}
            inicial={{
              titulo: `Manutenção: ${avisoDe.titulo || "serviço programado"}`.slice(0, 90),
              data: (avisoDe.inicio || avisoDe.prazo || new Date().toISOString()).slice(0, 10),
              inicio: "08:00",
              fim: "12:00",
              local: [avisoDe.unidade, avisoDe.local].filter(Boolean).join(" — "),
              mensagem: mensagemPadrao(null, avisoDe.titulo),
              contato: "",
              organizacao: contrato.cliente_nome,
              prestadora: dados.empresa.nome,
            }}
          />
        )}
    </>
  );
}

export function Lista({ titulo, vazio, children }: { titulo: string; vazio: string; children: React.ReactNode }) {
  const itens = Array.isArray(children) ? children : [children];
  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="border-b px-5 py-3 text-sm font-semibold">{titulo}</div>
      {itens.length === 0 ? <p className="px-5 py-6 text-sm text-muted-foreground">{vazio}</p> : <div className="divide-y">{children}</div>}
    </section>
  );
}

function Linha({ titulo, sub, status, acao }: { titulo: string; sub: string; status: string; acao?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 px-5 py-3 text-sm sm:flex-row sm:items-start sm:justify-between sm:gap-3">
      <div className="min-w-0">
        <div className="line-clamp-2 font-medium">{titulo}</div>
        <div className="text-xs text-muted-foreground">{sub}</div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {acao}
        <StatusDot tone={toneStatus(status)} className="shrink-0 text-xs">{status}</StatusDot>
      </div>
    </div>
  );
}
