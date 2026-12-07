import { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { buildPublicAppUrl } from "@/lib/publicAppUrl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Copy, ExternalLink, Globe, Loader2, MessageCircle, RefreshCw, X } from "@/lib/icons";

type LinkPortal = { token: string; created_at: string; ultimo_acesso: string | null };

/** Botão "Portal do cliente" da Medição Mensal: compartilha um link (sem login) com o cliente do contrato. */
export function PortalClienteLink({ contratoId, clienteNome, podeEditar }: { contratoId: string; clienteNome: string; podeEditar: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [link, setLink] = useState<LinkPortal | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    const { data } = await supabase.from("portal_links").select("token, created_at, ultimo_acesso")
      .eq("contrato_id", contratoId).eq("revogado", false).order("created_at", { ascending: false }).limit(1).maybeSingle();
    setLink(data || null);
  }, [contratoId]);

  useEffect(() => { if (aberto) carregar(); }, [aberto, carregar]);

  const gerar = async () => {
    setOcupado(true);
    const { error } = await supabase.rpc("gerar_link_portal", { p_contrato_id: contratoId });
    setOcupado(false);
    if (error) { toast({ title: "Não foi possível criar o link", description: error.message, variant: "destructive" }); return; }
    carregar();
  };
  const desligar = async () => {
    if (!window.confirm("Desligar o link? Quem tiver o endereço não consegue mais abrir o portal.")) return;
    setOcupado(true);
    const { error } = await supabase.rpc("revogar_link_portal", { p_contrato_id: contratoId });
    setOcupado(false);
    if (error) { toast({ title: "Não foi possível desligar", description: error.message, variant: "destructive" }); return; }
    setLink(null);
  };

  const url = link ? buildPublicAppUrl(`/cliente/${link.token}`) : "";
  const mensagem = `Olá! Este é o portal de acompanhamento do contrato com ${clienteNome}: chamados, ordens de serviço, medições e documentos. ${url}`;
  const copiar = async () => {
    try { await navigator.clipboard.writeText(url); toast({ title: "Link copiado" }); }
    catch { toast({ title: "Não deu para copiar", variant: "destructive" }); }
  };

  return (
    <>
      <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => setAberto(true)}><Globe className="h-4 w-4" /> Portal do cliente</Button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Portal do cliente</DialogTitle>
            <DialogDescription>
              Um link para {clienteNome} acompanhar, sem login, os chamados e O.S. das unidades do contrato, baixar as medições fechadas e os documentos (AVCB, PMOC, laudos).
            </DialogDescription>
          </DialogHeader>
          {link ? (
            <div className="space-y-3">
              <div className="flex gap-2">
                <Input readOnly value={url} className="font-mono text-xs" onFocus={(e) => e.target.select()} />
                <Button variant="outline" size="icon" title="Copiar" onClick={copiar}><Copy className="h-4 w-4" /></Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Criado em {format(new Date(link.created_at), "dd/MM/yyyy")}
                {link.ultimo_acesso ? ` · último acesso do cliente: ${format(new Date(link.ultimo_acesso), "dd/MM 'às' HH:mm")}` : " · ainda não foi aberto"}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm" className="gap-1.5">
                  <a href={`https://wa.me/?text=${encodeURIComponent(mensagem)}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-4 w-4" /> Enviar pelo WhatsApp</a>
                </Button>
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" /> Ver como o cliente</a>
                </Button>
                {podeEditar && (
                  <>
                    <Button variant="ghost" size="sm" className="gap-1.5" disabled={ocupado} onClick={gerar} title="Cria um link novo e desliga o antigo">
                      <RefreshCw className="h-4 w-4" /> Trocar link
                    </Button>
                    <Button variant="ghost" size="sm" className="gap-1.5 text-destructive hover:text-destructive" disabled={ocupado} onClick={desligar}>
                      <X className="h-4 w-4" /> Desligar
                    </Button>
                  </>
                )}
              </div>
              <p className="rounded-md bg-muted/40 p-2.5 text-xs text-muted-foreground">
                O cliente só vê o que é das unidades deste contrato. Nomes e telefones de quem abriu chamados não aparecem. Se o contrato for marcado como encerrado, o portal para de funcionar.
              </p>
            </div>
          ) : podeEditar ? (
            <Button onClick={gerar} disabled={ocupado} className="w-fit">{ocupado && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Criar link do portal</Button>
          ) : (
            <p className="text-sm text-muted-foreground">Ainda não há link. Peça a quem pode editar a medição para criar.</p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
