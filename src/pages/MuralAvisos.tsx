import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { usePermissions } from "@/hooks/use-permissions";
import { toast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { StatTile } from "@/components/ui/stat-tile";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  CalendarClock, Lightbulb, Loader2, Megaphone, Pencil, Plus, RefreshCw, Trash2, Eye, EyeOff,
} from "@/lib/icons";
import {
  CATEGORIAS, DICAS_PADRAO, PROBLEMAS, TIPO_AVISO, avisoEmAndamento, periodoDoAviso,
  type AvisoPredio, type Categoria,
} from "@/lib/portalSolicitante";
import { cn } from "@/lib/utils";

type Aviso = AvisoPredio & { publicado: boolean; ativo_id: string | null; preventiva_id: string | null };
type Dica = { id: string; categoria: Categoria; problema: string | null; texto: string; ativo: boolean };
type Preventiva = { id: string; codigo_op: string; titulo: string | null; data_inicio: string; bloco_id: string | null; ativo_id: string | null; equipamentos: string | null };

const vazioAviso = { id: "", tipo: "manutencao" as Aviso["tipo"], titulo: "", mensagem: "", bloco_id: "", ativo_codigo: "", inicio: "", fim: "", publicado: true, preventiva_id: "" };

/** "2026-12-12T08:00" (campo de data e hora) ↔ ISO */
const paraCampo = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const doCampo = (v: string) => (v ? new Date(v).toISOString() : null);

