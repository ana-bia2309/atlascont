import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { usePermissions } from "@/hooks/use-permissions";
import { toast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/ui/page-header";
import { StatusDot } from "@/components/ui/status-dot";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { DateInput } from "@/components/ui/date-input";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Building2, ClipboardList, Loader2, Mail, MessageCircle, Paperclip, Pencil, Plus, Search, Trash2 } from "@/lib/icons";
import { mascaraCnpj, mascaraTelefone, soDigitos, mascaraCpf } from "@/lib/formatosBR";
import { telefoneWhatsApp } from "@/lib/pedidoOrcamento";
import { SITUACAO_DOC, situacaoDocumento, textoPrazo } from "@/lib/documentos";
import {
  CATEGORIAS_FORNECEDOR, TIPOS_DOC_FORNECEDOR, TIPO_FORNECEDOR, notaTexto, ordenarFornecedores, situacaoDocsFornecedor,
  type Fornecedor, type ResumoFornecedor, type TipoFornecedor,
} from "@/lib/fornecedores";

const reais = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const VAZIO: Omit<Fornecedor, "id"> = { nome: "", tipo: "servico", categorias: [], documento: "", contato_nome: "", telefone: "", email: "", endereco: "", observacoes: "", ativo: true };

type DocForn = { id: string; tipo: string; titulo: string | null; data_validade: string | null; alertar_dias: number | null; arquivo_path: string | null };
type OsForn = { id: string; codigo_os: string | null; titulo: string | null; status: string | null; created_at: string; custo_total: number | null };

