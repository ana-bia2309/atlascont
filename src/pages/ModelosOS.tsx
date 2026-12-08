import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { usePermissions } from "@/hooks/use-permissions";
import { toast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ClipboardList, Copy, FileStack, ListChecks, Loader2, Package, Pencil, Plus, Search, Trash2, X } from "@/lib/icons";
import {
  NATUREZAS_SERVICO_OS, PRIORIDADES_OS, TIPOS_SERVICO_OS, custoMateriais, linhasParaAtividades, normalizarMateriais,
  resumoModelo, type MaterialModelo, type ModeloOS,
} from "@/lib/modelosOs";

const reais = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const NENHUM = "__nenhum__";

type Form = {
  id?: string;
  nome: string;
  descricao: string;
  tipo_servico: string;
  natureza_servico: string;
  prioridade: string;
  prazo_dias: string;
  atividadesTexto: string;
  materiais: MaterialModelo[];
};
const VAZIO: Form = { nome: "", descricao: "", tipo_servico: "", natureza_servico: "", prioridade: "", prazo_dias: "", atividadesTexto: "", materiais: [] };

type MaterialCatalogo = { id: string; descricao: string; unidade: string | null; valor_unitario: number | null };
type ChecklistModelo = { id: string; titulo: string | null; tipo_servico: string | null };

