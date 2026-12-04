import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusDot } from "@/components/ui/status-dot";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RefreshCw, CheckCircle2, ChevronDown, ChevronRight, Bug } from "@/lib/icons";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const SUPER_ADMIN_EMAIL = "anafranca00@icloud.com";

type Erro = {
  id: string;
  created_at: string;
  company_id: string | null;
  user_email: string | null;
  rota: string | null;
  mensagem: string;
  detalhes: string | null;
  navegador: string | null;
  origem: string | null;
  resolvido_em: string | null;
};

type Grupo = {
  chave: string;
  mensagem: string;
  ocorrencias: Erro[];
  ultima: string;
  empresas: string[];
  usuarios: string[];
  rotas: string[];
};

const fmt = (d: string) => format(new Date(d), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });

const ORIGEM: Record<string, string> = {
  componente: "Tela quebrou",
  janela: "Erro de script",
  promessa: "Falha em carregamento",
  tela: "Erro registrado",
};

export default function ErrosSistema() {
  const { session } = useAuth();
  const isSuperAdmin = session?.user?.email === SUPER_ADMIN_EMAIL;
  const [erros, setErros] = useState<Erro[]>([]);
  const [empresas, setEmpresas] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [aba, setAba] = useState<"abertos" | "resolvidos">("abertos");
  const [abertos, setAbertos] = useState<Record<string, boolean>>({});

  const carregar = useCallback(async () => {
    setLoading(true);
    const [eRes, cRes]: any = await Promise.all([
      (supabase as any).from("erros_sistema").select("*").order("created_at", { ascending: false }).limit(1000),
      (supabase as any).from("companies").select("id, name"),
    ]);
    if (eRes.error) toast({ title: "Erro ao carregar", description: eRes.error.message, variant: "destructive" });
    setErros(eRes.data || []);
    setEmpresas(Object.fromEntries((cRes.data || []).map((c: any) => [c.id, c.name])));
    setLoading(false);
  }, []);

  useEffect(() => { if (isSuperAdmin) carregar(); }, [isSuperAdmin, carregar]);

  const grupos = useMemo(() => {
    const lista = erros.filter((e) => (aba === "abertos" ? !e.resolvido_em : !!e.resolvido_em));
    const mapa = new Map<string, Grupo>();
    for (const e of lista) {
      const chave = `${e.origem}|${e.mensagem}`;
      const g = mapa.get(chave) || { chave, mensagem: e.mensagem, ocorrencias: [], ultima: e.created_at, empresas: [], usuarios: [], rotas: [] };
      g.ocorrencias.push(e);
      if (e.created_at > g.ultima) g.ultima = e.created_at;
      const emp = e.company_id ? empresas[e.company_id] || "Empresa removida" : "Sem login";
      if (!g.empresas.includes(emp)) g.empresas.push(emp);
      if (e.user_email && !g.usuarios.includes(e.user_email)) g.usuarios.push(e.user_email);
      const rota = (e.rota || "").split("?")[0];
      if (rota && !g.rotas.includes(rota)) g.rotas.push(rota);
      mapa.set(chave, g);
    }
    return [...mapa.values()].sort((a, b) => b.ultima.localeCompare(a.ultima));
  }, [erros, empresas, aba]);

  const totalAbertos = useMemo(() => erros.filter((e) => !e.resolvido_em).length, [erros]);

  const resolver = async (g: Grupo) => {
    const ids = g.ocorrencias.map((o) => o.id);
    const { error } = await (supabase as any).from("erros_sistema").update({ resolvido_em: new Date().toISOString() }).in("id", ids);
    if (error) { toast({ title: "Não foi possível marcar", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Marcado como resolvido" });
    carregar();
  };

  if (session && !isSuperAdmin) return <Navigate to="/dashboard" replace />;

  return (
    <div>
      <PageHeader
        className="mb-6"
        title="Erros do sistema"
        description="Erros que aconteceram na tela dos usuários, agrupados. Use para corrigir problemas antes que o cliente precise avisar."
        actions={
          <Button variant="outline" size="sm" className="gap-2" onClick={carregar}>
            <RefreshCw className="h-4 w-4" /> Atualizar
          </Button>
        }
      />

      <Tabs value={aba} onValueChange={(v) => setAba(v as any)} className="mb-4">
        <TabsList>
          <TabsTrigger value="abertos">Abertos{totalAbertos ? ` (${totalAbertos})` : ""}</TabsTrigger>
          <TabsTrigger value="resolvidos">Resolvidos</TabsTrigger>
        </TabsList>
      </Tabs>

      {loading ? (
        <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-20 w-full" />)}</div>
      ) : grupos.length === 0 ? (
        <EmptyState
          icon={aba === "abertos" ? CheckCircle2 : Bug}
          title={aba === "abertos" ? "Nenhum erro em aberto" : "Nenhum erro resolvido ainda"}
          description={aba === "abertos" ? "Quando algo der errado na tela de alguém, aparece aqui." : undefined}
        />
      ) : (
        <div className="space-y-3">
          {grupos.map((g) => {
            const aberto = !!abertos[g.chave];
            const ex = g.ocorrencias[0];
            return (
              <div key={g.chave} className="rounded-lg border bg-card">
                <div className="flex flex-wrap items-start gap-3 p-4">
                  <button
                    type="button"
                    onClick={() => setAbertos((s) => ({ ...s, [g.chave]: !aberto }))}
                    className="mt-0.5 text-muted-foreground hover:text-foreground"
                    aria-label={aberto ? "Recolher" : "Ver detalhes"}
                  >
                    {aberto ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-medium">{g.mensagem}</p>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <StatusDot tone={aba === "abertos" ? "perigo" : "sucesso"} className="text-xs font-normal text-muted-foreground">
                        {ORIGEM[ex.origem || ""] || ex.origem || "Erro"}
                      </StatusDot>
                      <span>{g.ocorrencias.length} {g.ocorrencias.length === 1 ? "vez" : "vezes"}</span>
                      <span>Última: {fmt(g.ultima)}</span>
                      <span>{g.empresas.join(", ")}</span>
                      {g.rotas.length > 0 && <span className="font-mono">{g.rotas.slice(0, 3).join(", ")}{g.rotas.length > 3 ? "…" : ""}</span>}
                    </div>
                  </div>
                  {aba === "abertos" && (
                    <Button size="sm" variant="outline" className="gap-1.5" onClick={() => resolver(g)}>
                      <CheckCircle2 className="h-4 w-4" /> Resolvido
                    </Button>
                  )}
                </div>
                {aberto && (
                  <div className="space-y-3 border-t px-4 py-3 text-sm">
                    {g.usuarios.length > 0 && (
                      <p><span className="text-muted-foreground">Usuários: </span>{g.usuarios.join(", ")}</p>
                    )}
                    <p className="break-all"><span className="text-muted-foreground">Navegador: </span>{ex.navegador || "—"}</p>
                    {ex.detalhes && (
                      <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-3 font-mono text-xs">{ex.detalhes}</pre>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