/** Cadastros › Fornecedores: terceirizados e fornecedores, com documentos, O.S. e nota média. */
export default function Fornecedores() {
  const { companyId } = useCompany();
  const { can } = usePermissions();
  const navigate = useNavigate();
  const podeEditar = can("fornecedores.editar");
  const [lista, setLista] = useState<Fornecedor[]>([]);
  const [resumo, setResumo] = useState<Map<string, ResumoFornecedor>>(new Map());
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("__todas__");
  const [inativos, setInativos] = useState(false);
  const [form, setForm] = useState<(Omit<Fornecedor, "id"> & { id?: string }) | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [aberto, setAberto] = useState<Fornecedor | null>(null);

  const carregar = useCallback(async () => {
    if (!companyId) return;
    setCarregando(true);
    const db = supabase as any;
    const [f, r] = await Promise.all([
      db.from("fornecedores").select("*").eq("company_id", companyId).order("nome"),
      db.rpc("fornecedores_resumo"),
    ]);
    if (f.error) toast({ title: "Não foi possível carregar", description: f.error.message, variant: "destructive" });
    setLista((f.data || []) as Fornecedor[]);
    setResumo(new Map(((r.data || []) as ResumoFornecedor[]).map((x) => [x.fornecedor_id, x])));
    setCarregando(false);
  }, [companyId]);

  useEffect(() => { carregar(); }, [carregar]);

  const visiveis = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return ordenarFornecedores(lista, resumo)
      .filter((f) => inativos || f.ativo)
      .filter((f) => categoria === "__todas__" || f.categorias.includes(categoria))
      .filter((f) => !t || [f.nome, f.contato_nome, f.documento, f.email, ...f.categorias].some((x) => (x || "").toLowerCase().includes(t)));
  }, [lista, resumo, busca, categoria, inativos]);

  const salvar = async () => {
    if (!form) return;
    if (form.nome.trim().length < 2) { toast({ title: "Informe o nome", variant: "destructive" }); return; }
    setSalvando(true);
    const payload = {
      nome: form.nome.trim(), tipo: form.tipo, categorias: form.categorias,
      documento: form.documento?.trim() || null, contato_nome: form.contato_nome?.trim() || null,
      telefone: form.telefone?.trim() || null, email: form.email?.trim().toLowerCase() || null,
      endereco: form.endereco?.trim() || null, observacoes: form.observacoes?.trim() || null, ativo: form.ativo,
    };
    const db = supabase as any;
    const { error } = form.id
      ? await db.from("fornecedores").update(payload).eq("id", form.id)
      : await db.from("fornecedores").insert({ ...payload, company_id: companyId });
    setSalvando(false);
    if (error) { toast({ title: "Não foi possível salvar", description: error.message, variant: "destructive" }); return; }
    toast({ title: form.id ? "Fornecedor atualizado" : "Fornecedor cadastrado" });
    setForm(null);
    carregar();
  };

  const mascaraDoc = (v: string) => (soDigitos(v).length > 11 ? mascaraCnpj(v) : mascaraCpf(v));

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={["Cadastros", "Fornecedores"]}
        title="Fornecedores e terceirizados"
        description="Quem presta serviço ou fornece material: contato, documentos, as O.S. que fizeram e a nota média delas."
        actions={podeEditar ? <Button className="gap-1.5" onClick={() => setForm({ ...VAZIO })}><Plus className="h-4 w-4" /> Novo fornecedor</Button> : undefined}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative sm:w-72">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome, contato, CNPJ…" className="h-9 pl-8" />
        </div>
        <Select value={categoria} onValueChange={setCategoria}>
          <SelectTrigger className="h-9 sm:w-56"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__todas__">Todas as categorias</SelectItem>
            {CATEGORIAS_FORNECEDOR.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
        <label className="flex items-center gap-2 text-sm text-muted-foreground"><Switch checked={inativos} onCheckedChange={setInativos} /> Mostrar inativos</label>
      </div>

      <div className="overflow-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fornecedor</TableHead>
              <TableHead className="hidden md:table-cell">Contato</TableHead>
              <TableHead className="text-right">O.S.</TableHead>
              <TableHead className="text-right">Nota</TableHead>
              <TableHead className="hidden text-right lg:table-cell">Custo (concluídas)</TableHead>
              <TableHead>Documentos</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {carregando ? (
              <TableRow><TableCell colSpan={6}><Skeleton className="h-6" /></TableCell></TableRow>
            ) : visiveis.length === 0 ? (
              <TableRow><TableCell colSpan={6}>
                <EmptyState icon={Building2} title="Nenhum fornecedor aqui" description="Cadastre as empresas que fazem manutenção para você (elevadores, ar-condicionado, dedetização…) e acompanhe contrato, documentos e a nota das O.S." className="py-6" />
              </TableCell></TableRow>
            ) : visiveis.map((f) => {
              const r = resumo.get(f.id);
              const docs = situacaoDocsFornecedor(r);
              return (
                <TableRow key={f.id} className="cursor-pointer" onClick={() => setAberto(f)}>
                  <TableCell>
                    <div className="font-medium">{f.nome}{!f.ativo && <span className="ml-2 text-xs font-normal text-muted-foreground">(inativo)</span>}</div>
                    <div className="text-xs text-muted-foreground">{f.categorias.join(" · ") || TIPO_FORNECEDOR[f.tipo]}</div>
                  </TableCell>
                  <TableCell className="hidden text-sm md:table-cell">
                    <div>{f.contato_nome || "—"}</div>
                    <div className="text-xs text-muted-foreground">{f.telefone || f.email || ""}</div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {Number(r?.os_total ?? 0)}
                    {Number(r?.os_abertas ?? 0) > 0 && <div className="text-xs text-muted-foreground">{r?.os_abertas} em aberto</div>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {notaTexto(r?.nota_media)}
                    {Number(r?.avaliacoes ?? 0) > 0 && <div className="text-xs text-muted-foreground">{r?.avaliacoes} avaliação(ões)</div>}
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums lg:table-cell">{reais(Number(r?.custo_total ?? 0))}</TableCell>
                  <TableCell>{docs ? <StatusDot tone={docs.tom}>{docs.texto}</StatusDot> : <span className="text-xs text-muted-foreground">Em dia</span>}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">Para ligar uma O.S. a um fornecedor, escolha a "Empresa terceirizada" na própria O.S. A nota vem das avaliações dessas O.S.</p>

      {/* Cadastro / edição */}
      <Dialog open={!!form} onOpenChange={(o) => { if (!o && !salvando) setForm(null); }}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-[620px]">
          {form && (
            <>
              <DialogHeader>
                <DialogTitle>{form.id ? "Editar fornecedor" : "Novo fornecedor"}</DialogTitle>
                <DialogDescription>Contrato, seguro e certidões você anexa depois, na ficha do fornecedor.</DialogDescription>
              </DialogHeader>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Nome</Label>
                  <Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} maxLength={160} placeholder="Ex.: FrioSul Climatização" />
                </div>
                <div className="space-y-1.5">
                  <Label>O que faz</Label>
                  <Select value={form.tipo} onValueChange={(v) => setForm({ ...form, tipo: v as TipoFornecedor })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{(Object.keys(TIPO_FORNECEDOR) as TipoFornecedor[]).map((k) => <SelectItem key={k} value={k}>{TIPO_FORNECEDOR[k]}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>CNPJ ou CPF</Label>
                  <Input value={form.documento || ""} onChange={(e) => setForm({ ...form, documento: mascaraDoc(e.target.value) })} inputMode="numeric" />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Categorias</Label>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {CATEGORIAS_FORNECEDOR.map((c) => (
                      <label key={c} className="flex items-center gap-2 text-sm">
                        <Checkbox checked={form.categorias.includes(c)} onCheckedChange={(v) => setForm({ ...form, categorias: v ? [...form.categorias, c] : form.categorias.filter((x) => x !== c) })} />
                        {c}
                      </label>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Pessoa de contato</Label>
                  <Input value={form.contato_nome || ""} onChange={(e) => setForm({ ...form, contato_nome: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label>Telefone / WhatsApp</Label>
                  <Input value={form.telefone || ""} onChange={(e) => setForm({ ...form, telefone: mascaraTelefone(e.target.value) })} inputMode="tel" />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>E-mail</Label>
                  <Input type="email" value={form.email || ""} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Endereço <span className="font-normal text-muted-foreground">(opcional)</span></Label>
                  <Input value={form.endereco || ""} onChange={(e) => setForm({ ...form, endereco: e.target.value })} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Observações <span className="font-normal text-muted-foreground">(opcional)</span></Label>
                  <Textarea rows={2} value={form.observacoes || ""} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} />
                </div>
                <label className="flex items-center gap-2 text-sm sm:col-span-2"><Switch checked={form.ativo} onCheckedChange={(v) => setForm({ ...form, ativo: v })} /> Ativo (aparece para escolher na O.S.)</label>
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setForm(null)} disabled={salvando}>Cancelar</Button>
                <Button onClick={salvar} disabled={salvando} className="gap-1.5">{salvando && <Loader2 className="h-4 w-4 animate-spin" />} Salvar</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <FichaFornecedor
        fornecedor={aberto}
        resumo={aberto ? resumo.get(aberto.id) : undefined}
        podeEditar={podeEditar}
        companyId={companyId}
        onFechar={() => setAberto(null)}
        onEditar={(f) => { setAberto(null); setForm({ ...f }); }}
        onMudou={carregar}
        onAbrirOs={(id) => navigate(`/ordens-servico?os=${id}`)}
      />
    </div>
  );
}

function FichaFornecedor({ fornecedor: f, resumo: r, podeEditar, companyId, onFechar, onEditar, onMudou, onAbrirOs }: {
  fornecedor: Fornecedor | null; resumo?: ResumoFornecedor; podeEditar: boolean; companyId: string | null;
  onFechar: () => void; onEditar: (f: Fornecedor) => void; onMudou: () => void; onAbrirOs: (id: string) => void;
}) {
  const [docs, setDocs] = useState<DocForn[]>([]);
  const [os, setOs] = useState<OsForn[]>([]);
  const [novoDoc, setNovoDoc] = useState<{ tipo: string; titulo: string; data_validade: string; arquivo: File | null } | null>(null);
  const [enviando, setEnviando] = useState(false);

  const carregar = useCallback(async () => {
    if (!f) return;
    const db = supabase as any;
    const [d, o] = await Promise.all([
      db.from("documentos_prediais").select("id, tipo, titulo, data_validade, alertar_dias, arquivo_path").eq("fornecedor_id", f.id).order("data_validade", { ascending: true }),
      db.from("ordens_servico").select("id, codigo_os, titulo, status, created_at, custo_total").eq("fornecedor_id", f.id).order("created_at", { ascending: false }).limit(30),
    ]);
    setDocs(d.data || []);
    setOs(o.data || []);
  }, [f]);

  useEffect(() => { setNovoDoc(null); carregar(); }, [carregar]);

  const salvarDoc = async () => {
    if (!f || !novoDoc || !companyId) return;
    if (!novoDoc.tipo) { toast({ title: "Escolha o tipo do documento", variant: "destructive" }); return; }
    setEnviando(true);
    try {
      let arquivo_path: string | null = null;
      let arquivo_nome: string | null = null;
      if (novoDoc.arquivo) {
        const limpo = novoDoc.arquivo.name.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^a-zA-Z0-9._-]/g, "_");
        arquivo_path = `${companyId}/fornecedores/${crypto.randomUUID()}-${limpo}`;
        const { error } = await supabase.storage.from("documentos").upload(arquivo_path, novoDoc.arquivo, { contentType: novoDoc.arquivo.type || undefined });
        if (error) throw new Error("Falha ao enviar o arquivo: " + error.message);
        arquivo_nome = novoDoc.arquivo.name;
      }
      const { error } = await (supabase as any).from("documentos_prediais").insert({
        company_id: companyId, fornecedor_id: f.id, tipo: novoDoc.tipo, titulo: novoDoc.titulo.trim() || f.nome,
        data_validade: novoDoc.data_validade || null, arquivo_path, arquivo_nome,
      });
      if (error) throw new Error(error.message);
      toast({ title: "Documento anexado", description: "Ele também aparece em Documentos e Vencimentos." });
      setNovoDoc(null);
      carregar(); onMudou();
    } catch (e: any) {
      toast({ title: "Não foi possível salvar", description: e?.message, variant: "destructive" });
    } finally {
      setEnviando(false);
    }
  };

  const abrirArquivo = async (path: string) => {
    const { data, error } = await supabase.storage.from("documentos").createSignedUrl(path, 120);
    if (error || !data?.signedUrl) { toast({ title: "Não foi possível abrir o arquivo", variant: "destructive" }); return; }
    window.open(data.signedUrl, "_blank", "noopener");
  };

  const excluirDoc = async (d: DocForn) => {
    if (!window.confirm(`Excluir "${d.titulo || d.tipo}"?`)) return;
    const { error } = await (supabase as any).from("documentos_prediais").delete().eq("id", d.id);
    if (error) { toast({ title: "Não foi possível excluir", description: error.message, variant: "destructive" }); return; }
    if (d.arquivo_path) await supabase.storage.from("documentos").remove([d.arquivo_path]);
    carregar(); onMudou();
  };

  return (
    <Dialog open={!!f} onOpenChange={(o) => { if (!o) onFechar(); }}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-[680px]">
        {f && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">{f.nome}</DialogTitle>
              <DialogDescription>{[TIPO_FORNECEDOR[f.tipo], f.categorias.join(", "), f.documento].filter(Boolean).join(" · ")}</DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border p-2"><p className="text-lg font-semibold tabular-nums">{Number(r?.os_total ?? 0)}</p><p className="text-xs text-muted-foreground">O.S.</p></div>
              <div className="rounded-lg border p-2"><p className="text-lg font-semibold">{notaTexto(r?.nota_media)}</p><p className="text-xs text-muted-foreground">nota média</p></div>
              <div className="rounded-lg border p-2"><p className="text-lg font-semibold tabular-nums">{reais(Number(r?.custo_total ?? 0))}</p><p className="text-xs text-muted-foreground">em O.S. concluídas</p></div>
            </div>

            <div className="flex flex-wrap gap-2">
              {f.telefone && (
                <Button size="sm" variant="outline" className="gap-1.5" asChild>
                  <a href={`https://wa.me/${telefoneWhatsApp(f.telefone)}`} target="_blank" rel="noopener"><MessageCircle className="h-4 w-4" /> {f.contato_nome ? `${f.contato_nome} · ` : ""}{f.telefone}</a>
                </Button>
              )}
              {f.email && <Button size="sm" variant="outline" className="gap-1.5" asChild><a href={`mailto:${f.email}`}><Mail className="h-4 w-4" /> {f.email}</a></Button>}
              {podeEditar && <Button size="sm" variant="ghost" className="ml-auto gap-1.5" onClick={() => onEditar(f)}><Pencil className="h-4 w-4" /> Editar</Button>}
            </div>

            <Tabs defaultValue="docs">
              <TabsList>
                <TabsTrigger value="docs">Documentos ({docs.length})</TabsTrigger>
                <TabsTrigger value="os">O.S. ({os.length})</TabsTrigger>
              </TabsList>

              <TabsContent value="docs" className="space-y-2">
                {docs.length === 0 && !novoDoc && <p className="py-3 text-sm text-muted-foreground">Nenhum documento. Anexe o contrato, o seguro e as certidões para ser avisado antes de vencer.</p>}
                {docs.map((d) => {
                  const s = situacaoDocumento(d);
                  return (
                    <div key={d.id} className="flex items-center gap-3 rounded-lg border p-2.5 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{d.tipo}</p>
                        <p className="truncate text-xs text-muted-foreground">{d.titulo}{d.data_validade ? ` · ${textoPrazo(d.data_validade)}` : ""}</p>
                      </div>
                      <StatusDot tone={SITUACAO_DOC[s].tone} className="shrink-0 text-xs">{SITUACAO_DOC[s].label}</StatusDot>
                      {d.arquivo_path && <Button size="icon" variant="ghost" className="h-8 w-8" title="Ver arquivo" onClick={() => abrirArquivo(d.arquivo_path!)}><Paperclip className="h-4 w-4" /></Button>}
                      {podeEditar && <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-destructive" title="Excluir" onClick={() => excluirDoc(d)}><Trash2 className="h-4 w-4" /></Button>}
                    </div>
                  );
                })}
                {podeEditar && (novoDoc ? (
                  <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Select value={novoDoc.tipo} onValueChange={(v) => setNovoDoc({ ...novoDoc, tipo: v })}>
                        <SelectTrigger><SelectValue placeholder="Tipo do documento" /></SelectTrigger>
                        <SelectContent>{TIPOS_DOC_FORNECEDOR.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                      </Select>
                      <DateInput value={novoDoc.data_validade} onChange={(e) => setNovoDoc({ ...novoDoc, data_validade: e.target.value })} placeholder="Validade (opcional)" />
                    </div>
                    <Input value={novoDoc.titulo} onChange={(e) => setNovoDoc({ ...novoDoc, titulo: e.target.value })} placeholder="Descrição (ex.: contrato de manutenção dos elevadores)" />
                    <Input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx" onChange={(e) => setNovoDoc({ ...novoDoc, arquivo: e.target.files?.[0] || null })} />
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setNovoDoc(null)} disabled={enviando}>Cancelar</Button>
                      <Button size="sm" onClick={salvarDoc} disabled={enviando} className="gap-1.5">{enviando && <Loader2 className="h-4 w-4 animate-spin" />} Anexar</Button>
                    </div>
                  </div>
                ) : (
                  <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setNovoDoc({ tipo: "", titulo: "", data_validade: "", arquivo: null })}><Plus className="h-4 w-4" /> Anexar documento</Button>
                ))}
              </TabsContent>

              <TabsContent value="os" className="space-y-1">
                {os.length === 0 ? <p className="py-3 text-sm text-muted-foreground">Nenhuma O.S. ligada a este fornecedor ainda.</p> : os.map((o) => (
                  <button key={o.id} type="button" onClick={() => onAbrirOs(o.id)} className="flex w-full items-center gap-3 rounded-lg border p-2.5 text-left text-sm hover:bg-muted/50">
                    <ClipboardList className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-xs text-primary">{o.codigo_os} · {format(new Date(o.created_at), "dd/MM/yyyy")}</p>
                      <p className="truncate">{o.titulo}</p>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">{o.status}</span>
                  </button>
                ))}
              </TabsContent>
            </Tabs>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
