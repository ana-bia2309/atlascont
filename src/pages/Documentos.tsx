import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addMonths, format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { usePermissions } from "@/hooks/use-permissions";
import { toast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/ui/page-header";
import { StatTile } from "@/components/ui/stat-tile";
import { StatusDot } from "@/components/ui/status-dot";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { DateInput } from "@/components/ui/date-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { FileText, Plus, Pencil, Trash2, Download, Paperclip, Loader2, Search, X } from "@/lib/icons";
import { exportarExcel } from "@/lib/docStyle";
import {
  TIPOS_DOCUMENTO, SITUACAO_DOC, situacaoDocumento, textoPrazo, type SituacaoDocumento,
} from "@/lib/documentos";

type Documento = {
  id: string;
  bloco_id: string | null;
  ativo_id: string | null;
  /** Documento de um fornecedor (contrato, seguro, certidão) */
  fornecedores?: { nome: string } | null;
  tipo: string;
  titulo: string | null;
  numero: string | null;
  orgao_emissor: string | null;
  responsavel: string | null;
  data_emissao: string | null;
  data_validade: string | null;
  alertar_dias: number;
  observacoes: string | null;
  arquivo_path: string | null;
  arquivo_nome: string | null;
};

const VAZIO = {
  bloco_id: "", ativo_id: "", tipo: "", titulo: "", numero: "", orgao_emissor: "", responsavel: "",
  data_emissao: "", data_validade: "", alertar_dias: "30", observacoes: "",
};

const fmtData = (d: string | null) => (d ? format(new Date(d + "T00:00:00"), "dd/MM/yyyy") : "—");
const ORDEM: SituacaoDocumento[] = ["vencido", "vencendo", "em_dia", "sem_validade"];

export default function Documentos() {
  const { companyId } = useCompany();
  const { can } = usePermissions();
  const [docs, setDocs] = useState<Documento[]>([]);
  const [blocos, setBlocos] = useState<{ id: string; nome: string }[]>([]);
  const [ativos, setAtivos] = useState<{ id: string; nome: string; codigo_identificacao: string | null; bloco_id: string | null }[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [fBloco, setFBloco] = useState("todos");
  const [fSituacao, setFSituacao] = useState("todas");
  const [aberto, setAberto] = useState(false);
  const [editando, setEditando] = useState<Documento | null>(null);
  const [form, setForm] = useState({ ...VAZIO });
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState<Documento | null>(null);
  const inputArquivo = useRef<HTMLInputElement>(null);

  const carregar = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    const db = supabase as any;
    const [d, b, a] = await Promise.all([
      db.from("documentos_prediais").select("*, fornecedores(nome)").eq("company_id", companyId).order("data_validade", { ascending: true, nullsFirst: false }),
      db.from("blocos").select("id, nome").eq("company_id", companyId).order("nome"),
      db.from("ativos").select("id, nome, codigo_identificacao, bloco_id").eq("company_id", companyId).neq("status", "excluído").order("nome"),
    ]);
    if (d.error) toast({ title: "Erro ao carregar documentos", description: d.error.message, variant: "destructive" });
    setDocs(d.data || []);
    setBlocos(b.data || []);
    setAtivos(a.data || []);
    setLoading(false);
  }, [companyId]);

  useEffect(() => { carregar(); }, [carregar]);

  const nomeBloco = (id: string | null) => (id ? blocos.find((b) => b.id === id)?.nome || "—" : "Todas as unidades");

  const filtrados = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return docs
      .filter((d) => fBloco === "todos" || (fBloco === "geral" ? !d.bloco_id : d.bloco_id === fBloco))
      .filter((d) => fSituacao === "todas" || situacaoDocumento(d) === fSituacao)
      .filter((d) => !t || [d.tipo, d.titulo, d.numero, d.orgao_emissor, d.responsavel].some((x) => (x || "").toLowerCase().includes(t)))
      .sort((x, y) => ORDEM.indexOf(situacaoDocumento(x)) - ORDEM.indexOf(situacaoDocumento(y)) ||
        (x.data_validade || "9999").localeCompare(y.data_validade || "9999"));
  }, [docs, busca, fBloco, fSituacao]);

  const contagem = useMemo(() => {
    const c = { vencido: 0, vencendo: 0, em_dia: 0, sem_validade: 0 } as Record<SituacaoDocumento, number>;
    docs.forEach((d) => c[situacaoDocumento(d)]++);
    return c;
  }, [docs]);

  const novo = () => {
    setEditando(null);
    setForm({ ...VAZIO, bloco_id: fBloco !== "todos" && fBloco !== "geral" ? fBloco : "" });
    setArquivo(null);
    setAberto(true);
  };

  const editar = (d: Documento) => {
    setEditando(d);
    setForm({
      bloco_id: d.bloco_id || "", ativo_id: d.ativo_id || "", tipo: d.tipo, titulo: d.titulo || "", numero: d.numero || "",
      orgao_emissor: d.orgao_emissor || "", responsavel: d.responsavel || "", data_emissao: d.data_emissao || "",
      data_validade: d.data_validade || "", alertar_dias: String(d.alertar_dias ?? 30), observacoes: d.observacoes || "",
    });
    setArquivo(null);
    setAberto(true);
  };

  /** Ao escolher o tipo ou a emissão, sugere a validade usual */
  const sugerirValidade = (tipo: string, emissao: string) => {
    const t = TIPOS_DOCUMENTO.find((x) => x.nome === tipo);
    if (!t?.validadeMeses || !emissao) return;
    setForm((f) => (f.data_validade ? f : { ...f, data_validade: format(addMonths(new Date(emissao + "T00:00:00"), t.validadeMeses!), "yyyy-MM-dd") }));
  };

  const salvar = async () => {
    if (!form.tipo) { toast({ title: "Escolha o tipo do documento", variant: "destructive" }); return; }
    if (form.data_emissao && form.data_validade && form.data_validade < form.data_emissao) {
      toast({ title: "A validade não pode ser antes da emissão", variant: "destructive" }); return;
    }
    if (!companyId) return;
    setSalvando(true);
    try {
      let arquivo_path = editando?.arquivo_path || null;
      let arquivo_nome = editando?.arquivo_nome || null;
      if (arquivo) {
        const limpo = arquivo.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${companyId}/${crypto.randomUUID()}-${limpo}`;
        const { error: upErr } = await supabase.storage.from("documentos").upload(path, arquivo, { contentType: arquivo.type || undefined });
        if (upErr) throw new Error("Falha ao enviar o arquivo: " + upErr.message);
        if (editando?.arquivo_path) await supabase.storage.from("documentos").remove([editando.arquivo_path]);
        arquivo_path = path;
        arquivo_nome = arquivo.name;
      }
      const payload = {
        bloco_id: form.bloco_id || null,
        ativo_id: form.ativo_id || null,
        tipo: form.tipo,
        titulo: form.titulo.trim() || null,
        numero: form.numero.trim() || null,
        orgao_emissor: form.orgao_emissor.trim() || null,
        responsavel: form.responsavel.trim() || null,
        data_emissao: form.data_emissao || null,
        data_validade: form.data_validade || null,
        alertar_dias: Math.min(365, Math.max(0, Number(form.alertar_dias) || 30)),
        observacoes: form.observacoes.trim() || null,
        arquivo_path,
        arquivo_nome,
      };
      const db = supabase as any;
      const { error } = editando
        ? await db.from("documentos_prediais").update(payload).eq("id", editando.id)
        : await db.from("documentos_prediais").insert({ ...payload, company_id: companyId });
      if (error) throw new Error(error.message);
      toast({ title: editando ? "Documento atualizado" : "Documento cadastrado" });
      setAberto(false);
      carregar();
    } catch (e: any) {
      toast({ title: "Não foi possível salvar", description: e?.message, variant: "destructive" });
    } finally {
      setSalvando(false);
    }
  };

  const baixar = async (d: Documento) => {
    if (!d.arquivo_path) return;
    const { data, error } = await supabase.storage.from("documentos").createSignedUrl(d.arquivo_path, 120);
    if (error || !data?.signedUrl) { toast({ title: "Não foi possível abrir o arquivo", variant: "destructive" }); return; }
    window.open(data.signedUrl, "_blank", "noopener");
  };

  const excluir = async () => {
    if (!excluindo) return;
    const { error } = await (supabase as any).from("documentos_prediais").delete().eq("id", excluindo.id);
    if (error) { toast({ title: "Não foi possível excluir", description: error.message, variant: "destructive" }); return; }
    if (excluindo.arquivo_path) await supabase.storage.from("documentos").remove([excluindo.arquivo_path]);
    toast({ title: "Documento excluído" });
    setExcluindo(null);
    carregar();
  };

  const exportar = () => {
    exportarExcel("documentos-e-vencimentos", [{
      nome: "Documentos",
      titulo: "Documentos e vencimentos",
      linhas: filtrados.map((d) => ({
        Situação: SITUACAO_DOC[situacaoDocumento(d)].label,
        Tipo: d.tipo,
        Descrição: d.titulo || "",
        Número: d.numero || "",
        Unidade: nomeBloco(d.bloco_id),
        "Órgão / empresa emissora": d.orgao_emissor || "",
        Responsável: d.responsavel || "",
        Emissão: fmtData(d.data_emissao),
        Validade: fmtData(d.data_validade),
        Prazo: textoPrazo(d.data_validade),
      })),
    }]);
  };

  const ativosDaUnidade = ativos.filter((a) => !form.bloco_id || a.bloco_id === form.bloco_id);
  const dicaTipo = TIPOS_DOCUMENTO.find((t) => t.nome === form.tipo)?.dica;

  return (
    <div>
      <PageHeader
        className="mb-6"
        title="Documentos e vencimentos"
        description="AVCB, laudos, inspeções e análises obrigatórias de cada prédio, com aviso antes de vencer."
        actions={
          <>
            <Button variant="outline" size="sm" className="gap-2" onClick={exportar} disabled={loading || filtrados.length === 0}>
              <Download className="h-4 w-4" /> Excel
            </Button>
            {can("documentos.criar") && (
              <Button size="sm" className="gap-2" onClick={novo}><Plus className="h-4 w-4" /> Novo documento</Button>
            )}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Vencidos" value={contagem.vencido} tone="perigo" destacar={contagem.vencido > 0} onClick={() => setFSituacao("vencido")} />
        <StatTile label="Vencem em breve" value={contagem.vencendo} tone="atencao" destacar={contagem.vencendo > 0} onClick={() => setFSituacao("vencendo")} />
        <StatTile label="Em dia" value={contagem.em_dia} tone="sucesso" onClick={() => setFSituacao("em_dia")} />
        <StatTile label="Total" value={docs.length} tone="roxo" onClick={() => setFSituacao("todas")} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por tipo, número, emissor…" className="pl-9" />
        </div>
        <Select value={fBloco} onValueChange={setFBloco}>
          <SelectTrigger className="w-full sm:w-56"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todas as unidades</SelectItem>
            <SelectItem value="geral">Documentos gerais da empresa</SelectItem>
            {blocos.map((b) => <SelectItem key={b.id} value={b.id}>{b.nome}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={fSituacao} onValueChange={setFSituacao}>
          <SelectTrigger className="w-full sm:w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas as situações</SelectItem>
            {ORDEM.map((s) => <SelectItem key={s} value={s}>{SITUACAO_DOC[s].label}</SelectItem>)}
          </SelectContent>
        </Select>
        {(busca || fBloco !== "todos" || fSituacao !== "todas") && (
          <Button variant="ghost" size="sm" className="gap-1" onClick={() => { setBusca(""); setFBloco("todos"); setFSituacao("todas"); }}>
            <X className="h-4 w-4" /> Limpar
          </Button>
        )}
      </div>

      <div className="rounded-xl border bg-card">
        {loading ? (
          <div className="space-y-2 p-4">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : filtrados.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={docs.length === 0 ? "Nenhum documento cadastrado" : "Nenhum documento com esses filtros"}
            description={docs.length === 0 ? "Cadastre o AVCB, laudos e inspeções de cada prédio para receber aviso antes de vencer." : undefined}
            action={docs.length === 0 && can("documentos.criar") ? { label: "Cadastrar o primeiro", onClick: novo } : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Situação</TableHead>
                  <TableHead>Documento</TableHead>
                  <TableHead>Unidade</TableHead>
                  <TableHead>Validade</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtrados.map((d) => {
                  const s = SITUACAO_DOC[situacaoDocumento(d)];
                  return (
                    <TableRow key={d.id}>
                      <TableCell><StatusDot tone={s.tone}>{s.label}</StatusDot></TableCell>
                      <TableCell className="max-w-[340px]">
                        <div className="truncate font-medium">{d.tipo}</div>
                        <div className="truncate text-xs text-muted-foreground">
                          {[d.fornecedores?.nome && `Fornecedor: ${d.fornecedores.nome}`, d.titulo, d.numero && `nº ${d.numero}`, d.orgao_emissor].filter(Boolean).join(" · ") || "—"}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">{nomeBloco(d.bloco_id)}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        <div className="text-sm tabular-nums">{fmtData(d.data_validade)}</div>
                        <div className="text-xs text-muted-foreground">{textoPrazo(d.data_validade)}</div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-0.5">
                          {d.arquivo_path && (
                            <Button variant="ghost" size="icon" title={`Abrir ${d.arquivo_nome || "arquivo"}`} onClick={() => baixar(d)}>
                              <Paperclip className="h-4 w-4" />
                            </Button>
                          )}
                          {can("documentos.editar") && (
                            <Button variant="ghost" size="icon" title="Editar ou renovar" onClick={() => editar(d)}><Pencil className="h-4 w-4" /></Button>
                          )}
                          {can("documentos.excluir") && (
                            <Button variant="ghost" size="icon" title="Excluir" onClick={() => setExcluindo(d)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <Dialog open={aberto} onOpenChange={(o) => !salvando && setAberto(o)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto bg-card sm:max-w-[620px]">
          <DialogHeader>
            <DialogTitle>{editando ? "Editar documento" : "Novo documento"}</DialogTitle>
            <DialogDescription>
              {editando ? "Para renovar, atualize as datas e anexe o documento novo." : "Informe o documento e a validade para receber aviso antes de vencer."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Tipo de documento *</Label>
              <Select value={form.tipo} onValueChange={(v) => { setForm((f) => ({ ...f, tipo: v })); sugerirValidade(v, form.data_emissao); }}>
                <SelectTrigger><SelectValue placeholder="Escolha o tipo" /></SelectTrigger>
                <SelectContent>{TIPOS_DOCUMENTO.map((t) => <SelectItem key={t.nome} value={t.nome}>{t.nome}</SelectItem>)}</SelectContent>
              </Select>
              {dicaTipo && <p className="text-xs text-muted-foreground">{dicaTipo}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Unidade</Label>
              <Select value={form.bloco_id || "geral"} onValueChange={(v) => setForm((f) => ({ ...f, bloco_id: v === "geral" ? "" : v, ativo_id: "" }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="geral">Todas as unidades (documento geral)</SelectItem>
                  {blocos.map((b) => <SelectItem key={b.id} value={b.id}>{b.nome}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Equipamento (opcional)</Label>
              <Select value={form.ativo_id || "nenhum"} onValueChange={(v) => setForm((f) => ({ ...f, ativo_id: v === "nenhum" ? "" : v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="nenhum">Nenhum</SelectItem>
                  {ativosDaUnidade.map((a) => (
                    <SelectItem key={a.id} value={a.id}>{a.codigo_identificacao ? `${a.codigo_identificacao} — ` : ""}{a.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Descrição</Label>
              <Input value={form.titulo} onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))} placeholder="Ex.: AVCB da Torre A" />
            </div>
            <div className="space-y-1.5">
              <Label>Número</Label>
              <Input value={form.numero} onChange={(e) => setForm((f) => ({ ...f, numero: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Órgão ou empresa emissora</Label>
              <Input value={form.orgao_emissor} onChange={(e) => setForm((f) => ({ ...f, orgao_emissor: e.target.value }))} placeholder="Ex.: Corpo de Bombeiros" />
            </div>
            <div className="space-y-1.5">
              <Label>Responsável</Label>
              <Input value={form.responsavel} onChange={(e) => setForm((f) => ({ ...f, responsavel: e.target.value }))} placeholder="Quem cuida da renovação" />
            </div>
            <div className="space-y-1.5">
              <Label>Data de emissão</Label>
              <DateInput value={form.data_emissao} onChange={(e) => { setForm((f) => ({ ...f, data_emissao: e.target.value })); sugerirValidade(form.tipo, e.target.value); }} />
            </div>
            <div className="space-y-1.5">
              <Label>Válido até</Label>
              <DateInput value={form.data_validade} onChange={(e) => setForm((f) => ({ ...f, data_validade: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Avisar quantos dias antes</Label>
              <Input type="number" min={0} max={365} value={form.alertar_dias} onChange={(e) => setForm((f) => ({ ...f, alertar_dias: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Arquivo (PDF ou imagem)</Label>
              <input ref={inputArquivo} type="file" className="hidden" accept=".pdf,image/*" onChange={(e) => setArquivo(e.target.files?.[0] || null)} />
              <Button type="button" variant="outline" className="w-full justify-start gap-2 overflow-hidden" onClick={() => inputArquivo.current?.click()}>
                <Paperclip className="h-4 w-4 shrink-0" />
                <span className="truncate">{arquivo?.name || editando?.arquivo_nome || "Anexar arquivo"}</span>
              </Button>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Observações</Label>
              <Textarea rows={2} value={form.observacoes} onChange={(e) => setForm((f) => ({ ...f, observacoes: e.target.value }))} />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setAberto(false)} disabled={salvando}>Cancelar</Button>
            <Button onClick={salvar} disabled={salvando}>
              {salvando ? <><Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Salvando…</> : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!excluindo} onOpenChange={(o) => !o && setExcluindo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir documento?</AlertDialogTitle>
            <AlertDialogDescription>
              {excluindo?.tipo} {excluindo?.numero ? `nº ${excluindo.numero}` : ""} será excluído, junto com o arquivo anexado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={excluir} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
