import { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/use-permissions";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Copy, Loader2, RefreshCw, Smartphone } from "@/lib/icons";

const FUNCAO = "https://tayxbbpyxbomiatbiirx.supabase.co/functions/v1/agenda";
type Escopo = "minhas" | "empresa";
type Link = { escopo: Escopo; token: string; created_at: string; ultimo_acesso: string | null };

const OPCOES: { escopo: Escopo; titulo: string; texto: string }[] = [
  { escopo: "minhas", titulo: "Minhas tarefas", texto: "As O.S. e preventivas em que você é responsável." },
  { escopo: "empresa", titulo: "Toda a empresa", texto: "Todas as O.S. e preventivas com data, de todos os técnicos." },
];

/** Botão "Ver no celular": cria um link de calendário para assinar no Google Agenda / iPhone. */
export function AgendaNoCelular() {
  const { can } = usePermissions();
  const podeEmpresa = can("painel_os.visualizar") || can("ordens_preventivas.visualizar");
  const [aberto, setAberto] = useState(false);
  const [links, setLinks] = useState<Link[]>([]);
  const [gerando, setGerando] = useState<Escopo | null>(null);

  const carregar = useCallback(async () => {
    const { data } = await supabase.from("agenda_links").select("escopo, token, created_at, ultimo_acesso");
    setLinks((data as Link[]) || []);
  }, []);

  useEffect(() => { if (aberto) carregar(); }, [aberto, carregar]);

  const gerar = async (escopo: Escopo) => {
    setGerando(escopo);
    const { error } = await supabase.rpc("gerar_link_agenda", { p_escopo: escopo });
    setGerando(null);
    if (error) { toast({ title: "Não foi possível criar o link", description: error.message, variant: "destructive" }); return; }
    await carregar();
  };

  const url = (token: string) => `${FUNCAO}?t=${token}`;
  const copiar = async (texto: string) => {
    try { await navigator.clipboard.writeText(texto); toast({ title: "Link copiado" }); }
    catch { toast({ title: "Não deu para copiar", description: "Selecione o link e copie manualmente.", variant: "destructive" }); }
  };

  return (
    <>
      <Button variant="outline" className="gap-1.5" onClick={() => setAberto(true)}>
        <Smartphone className="h-4 w-4" /> Ver no celular
      </Button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Agenda no celular</DialogTitle>
            <DialogDescription>
              Assine o link uma vez no Google Agenda ou no iPhone e as O.S. e preventivas aparecem lá sozinhas.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {OPCOES.filter((o) => o.escopo === "minhas" || podeEmpresa).map((o) => {
              const link = links.find((l) => l.escopo === o.escopo);
              return (
                <div key={o.escopo} className="space-y-2 rounded-lg border p-3">
                  <div>
                    <div className="text-sm font-medium">{o.titulo}</div>
                    <div className="text-xs text-muted-foreground">{o.texto}</div>
                  </div>
                  {link ? (
                    <>
                      <div className="flex gap-2">
                        <Input readOnly value={url(link.token)} className="font-mono text-xs" onFocus={(e) => e.target.select()} />
                        <Button variant="outline" size="icon" title="Copiar" onClick={() => copiar(url(link.token))}><Copy className="h-4 w-4" /></Button>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span>{link.ultimo_acesso ? `Última atualização no celular: ${format(new Date(link.ultimo_acesso), "dd/MM 'às' HH:mm")}` : "Ainda não foi assinado em nenhum calendário"}</span>
                        <div className="flex gap-1">
                          <Button asChild variant="ghost" size="sm" className="h-7 text-xs">
                            <a href={url(link.token).replace(/^https:/, "webcal:")}>Abrir no iPhone</a>
                          </Button>
                          <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" disabled={gerando === o.escopo}
                            title="Cria um link novo e desativa o antigo" onClick={() => gerar(o.escopo)}>
                            {gerando === o.escopo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} Trocar link
                          </Button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <Button size="sm" onClick={() => gerar(o.escopo)} disabled={gerando === o.escopo}>
                      {gerando === o.escopo && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Criar link
                    </Button>
                  )}
                </div>
              );
            })}

            <div className="space-y-2 rounded-lg bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
              <p><b className="text-foreground">Google Agenda</b> (pelo computador): no menu da esquerda, em "Outras agendas", clique em <b>+</b> › <b>Do URL</b>, cole o link e confirme. Depois aparece também no celular.</p>
              <p><b className="text-foreground">iPhone</b>: toque em "Abrir no iPhone" e confirme. Ou vá em Ajustes › Calendário › Contas › Adicionar Conta › Outra › Adicionar Calendário Assinado e cole o link.</p>
              <p>O calendário se atualiza sozinho (o Google pode levar algumas horas). Mostra 30 dias para trás e 6 meses para frente. Não compartilhe o link: quem tiver ele vê a agenda. Se vazar, use "Trocar link".</p>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