export default function MuralAvisos() {
  const { companyId } = useCompany();
  const { can } = usePermissions();
  const podeEditar = can("chamados_externos.analisar");
  const [loading, setLoading] = useState(true);
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [dicas, setDicas] = useState<Dica[]>([]);
  const [blocos, setBlocos] = useState<{ id: string; nome: string | null }[]>([]);
  const [preventivas, setPreventivas] = useState<Preventiva[]>([]);
  const [ativosNome, setAtivosNome] = useState<Record<string, { nome: string; codigo: string | null }>>({});
  const [dicasPadrao, setDicasPadrao] = useState(true);
  const [uso, setUso] = useState({ resolveu: 0, total: 0 });
  const [mostrarAntigos, setMostrarAntigos] = useState(false);

  const [formAviso, setFormAviso] = useState<typeof vazioAviso | null>(null);
  const [formDica, setFormDica] = useState<{ id: string; categoria: Categoria; problema: string; texto: string; ativo: boolean } | null>(null);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    const hoje = new Date();
    const em15 = new Date(); em15.setDate(em15.getDate() + 15);
    const ha30 = new Date(); ha30.setDate(ha30.getDate() - 30);
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const [a, d, b, p, cfg, u] = await Promise.all([
      (supabase as any).from("avisos_predio").select("*").eq("company_id", companyId).order("inicio", { ascending: false }).limit(200),
      (supabase as any).from("portal_dicas").select("*").eq("company_id", companyId).order("created_at"),
      (supabase as any).from("blocos").select("id, nome").eq("company_id", companyId).order("nome"),
      (supabase as any).from("ordens_preventivas").select("id, codigo_op, titulo, data_inicio, bloco_id, ativo_id, equipamentos")
        .eq("company_id", companyId).gte("data_inicio", iso(hoje)).lte("data_inicio", iso(em15))
        .not("status", "in", "(Concluída,Cancelada)").order("data_inicio").limit(50),
      (supabase as any).from("portal_config").select("dicas_padrao").eq("company_id", companyId).maybeSingle(),
      (supabase as any).from("portal_dicas_uso").select("resolveu").eq("company_id", companyId).gte("created_at", ha30.toISOString()).limit(5000),
    ]);
    const listaAvisos = (a.data || []) as Aviso[];
    setAvisos(listaAvisos);
    setDicas(d.data || []);
    setBlocos(b.data || []);
    setPreventivas(p.data || []);
    setDicasPadrao(cfg.data?.dicas_padrao ?? true);
    const usos = (u.data || []) as { resolveu: boolean }[];
    setUso({ resolveu: usos.filter((x) => x.resolveu).length, total: usos.length });
    const ids = Array.from(new Set([...listaAvisos.map((x) => x.ativo_id), ...(p.data || []).map((x: Preventiva) => x.ativo_id)].filter(Boolean))) as string[];
    if (ids.length) {
      const { data: at } = await (supabase as any).from("ativos").select("id, nome, codigo_identificacao").in("id", ids);
      setAtivosNome(Object.fromEntries((at || []).map((x: any) => [x.id, { nome: x.nome, codigo: x.codigo_identificacao }])));
    }
    setLoading(false);
  }, [companyId]);

  useEffect(() => { carregar(); }, [carregar]);

  const agora = new Date();
  const { ativos, antigos } = useMemo(() => {
    const ativos: Aviso[] = [], antigos: Aviso[] = [];
    for (const a of avisos) (a.fim && new Date(a.fim) < agora ? antigos : ativos).push(a);
    ativos.sort((x, y) => x.inicio.localeCompare(y.inicio));
    return { ativos, antigos };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avisos]);
  const jaAvisadas = new Set(avisos.map((a) => a.preventiva_id).filter(Boolean));
  const nomeBloco = (id: string | null) => (id ? blocos.find((b) => b.id === id)?.nome || "—" : "Todos os prédios");

  // ── Avisos ──
  const novoAviso = (prev?: Preventiva) => {
    if (!prev) { setFormAviso({ ...vazioAviso, inicio: paraCampo(new Date().toISOString()) }); return; }
    const at = prev.ativo_id ? ativosNome[prev.ativo_id] : null;
    const ini = new Date(`${prev.data_inicio}T08:00:00`);
    const fim = new Date(`${prev.data_inicio}T18:00:00`);
    setFormAviso({
      ...vazioAviso,
      titulo: `Manutenção preventiva${at ? ` — ${at.nome}` : prev.titulo ? ` — ${prev.titulo}` : ""}`.slice(0, 150),
      mensagem: "O equipamento pode ficar desligado durante o serviço. Não é preciso abrir chamado.",
      bloco_id: prev.bloco_id || "",
      ativo_codigo: at?.codigo || "",
      inicio: paraCampo(ini.toISOString()),
      fim: paraCampo(fim.toISOString()),
      preventiva_id: prev.id,
    });
  };

  const editarAviso = (a: Aviso) => setFormAviso({
    id: a.id, tipo: a.tipo, titulo: a.titulo, mensagem: a.mensagem || "", bloco_id: a.bloco_id || "",
    ativo_codigo: a.ativo_id ? ativosNome[a.ativo_id]?.codigo || "" : "",
    inicio: paraCampo(a.inicio), fim: paraCampo(a.fim), publicado: a.publicado, preventiva_id: a.preventiva_id || "",
  });

  const salvarAviso = async () => {
    if (!formAviso || !companyId) return;
    if (formAviso.titulo.trim().length < 3) { toast({ title: "Escreva um título", variant: "destructive" }); return; }
    if (!formAviso.inicio) { toast({ title: "Informe quando começa", variant: "destructive" }); return; }
    if (formAviso.fim && formAviso.fim < formAviso.inicio) { toast({ title: "O fim precisa ser depois do início", variant: "destructive" }); return; }
    setSalvando(true);
    let ativoId: string | null = null;
    if (formAviso.ativo_codigo.trim()) {
      const { data } = await (supabase as any).from("ativos").select("id").eq("company_id", companyId)
        .ilike("codigo_identificacao", formAviso.ativo_codigo.trim()).limit(1).maybeSingle();
      if (!data) { setSalvando(false); toast({ title: "Equipamento não encontrado", description: `Não achei o código ${formAviso.ativo_codigo}.`, variant: "destructive" }); return; }
      ativoId = data.id;
    }
    const { data: { user } } = await supabase.auth.getUser();
    const { data: perfil } = await (supabase as any).from("profiles").select("id").eq("user_id", user?.id).maybeSingle();
    const payload = {
      company_id: companyId,
      tipo: formAviso.tipo,
      titulo: formAviso.titulo.trim(),
      mensagem: formAviso.mensagem.trim() || null,
      bloco_id: formAviso.bloco_id || null,
      ativo_id: ativoId,
      inicio: doCampo(formAviso.inicio),
      fim: doCampo(formAviso.fim),
      publicado: formAviso.publicado,
      preventiva_id: formAviso.preventiva_id || null,
    };
    const r = formAviso.id
      ? await (supabase as any).from("avisos_predio").update(payload).eq("id", formAviso.id)
      : await (supabase as any).from("avisos_predio").insert({ ...payload, criado_por: perfil?.id ?? null });
    setSalvando(false);
    if (r.error) { toast({ title: "Não foi possível salvar", description: r.error.message, variant: "destructive" }); return; }
    toast({ title: formAviso.publicado ? "Aviso publicado no portal" : "Aviso salvo (não publicado)" });
    setFormAviso(null);
    carregar();
  };

  const excluirAviso = async (a: Aviso) => {
    if (!confirm(`Excluir o aviso "${a.titulo}"?`)) return;
    const { error } = await (supabase as any).from("avisos_predio").delete().eq("id", a.id);
    if (error) toast({ title: "Não foi possível excluir", description: error.message, variant: "destructive" });
    else carregar();
  };

  const alternarPublicado = async (a: Aviso) => {
    const { error } = await (supabase as any).from("avisos_predio").update({ publicado: !a.publicado }).eq("id", a.id);
    if (error) toast({ title: "Não foi possível", description: error.message, variant: "destructive" });
    else carregar();
  };

  // ── Dicas ──
  const salvarDica = async () => {
    if (!formDica || !companyId) return;
    if (formDica.texto.trim().length < 5) { toast({ title: "Escreva a dica", variant: "destructive" }); return; }
    setSalvando(true);
    const payload = { company_id: companyId, categoria: formDica.categoria, problema: formDica.problema || null, texto: formDica.texto.trim(), ativo: formDica.ativo };
    const r = formDica.id
      ? await (supabase as any).from("portal_dicas").update(payload).eq("id", formDica.id)
      : await (supabase as any).from("portal_dicas").insert(payload);
    setSalvando(false);
    if (r.error) { toast({ title: "Não foi possível salvar", description: r.error.message, variant: "destructive" }); return; }
    setFormDica(null);
    carregar();
  };

  const excluirDica = async (d: Dica) => {
    if (!confirm("Excluir esta dica?")) return;
    await (supabase as any).from("portal_dicas").delete().eq("id", d.id);
    carregar();
  };

  const mudarPadrao = async (v: boolean) => {
    setDicasPadrao(v);
    const { error } = await (supabase as any).from("portal_config").upsert({ company_id: companyId, dicas_padrao: v, updated_at: new Date().toISOString() });
    if (error) { setDicasPadrao(!v); toast({ title: "Não foi possível salvar", description: error.message, variant: "destructive" }); }
  };

  const rotuloCategoria = (c: Categoria) => CATEGORIAS.find((x) => x.valor === c)?.rotulo || c;

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={["Ordens de Serviço", "Mural e dicas do portal"]}
        title="Mural e dicas do portal"
        description="Avisos que aparecem para quem abre chamados e dicas para a pessoa tentar resolver antes de abrir."
        actions={<Button variant="outline" size="icon" onClick={carregar}><RefreshCw className="h-4 w-4" /></Button>}
      />

      <Tabs defaultValue="avisos">
        <TabsList>
          <TabsTrigger value="avisos" className="gap-1.5"><Megaphone className="h-4 w-4" /> Avisos</TabsTrigger>
          <TabsTrigger value="dicas" className="gap-1.5"><Lightbulb className="h-4 w-4" /> Dicas</TabsTrigger>
        </TabsList>

        <TabsContent value="avisos" className="space-y-4 mt-4">
          {loading ? <Skeleton className="h-40" /> : (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-start">
              <Card>
                <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
                  <CardTitle className="text-sm">Avisos no ar e programados ({ativos.length})</CardTitle>
                  {podeEditar && <Button size="sm" className="gap-1.5" onClick={() => novoAviso()}><Plus className="h-4 w-4" /> Novo aviso</Button>}
                </CardHeader>
                <CardContent className="space-y-2">
                  {ativos.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Nenhum aviso. Os avisos aparecem no início do portal de quem abre chamados.</p>}
                  {ativos.map((a) => <LinhaAviso key={a.id} a={a} />)}
                  {antigos.length > 0 && (
                    <button className="text-xs text-primary hover:underline" onClick={() => setMostrarAntigos(!mostrarAntigos)}>
                      {mostrarAntigos ? "Esconder" : "Mostrar"} avisos encerrados ({antigos.length})
                    </button>
                  )}
                  {mostrarAntigos && antigos.map((a) => <LinhaAviso key={a.id} a={a} encerrado />)}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-1.5"><CalendarClock className="h-4 w-4" /> Preventivas dos próximos 15 dias</CardTitle>
                  <p className="text-xs text-muted-foreground">Avise quem usa o prédio quando o equipamento vai ficar parado. Assim ninguém abre chamado à toa.</p>
                </CardHeader>
                <CardContent className="space-y-1.5 max-h-[420px] overflow-auto">
                  {preventivas.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">Nenhuma preventiva programada.</p>}
                  {preventivas.map((p) => {
                    const at = p.ativo_id ? ativosNome[p.ativo_id] : null;
                    const avisada = jaAvisadas.has(p.id);
                    return (
                      <div key={p.id} className="flex items-center justify-between gap-2 rounded-md border px-2.5 py-2">
                        <div className="min-w-0">
                          <p className="text-sm truncate"><span className="font-mono text-xs text-primary mr-1.5">{p.codigo_op}</span>{at?.nome || p.titulo || p.equipamentos || "—"}</p>
                          <p className="text-xs text-muted-foreground">{p.data_inicio.split("-").reverse().join("/")} · {nomeBloco(p.bloco_id)}</p>
                        </div>
                        {avisada ? <Badge variant="outline" className="shrink-0 text-[11px]">Avisada</Badge>
                          : podeEditar && <Button size="sm" variant="outline" className="shrink-0" onClick={() => novoAviso(p)}>Avisar</Button>}
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>

        <TabsContent value="dicas" className="space-y-4 mt-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatTile label="Chamados evitados (30 dias)" tone="sucesso" destacar={uso.resolveu > 0} value={uso.resolveu}
              detalhe="Pessoas que tentaram a dica e resolveram sozinhas" />
            <StatTile label="Dicas vistas (30 dias)" tone="info" value={uso.total}
              detalhe={uso.total ? `${Math.round((uso.resolveu / uso.total) * 100)}% resolveram` : "—"} />
          </div>

          <Card>
            <CardHeader className="pb-2 flex-row items-center justify-between space-y-0 gap-2">
              <CardTitle className="text-sm">Dicas da sua empresa ({dicas.length})</CardTitle>
              {podeEditar && (
                <Button size="sm" className="gap-1.5" onClick={() => setFormDica({ id: "", categoria: "ar", problema: "", texto: "", ativo: true })}>
                  <Plus className="h-4 w-4" /> Nova dica
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-1.5">
              {dicas.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">Nenhuma dica própria ainda. Ex.: "O ar da sala 204 é ligado pelo painel ao lado da porta."</p>}
              {dicas.map((d) => (
                <div key={d.id} className={cn("flex items-start justify-between gap-2 rounded-md border px-3 py-2", !d.ativo && "opacity-60")}>
                  <div className="min-w-0 text-sm">
                    <p className="text-xs text-muted-foreground">{rotuloCategoria(d.categoria)} · {d.problema || "qualquer problema"}{!d.ativo && " · desativada"}</p>
                    <p>{d.texto}</p>
                  </div>
                  {podeEditar && (
                    <div className="flex shrink-0">
                      <Button size="icon" variant="ghost" onClick={() => setFormDica({ id: d.id, categoria: d.categoria, problema: d.problema || "", texto: d.texto, ativo: d.ativo })}><Pencil className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => excluirDica(d)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2 flex-row items-center justify-between space-y-0 gap-2">
              <div>
                <CardTitle className="text-sm">Dicas padrão do sistema</CardTitle>
                <p className="text-xs text-muted-foreground">Dicas seguras, que qualquer pessoa pode tentar sem ferramenta.</p>
              </div>
              <label className="flex items-center gap-2 text-sm shrink-0">
                <Switch checked={dicasPadrao} onCheckedChange={mudarPadrao} disabled={!podeEditar} /> Mostrar
              </label>
            </CardHeader>
            <CardContent className={cn("grid gap-3 sm:grid-cols-2", !dicasPadrao && "opacity-50")}>
              {CATEGORIAS.map((c) => (
                <div key={c.valor}>
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">{c.rotulo}</p>
                  <ul className="text-sm space-y-1 list-disc pl-4">
                    {DICAS_PADRAO[c.valor].map((d) => <li key={d.texto}><span className="text-muted-foreground">{d.problema ? `${d.problema}: ` : ""}</span>{d.texto}</li>)}
                  </ul>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Formulário de aviso */}
      <Dialog open={!!formAviso} onOpenChange={(o) => { if (!o) setFormAviso(null); }}>
        <DialogContent className="sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle>{formAviso?.id ? "Editar aviso" : "Novo aviso no mural"}</DialogTitle>
            <DialogDescription>Aparece no início do portal de quem abre chamados, até a data de fim.</DialogDescription>
          </DialogHeader>
          {formAviso && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-sm font-medium">Tipo</label>
                  <Select value={formAviso.tipo} onValueChange={(v) => setFormAviso({ ...formAviso, tipo: v as Aviso["tipo"] })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.entries(TIPO_AVISO).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-sm font-medium">Prédio</label>
                  <Select value={formAviso.bloco_id || "__todos__"} onValueChange={(v) => setFormAviso({ ...formAviso, bloco_id: v === "__todos__" ? "" : v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__todos__">Todos os prédios</SelectItem>
                      {blocos.map((b) => <SelectItem key={b.id} value={b.id}>{b.nome || "Sem nome"}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <label className="text-sm font-medium">Título</label>
                <Input value={formAviso.titulo} maxLength={150} onChange={(e) => setFormAviso({ ...formAviso, titulo: e.target.value })} placeholder="Ex.: Elevador 2 parado para manutenção" />
              </div>
              <div>
                <label className="text-sm font-medium">Mensagem <span className="text-muted-foreground font-normal">(opcional)</span></label>
                <Textarea value={formAviso.mensagem} maxLength={2000} rows={3} onChange={(e) => setFormAviso({ ...formAviso, mensagem: e.target.value })} placeholder="Ex.: use o elevador 1 ou a escada. Não é preciso abrir chamado." />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-sm font-medium">Começa</label>
                  <Input type="datetime-local" value={formAviso.inicio} onChange={(e) => setFormAviso({ ...formAviso, inicio: e.target.value })} />
                </div>
                <div>
                  <label className="text-sm font-medium">Termina <span className="text-muted-foreground font-normal">(opcional)</span></label>
                  <Input type="datetime-local" value={formAviso.fim} onChange={(e) => setFormAviso({ ...formAviso, fim: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="text-sm font-medium">Código do equipamento <span className="text-muted-foreground font-normal">(opcional)</span></label>
                <Input value={formAviso.ativo_codigo} onChange={(e) => setFormAviso({ ...formAviso, ativo_codigo: e.target.value.toUpperCase() })} placeholder="Ex.: EL-02" className="font-mono" />
                <p className="text-xs text-muted-foreground mt-1">Quem escanear este equipamento para abrir chamado vê o aviso na hora.</p>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={formAviso.publicado} onCheckedChange={(v) => setFormAviso({ ...formAviso, publicado: v })} /> Publicado no portal
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormAviso(null)}>Cancelar</Button>
            <Button onClick={salvarAviso} disabled={salvando}>{salvando && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Formulário de dica */}
      <Dialog open={!!formDica} onOpenChange={(o) => { if (!o) setFormDica(null); }}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>{formDica?.id ? "Editar dica" : "Nova dica"}</DialogTitle>
            <DialogDescription>Aparece quando a pessoa escolhe o problema, antes de enviar o chamado. Só dicas seguras, sem ferramenta.</DialogDescription>
          </DialogHeader>
          {formDica && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-sm font-medium">Equipamento</label>
                  <Select value={formDica.categoria} onValueChange={(v) => setFormDica({ ...formDica, categoria: v as Categoria, problema: "" })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{CATEGORIAS.map((c) => <SelectItem key={c.valor} value={c.valor}>{c.rotulo}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-sm font-medium">Problema</label>
                  <Select value={formDica.problema || "__qualquer__"} onValueChange={(v) => setFormDica({ ...formDica, problema: v === "__qualquer__" ? "" : v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__qualquer__">Qualquer problema</SelectItem>
                      {PROBLEMAS[formDica.categoria].filter((p) => p !== "Outro").map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <label className="text-sm font-medium">Dica</label>
                <Textarea value={formDica.texto} maxLength={500} rows={3} onChange={(e) => setFormDica({ ...formDica, texto: e.target.value })}
                  placeholder="Ex.: O ar das salas do 3º andar liga pelo painel ao lado do elevador." />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={formDica.ativo} onCheckedChange={(v) => setFormDica({ ...formDica, ativo: v })} /> Ativa
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormDica(null)}>Cancelar</Button>
            <Button onClick={salvarDica} disabled={salvando}>{salvando && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );

  function LinhaAviso({ a, encerrado }: { a: Aviso; encerrado?: boolean }) {
    const at = a.ativo_id ? ativosNome[a.ativo_id] : null;
    const agoraValendo = !encerrado && avisoEmAndamento(a);
    return (
      <div className={cn("rounded-md border p-3 flex items-start justify-between gap-2", encerrado && "opacity-60", !a.publicado && "border-dashed")}>
        <div className="min-w-0 text-sm space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <Badge variant="outline" className={cn("text-[11px]", a.tipo === "interrupcao" && "border-red-300 text-red-700")}>{TIPO_AVISO[a.tipo]}</Badge>
            {agoraValendo && <Badge className="text-[11px] bg-amber-500 hover:bg-amber-500">Acontecendo agora</Badge>}
            {!a.publicado && <Badge variant="outline" className="text-[11px]">Não publicado</Badge>}
            <span className="text-muted-foreground">{periodoDoAviso(a)}</span>
          </div>
          <p className="font-medium">{a.titulo}</p>
          {a.mensagem && <p className="text-muted-foreground line-clamp-2">{a.mensagem}</p>}
          <p className="text-xs text-muted-foreground">{nomeBloco(a.bloco_id)}{at ? ` · ${at.nome}${at.codigo ? ` (${at.codigo})` : ""}` : ""}</p>
        </div>
        {podeEditar && (
          <div className="flex shrink-0">
            <Button size="icon" variant="ghost" title={a.publicado ? "Tirar do portal" : "Publicar"} onClick={() => alternarPublicado(a)}>
              {a.publicado ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </Button>
            <Button size="icon" variant="ghost" title="Editar" onClick={() => editarAviso(a)}><Pencil className="h-4 w-4" /></Button>
            <Button size="icon" variant="ghost" title="Excluir" onClick={() => excluirAviso(a)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
          </div>
        )}
      </div>
    );
  }
}
