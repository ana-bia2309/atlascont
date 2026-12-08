import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/use-user-role";
import { useCompanyModules } from "@/hooks/use-company-modules";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ArrowRight, Check, Sparkles } from "@/lib/icons";
import { naoVistas, novidadesParaMim, type Novidade } from "@/lib/novidades";
import { cn } from "@/lib/utils";

/** Um aviso de novidade (também usado na pré-visualização da tela do Super Admin). */
export function CartaoNovidade({ n, nova, onIr }: { n: Pick<Novidade, "titulo" | "resumo" | "itens" | "rota" | "publicada_em">; nova?: boolean; onIr?: (rota: string) => void }) {
  return (
    <div className={cn("space-y-2 rounded-lg border p-4", nova && "border-primary/30 bg-primary/[0.03]")}>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {nova && <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary-foreground">Novo</span>}
        {n.publicada_em ? format(new Date(n.publicada_em), "d 'de' MMMM", { locale: ptBR }) : "Rascunho"}
      </div>
      <p className="font-semibold leading-snug">{n.titulo}</p>
      {n.resumo && <p className="text-sm text-muted-foreground">{n.resumo}</p>}
      {n.itens.length > 0 && (
        <ul className="space-y-1">
          {n.itens.map((i, k) => (
            <li key={k} className="flex gap-2 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{i}</li>
          ))}
        </ul>
      )}
      {n.rota && onIr && (
        <Button size="sm" variant="outline" className="mt-1 gap-1.5" onClick={() => onIr(n.rota!)}>
          Ver agora <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  );
}

/**
 * Botão "Novidades" no topo do sistema. Abre sozinho uma vez quando há aviso novo
 * (depois do painel de boas-vindas) e fica com um ponto até a pessoa ver.
 */
export function Novidades() {
  const { session } = useAuth();
  const { role, loading: roleLoading } = useUserRole();
  const { modules, loading: modulesLoading } = useCompanyModules();
  const navigate = useNavigate();
  const userId = session?.user?.id;
  const [todas, setTodas] = useState<Novidade[]>([]);
  const [vistasEm, setVistasEm] = useState<string | null>(null);
  const [criadaEm, setCriadaEm] = useState<string | null>(null);
  const [aberto, setAberto] = useState(false);
  const [carregado, setCarregado] = useState(false);

  useEffect(() => {
    if (!userId || roleLoading || modulesLoading) return;
    let cancelado = false;
    (async () => {
      const [{ data: perfil }, { data: lista }] = await Promise.all([
        (supabase as any).from("profiles").select("created_at, boas_vindas_vista_em, novidades_vistas_em").eq("user_id", userId).maybeSingle(),
        (supabase as any).from("novidades").select("*").eq("publicada", true).order("publicada_em", { ascending: false }).limit(30),
      ]);
      if (cancelado) return;
      const minhas = novidadesParaMim((lista || []) as Novidade[], { modulos: modules, isAdmin: role === "administrador" });
      setTodas(minhas);
      setVistasEm(perfil?.novidades_vistas_em ?? null);
      setCriadaEm(perfil?.created_at ?? null);
      setCarregado(true);
      // Primeiro acesso: o painel de boas-vindas vem antes; as novidades esperam a próxima vez
      if (perfil?.boas_vindas_vista_em && naoVistas(minhas, perfil.novidades_vistas_em, perfil.created_at).length > 0) {
        setAberto(true);
      }
    })();
    return () => { cancelado = true; };
  }, [userId, role, roleLoading, modules, modulesLoading]);

  const novas = useMemo(() => new Set(naoVistas(todas, vistasEm, criadaEm).map((n) => n.id)), [todas, vistasEm, criadaEm]);

  const fechar = () => {
    setAberto(false);
    if (novas.size > 0) {
      setVistasEm(new Date().toISOString());
      (supabase as any).rpc("marcar_novidades_vistas").then(() => {});
    }
  };

  if (!carregado || todas.length === 0) return null;

  return (
    <>
      <button
        onClick={() => setAberto(true)}
        className="relative inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-2 text-sm transition-colors hover:bg-accent"
        title="O que há de novo no sistema"
      >
        <Sparkles className="h-4 w-4 text-primary" />
        <span className="hidden sm:inline">Novidades</span>
        {novas.size > 0 && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-background" />}
      </button>

      <Dialog open={aberto} onOpenChange={(o) => { if (!o) fechar(); }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[520px]" onOpenAutoFocus={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-primary" /> O que há de novo</DialogTitle>
            <DialogDescription>
              {novas.size > 0 ? `${novas.size === 1 ? "Uma novidade" : `${novas.size} novidades`} desde a sua última visita.` : "As últimas melhorias do Atlas Control."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {todas.slice(0, Math.max(5, novas.size)).map((n) => (
              <CartaoNovidade key={n.id} n={n} nova={novas.has(n.id)} onIr={(rota) => { fechar(); navigate(rota); }} />
            ))}
          </div>
          <Button className="w-full" onClick={fechar}>Entendi</Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