/** Ordens de Serviço › Modelos de O.S.: serviços que se repetem, prontos para usar ao abrir uma O.S. */
export default function ModelosOS() {
  const { companyId } = useCompany();
  const { can } = usePermissions();
  const navigate = useNavigate();
  const podeEditar = can("modelos_os.editar");
  const [lista, setLista] = useState<ModeloOS[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [apagar, setApagar] = useState<ModeloOS | null>(null);
  const [catalogo, setCatalogo] = useState<MaterialCatalogo[]>([]);
  const [buscaMaterial, setBuscaMaterial] = useState("");
  const [checklists, setChecklists] = useState<ChecklistModelo[]>([]);

  const carregar = useCallback(async () => {
    if (!companyId) return;
    setCarregando(true);
    const { data, error } = await (supabase as any)
      .from("modelos_os").select("*").eq("company_id", companyId).eq("ativo", true)
      .order("vezes_usado", { ascending: false }).order("nome");
    if (error) toast({ title: "Erro ao carregar os modelos", description: error.message, variant: "destructive" });
    setLista(((data as any[]) || []).map((m) => ({ ...m, atividades: m.atividades || [], materiais: normalizarMateriais(m.materiais) })));
    setCarregando(false);
  }, [companyId]);
  useEffect(() => { carregar(); }, [carregar]);

  // Catálogo de materiais e modelos de checklist só quando o formulário abre
  useEffect(() => {
    if (!form || !companyId || catalogo.length > 0) return;
    const db = supabase as any;
    db.from("materiais").select("id, descricao, unidade, valor_unitario").eq("company_id", companyId).eq("status", "ativo").order("descricao")
      .then(({ data }: any) => setCatalogo(data || []));
    db.from("checklist_templates").select("id, titulo, tipo_servico").eq("company_id", companyId).order("titulo")
      .then(({ data }: any) => setChecklists(data || []));
  }, [form, companyId, catalogo.length]);

  const visiveis = useMemo(() => {
    const t = busca.trim().toLowerCase();
    if (!t) return lista;
    return lista.filter((m) => [m.nome, m.descricao, m.tipo_servico].some((v) => (v || "").toLowerCase().includes(t)));
  }, [lista, busca]);

  const sugestoesMaterial = useMemo(() => {
    const t = buscaMaterial.trim().toLowerCase();
    if (!t) return [];
    return catalogo.filter((m) => m.descricao.toLowerCase().includes(t)).slice(0, 8);
  }, [catalogo, buscaMaterial]);

  const abrirEdicao = (m: ModeloOS, copia = false) => setForm({
    id: copia ? undefined : m.id,
    nome: copia ? `${m.nome} (cópia)` : m.nome,
    descricao: m.descricao || "",
    tipo_servico: m.tipo_servico || "",
    natureza_servico: m.natureza_servico || "",
    prioridade: m.prioridade || "",
    prazo_dias: m.prazo_dias != null ? String(m.prazo_dias) : "",
    atividadesTexto: m.atividades.join("\n"),
    materiais: m.materiais.map((x) => ({ ...x })),
  });

  const adicionarMaterial = (m: MaterialModelo) => {
    if (!form) return;
    setForm({ ...form, materiais: [...form.materiais, m] });
    setBuscaMaterial("");
  };
  const alterarMaterial = (i: number, campo: "quantidade" | "custo_unitario", valor: string) => {
    if (!form) return;
    const n = Number(valor.replace(",", "."));
    setForm({ ...form, materiais: form.materiais.map((m, j) => (j === i ? { ...m, [campo]: Number.isFinite(n) ? n : 0 } : m)) });
  };

  const copiarChecklist = async (id: string) => {
    if (!form) return;
    const { data } = await (supabase as any).from("checklist_template_items").select("descricao, ordem").eq("template_id", id).order("ordem");
    const itens = ((data as any[]) || []).map((i) => i.descricao as string);
    if (!itens.length) { toast({ title: "Esse checklist não tem itens" }); return; }
    const juntas = linhasParaAtividades([form.atividadesTexto, ...itens].join("\n"));
    setForm({ ...form, atividadesTexto: juntas.join("\n") });
    toast({ title: `${itens.length} passos copiados do checklist` });
  };

  const salvar = async () => {
    if (!form) return;
    const nome = form.nome.trim();
    if (nome.length < 2) { toast({ title: "Dê um nome ao modelo", variant: "destructive" }); return; }
    const prazo = form.prazo_dias.trim() === "" ? null : Math.round(Number(form.prazo_dias));
    if (prazo != null && (!Number.isFinite(prazo) || prazo < 0 || prazo > 365)) {
      toast({ title: "Prazo inválido", description: "Use um número de dias entre 0 e 365.", variant: "destructive" }); return;
    }
    const payload = {
      nome,
      descricao: form.descricao.trim() || null,
      tipo_servico: form.tipo_servico || null,
      natureza_servico: form.natureza_servico || null,
      prioridade: form.prioridade || null,
      prazo_dias: prazo,
      atividades: linhasParaAtividades(form.atividadesTexto),
      materiais: normalizarMateriais(form.materiais),
    };
    setSalvando(true);
    const db = supabase as any;
    const { error } = form.id
      ? await db.from("modelos_os").update(payload).eq("id", form.id)
      : await db.from("modelos_os").insert({ ...payload, company_id: companyId });
    setSalvando(false);
    if (error) { toast({ title: "Não foi possível salvar", description: error.message, variant: "destructive" }); return; }
    toast({ title: form.id ? "Modelo atualizado" : "Modelo criado", description: "Já aparece em \"Usar modelo\" ao abrir uma O.S." });
    setForm(null);
    carregar();
  };

  const confirmarApagar = async () => {
    if (!apagar) return;
    const { error } = await (supabase as any).from("modelos_os").delete().eq("id", apagar.id);
    if (error) toast({ title: "Não foi possível apagar", description: error.message, variant: "destructive" });
    else { toast({ title: "Modelo apagado", description: "As O.S. já criadas com ele não mudam." }); carregar(); }
    setApagar(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={["Ordens de Serviço", "Modelos de O.S."]}
        title="Modelos de O.S."
        description="Cadastre uma vez os serviços que se repetem. Ao abrir uma O.S., clique em &quot;Usar modelo&quot; e tipo, prioridade, prazo, descrição, atividades e materiais já vêm preenchidos."
        actions={podeEditar ? <Button className="gap-1.5" onClick={() => setForm({ ...VAZIO })}><Plus className="h-4 w-4" /> Novo modelo</Button> : undefined}
      />

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Buscar modelo…" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>

      {carregando ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-44 rounded-xl" />)}</div>
      ) : visiveis.length === 0 ? (
        <EmptyState
          icon={FileStack}
          title={busca ? "Nenhum modelo encontrado" : "Nenhum modelo ainda"}
          description="Exemplos: limpeza de split, troca de lâmpadas, desentupimento, pintura de parede. Cadastre o passo a passo e os materiais uma vez e use em todas as O.S."
          action={podeEditar && !busca ? { label: "Criar o primeiro modelo", onClick: () => setForm({ ...VAZIO }) } : undefined}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visiveis.map((m) => {
            const custo = custoMateriais(m.materiais);
            return (
              <div key={m.id} className="flex flex-col rounded-xl border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold leading-tight">{m.nome}</div>
                    <div className="mt-0.5 text-xs text-muted-foreground">{resumoModelo(m) || "Sem classificação"}</div>
                  </div>
                  {m.vezes_usado > 0 && <Badge variant="secondary" className="shrink-0">usado {m.vezes_usado}×</Badge>}
                </div>
                {m.descricao && <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{m.descricao}</p>}
                <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1"><ListChecks className="h-3.5 w-3.5" /> {m.atividades.length} {m.atividades.length === 1 ? "atividade" : "atividades"}</span>
                  <span className="flex items-center gap-1"><Package className="h-3.5 w-3.5" /> {m.materiais.length} {m.materiais.length === 1 ? "material" : "materiais"}{custo > 0 ? ` · ${reais(custo)}` : ""}</span>
                </div>
                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  {can("painel_os.criar") && (
                    <Button size="sm" className="gap-1.5" onClick={() => navigate(`/ordens-servico?novo=1&modelo=${m.id}`)}>
                      <ClipboardList className="h-3.5 w-3.5" /> Abrir O.S.
                    </Button>
                  )}
                  {podeEditar && (
                    <>
                      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => abrirEdicao(m)}><Pencil className="h-3.5 w-3.5" /> Editar</Button>
                      <Button size="sm" variant="ghost" aria-label="Duplicar" title="Duplicar" onClick={() => abrirEdicao(m, true)}><Copy className="h-3.5 w-3.5" /></Button>
                      <Button size="sm" variant="ghost" aria-label="Apagar" title="Apagar" className="text-destructive" onClick={() => setApagar(m)}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form?.id ? "Editar modelo" : "Novo modelo de O.S."}</DialogTitle>
            <DialogDescription>Tudo é opcional, menos o nome. O que ficar em branco não muda a O.S. ao usar o modelo.</DialogDescription>
          </DialogHeader>
          {form && (
            <div className="space-y-4">
              <div>
                <Label>Nome do modelo *</Label>
                <Input value={form.nome} maxLength={120} placeholder="Ex.: Limpeza de ar-condicionado split" onChange={(e) => setForm({ ...form, nome: e.target.value })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <Label>Tipo de serviço</Label>
                  <Select value={form.tipo_servico || NENHUM} onValueChange={(v) => setForm({ ...form, tipo_servico: v === NENHUM ? "" : v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NENHUM}>—</SelectItem>
                      {TIPOS_SERVICO_OS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Natureza</Label>
                  <Select value={form.natureza_servico || NENHUM} onValueChange={(v) => setForm({ ...form, natureza_servico: v === NENHUM ? "" : v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NENHUM}>—</SelectItem>
                      {NATUREZAS_SERVICO_OS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Prioridade</Label>
                  <Select value={form.prioridade || NENHUM} onValueChange={(v) => setForm({ ...form, prioridade: v === NENHUM ? "" : v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NENHUM}>—</SelectItem>
                      {PRIORIDADES_OS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Prazo (dias)</Label>
                  <Input type="number" min={0} max={365} inputMode="numeric" placeholder="Ex.: 3" value={form.prazo_dias} onChange={(e) => setForm({ ...form, prazo_dias: e.target.value })} />
                </div>
              </div>
              <div>
                <Label>Descrição padrão</Label>
                <Textarea rows={3} value={form.descricao} placeholder="O que deve ser feito. Vai para as observações da O.S." onChange={(e) => setForm({ ...form, descricao: e.target.value })} />
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <Label>Atividades (passo a passo, uma por linha)</Label>
                  {checklists.length > 0 && (
                    <Select value="" onValueChange={copiarChecklist}>
                      <SelectTrigger className="h-8 w-auto gap-1.5 text-xs"><ListChecks className="h-3.5 w-3.5" /><SelectValue placeholder="Copiar de um checklist" /></SelectTrigger>
                      <SelectContent>
                        {checklists.map((c) => <SelectItem key={c.id} value={c.id}>{c.titulo || c.tipo_servico || "Checklist"}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  )}
                </div>
                <Textarea rows={5} value={form.atividadesTexto} placeholder={"Desligar o disjuntor\nRetirar e lavar os filtros\nTestar o funcionamento"} onChange={(e) => setForm({ ...form, atividadesTexto: e.target.value })} />
                <p className="text-xs text-muted-foreground">Cada linha vira uma atividade na aba Atividades da O.S.</p>
              </div>

              <div className="space-y-2">
                <Label>Materiais e serviços</Label>
                {form.materiais.length > 0 && (
                  <div className="divide-y rounded-lg border">
                    <div className="flex items-center gap-2 px-3 py-1.5 text-[11px] uppercase tracking-wide text-muted-foreground">
                      <span className="flex-1">Item</span><span className="w-20">Qtd.</span><span className="w-8" /><span className="w-24">Valor unit. (R$)</span><span className="w-8" />
                    </div>
                    {form.materiais.map((m, i) => (
                      <div key={i} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                        <span className="min-w-0 flex-1 truncate">{m.nome_material}</span>
                        <Input className="h-8 w-20" type="number" min={0} step="any" aria-label="Quantidade" value={m.quantidade} onChange={(e) => alterarMaterial(i, "quantidade", e.target.value)} />
                        <span className="w-8 text-xs text-muted-foreground">{m.unidade}</span>
                        <Input className="h-8 w-24" type="number" min={0} step="0.01" aria-label="Valor unitário" value={m.custo_unitario} onChange={(e) => alterarMaterial(i, "custo_unitario", e.target.value)} />
                        <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Remover" onClick={() => setForm({ ...form, materiais: form.materiais.filter((_, j) => j !== i) })}><X className="h-4 w-4" /></Button>
                      </div>
                    ))}
                    <div className="px-3 py-2 text-right text-xs text-muted-foreground">Total estimado: <span className="font-medium text-foreground">{reais(custoMateriais(form.materiais))}</span></div>
                  </div>
                )}
                <div className="relative">
                  <Input placeholder="Buscar no cadastro de materiais ou digitar um nome…" value={buscaMaterial} onChange={(e) => setBuscaMaterial(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && buscaMaterial.trim()) {
                        e.preventDefault();
                        adicionarMaterial({ material_id: null, nome_material: buscaMaterial.trim(), unidade: "un", quantidade: 1, custo_unitario: 0 });
                      }
                    }} />
                  {buscaMaterial.trim() && (
                    <div className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg border bg-popover shadow-md">
                      {sugestoesMaterial.map((c) => (
                        <button key={c.id} type="button" className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
                          onClick={() => adicionarMaterial({ material_id: c.id, nome_material: c.descricao, unidade: c.unidade || "un", quantidade: 1, custo_unitario: Number(c.valor_unitario || 0) })}>
                          <span className="truncate">{c.descricao}</span>
                          <span className="shrink-0 text-xs text-muted-foreground">{reais(Number(c.valor_unitario || 0))}/{c.unidade || "un"}</span>
                        </button>
                      ))}
                      <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-primary hover:bg-muted"
                        onClick={() => adicionarMaterial({ material_id: null, nome_material: buscaMaterial.trim(), unidade: "un", quantidade: 1, custo_unitario: 0 })}>
                        <Plus className="h-3.5 w-3.5" /> Adicionar "{buscaMaterial.trim()}" sem cadastro
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)}>Cancelar</Button>
            <Button onClick={salvar} disabled={salvando} className="gap-1.5">{salvando && <Loader2 className="h-4 w-4 animate-spin" />} Salvar modelo</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!apagar} onOpenChange={(o) => !o && setApagar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar o modelo "{apagar?.nome}"?</AlertDialogTitle>
            <AlertDialogDescription>As O.S. que já foram criadas com ele continuam iguais.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={confirmarApagar}>Apagar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
