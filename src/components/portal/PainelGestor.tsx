import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { buildPublicAppUrl } from "@/lib/publicAppUrl";
import { moeda, rotuloCompetencia } from "@/lib/medicao";
import {
  AlertTriangle, CheckCircle2, ChevronRight, FileText, Loader2, Receipt, RefreshCw, UserPlus, Users, Inbox,
} from "@/lib/icons";
import { PainelContrato, dataBr, type Portal, type Solicitante } from "@/components/portal/PainelContrato";
import type { RespostaAcesso } from "@/components/portal/AgendaCliente";
import { quandoCurto } from "@/lib/portalSolicitante";

const FUNCAO = "https://tayxbbpyxbomiatbiirx.supabase.co/functions/v1/portal-cliente";

export type ContratoGestor = { id: string; numero: string; cliente_nome: string };

type ItemAtencao = { chave: string; tom: "perigo" | "atencao" | "info"; titulo: string; texto: string; acao: { rotulo: string; onClick?: () => void; href?: string } };

export function itensDeAtencao(d: Portal, irPara: (aba: string) => void): ItemAtencao[] {
  const itens: ItemAtencao[] = [];
  for (const o of d.orcamentos_pendentes || []) {
    itens.push({
      chave: `orc-${o.codigo_os}`, tom: "atencao", titulo: `Orçamento da O.S. ${o.codigo_os} aguardando sua resposta`,
      texto: [o.titulo, o.unidade, moeda(o.total), `vale até ${dataBr(o.expira_em)}`].filter(Boolean).join(" · "),
      acao: { rotulo: "Revisar e responder", href: o.caminho },
    });
  }
  const vencidos = d.documentos.filter((x) => x.situacao === "vencido").length;
  const vencendo = d.documentos.filter((x) => x.situacao === "vencendo").length;
  if (vencidos || vencendo) {
    itens.push({
      chave: "docs", tom: vencidos ? "perigo" : "atencao",
      titulo: vencidos ? `${vencidos} documento${vencidos > 1 ? "s" : ""} vencido${vencidos > 1 ? "s" : ""}` : `${vencendo} documento${vencendo > 1 ? "s" : ""} vencendo`,
      texto: vencidos && vencendo ? `e mais ${vencendo} perto de vencer` : "AVCB, PMOC, laudos e licenças das unidades",
      acao: { rotulo: "Ver documentos", onClick: () => irPara("documentos") },
    });
  }
  const ultima = d.medicoes[0];
  if (ultima) {
    itens.push({
      chave: "med", tom: "info", titulo: `Boletim de medição de ${rotuloCompetencia(ultima.competencia)} disponível`,
      texto: `Total ${moeda(ultima.valor_total)}`, acao: { rotulo: "Ver medições", onClick: () => irPara("medicoes") },
    });
  }
  return itens;
}

