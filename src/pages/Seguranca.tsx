import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "@/hooks/use-user-role";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusDot } from "@/components/ui/status-dot";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { KeyRound, LifeBuoy, Loader2, LogOut, MonitorSmartphone, ShieldCheck, Smartphone, Users } from "@/lib/icons";
import { chaveDoAparelho } from "@/lib/aparelho";
import { CadastroSegundaEtapa, CodigosRecuperacao, MedidorSenha } from "@/components/seguranca/SegundaEtapa";
import { forcaSenha, senhaAceita } from "@/lib/segundaEtapa";
import { ehVisitanteDemo } from "@/lib/demo";

type Aparelho = { id: string; chave: string; descricao: string; primeiro_acesso: string; ultimo_acesso: string };
type Pessoa = { profile_id: string; nome: string | null; email: string | null; administrador: boolean; ativa: boolean; ativada_em: string | null };
const dataBR = (d: string | null) => (d ? new Date(d).toLocaleDateString("pt-BR") : "—");
const dataHoraBR = (d: string) => new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Segurança da conta: confirmação em duas etapas, troca de senha e (administrador) quem já ativou. */
export default function Seguranca() {
  const { role } = useUserRole();
  const { session } = useAuth();
  const admin = role === "administrador";
  const [minha, setMinha] = useState<{ fatorId: string | null; desde: string | null; obrigatoria: boolean } | null>(null);
  const [cadastrando, setCadastrando] = useState(false);
  const [desativarMinha, setDesativarMinha] = useState(false);
  const [pessoas, setPessoas] = useState<Pessoa[] | null>(null);
  const [desativarDe, setDesativarDe] = useState<Pessoa | null>(null);
  const [senha, setSenha] = useState("");
  const [confirma, setConfirma] = useState("");
  const [salvandoSenha, setSalvandoSenha] = useState(false);
  const [aparelhos, setAparelhos] = useState<Aparelho[] | null>(null);
  const [sairDeTodos, setSairDeTodos] = useState(false);
  const [restantes, setRestantes] = useState<number | null>(null);
  const [gerandoCodigos, setGerandoCodigos] = useState(false);
  const [confirmarNovosCodigos, setConfirmarNovosCodigos] = useState(false);
  const esteAparelho = chaveDoAparelho();

  const carregar = useCallback(async () => {
    const [{ data: fatores }, { data: obrig }] = await Promise.all([
      supabase.auth.mfa.listFactors(),
      (supabase as any).rpc("segunda_etapa_obrigatoria"),
    ]);
    const f = (fatores?.totp || []).find((x: any) => x.status === "verified");
    setMinha({ fatorId: f?.id || null, desde: f?.created_at || null, obrigatoria: !!obrig });
    if (f) {
      const { data: n } = await (supabase as any).rpc("codigos_recuperacao_restantes");
      setRestantes(typeof n === "number" ? n : 0);
    } else {
      setRestantes(null);
    }
    const { data: meus } = await (supabase as any)
      .from("aparelhos_conhecidos").select("id, chave, descricao, primeiro_acesso, ultimo_acesso")
      .order("ultimo_acesso", { ascending: false });
    setAparelhos(meus || []);
    if (admin) {
      const { data } = await (supabase as any).rpc("segunda_etapa_usuarios");
      setPessoas(data || []);
    }
  }, [admin]);
  useEffect(() => { carregar(); }, [carregar]);

  const confirmarDesativarMinha = async () => {
    if (!minha?.fatorId) return;
    const { error } = await supabase.auth.mfa.unenroll({ factorId: minha.fatorId });
    setDesativarMinha(false);
    if (error) { toast({ title: "Não foi possível desativar", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Confirmação em duas etapas desativada" });
    await supabase.auth.refreshSession();
    carregar();
  };

  const confirmarDesativarDe = async () => {
    if (!desativarDe) return;
    const { error } = await (supabase as any).rpc("desativar_segunda_etapa", { p_profile: desativarDe.profile_id });
    setDesativarDe(null);
    if (error) { toast({ title: "Não foi possível desativar", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Desativada", description: "No próximo acesso a pessoa entra só com a senha (administradores cadastram de novo)." });
    carregar();
  };

  const confirmarSairDeTodos = async () => {
    setSairDeTodos(false);
    const { error } = await supabase.auth.signOut({ scope: "global" });
    if (error) { toast({ title: "Não foi possível sair de todos os aparelhos", description: error.message, variant: "destructive" }); return; }
    window.location.href = "/login";
  };

  const trocarSenha = async () => {
    if (!senhaAceita(senha)) { toast({ title: "Senha fraca", description: `Use ${forcaSenha(senha).faltando.join(", ")}.`, variant: "destructive" }); return; }
    if (senha !== confirma) { toast({ title: "As senhas não conferem", variant: "destructive" }); return; }
    setSalvandoSenha(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    setSalvandoSenha(false);
    if (error) {
      const msg = /reauth|recent/i.test(error.message) ? "Por segurança, saia e entre de novo no Atlas e tente trocar a senha logo em seguida." : error.message;
      toast({ title: "Não foi possível trocar a senha", description: msg, variant: "destructive" });
      return;
    }
    setSenha(""); setConfirma("");
    toast({ title: "Senha trocada", description: "Use a nova senha no próximo acesso." });
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Segurança da conta" description="Proteja o seu acesso ao Atlas Control." />

      <section className="rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10"><Smartphone className="h-5 w-5 text-primary" /></div>
            <div>
              <h2 className="font-semibold">Confirmação em duas etapas</h2>
              <p className="text-sm text-muted-foreground">Além da senha, o login pede um código do app autenticador do celular. Mesmo que alguém descubra a sua senha, não entra sem o seu celular.</p>
              {minha && (
                <div className="mt-2">
                  {minha.fatorId
                    ? <StatusDot tone="sucesso">Ativa desde {dataBR(minha.desde)}</StatusDot>
                    : <StatusDot tone="apagado">Desativada</StatusDot>}
                  {minha.obrigatoria && <span className="ml-3 text-xs text-muted-foreground">Obrigatória para administradores</span>}
                </div>
              )}
            </div>
          </div>
          {ehVisitanteDemo(session?.user?.email) ? (
            <span className="text-xs text-muted-foreground">Indisponível na demonstração</span>
          ) : !minha ? <Skeleton className="h-9 w-28" /> : minha.fatorId ? (
            !minha.obrigatoria && <Button variant="outline" onClick={() => setDesativarMinha(true)}>Desativar</Button>
          ) : (
            <Button className="gap-1.5" onClick={() => setCadastrando(true)}><ShieldCheck className="h-4 w-4" /> Ativar</Button>
          )}
        </div>

        {minha?.fatorId && restantes !== null && !ehVisitanteDemo(session?.user?.email) && (
          <div className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 ${restantes <= 2 ? "border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/40" : "bg-muted/30"}`}>
            <div className="flex min-w-0 flex-1 basis-72 items-start gap-2.5">
              <LifeBuoy className={`mt-0.5 h-4 w-4 shrink-0 ${restantes <= 2 ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground"}`} />
              <div>
                <p className="text-sm font-medium">Códigos de recuperação</p>
                <p className="text-sm text-muted-foreground">
                  {restantes === 0
                    ? "Você ainda não tem códigos de recuperação. Gere agora e guarde num lugar seguro: são eles que liberam a sua conta se você perder o celular."
                    : restantes <= 2
                      ? `Restam só ${restantes} ${restantes === 1 ? "código" : "códigos"}. Gere novos para não ficar sem.`
                      : `${restantes} códigos disponíveis para entrar se você perder o celular.`}
                </p>
              </div>
            </div>
            <Button size="sm" variant={restantes <= 2 ? "default" : "outline"} onClick={() => (restantes === 0 ? setGerandoCodigos(true) : setConfirmarNovosCodigos(true))}>
              {restantes === 0 ? "Gerar códigos" : "Gerar novos códigos"}
            </Button>
          </div>
        )}
      </section>

      <section className="rounded-xl border bg-card p-5">
        <div className="flex gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10"><KeyRound className="h-5 w-5 text-primary" /></div>
          <div className="w-full max-w-md space-y-3">
            <div>
              <h2 className="font-semibold">Trocar senha</h2>
              <p className="text-sm text-muted-foreground">Mínimo de 8 caracteres, com letras e números.</p>
            </div>
            <div className="space-y-1.5">
              <Label>Nova senha</Label>
              <Input type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} />
              <MedidorSenha senha={senha} />
            </div>
            <div className="space-y-1.5">
              <Label>Repita a nova senha</Label>
              <Input type="password" autoComplete="new-password" value={confirma} onChange={(e) => setConfirma(e.target.value)} />
            </div>
            <Button onClick={trocarSenha} disabled={!senha || salvandoSenha} className="gap-1.5">
              {salvandoSenha && <Loader2 className="h-4 w-4 animate-spin" />} Trocar senha
            </Button>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
          <div className="flex items-center gap-2">
            <MonitorSmartphone className="h-4 w-4 text-primary" />
            <h2 className="font-semibold">Meus aparelhos</h2>
          </div>
          {!ehVisitanteDemo(session?.user?.email) && (
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setSairDeTodos(true)}>
              <LogOut className="h-4 w-4" /> Sair de todos os aparelhos
            </Button>
          )}
        </div>
        {!aparelhos ? <Skeleton className="m-4 h-16" /> : aparelhos.length === 0 ? (
          <p className="px-5 py-4 text-sm text-muted-foreground">Nenhum aparelho registrado ainda.</p>
        ) : (
          <ul className="divide-y">
            {aparelhos.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <div>
                  <p className="text-sm font-medium">
                    {a.descricao}
                    {a.chave === esteAparelho && <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">Este aparelho</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">Primeiro acesso em {dataHoraBR(a.primeiro_acesso)}</p>
                </div>
                <span className="text-xs text-muted-foreground">Último uso: {dataHoraBR(a.ultimo_acesso)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="border-t px-5 py-2.5 text-xs text-muted-foreground">Viu um aparelho que não é seu? Troque a senha acima e use "Sair de todos os aparelhos". Por segurança, o Atlas também encerra a sessão depois de 24 horas sem uso.</p>
      </section>

      {admin && (
        <section className="overflow-hidden rounded-xl border bg-card">
          <div className="flex items-center gap-2 border-b px-5 py-3">
            <Users className="h-4 w-4 text-primary" />
            <h2 className="font-semibold">Pessoas da empresa</h2>
            {pessoas && <span className="text-xs text-muted-foreground">· {pessoas.filter((p) => p.ativa).length} de {pessoas.length} com a confirmação ativa</span>}
          </div>
          {!pessoas ? <Skeleton className="m-4 h-24" /> : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>E-mail</TableHead><TableHead>Confirmação em duas etapas</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>
                  {pessoas.map((p) => (
                    <TableRow key={p.profile_id}>
                      <TableCell className="font-medium">{p.nome || "—"}{p.administrador && <span className="ml-2 text-xs text-muted-foreground">administrador</span>}</TableCell>
                      <TableCell className="text-muted-foreground">{p.email || "—"}</TableCell>
                      <TableCell>
                        {p.ativa ? <StatusDot tone="sucesso">Ativa desde {dataBR(p.ativada_em)}</StatusDot>
                          : p.administrador ? <StatusDot tone="atencao">Ainda não ativou (vai ativar no próximo acesso)</StatusDot>
                          : <StatusDot tone="apagado">Não ativou</StatusDot>}
                      </TableCell>
                      <TableCell className="text-right">
                        {p.ativa && p.email !== session?.user?.email && <Button size="sm" variant="ghost" onClick={() => setDesativarDe(p)}>Desativar</Button>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <p className="border-t px-5 py-2.5 text-xs text-muted-foreground">Use "Desativar" quando alguém perder ou trocar de celular. No próximo acesso a pessoa entra só com a senha; administradores cadastram o celular novo.</p>
        </section>
      )}

      <Dialog open={cadastrando} onOpenChange={setCadastrando}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Ativar confirmação em duas etapas</DialogTitle>
            <DialogDescription>Leva menos de um minuto.</DialogDescription>
          </DialogHeader>
          {cadastrando && (
            <CadastroSegundaEtapa onConcluido={() => {
              setCadastrando(false);
              toast({ title: "Confirmação em duas etapas ativada", description: "Nos próximos acessos o Atlas vai pedir o código do app." });
              carregar();
            }} />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={gerandoCodigos} onOpenChange={(o) => { if (!o) { setGerandoCodigos(false); carregar(); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader className="sr-only">
            <DialogTitle>Códigos de recuperação</DialogTitle>
            <DialogDescription>Guarde estes códigos num lugar seguro.</DialogDescription>
          </DialogHeader>
          {gerandoCodigos && (
            <CodigosRecuperacao textoBotao="Pronto" onConcluido={() => { setGerandoCodigos(false); carregar(); }} />
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmarNovosCodigos} onOpenChange={setConfirmarNovosCodigos}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Gerar novos códigos de recuperação?</AlertDialogTitle>
            <AlertDialogDescription>Os códigos que você guardou antes deixam de valer. Guarde os novos assim que aparecerem.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => { setConfirmarNovosCodigos(false); setGerandoCodigos(true); }}>Gerar novos</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={desativarMinha} onOpenChange={setDesativarMinha}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desativar a confirmação em duas etapas?</AlertDialogTitle>
            <AlertDialogDescription>O login volta a pedir só a senha. Dá para ativar de novo quando quiser.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmarDesativarMinha}>Desativar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={sairDeTodos} onOpenChange={setSairDeTodos}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sair de todos os aparelhos?</AlertDialogTitle>
            <AlertDialogDescription>A sua conta será desconectada em todos os computadores e celulares, inclusive neste. Os outros aparelhos saem em até 1 hora. Depois, é só entrar de novo.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmarSairDeTodos}>Sair de todos</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!desativarDe} onOpenChange={(o) => !o && setDesativarDe(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desativar para {desativarDe?.nome || desativarDe?.email}?</AlertDialogTitle>
            <AlertDialogDescription>Use quando a pessoa perdeu ou trocou de celular. Ela entra só com a senha no próximo acesso{desativarDe?.administrador ? " e cadastra o celular novo" : ""}.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmarDesativarDe}>Desativar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
