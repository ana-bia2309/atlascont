import { useEffect, useState } from "react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusDot } from "@/components/ui/status-dot";
import { Copy, Loader2, Mail, MessageCircle } from "@/lib/icons";
import { buildPublicAppUrl } from "@/lib/publicAppUrl";
import { telefoneWhatsApp } from "@/lib/pedidoOrcamento";

type UltimoLink = { created_at: string; expira_em: string; revogado: boolean; respondido_em: string | null; decisao: string | null; cliente_nome: string | null };

/**
 * Janela "Aprovação do cliente por link": gera um link para o cliente ver o
 * orçamento e aprovar (com assinatura) ou reprovar, sem precisar de login.
 * Aberta pelo menu "Enviar para aprovação" dos materiais da O.S.
 */
export function LinkOrcamentoCliente({ osId, codigoOs, aberto, onAbertoChange }: {
  osId: string; codigoOs?: string | null; aberto: boolean; onAbertoChange: (v: boolean) => void;
}) {
  const [gerando, setGerando] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [ultimo, setUltimo] = useState<UltimoLink | null>(null);
  const [codigo, setCodigo] = useState<string | null>(codigoOs ?? null);
  // Se a O.S. veio de um pedido de orçamento, já sabemos o contato do cliente
  const [cliente, setCliente] = useState<{ nome: string; email: string; telefone: string } | null>(null);

  useEffect(() => {
    if (!aberto) return;
    setLink(null);
    supabase.from("orcamento_links").select("created_at, expira_em, revogado, respondido_em, decisao, cliente_nome")
      .eq("os_id", osId).order("created_at", { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => setUltimo(data || null));
    (supabase as any).from("pedidos_orcamento").select("nome, email, telefone").eq("os_id", osId).limit(1).maybeSingle()
      .then(({ data }: any) => setCliente(data || null));
    if (!codigo) {
      supabase.from("ordens_servico").select("codigo_os").eq("id", osId).maybeSingle()
        .then(({ data }) => setCodigo(data?.codigo_os ?? null));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, osId]);

  const gerar = async () => {
    setGerando(true);
    const { data, error } = await supabase.rpc("criar_link_orcamento", { p_os_id: osId });
    setGerando(false);
    if (error) { toast({ title: "Não foi possível gerar o link", description: error.message, variant: "destructive" }); return; }
    setLink(buildPublicAppUrl(`/orcamento/${data}`));
    setUltimo(null);
  };

  const copiar = async () => {
    if (!link) return;
    try { await navigator.clipboard.writeText(link); toast({ title: "Link copiado" }); }
    catch { toast({ title: "Não foi possível copiar", description: "Selecione o link e copie manualmente.", variant: "destructive" }); }
  };

  const primeiro = cliente?.nome?.trim().split(/\s+/)[0];
  const mensagem = link ? `Olá${primeiro ? `, ${primeiro}` : ""}! Segue o orçamento da O.S. ${codigo || ""} para sua aprovação: ${link}` : "";

  return (
    <Dialog open={aberto} onOpenChange={onAbertoChange}>
        <DialogContent className="bg-card sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Aprovação do cliente por link</DialogTitle>
            <DialogDescription>
              O cliente abre o link, vê os itens e o total e aprova com assinatura (ou reprova com o motivo), sem precisar de login.
              O link vale por 30 dias e deixa de valer se os materiais mudarem.
            </DialogDescription>
          </DialogHeader>

          {ultimo && !link && (
            <div className="rounded-lg border bg-muted/30 p-3 text-sm">
              {ultimo.respondido_em ? (
                <StatusDot tone={ultimo.decisao === "aprovado" ? "sucesso" : "perigo"}>
                  {ultimo.decisao === "aprovado" ? "Aprovado" : "Reprovado"} por {ultimo.cliente_nome} em {format(new Date(ultimo.respondido_em), "dd/MM/yyyy HH:mm")}
                </StatusDot>
              ) : ultimo.revogado ? (
                <span className="text-muted-foreground">O último link foi substituído.</span>
              ) : new Date(ultimo.expira_em) < new Date() ? (
                <span className="text-muted-foreground">O último link expirou em {format(new Date(ultimo.expira_em), "dd/MM/yyyy")}.</span>
              ) : (
                <StatusDot tone="atencao">Link enviado em {format(new Date(ultimo.created_at), "dd/MM/yyyy")}, aguardando o cliente</StatusDot>
              )}
            </div>
          )}

          {link ? (
            <div className="space-y-3">
              <div className="flex gap-2">
                <Input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" />
                <Button variant="outline" size="icon" onClick={copiar} title="Copiar"><Copy className="h-4 w-4" /></Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <a href={`https://wa.me/${cliente ? telefoneWhatsApp(cliente.telefone) : ""}?text=${encodeURIComponent(mensagem)}`} target="_blank" rel="noopener"><MessageCircle className="h-4 w-4" /> Enviar por WhatsApp</a>
                </Button>
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <a href={`mailto:${cliente?.email || ""}?subject=${encodeURIComponent(`Orçamento da O.S. ${codigo || ""}`)}&body=${encodeURIComponent(mensagem)}`}><Mail className="h-4 w-4" /> Enviar por e-mail</a>
                </Button>
              </div>
              {cliente && <p className="text-xs text-muted-foreground">Os botões já abrem para {cliente.nome} ({cliente.telefone} · {cliente.email}), de quem veio o pedido de orçamento.</p>}
              <p className="text-xs text-muted-foreground">Gerar outro link invalida este.</p>
            </div>
          ) : (
            <Button onClick={gerar} disabled={gerando} className="w-full">
              {gerando ? <><Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Gerando…</> : ultimo ? "Gerar novo link" : "Gerar link"}
            </Button>
          )}
        </DialogContent>
    </Dialog>
  );
}
