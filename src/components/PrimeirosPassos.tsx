import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { useCompanyModules } from "@/hooks/use-company-modules";
import { useUserRole } from "@/hooks/use-user-role";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ArrowRight, Check, Copy, MessageCircle, Rocket, X } from "@/lib/icons";
import { isModuleEnabled } from "@/lib/company-modules";
import { buildPublicAppUrl } from "@/lib/publicAppUrl";
import { montarPassos, resumoPassos, type ProgressoImplantacao } from "@/lib/primeirosPassos";
import { cn } from "@/lib/utils";

/**
 * Cartão "Configure o Atlas Control" no topo do Dashboard, só para o administrador,
 * enquanto a implantação não termina. Os passos se marcam sozinhos.
 */
export function PrimeirosPassos() {
  const { role } = useUserRole();
  const { companyId } = useCompany();
  const { modules } = useCompanyModules();
  const navigate = useNavigate();
  const [progresso, setProgresso] = useState<ProgressoImplantacao | null>(null);
  const [linksAberto, setLinksAberto] = useState(false);
  const [tokenPedido, setTokenPedido] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const { data } = await (supabase as any).rpc("progresso_implantacao");
    setProgresso(data ?? null);
  }, []);

  useEffect(() => { if (role === "administrador") carregar(); }, [role, carregar]);

  if (role !== "administrador" || !progresso || progresso.oculto_em) return null;
  const passos = montarPassos(progresso, modules);
  const { feitos, total, completo } = resumoPassos(passos);
  if (!total || completo) return null;

  const marcar = async (passo: "qr" | "links" | "oculto") => {
    await (supabase as any).rpc("marcar_implantacao", { p_passo: passo });
    carregar();
  };

  const abrirLinks = async () => {
    setLinksAberto(true);
    if (isModuleEnabled(modules, "comercial") && companyId) {
      const { data } = await (supabase as any).from("companies").select("pedido_orcamento_token").eq("id", companyId).maybeSingle();
      setTokenPedido(data?.pedido_orcamento_token ?? null);
    }
  };

  const copiar = async (texto: string) => {
    try { await navigator.clipboard.writeText(texto); toast({ title: "Link copiado" }); } catch { toast({ title: "Não foi possível copiar", variant: "destructive" }); }
    marcar("links");
  };

  const proximo = passos.find((p) => !p.feito);
  const portal = buildPublicAppUrl("/portal-cliente");
  const pedido = tokenPedido ? buildPublicAppUrl(`/pedir-orcamento/${tokenPedido}`) : null;

  return (
    <>
      <Card className="mb-6 border-primary/20">
        <CardContent className="space-y-4 p-5">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Rocket className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Configure o Atlas Control</p>
              <p className="text-sm text-muted-foreground">
                {feitos} de {total} passos prontos{proximo ? `. Próximo: ${proximo.titulo.charAt(0).toLowerCase() + proximo.titulo.slice(1)}.` : "."}
              </p>
            </div>
            <Button variant="ghost" size="sm" className="shrink-0 gap-1 text-muted-foreground" onClick={() => marcar("oculto")} title="Esconder este cartão">
              <X className="h-4 w-4" /> Ocultar
            </Button>
          </div>

          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.round((feitos / total) * 100)}%` }} />
          </div>

          <ol className="grid gap-2 md:grid-cols-2">
            {passos.map((p, i) => (
              <li key={p.chave} className={cn("flex items-start gap-3 rounded-lg border p-3", p.feito ? "bg-muted/30" : "bg-card")}>
                <span className={cn("mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                  p.feito ? "bg-emerald-600 text-white" : "border border-border bg-background text-muted-foreground")}>
                  {p.feito ? <Check className="h-3.5 w-3.5" /> : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={cn("text-sm font-medium", p.feito && "text-muted-foreground")}>{p.titulo}</p>
                  <p className="text-xs text-muted-foreground">{p.feito && p.detalhe ? p.detalhe : p.descricao}</p>
                </div>
                {!p.feito && (
                  <Button size="sm" variant="outline" className="shrink-0 gap-1"
                    onClick={() => (p.rota ? navigate(p.rota) : abrirLinks())}>
                    {p.botao} <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                )}
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted-foreground">Os passos ficam marcados sozinhos quando o sistema percebe que foram feitos.</p>
        </CardContent>
      </Card>

      <Dialog open={linksAberto} onOpenChange={setLinksAberto}>
        <DialogContent className="sm:max-w-[560px]" onOpenAutoFocus={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>Como as pessoas abrem chamado</DialogTitle>
            <DialogDescription>Mande estes links para moradores, funcionários ou clientes. Copiar um deles marca o passo como feito.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            <div className="space-y-1.5">
              <p className="font-medium">Portal de chamados</p>
              <p className="text-xs text-muted-foreground">Quem tem cadastro entra aqui para abrir e acompanhar chamados. Quem não tem pode ler o QR Code do equipamento.</p>
              <div className="flex gap-2">
                <Input readOnly value={portal} className="h-9 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => copiar(portal)}><Copy className="h-4 w-4" /> Copiar</Button>
                <Button size="sm" variant="outline" asChild>
                  <a href={`https://wa.me/?text=${encodeURIComponent(`Para abrir um chamado de manutenção: ${portal}`)}`} target="_blank" rel="noopener" onClick={() => marcar("links")} title="WhatsApp"><MessageCircle className="h-4 w-4" /></a>
                </Button>
              </div>
            </div>
            {isModuleEnabled(modules, "comercial") && (
              <div className="space-y-1.5 border-t pt-4">
                <p className="font-medium">Pedido de orçamento</p>
                {pedido ? (
                  <div className="flex gap-2">
                    <Input readOnly value={pedido} className="h-9 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
                    <Button size="sm" variant="outline" className="gap-1.5" onClick={() => copiar(pedido)}><Copy className="h-4 w-4" /> Copiar</Button>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    O link ainda não foi criado. <button className="text-primary hover:underline" onClick={() => { setLinksAberto(false); navigate("/pedidos-orcamento"); }}>Criar em Pedidos de orçamento</button>.
                  </p>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Rótulo curto do progresso de uma empresa, para a tela Gerenciar Empresas. */
export function progressoTexto(p: ProgressoImplantacao | undefined, modulos: string[] | null) {
  if (!p) return null;
  const { feitos, total, completo } = resumoPassos(montarPassos(p, modulos));
  return { texto: `${feitos}/${total}`, completo };
}