export function PainelGestor({ contratos }: { contratos: ContratoGestor[] }) {
  const [contratoId, setContratoId] = useState(contratos[0]?.id || "");
  const [dados, setDados] = useState<Portal | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [aba, setAba] = useState("servicos");

  const carregar = useCallback(async () => {
    if (!contratoId) return;
    setCarregando(true);
    setErro(null);
    try {
      const { data: s } = await supabase.auth.getSession();
      const r = await fetch(`${FUNCAO}?contrato=${encodeURIComponent(contratoId)}`, {
        headers: { Authorization: `Bearer ${s.session?.access_token || ""}` },
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Não foi possível carregar o painel.");
      setDados(j);
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setCarregando(false);
    }
  }, [contratoId]);

  useEffect(() => { carregar(); }, [carregar]);

  // Relatório do mês e plantas (chamadas extras ao portal, como gestor logado)
  const buscar = useCallback(async (query: string) => {
    const { data: s } = await supabase.auth.getSession();
    const r = await fetch(`${FUNCAO}?contrato=${encodeURIComponent(contratoId || "")}&${query}`, {
      headers: { Authorization: `Bearer ${s.session?.access_token || ""}` },
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Não foi possível carregar.");
    return j;
  }, [contratoId]);

  // Agenda: confirmar acesso ou pedir outro horário (como gestor logado)
  const responderAcesso = async (r: RespostaAcesso) => {
    const { data: s } = await supabase.auth.getSession();
    const resp = await fetch(`${FUNCAO}?contrato=${encodeURIComponent(contratoId || "")}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${s.session?.access_token || ""}` },
      body: JSON.stringify({ acao: "acesso", ...r }),
    });
    const j = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(j.error || "Não foi possível enviar.");
    await carregar();
  };

  const irPara = (a: string) => {
    setAba(a);
    document.getElementById("abas-contrato")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  if (carregando && !dados) {
    return <div className="max-w-5xl mx-auto space-y-4"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-32" /><Skeleton className="h-64" /></div>;
  }
  if (erro || !dados) {
    return (
      <div className="max-w-md mx-auto rounded-2xl border bg-card p-6 text-center space-y-3">
        <AlertTriangle className="mx-auto h-8 w-8 text-amber-600" />
        <p className="font-semibold">Não foi possível abrir o painel do contrato</p>
        <p className="text-sm text-muted-foreground">{erro}</p>
        <Button variant="outline" className="gap-2" onClick={carregar}><RefreshCw className="h-4 w-4" /> Tentar de novo</Button>
      </div>
    );
  }

  const atencao = itensDeAtencao(dados, irPara);

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">Painel do contrato</h1>
          <p className="text-sm text-muted-foreground">Atualizado {quandoCurto(dados.gerado_em)}</p>
        </div>
        <div className="flex gap-2">
          {contratos.length > 1 && (
            <Select value={contratoId} onValueChange={(v) => { setContratoId(v); setDados(null); }}>
              <SelectTrigger className="w-64"><SelectValue /></SelectTrigger>
              <SelectContent>
                {contratos.map((c) => <SelectItem key={c.id} value={c.id}>{c.cliente_nome} · {c.numero}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Button variant="outline" size="icon" onClick={carregar} title="Atualizar" disabled={carregando}>
            <RefreshCw className={carregando ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
          </Button>
        </div>
      </div>

      <section className="rounded-2xl border bg-card p-4 sm:p-5">
        <h2 className="font-semibold mb-3">Precisa da sua atenção</h2>
        {atencao.length === 0 ? (
          <p className="text-sm text-muted-foreground flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Tudo em dia. Nenhum orçamento esperando e nenhum documento vencendo.</p>
        ) : (
          <ul className="divide-y">
            {atencao.map((i) => {
              const Icone = i.chave.startsWith("orc") ? Receipt : i.chave === "docs" ? AlertTriangle : FileText;
              const cor = i.tom === "perigo" ? "bg-red-100 text-red-700" : i.tom === "atencao" ? "bg-amber-100 text-amber-700" : "bg-primary/10 text-primary";
              return (
                <li key={i.chave} className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center gap-3">
                  <span className="flex flex-1 min-w-0 items-start sm:items-center gap-3">
                    <span className={`h-9 w-9 shrink-0 rounded-full flex items-center justify-center ${cor}`}><Icone className="h-4 w-4" /></span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-medium">{i.titulo}</span>
                      <span className="block text-xs text-muted-foreground">{i.texto}</span>
                    </span>
                  </span>
                  {i.acao.href ? (
                    <Button asChild size="sm" variant={i.tom === "atencao" ? "default" : "outline"} className="gap-1 shrink-0">
                      <a href={i.acao.href} target="_blank" rel="noopener noreferrer">{i.acao.rotulo} <ChevronRight className="h-4 w-4" /></a>
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" className="gap-1 shrink-0" onClick={i.acao.onClick}>{i.acao.rotulo} <ChevronRight className="h-4 w-4" /></Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div id="abas-contrato" className="space-y-5 scroll-mt-20">
        <PainelContrato
          dados={dados}
          aba={aba}
          onAbaChange={setAba}
          onResponderAcesso={responderAcesso}
          buscar={buscar}
          abasExtras={[{
            valor: "pessoas",
            rotulo: `Pessoas (${dados.solicitantes?.length || 0})`,
            conteudo: <PessoasDoContrato contratoId={contratoId} pessoas={dados.solicitantes || []} onCadastrado={carregar} />,
          }]}
        />
      </div>
    </div>
  );
}

function PessoasDoContrato({ contratoId, pessoas, onCadastrado }: { contratoId: string; pessoas: Solicitante[]; onCadastrado: () => void }) {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [enviando, setEnviando] = useState(false);

  const cadastrar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nome.trim().length < 2) { toast({ title: "Informe o nome", variant: "destructive" }); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { toast({ title: "Informe um e-mail válido", variant: "destructive" }); return; }
    setEnviando(true);
    try {
      const { data, error } = await supabase.functions.invoke("invite-user", {
        body: { nome: nome.trim(), email: email.trim(), contrato_id: contratoId, redirectTo: buildPublicAppUrl("/auth/callback") },
      });
      let msg = (data as any)?.error as string | undefined;
      if (error) {
        try { msg = (await (error as any).context?.json?.())?.error || error.message; } catch { msg = error.message; }
        throw new Error(msg);
      }
      if ((data as any)?.success === false) {
        toast({ title: "Convite enviado com aviso", description: msg });
      } else {
        toast({ title: "Convite enviado", description: `${email.trim()} recebe um e-mail para criar a senha e já entra no portal de chamados.` });
      }
      setNome(""); setEmail("");
      onCadastrado();
    } catch (err: any) {
      toast({ title: "Não foi possível cadastrar", description: err.message, variant: "destructive" });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-xl border bg-card p-4 sm:p-5 space-y-3">
        <div>
          <p className="font-semibold flex items-center gap-2"><UserPlus className="h-4 w-4" /> Cadastrar quem abre chamados</p>
          <p className="text-xs text-muted-foreground">A pessoa recebe um e-mail para criar a senha. Ela só consegue abrir e acompanhar os próprios chamados.</p>
        </div>
        <form onSubmit={cadastrar} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome completo" autoComplete="off" />
          <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-mail" type="email" autoComplete="off" />
          <Button type="submit" disabled={enviando} className="gap-1.5">{enviando && <Loader2 className="h-4 w-4 animate-spin" />} Enviar convite</Button>
        </form>
      </section>

      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="border-b px-5 py-3 text-sm font-semibold flex items-center gap-2"><Users className="h-4 w-4" /> Quem abre chamados nestas unidades</div>
        {pessoas.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-muted-foreground">
            <Inbox className="h-8 w-8 mx-auto mb-2 text-muted-foreground/50" />
            Ninguém abriu chamado pelo portal no último ano. Cadastre as pessoas acima.
          </div>
        ) : (
          <div className="divide-y">
            {pessoas.map((p, i) => (
              <div key={`${p.email}-${i}`} className="flex flex-col gap-0.5 px-5 py-3 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                <div className="min-w-0">
                  <div className="font-medium truncate">{p.nome || p.email}</div>
                  <div className="text-xs text-muted-foreground truncate">{p.email}</div>
                </div>
                <div className="text-xs text-muted-foreground shrink-0">
                  {p.chamados ? `${p.chamados} chamado${p.chamados > 1 ? "s" : ""} · último ${dataBr(p.ultimo)}` : p.convidado_em ? `convidado em ${dataBr(p.convidado_em)}` : "sem chamados"}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
