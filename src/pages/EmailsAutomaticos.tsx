import { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { usePermissions } from "@/hooks/use-permissions";
import { toast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/ui/page-header";
import { StatusDot } from "@/components/ui/status-dot";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Loader2, Mail, Save, Send } from "@/lib/icons";

type Alertas = Record<string, boolean>;
type Config = { ativo: boolean; enviar_para_admins: boolean; destinatarios_extras: string[]; alertas: Alertas };
type Enviado = { id: string; tipo: string; assunto: string; para: string[]; status: string; erro: string | null; created_at: string };

const PADRAO: Config = { ativo: true, enviar_para_admins: true, destinatarios_extras: [], alertas: {} };

const AVISOS: { chave: string; titulo: string; quando: string }[] = [
  { chave: "orcamento", titulo: "Orçamento respondido pelo cliente", quando: "Na hora em que o cliente aprova ou reprova pelo link" },
  { chave: "chamado_qr", titulo: "Chamado aberto pelo QR Code ou pelo portal", quando: "Na hora em que alguém abre um chamado pelo QR do equipamento ou pelo portal" },
  { chave: "solicitante", titulo: "Andamento para quem abriu o chamado", quando: "Vai para a pessoa que abriu pelo portal (e quem acompanha): aceito ou recusado, técnico começou, terminou e mensagens da equipe" },
  { chave: "pedido_orcamento", titulo: "Pedido de orçamento pelo link", quando: "Na hora em que alguém pede orçamento pelo link público. Quem pediu também recebe a confirmação" },
  { chave: "documentos", titulo: "Documentos vencendo ou vencidos", quando: "Todo dia às 8h, só quando um documento entra no prazo de aviso ou vence" },
  { chave: "os_atrasadas", titulo: "O.S. que passaram do prazo", quando: "Todo dia às 8h, só as que ficaram atrasadas desde o último aviso" },
  { chave: "estoque_baixo", titulo: "Estoque abaixo do mínimo", quando: "Todo dia às 8h, quando um material fica abaixo da quantidade mínima" },
  { chave: "relatorio_mensal", titulo: "Resumo do mês", quando: "Dia 1 de cada mês às 8h, com os números do mês anterior" },
  { chave: "relatorio_contrato", titulo: "Relatório do mês para o cliente", quando: "Dia 1 de cada mês às 8h20, para os e-mails cadastrados em cada contrato (Medição › contrato)" },
];

const STATUS: Record<string, { label: string; tone: "sucesso" | "apagado" | "perigo" | "atencao" }> = {
  enviado: { label: "Enviado", tone: "sucesso" },
  simulado: { label: "Simulado (serviço não conectado)", tone: "apagado" },
  erro: { label: "Erro no envio", tone: "perigo" },
  sem_destinatario: { label: "Sem destinatário", tone: "atencao" },
};

const emailValido = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export default function EmailsAutomaticos() {
  const { companyId } = useCompany();
  const { can } = usePermissions();
  const podeEditar = can("emails_automaticos.editar");

  const [carregando, setCarregando] = useState(true);
  const [cfg, setCfg] = useState<Config>(PADRAO);
  const [extras, setExtras] = useState("");
  const [servico, setServico] = useState<{ configurado: boolean; remetente: string } | null>(null);
  const [historico, setHistorico] = useState<Enviado[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [testando, setTestando] = useState(false);

  const carregar = useCallback(async () => {
    if (!companyId) return;
    const [c, h, s] = await Promise.all([
      supabase.from("email_config").select("ativo, enviar_para_admins, destinatarios_extras, alertas").eq("company_id", companyId).maybeSingle(),
      supabase.from("emails_enviados").select("id, tipo, assunto, para, status, erro, created_at").eq("company_id", companyId).order("created_at", { ascending: false }).limit(50),
      supabase.functions.invoke("emails-automaticos", { body: { acao: "status" } }),
    ]);
    const atual = c.data ? { ...PADRAO, ...c.data, alertas: (c.data.alertas as Alertas) || {} } : PADRAO;
    setCfg(atual);
    setExtras((atual.destinatarios_extras || []).join("\n"));
    setHistorico((h.data as Enviado[]) || []);
    setServico(s.data && !s.error ? s.data : null);
    setCarregando(false);
  }, [companyId]);

  useEffect(() => { carregar(); }, [carregar]);

  const salvar = async () => {
    if (!companyId) return;
    const lista = extras.split(/[\n,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);
    const invalidos = lista.filter((e) => !emailValido(e));
    if (invalidos.length) { toast({ title: "E-mail inválido", description: invalidos.join(", "), variant: "destructive" }); return; }
    setSalvando(true);
    const { error } = await supabase.from("email_config").upsert({
      company_id: companyId,
      ativo: cfg.ativo,
      enviar_para_admins: cfg.enviar_para_admins,
      destinatarios_extras: [...new Set(lista)],
      alertas: Object.fromEntries(AVISOS.map((a) => [a.chave, cfg.alertas[a.chave] !== false])),
      updated_at: new Date().toISOString(),
    });
    setSalvando(false);
    if (error) { toast({ title: "Não foi possível salvar", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Preferências salvas" });
    carregar();
  };

  const testar = async () => {
    setTestando(true);
    const { data, error } = await supabase.functions.invoke("emails-automaticos", { body: { acao: "teste" } });
    setTestando(false);
    if (error || data?.error) { toast({ title: "Não foi possível testar", description: data?.error || error?.message, variant: "destructive" }); return; }
    if (data.status === "enviado") toast({ title: "E-mail de teste enviado", description: `Confira a caixa de entrada de ${data.para.join(", ")}.` });
    else if (data.status === "simulado") toast({ title: "Teste simulado", description: "O serviço de e-mail ainda não foi conectado, então nada saiu de verdade." });
    else if (data.status === "sem_destinatario") toast({ title: "Seu usuário não tem e-mail válido", variant: "destructive" });
    else toast({ title: "O serviço de e-mail recusou o envio", description: data.erro, variant: "destructive" });
    carregar();
  };

  const setAlerta = (chave: string, v: boolean) => setCfg((c) => ({ ...c, alertas: { ...c.alertas, [chave]: v } }));

  if (carregando) return <div className="space-y-3"><Skeleton className="h-16" /><Skeleton className="h-72" /></div>;

  return (
    <div>
      <PageHeader
        className="mb-6"
        title="E-mails Automáticos"
        description="Avisos que o Atlas Control manda sozinho por e-mail: orçamentos respondidos, chamados pelo QR Code, vencimentos, atrasos e o resumo do mês."
        actions={podeEditar ? (
          <Button variant="outline" size="sm" className="gap-1.5" onClick={testar} disabled={testando}>
            {testando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Enviar e-mail de teste
          </Button>
        ) : undefined}
      />

      <div className="space-y-5">
        <div className="rounded-xl border bg-card p-4 text-sm">
          {servico?.configurado ? (
            <StatusDot tone="sucesso">Serviço de e-mail conectado — enviando como {servico.remetente}</StatusDot>
          ) : (
            <div className="space-y-1">
              <StatusDot tone="atencao">Serviço de e-mail ainda não conectado</StatusDot>
              <p className="text-muted-foreground">
                Enquanto isso, os avisos aparecem no histórico abaixo como "simulado", para você ver o que seria enviado.
              </p>
            </div>
          )}
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <section className="rounded-xl border bg-card">
            <div className="border-b px-5 py-3 text-sm font-semibold">O que enviar</div>
            <div className="divide-y">
              <label className="flex cursor-pointer items-center justify-between gap-4 px-5 py-3">
                <div>
                  <div className="text-sm font-medium">Enviar e-mails automáticos</div>
                  <div className="text-xs text-muted-foreground">Desligado, nenhum aviso é enviado para esta empresa.</div>
                </div>
                <Switch checked={cfg.ativo} disabled={!podeEditar} onCheckedChange={(v) => setCfg((c) => ({ ...c, ativo: v }))} />
              </label>
              {AVISOS.map((a) => (
                <label key={a.chave} className={`flex cursor-pointer items-center justify-between gap-4 px-5 py-3 ${cfg.ativo ? "" : "opacity-50"}`}>
                  <div>
                    <div className="text-sm font-medium">{a.titulo}</div>
                    <div className="text-xs text-muted-foreground">{a.quando}</div>
                  </div>
                  <Switch checked={cfg.alertas[a.chave] !== false} disabled={!podeEditar || !cfg.ativo} onCheckedChange={(v) => setAlerta(a.chave, v)} />
                </label>
              ))}
            </div>
          </section>

          <section className="rounded-xl border bg-card">
            <div className="border-b px-5 py-3 text-sm font-semibold">Para quem enviar</div>
            <div className="space-y-4 p-5">
              <label className="flex cursor-pointer items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium">Administradores da empresa</div>
                  <div className="text-xs text-muted-foreground">Todos os usuários ativos com perfil de administrador.</div>
                </div>
                <Switch checked={cfg.enviar_para_admins} disabled={!podeEditar} onCheckedChange={(v) => setCfg((c) => ({ ...c, enviar_para_admins: v }))} />
              </label>
              <div className="space-y-1.5">
                <Label htmlFor="extras">Outros e-mails</Label>
                <Textarea id="extras" rows={4} value={extras} disabled={!podeEditar} onChange={(e) => setExtras(e.target.value)}
                  placeholder={"um e-mail por linha\nex.: manutencao@empresa.com.br"} />
                <p className="text-xs text-muted-foreground">Por exemplo, o e-mail da equipe de manutenção ou do síndico.</p>
              </div>
              {podeEditar && (
                <Button onClick={salvar} disabled={salvando} className="w-full gap-1.5">
                  {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar preferências
                </Button>
              )}
            </div>
          </section>
        </div>

        <section className="rounded-xl border bg-card">
          <div className="border-b px-5 py-3 text-sm font-semibold">Últimos e-mails</div>
          {historico.length === 0 ? (
            <EmptyState icon={Mail} title="Nenhum e-mail ainda" description="Os avisos aparecem aqui assim que forem gerados." />
          ) : (
            <div className="divide-y">
              {historico.map((h) => (
                <div key={h.id} className="grid gap-1 px-5 py-3 text-sm md:grid-cols-[130px_minmax(0,1fr)_auto] md:items-center md:gap-4">
                  <div className="text-xs text-muted-foreground tabular-nums">{format(new Date(h.created_at), "dd/MM/yyyy HH:mm")}</div>
                  <div className="min-w-0">
                    <div className="truncate font-medium">{h.assunto}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {h.para.length ? `Para: ${h.para.join(", ")}` : "Sem destinatário"}{h.erro ? ` · ${h.erro}` : ""}
                    </div>
                  </div>
                  <StatusDot tone={STATUS[h.status]?.tone || "apagado"} className="text-xs">{STATUS[h.status]?.label || h.status}</StatusDot>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
