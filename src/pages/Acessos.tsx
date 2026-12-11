import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "@/hooks/use-user-role";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { logActivity } from "@/lib/activity-log";
import { descreverAparelho } from "@/lib/aparelho";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusDot } from "@/components/ui/status-dot";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ChevronDown, ChevronRight, LogOut, MonitorSmartphone, Search, ShieldCheck } from "@/lib/icons";
import { cn } from "@/lib/utils";

type Sessao = { criada: string; ultima_atividade: string; navegador: string | null; duas_etapas: boolean };
type AparelhoConhecido = { descricao: string; primeiro: string; ultimo: string };
type Pessoa = {
  profile_id: string; nome: string | null; email: string | null; administrador: boolean;
  ultimo_login: string | null; sessoes: Sessao[]; aparelhos: AparelhoConhecido[];
};

const SETE_DIAS = 7 * 24 * 3600_000;
const dataHora = (d: string | null) => d
  ? new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
  : "Nunca entrou";

/** Para o administrador: quem entrou, quando e de quais aparelhos — e desconectar de todos os aparelhos. */
export default function Acessos() {
  const { role, loading: carregandoPerfil } = useUserRole();
  const { session } = useAuth();
  const admin = role === "administrador";
  const [pessoas, setPessoas] = useState<Pessoa[] | null>(null);
  const [busca, setBusca] = useState("");
  const [aberta, setAberta] = useState<string | null>(null);
  const [desconectar, setDesconectar] = useState<Pessoa | null>(null);
  const [desconectando, setDesconectando] = useState(false);

  const carregar = useCallback(async () => {
    const { data, error } = await (supabase as any).rpc("acessos_empresa");
    if (error) { toast({ title: "Não foi possível carregar os acessos", description: error.message, variant: "destructive" }); setPessoas([]); return; }
    setPessoas(data || []);
  }, []);
  useEffect(() => { if (admin) carregar(); }, [admin, carregar]);

  const filtradas = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return (pessoas || []).filter((p) => !t || (p.nome || "").toLowerCase().includes(t) || (p.email || "").toLowerCase().includes(t));
  }, [pessoas, busca]);

  const resumo = useMemo(() => {
    const agora = Date.now();
    const lista = pessoas || [];
    return {
      conectadas: lista.filter((p) => p.sessoes.length > 0).length,
      semana: lista.filter((p) => p.ultimo_login && agora - new Date(p.ultimo_login).getTime() < SETE_DIAS).length,
      aparelhosNovos: lista.reduce((n, p) => n + p.aparelhos.filter((a) => agora - new Date(a.primeiro).getTime() < SETE_DIAS).length, 0),
    };
  }, [pessoas]);

  const confirmarDesconectar = async () => {
    if (!desconectar) return;
    setDesconectando(true);
    const alvo = desconectar;
    const { data, error } = await (supabase as any).rpc("desconectar_usuario", { p_profile: alvo.profile_id });
    setDesconectando(false);
    setDesconectar(null);
    if (error) { toast({ title: "Não foi possível desconectar", description: error.message, variant: "destructive" }); return; }
    logActivity({ actionType: "edicao", module: "Acessos", description: `Desconectou ${alvo.nome || alvo.email} de todos os aparelhos` });
    if (alvo.email && alvo.email === session?.user?.email) {
      await supabase.auth.signOut({ scope: "local" });
      window.location.href = "/login";
      return;
    }
    toast({
      title: "Pronto",
      description: data ? `${data} ${data === 1 ? "sessão encerrada" : "sessões encerradas"}. A pessoa sai de todos os aparelhos em até 1 hora.` : "A pessoa não estava conectada em nenhum aparelho.",
    });
    carregar();
  };

  if (!carregandoPerfil && !admin) {
    return (
      <div className="space-y-6">
        <PageHeader title="Acessos" description="Quem da empresa entrou no Atlas, quando e de quais aparelhos." />
        <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">Só administradores veem os acessos da empresa. Para ver os seus aparelhos, abra Segurança da conta.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Acessos" description="Quem da empresa entrou no Atlas, quando e de quais aparelhos. Se algo parecer estranho, desconecte a pessoa de todos os aparelhos." />

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { rotulo: "Com sessão aberta", valor: resumo.conectadas, nota: "pessoas conectadas agora" },
          { rotulo: "Entraram na semana", valor: resumo.semana, nota: "últimos 7 dias" },
          { rotulo: "Aparelhos novos", valor: resumo.aparelhosNovos, nota: "primeiro acesso nos últimos 7 dias" },
        ].map((c) => (
          <div key={c.rotulo} className="rounded-xl border bg-card p-4">
            <p className="text-sm text-muted-foreground">{c.rotulo}</p>
            {pessoas ? <p className="mt-1 text-2xl font-semibold tabular-nums">{c.valor}</p> : <Skeleton className="mt-2 h-7 w-12" />}
            <p className="text-xs text-muted-foreground">{c.nota}</p>
          </div>
        ))}
      </div>

      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
          <h2 className="font-semibold">Pessoas da empresa</h2>
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome ou e-mail" className="pl-9" />
          </div>
        </div>

        {!pessoas ? (
          <div className="space-y-2 p-4"><Skeleton className="h-12" /><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
        ) : filtradas.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">Ninguém encontrado.</p>
        ) : (
          <ul className="divide-y">
            {filtradas.map((p) => {
              const expandida = aberta === p.profile_id;
              const conectada = p.sessoes.length > 0;
              return (
                <li key={p.profile_id}>
                  <div className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <button
                      type="button"
                      onClick={() => setAberta(expandida ? null : p.profile_id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      aria-expanded={expandida}
                    >
                      {expandida ? <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {p.nome || p.email || "—"}
                          {p.administrador && <span className="ml-2 text-xs font-normal text-muted-foreground">administrador</span>}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">{p.email}</p>
                      </div>
                    </button>
                    <div className="w-44 text-xs text-muted-foreground">
                      <span className="block text-[11px] uppercase tracking-wide">Último login</span>
                      {dataHora(p.ultimo_login)}
                    </div>
                    <div className="w-48">
                      {conectada
                        ? <StatusDot tone="sucesso" className="text-xs">Sessão aberta em {p.sessoes.length} {p.sessoes.length === 1 ? "aparelho" : "aparelhos"}</StatusDot>
                        : <StatusDot tone="apagado" className="text-xs">Sem sessão aberta</StatusDot>}
                    </div>
                    <Button size="sm" variant="outline" className="gap-1.5" disabled={!conectada} onClick={() => setDesconectar(p)}>
                      <LogOut className="h-4 w-4" /> Desconectar
                    </Button>
                  </div>

                  {expandida && (
                    <div className="grid gap-4 border-t bg-muted/30 px-5 py-4 md:grid-cols-2">
                      <div>
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Sessões abertas</p>
                        {p.sessoes.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma.</p> : (
                          <ul className="space-y-2">
                            {p.sessoes.map((s, i) => (
                              <li key={i} className="rounded-lg border bg-card px-3 py-2">
                                <p className="flex items-center gap-1.5 text-sm font-medium">
                                  <MonitorSmartphone className="h-4 w-4 text-muted-foreground" /> {descreverAparelho(s.navegador)}
                                  {s.duas_etapas && <span className="inline-flex items-center gap-1 text-xs font-normal text-emerald-700 dark:text-emerald-400"><ShieldCheck className="h-3.5 w-3.5" /> com código</span>}
                                </p>
                                <p className="text-xs text-muted-foreground">Entrou em {dataHora(s.criada)} · última atividade {dataHora(s.ultima_atividade)}</p>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                      <div>
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Aparelhos já usados</p>
                        {p.aparelhos.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum registrado ainda.</p> : (
                          <ul className="space-y-1.5">
                            {p.aparelhos.map((a, i) => (
                              <li key={i} className={cn("text-sm", Date.now() - new Date(a.primeiro).getTime() < SETE_DIAS && "font-medium")}>
                                {a.descricao}
                                <span className="text-xs font-normal text-muted-foreground"> · desde {dataHora(a.primeiro)} · último uso {dataHora(a.ultimo)}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="border-t px-5 py-2.5 text-xs text-muted-foreground">
          "Desconectar" encerra a sessão da pessoa em todos os aparelhos. Ela sai em até 1 hora e precisa entrar de novo com a senha. Se a senha pode ter vazado, peça também para ela trocar em Segurança da conta.
        </p>
      </section>

      <AlertDialog open={!!desconectar} onOpenChange={(o) => !o && setDesconectar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desconectar {desconectar?.nome || desconectar?.email} de todos os aparelhos?</AlertDialogTitle>
            <AlertDialogDescription>
              {desconectar?.email === session?.user?.email
                ? "Esta é a sua conta: você também sai deste aparelho agora."
                : "A pessoa sai de todos os computadores e celulares em até 1 hora e precisa entrar de novo com a senha."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmarDesconectar} disabled={desconectando}>Desconectar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
