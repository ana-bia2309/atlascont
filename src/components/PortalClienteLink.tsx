import { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { buildPublicAppUrl } from "@/lib/publicAppUrl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Copy, ExternalLink, Globe, Loader2, MessageCircle, RefreshCw, UserRoundCog, X } from "@/lib/icons";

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
          <GestoresDoContrato contratoId={contratoId} podeEditar={podeEditar} />
        </DialogContent>
      </Dialog>
    </>
  );
}

type Gestor = { id: string; profile_id: string; nome: string | null; email: string | null };
type Usuario = { id: string; nome: string | null; email: string | null };

/**
 * Gestores do contrato: pessoas do cliente que entram no portal com login e veem o painel do contrato
 * (o que precisa de atenção, chamados de todas as unidades, documentos, medições) e cadastram quem abre chamados.
 */
function GestoresDoContrato({ contratoId, podeEditar }: { contratoId: string; podeEditar: boolean }) {
  const [gestores, setGestores] = useState<Gestor[]>([]);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [escolhido, setEscolhido] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    const { data } = await (supabase as any).from("contrato_gestores").select("id, profile_id").eq("contrato_id", contratoId);
    const lista = (data || []) as { id: string; profile_id: string }[];
    let pessoas: Usuario[] = [];
    if (podeEditar) {
      const { data: us } = await (supabase as any).rpc("usuarios_para_gestor");
      pessoas = (us || []) as Usuario[];
      setUsuarios(pessoas);
    }
    const faltam = lista.filter((g) => !pessoas.some((u) => u.id === g.profile_id)).map((g) => g.profile_id);
    if (faltam.length) {
      const { data: ps } = await supabase.from("profiles").select("id, nome, email").in("id", faltam);
      pessoas = [...pessoas, ...((ps || []) as Usuario[])];
    }
    setGestores(lista.map((g) => {
      const p = pessoas.find((u) => u.id === g.profile_id);
      return { ...g, nome: p?.nome ?? null, email: p?.email ?? null };
    }));
  }, [contratoId, podeEditar]);

  useEffect(() => { carregar(); }, [carregar]);

  const adicionar = async () => {
    if (!escolhido) return;
    setOcupado(true);
    const { data: perfil } = await supabase.from("profiles").select("company_id").eq("id", escolhido).maybeSingle();
    const { error } = await (supabase as any).from("contrato_gestores").insert({ contrato_id: contratoId, profile_id: escolhido, company_id: perfil?.company_id });
    setOcupado(false);
    if (error) { toast({ title: "Não foi possível adicionar", description: error.message, variant: "destructive" }); return; }
    setEscolhido("");
    carregar();
  };
  const remover = async (id: string) => {
    setOcupado(true);
    const { error } = await (supabase as any).from("contrato_gestores").delete().eq("id", id);
    setOcupado(false);
    if (error) { toast({ title: "Não foi possível remover", description: error.message, variant: "destructive" }); return; }
    carregar();
  };

  const disponiveis = usuarios.filter((u) => !gestores.some((g) => g.profile_id === u.id));

  return (
    <div className="space-y-3 border-t pt-4">
      <div>
        <p className="flex items-center gap-1.5 text-sm font-semibold"><UserRoundCog className="h-4 w-4" /> Gestores do cliente (com login)</p>
        <p className="text-xs text-muted-foreground">
          Ao entrar no portal de chamados, o gestor vê também o painel deste contrato: o que precisa de atenção, chamados de todas as unidades,
          documentos e medições, e pode cadastrar as pessoas que abrem chamados.
        </p>
      </div>
      {gestores.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum gestor ainda.</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {gestores.map((g) => (
            <li key={g.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span className="min-w-0">
                <span className="block truncate font-medium">{g.nome || "Usuário"}</span>
                {g.email && <span className="block truncate text-xs text-muted-foreground">{g.email}</span>}
              </span>
              {podeEditar && (
                <Button variant="ghost" size="icon" title="Remover" disabled={ocupado} onClick={() => remover(g.id)}><X className="h-4 w-4" /></Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {podeEditar && (
        <div className="space-y-1.5">
          <div className="flex gap-2">
            <Select value={escolhido} onValueChange={setEscolhido}>
              <SelectTrigger className="flex-1"><SelectValue placeholder="Escolha um usuário" /></SelectTrigger>
              <SelectContent>
                {disponiveis.map((u) => <SelectItem key={u.id} value={u.id}>{u.nome || u.email}{u.nome && u.email ? ` · ${u.email}` : ""}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button onClick={adicionar} disabled={!escolhido || ocupado}>Adicionar</Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Pessoa nova? Cadastre primeiro em Controle de Acesso com o papel "Visualização" e depois escolha aqui.
          </p>
        </div>
      )}
    </div>
  );
}
