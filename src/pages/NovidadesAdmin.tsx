import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusDot } from "@/components/ui/status-dot";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Pencil, Plus, Sparkles, Trash2 } from "@/lib/icons";
import { CartaoNovidade } from "@/components/Novidades";
import { COMPANY_MODULES } from "@/lib/company-modules";
import { itensDoTexto, type Novidade } from "@/lib/novidades";

const SUPER_ADMIN_EMAIL = "anafranca00@icloud.com";

type Form = { id?: string; titulo: string; resumo: string; itens: string; modulo: string; publico: "todos" | "administradores"; rota: string };
const VAZIO: Form = { titulo: "", resumo: "", itens: "", modulo: "__todos__", publico: "todos", rota: "" };

export default function NovidadesAdmin() {
  const { session } = useAuth();
  const isSuperAdmin = session?.user?.email === SUPER_ADMIN_EMAIL;
  const [lista, setLista] = useState<Novidade[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<Form | null>(null);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setLoading(true);
    const { data } = await (supabase as any).from("novidades").select("*").order("created_at", { ascending: false });
    setLista((data || []) as Novidade[]);
    setLoading(false);
  }, []);

  useEffect(() => { if (isSuperAdmin) carregar(); }, [isSuperAdmin, carregar]);

  if (session && !isSuperAdmin) return <Navigate to="/dashboard" replace />;

  const editar = (n: Novidade) => setForm({
    id: n.id, titulo: n.titulo, resumo: n.resumo, itens: n.itens.join("\n"),
    modulo: n.modulo || "__todos__", publico: n.publico, rota: n.rota || "",
  });

  const salvar = async (publicar?: boolean) => {
    if (!form) return;
    if (form.titulo.trim().length < 3) { toast({ title: "Escreva um título", variant: "destructive" }); return; }
    const rota = form.rota.trim();
    if (rota && !/^\/[a-z0-9/_-]*$/.test(rota)) { toast({ title: "Tela inválida", description: "Use o endereço da tela, por exemplo /orcamentos-enviados", variant: "destructive" }); return; }
    const dados: Record<string, unknown> = {
      titulo: form.titulo.trim(), resumo: form.resumo.trim(), itens: itensDoTexto(form.itens),
      modulo: form.modulo === "__todos__" ? null : form.modulo, publico: form.publico, rota: rota || null,
    };
    if (publicar !== undefined) dados.publicada = publicar;
    setSalvando(true);
    const q = form.id
      ? (supabase as any).from("novidades").update(dados).eq("id", form.id)
      : (supabase as any).from("novidades").insert(dados);
    const { error } = await q;
    setSalvando(false);
    if (error) { toast({ title: "Não foi possível salvar", description: error.message, variant: "destructive" }); return; }
    toast({ title: publicar ? "Publicada: os usuários vão ver no próximo acesso" : "Salva" });
    setForm(null);
    carregar();
  };

  const alternar = async (n: Novidade) => {
    const { error } = await (supabase as any).from("novidades").update({ publicada: !n.publicada }).eq("id", n.id);
    if (error) { toast({ title: "Não foi possível alterar", description: error.message, variant: "destructive" }); return; }
    toast({ title: n.publicada ? "Recolhida: não aparece mais para ninguém" : "Publicada: os usuários vão ver no próximo acesso" });
    carregar();
  };

  const excluir = async (n: Novidade) => {
    if (!window.confirm(`Excluir "${n.titulo}"?`)) return;
    await (supabase as any).from("novidades").delete().eq("id", n.id);
    carregar();
  };

  const nomeModulo = (k: string | null) => (k ? COMPANY_MODULES.find((m) => m.key === k)?.label || k : "Todas as empresas");

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={["Super Admin", "Novidades"]}
        title="Novidades"
        description="Avisos curtos do que mudou no sistema. Ao publicar, cada usuário vê uma vez no próximo acesso e pode rever no botão Novidades, no topo."
        actions={<Button className="gap-1.5" onClick={() => setForm({ ...VAZIO })}><Plus className="h-4 w-4" /> Nova novidade</Button>}
      />

      {loading ? <Skeleton className="h-40" /> : lista.length === 0 ? (
        <EmptyState icon={Sparkles} title="Nenhuma novidade ainda" description="Escreva a primeira para avisar os clientes do que mudou." />
      ) : (
        <div className="space-y-3">
          {lista.map((n) => (
            <Card key={n.id}>
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{n.titulo}</span>
                    <StatusDot tone={n.publicada ? "sucesso" : "apagado"}>
                      {n.publicada && n.publicada_em ? `Publicada em ${format(new Date(n.publicada_em), "dd/MM/yyyy", { locale: ptBR })}` : "Rascunho"}
                    </StatusDot>
                  </div>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{n.resumo}</p>
                  <p className="text-xs text-muted-foreground">
                    {nomeModulo(n.modulo)} · {n.publico === "administradores" ? "só administradores" : "todos os usuários"}{n.rota ? ` · botão para ${n.rota}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button size="sm" variant={n.publicada ? "outline" : "default"} onClick={() => alternar(n)}>{n.publicada ? "Recolher" : "Publicar"}</Button>
                  <Button size="icon" variant="ghost" className="h-9 w-9" title="Editar" onClick={() => editar(n)}><Pencil className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" className="h-9 w-9 text-muted-foreground hover:text-destructive" title="Excluir" onClick={() => excluir(n)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!form} onOpenChange={(o) => { if (!o && !salvando) setForm(null); }}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-[860px]">
          {form && (
            <>
              <DialogHeader>
                <DialogTitle>{form.id ? "Editar novidade" : "Nova novidade"}</DialogTitle>
                <DialogDescription>Escreva como se estivesse falando com o cliente: curto e direto.</DialogDescription>
              </DialogHeader>
              <div className="grid gap-5 md:grid-cols-2">
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label>Título</Label>
                    <Input value={form.titulo} maxLength={120} onChange={(e) => setForm({ ...form, titulo: e.target.value })} placeholder="Ex.: Novo menu Comercial" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Resumo</Label>
                    <Textarea value={form.resumo} maxLength={600} rows={2} onChange={(e) => setForm({ ...form, resumo: e.target.value })} placeholder="Uma ou duas frases sobre o que mudou." />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Destaques <span className="font-normal text-muted-foreground">(um por linha, opcional)</span></Label>
                    <Textarea value={form.itens} rows={4} onChange={(e) => setForm({ ...form, itens: e.target.value })} placeholder={"Orçamentos enviados com taxa de aprovação\nLista de clientes com exportação"} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Quem vê</Label>
                      <Select value={form.publico} onValueChange={(v) => setForm({ ...form, publico: v as Form["publico"] })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="todos">Todos os usuários</SelectItem>
                          <SelectItem value="administradores">Só administradores</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Empresas com o pacote</Label>
                      <Select value={form.modulo} onValueChange={(v) => setForm({ ...form, modulo: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__todos__">Todas as empresas</SelectItem>
                          {COMPANY_MODULES.map((m) => <SelectItem key={m.key} value={m.key}>{m.label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Botão "Ver agora" leva para <span className="font-normal text-muted-foreground">(opcional)</span></Label>
                    <Input value={form.rota} onChange={(e) => setForm({ ...form, rota: e.target.value.trim().toLowerCase() })} placeholder="/orcamentos-enviados" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-muted-foreground">Como o usuário vai ver</Label>
                  <CartaoNovidade nova n={{ titulo: form.titulo || "Título da novidade", resumo: form.resumo, itens: itensDoTexto(form.itens), rota: form.rota || null, publicada_em: new Date().toISOString() }} onIr={() => {}} />
                </div>
              </div>
              <DialogFooter className="gap-2">
                <Button variant="ghost" onClick={() => setForm(null)} disabled={salvando}>Cancelar</Button>
                <Button variant="outline" onClick={() => salvar()} disabled={salvando}>Salvar rascunho</Button>
                <Button onClick={() => salvar(true)} disabled={salvando}>Salvar e publicar</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
