import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/use-user-role";
import { useCompanyModules } from "@/hooks/use-company-modules";
import { isModuleEnabled } from "@/lib/company-modules";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ArrowRight, Check } from "@/lib/icons";
import { cn } from "@/lib/utils";

/**
 * Painel de boas-vindas: aparece uma única vez para cada usuário, no primeiro
 * acesso (profiles.boas_vindas_vista_em vazio). Ao fechar, fica marcado como visto.
 *
 * - Administrador da empresa: "Primeiros passos" com o que já foi feito
 *   (unidades, equipamentos, equipe, primeira O.S.), cada um com atalho.
 * - Demais usuários: dicas rápidas de onde encontrar as coisas.
 */

export type PassoBoasVindas = {
  titulo: string;
  descricao: string;
  rota: string;
  feito?: boolean;
};

type ConteudoProps = {
  nome: string;
  empresa: string | null;
  isAdmin: boolean;
  passos: PassoBoasVindas[];
  onIr: (rota: string) => void;
  onFechar: () => void;
};

/** Parte visual do painel (separada para poder ser vista/testada sozinha). */
export function BoasVindasConteudo({ nome, empresa, isAdmin, passos, onIr, onFechar }: ConteudoProps) {
  const primeiroNome = (nome || "").trim().split(/\s+/)[0] || "";
  const feitos = passos.filter((p) => p.feito).length;

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="flex items-center gap-2.5">
          <img src="/icons/icon-128.png" alt="" className="h-9 w-9 object-contain" />
          <span className="text-[15px] font-bold tracking-tight text-primary">Atlas Control</span>
        </div>
        <div className="space-y-1">
          <DialogTitle className="text-xl font-bold tracking-tight">
            Boas-vindas{primeiroNome ? `, ${primeiroNome}` : ""}!
          </DialogTitle>
          <DialogDescription>
            {empresa ? <>Você está no ambiente da <span className="font-medium text-foreground">{empresa}</span>. </> : null}
            {isAdmin
              ? "Estes são os primeiros passos para deixar o sistema pronto para a sua equipe."
              : "Aqui vão alguns atalhos para você começar."}
          </DialogDescription>
        </div>
      </div>

      {isAdmin && passos.length > 0 && (
        <div className="flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${Math.round((feitos / passos.length) * 100)}%` }}
            />
          </div>
          <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
            {feitos} de {passos.length} concluídos
          </span>
        </div>
      )}

      <ol className="space-y-2">
        {passos.map((p, i) => (
          <li key={p.rota + i}>
            <button
              type="button"
              onClick={() => onIr(p.rota)}
              className="group flex w-full items-start gap-3 rounded-lg border bg-card p-3 text-left transition-colors hover:bg-muted/50"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                  p.feito ? "bg-emerald-600 text-white" : "border border-border bg-background text-muted-foreground",
                )}
              >
                {p.feito ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block text-sm font-medium", p.feito && "text-muted-foreground")}>
                  {p.titulo}
                  {p.feito && <span className="sr-only"> (concluído)</span>}
                </span>
                <span className="block text-xs text-muted-foreground">{p.descricao}</span>
              </span>
              <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </button>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <p className="text-xs text-muted-foreground">{isAdmin ? "O progresso continua no topo do Dashboard até tudo ficar pronto." : "Este painel aparece só no primeiro acesso."}</p>
        <Button onClick={onFechar}>Começar a usar</Button>
      </div>
    </div>
  );
}

export function BoasVindasDialog() {
  const { session } = useAuth();
  const { role, loading: roleLoading } = useUserRole();
  const { modules, loading: modulesLoading } = useCompanyModules();
  const navigate = useNavigate();
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [empresa, setEmpresa] = useState<string | null>(null);
  const [passos, setPassos] = useState<PassoBoasVindas[]>([]);
  const userId = session?.user?.id;
  const isAdmin = role === "administrador";

  useEffect(() => {
    if (!userId || roleLoading || modulesLoading) return;
    let cancelado = false;

    (async () => {
      const { data: perfil }: any = await (supabase as any)
        .from("profiles")
        .select("nome, company_id, boas_vindas_vista_em")
        .eq("user_id", userId)
        .maybeSingle();

      // Já viu (ou não foi possível ler): não mostra nada
      if (cancelado || !perfil || perfil.boas_vindas_vista_em) return;

      let nomeEmpresa: string | null = null;
      if (perfil.company_id) {
        const { data: c }: any = await (supabase as any)
          .from("companies").select("name").eq("id", perfil.company_id).maybeSingle();
        nomeEmpresa = c?.name ?? null;
      }

      const lista: PassoBoasVindas[] = [];
      if (isAdmin && perfil.company_id) {
        const contar = async (tabela: string) => {
          const { count } = await (supabase as any)
            .from(tabela).select("id", { count: "exact", head: true }).eq("company_id", perfil.company_id);
          return count ?? 0;
        };
        const [unidades, ativos, pessoas, ordens] = await Promise.all([
          contar("blocos"), contar("ativos"), contar("profiles"), contar("ordens_servico"),
        ]);
        if (isModuleEnabled(modules, "cadastros")) {
          lista.push({ titulo: "Cadastre as unidades de manutenção", descricao: "Prédios, blocos ou unidades atendidas.", rota: "/blocos", feito: unidades > 0 });
          lista.push({ titulo: "Cadastre os equipamentos", descricao: "Ar-condicionado, quadros, bombas… com código e local. Depois é só imprimir as etiquetas com QR code.", rota: "/ativos", feito: ativos > 0 });
          lista.push({ titulo: "Convide sua equipe", descricao: "Crie o acesso de técnicos, fiscais e gestores.", rota: "/controle-acesso", feito: pessoas > 1 });
        }
        if (isModuleEnabled(modules, "os")) {
          lista.push({ titulo: "Abra a primeira ordem de serviço", descricao: "Registre um serviço e acompanhe do início ao fim.", rota: "/ordens-servico", feito: ordens > 0 });
        }
      } else {
        if (isModuleEnabled(modules, "os")) {
          lista.push({ titulo: "Suas ordens de serviço", descricao: "As O.S. em que você está como responsável ou colaborador.", rota: "/minhas-ordens-servico" });
        }
        lista.push({ titulo: "Painel inicial", descricao: "Resumo do dia, prazos e avisos importantes. Use Ctrl K para buscar qualquer coisa.", rota: "/dashboard" });
      }

      if (cancelado) return;
      setNome(perfil.nome || "");
      setEmpresa(nomeEmpresa);
      setPassos(lista);
      setAberto(true);
    })();

    return () => { cancelado = true; };
  }, [userId, roleLoading, modulesLoading, isAdmin, modules]);

  const marcarVisto = () => {
    (supabase as any).rpc("marcar_boas_vindas_vista").then(() => {});
  };

  const fechar = () => {
    setAberto(false);
    marcarVisto();
  };

  const ir = (rota: string) => {
    fechar();
    navigate(rota);
  };

  return (
    <Dialog open={aberto} onOpenChange={(o) => { if (!o) fechar(); }}>
      <DialogContent
        className="sm:max-w-[520px] bg-card max-h-[90vh] overflow-y-auto"
        // Não destaca o primeiro passo ao abrir (o foco vai para a janela)
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <BoasVindasConteudo
          nome={nome}
          empresa={empresa}
          isAdmin={isAdmin}
          passos={passos}
          onIr={ir}
          onFechar={fechar}
        />
      </DialogContent>
    </Dialog>
  );
}
