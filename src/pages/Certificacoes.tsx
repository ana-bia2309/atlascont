import { useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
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
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Award, Download, Loader2, Paperclip, Pencil, Plus, Search, Trash2 } from "@/lib/icons";
import { exportarExcel } from "@/lib/docStyle";
import { SITUACAO_DOC, textoPrazo } from "@/lib/documentos";
import {
  TIPOS_CERTIFICACAO, atuaisPorPessoa, resumoCertificacoes, situacaoCertificacao, validadeSugerida,
  type Certificacao,
} from "@/lib/certificacoes";

type Pessoa = { id: string; nome: string };
type Form = {
  profile_id: string; tipo: string; tipoOutro: string; instituicao: string; data_emissao: string;
  data_validade: string; alertar_dias: string; observacoes: string;
};
const VAZIO: Form = { profile_id: "", tipo: "", tipoOutro: "", instituicao: "", data_emissao: "", data_validade: "", alertar_dias: "30", observacoes: "" };
const data = (d: string | null) => (d ? format(new Date(d + "T12:00:00"), "dd/MM/yyyy") : "—");

/** Cadastros › Certificações da equipe: NR-10, NR-35, ASO… com aviso antes de vencer. */
export default function Certificacoes() {
  const { companyId } = useCompany();
  const { can } = usePermissions();
  const podeEditar = can("certificacoes.editar");
  const [lista, setLista] = useState<Certificacao[]>([]);
  const [pessoas, setPessoas] = useState<Pessoa[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"todas" | "vencido" | "vencendo" | "em_dia">("todas");
  const [historico, setHistorico] = useState(false);
  const [aberto, setAberto] = useState(false);
  const [editando, setEditando] = useState<Certificacao | null>(null);
  const [form, setForm] = useState<Form>(VAZIO);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState<Certificacao | null>(null);
  const [bloquear, setBloquear] = useState(false);

  const carregar = useCallback(async () => {
    if (!companyId) return;
    setCarregando(true);
    const db = supabase as any;
    const [c, p, cfg] = await Promise.all([
      db.from("certificacoes_equipe").select("*").eq("company_id", companyId).order("data_validade", { ascending: true, nullsFirst: false }),
      db.from("profiles").select("id, nome").eq("company_id", companyId).order("nome"),
      db.from("os_campos_config").select("obrigatorio").eq("company_id", companyId).eq("campo", "bloquear_certificacao_vencida").maybeSingle(),
    ]);
    if (c.error) toast({ title: "Não foi possível carregar", description: c.error.message, variant: "destructive" });
    setLista((c.data || []) as Certificacao[]);
    setPessoas(((p.data || []) as Pessoa[]).filter((x) => x.nome && x.nome !== "Visitante"));
    setBloquear(!!cfg.data?.obrigatorio);
    setCarregando(false);
  }, [companyId]);

  useEffect(() => { carregar(); }, [carregar]);

  const nomes = useMemo(() => new Map(pessoas.map((p) => [p.id, p.nome])), [pessoas]);
  const atuais = useMemo(() => atuaisPorPessoa(lista), [lista]);
  const resumo = useMemo(() => resumoCertificacoes(atuais), [atuais]);

  const visiveis = useMemo(() => {
    const base = historico ? lista : atuais;
    const t = busca.trim().toLowerCase();
    return base
      .filter((c) => filtro === "todas" || situacaoCertificacao(c) === filtro)
      .filter((c) => !t || `${nomes.get(c.profile_id) || ""} ${c.tipo} ${c.instituicao || ""}`.toLowerCase().includes(t))
      .sort((a, b) => (nomes.get(a.profile_id) || "").localeCompare(nomes.get(b.profile_id) || "") || a.tipo.localeCompare(b.tipo));
  }, [historico, lista, atuais, busca, filtro, nomes]);

  const novo = (profileId?: string) => {
    setEditando(null); setArquivo(null);
    setForm({ ...VAZIO, profile_id: profileId || "" });
    setAberto(true);
  };
  const editar = (c: Certificacao) => {
    setEditando(c); setArquivo(null);
    const conhecido = TIPOS_CERTIFICACAO.some((t) => t.nome === c.tipo);
    setForm({
      profile_id: c.profile_id, tipo: conhecido ? c.tipo : "Outro", tipoOutro: conhecido ? "" : c.tipo,
      instituicao: c.instituicao || "", data_emissao: c.data_emissao || "", data_validade: c.data_validade || "",
      alertar_dias: String(c.alertar_dias ?? 30), observacoes: c.observacoes || "",
    });
    setAberto(true);
  };

  const sugerir = (tipo: string, emissao: string) => {
    const s = validadeSugerida(tipo, emissao);
    if (s) setForm((f) => ({ ...f, data_validade: s }));
  };

  const salvar = async () => {
    const tipo = form.tipo === "Outro" ? form.tipoOutro.trim() : form.tipo;
    if (!form.profile_id) { toast({ title: "Escolha a pessoa", variant: "destructive" }); return; }
    if (!tipo) { toast({ title: "Escolha ou escreva a certificação", variant: "destructive" }); return; }
    if (form.data_emissao && form.data_validade && form.data_validade < form.data_emissao) {
      toast({ title: "A validade não pode ser antes da emissão", variant: "destructive" }); return;
    }
    if (!companyId) return;
    setSalvando(true);
    try {
      let arquivo_path = editando?.arquivo_path || null;
      let arquivo_nome = editando?.arquivo_nome || null;
      if (arquivo) {
        const limpo = arquivo.name.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${companyId}/certificacoes/${crypto.randomUUID()}-${limpo}`;
        const { error: upErr } = await supabase.storage.from("documentos").upload(path, arquivo, { contentType: arquivo.type || undefined });
        if (upErr) throw new Error("Falha ao enviar o arquivo: " + upErr.message);
        if (editando?.arquivo_path) await supabase.storage.from("documentos").remove([editando.arquivo_path]);
        arquivo_path = path; arquivo_nome = arquivo.name;
      }
      const payload = {
        profile_id: form.profile_id, tipo, instituicao: form.instituicao.trim() || null,
        data_emissao: form.data_emissao || null, data_validade: form.data_validade || null,
        alertar_dias: Math.min(365, Math.max(0, Number(form.alertar_dias) || 30)),
        observacoes: form.observacoes.trim() || null, arquivo_path, arquivo_nome,
      };
      const db = supabase as any;
      const { error } = editando
        ? await db.from("certificacoes_equipe").update(payload).eq("id", editando.id)
        : await db.from("certificacoes_equipe").insert({ ...payload, company_id: companyId });
      if (error) throw new Error(error.message);
      toast({ title: editando ? "Certificação atualizada" : "Certificação cadastrada" });
      setAberto(false);
      carregar();
    } catch (e: any) {
      toast({ title: "Não foi possível salvar", description: e?.message, variant: "destructive" });
    } finally {
      setSalvando(false);
    }
  };

  const baixar = async (c: Certificacao) => {
    if (!c.arquivo_path) return;
    const { data: d, error } = await supabase.storage.from("documentos").createSignedUrl(c.arquivo_path, 120);
    if (error || !d?.signedUrl) { toast({ title: "Não foi possível abrir o arquivo", variant: "destructive" }); return; }
    window.open(d.signedUrl, "_blank", "noopener");
  };

  const excluir = async () => {
    if (!excluindo) return;
    const { error } = await (supabase as any).from("certificacoes_equipe").delete().eq("id", excluindo.id);
    if (error) { toast({ title: "Não foi possível excluir", description: error.message, variant: "destructive" }); return; }
    if (excluindo.arquivo_path) await supabase.storage.from("documentos").remove([excluindo.arquivo_path]);
    toast({ title: "Certificação excluída" });
    setExcluindo(null);
    carregar();
  };

  const alternarBloqueio = async (v: boolean) => {
    setBloquear(v);
    const { error } = await (supabase as any).from("os_campos_config")
      .upsert({ company_id: companyId, campo: "bloquear_certificacao_vencida", obrigatorio: v }, { onConflict: "company_id,campo" });
    if (error) { setBloquear(!v); toast({ title: "Não foi possível salvar", description: error.message, variant: "destructive" }); return; }
    toast({ title: v ? "Técnico com certificação vencida não poderá ser designado" : "Designar técnico com certificação vencida volta a ser só um aviso" });
  };

  const exportar = () => exportarExcel("certificacoes-equipe", [{
    nome: "Certificações", titulo: "Certificações da equipe", subtitulo: `${visiveis.length} registro(s)`,
    linhas: visiveis.map((c) => ({
      Pessoa: nomes.get(c.profile_id) || "", Certificação: c.tipo, Instituição: c.instituicao || "",
      Emissão: data(c.data_emissao), Validade: data(c.data_validade), Situação: SITUACAO_DOC[situacaoCertificacao(c)].label,
    })),
  }]);

  const tipoAtual = TIPOS_CERTIFICACAO.find((t) => t.nome === form.tipo);

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={["Cadastros", "Certificações da equipe"]}
        title="Certificações da equipe"
        description="NR-10, NR-35, ASO e treinamentos de cada pessoa, com aviso antes de vencer."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" className="gap-1.5" onClick={exportar} disabled={!visiveis.length}><Download className="h-4 w-4" /> Excel</Button>
            {podeEditar && <Button className="gap-1.5" onClick={() => novo()}><Plus className="h-4 w-4" /> Nova certificação</Button>}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Vencidas" tone={resumo.vencido ? "perigo" : undefined} value={resumo.vencido} onClick={() => setFiltro("vencido")} />
        <StatTile label="Vencem em breve" tone="atencao" value={resumo.vencendo} onClick={() => setFiltro("vencendo")} />
        <StatTile label="Em dia" tone="sucesso" value={resumo.em_dia} onClick={() => setFiltro("em_dia")} />
        <StatTile label="Pessoas sem nenhuma" value={pessoas.filter((p) => !atuais.some((c) => c.profile_id === p.id)).length} detalhe="sem certificação cadastrada" />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
          {([["todas", "Todas"], ["vencido", "Vencidas"], ["vencendo", "Vencendo"], ["em_dia", "Em dia"]] as const).map(([k, r]) => (
            <button key={k} onClick={() => setFiltro(k)} className={`h-8 rounded-md px-3 text-sm font-medium ${filtro === k ? "bg-card text-primary shadow-sm" : "text-muted-foreground"}`}>{r}</button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-muted-foreground"><Switch checked={historico} onCheckedChange={setHistorico} /> Mostrar renovadas (histórico)</label>
        <div className="relative sm:ml-auto sm:w-72">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar pessoa ou certificação…" className="h-9 pl-8" />
        </div>
      </div>

      <div className="overflow-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Pessoa</TableHead>
              <TableHead>Certificação</TableHead>
              <TableHead className="hidden md:table-cell">Emissão</TableHead>
              <TableHead>Validade</TableHead>
              <TableHead>Situação</TableHead>
              <TableHead className="w-[120px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {carregando ? (
              <TableRow><TableCell colSpan={6}><Skeleton className="h-6" /></TableCell></TableRow>
            ) : visiveis.length === 0 ? (
              <TableRow><TableCell colSpan={6}>
                <EmptyState icon={Award} title="Nenhuma certificação aqui" description="Cadastre as NRs, o ASO e os treinamentos de cada pessoa para ser avisado antes de vencer." className="py-6" />
              </TableCell></TableRow>
            ) : visiveis.map((c) => {
              const s = situacaoCertificacao(c);
              return (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{nomes.get(c.profile_id) || "—"}</TableCell>
                  <TableCell>
                    <div>{c.tipo}</div>
                    {c.instituicao && <div className="text-xs text-muted-foreground">{c.instituicao}</div>}
                  </TableCell>
                  <TableCell className="hidden text-sm md:table-cell">{data(c.data_emissao)}</TableCell>
                  <TableCell className="text-sm">
                    <div>{data(c.data_validade)}</div>
                    {c.data_validade && <div className="text-xs text-muted-foreground">{textoPrazo(c.data_validade)}</div>}
                  </TableCell>
                  <TableCell><StatusDot tone={SITUACAO_DOC[s].tone}>{SITUACAO_DOC[s].label}</StatusDot></TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      {c.arquivo_path && <Button size="icon" variant="ghost" className="h-8 w-8" title="Ver arquivo" onClick={() => baixar(c)}><Paperclip className="h-4 w-4" /></Button>}
                      {podeEditar && (
                        <>
                          <Button size="icon" variant="ghost" className="h-8 w-8" title="Editar" onClick={() => editar(c)}><Pencil className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-destructive" title="Excluir" onClick={() => setExcluindo(c)}><Trash2 className="h-4 w-4" /></Button>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {podeEditar && (
        <div className="flex items-start justify-between gap-4 rounded-lg border bg-card p-4">
          <div>
            <p className="text-sm font-medium">Não deixar designar técnico com certificação vencida</p>
            <p className="text-xs text-muted-foreground">Desligado, a O.S. só mostra um aviso. Ligado, a O.S. não é salva enquanto o técnico estiver com alguma certificação vencida.</p>
          </div>
          <Switch checked={bloquear} onCheckedChange={alternarBloqueio} />
        </div>
      )}

      <Dialog open={aberto} onOpenChange={(o) => { if (!o && !salvando) setAberto(false); }}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle>{editando ? "Editar certificação" : "Nova certificação"}</DialogTitle>
            <DialogDescription>Para registrar uma renovação, cadastre uma nova: a antiga fica no histórico.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Pessoa</Label>
              <Select value={form.profile_id} onValueChange={(v) => setForm({ ...form, profile_id: v })}>
                <SelectTrigger><SelectValue placeholder="Escolha a pessoa" /></SelectTrigger>
                <SelectContent>{pessoas.map((p) => <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Certificação</Label>
              <Select value={form.tipo} onValueChange={(v) => { setForm({ ...form, tipo: v }); sugerir(v, form.data_emissao); }}>
                <SelectTrigger><SelectValue placeholder="Escolha" /></SelectTrigger>
                <SelectContent>{TIPOS_CERTIFICACAO.map((t) => <SelectItem key={t.nome} value={t.nome}>{t.nome}</SelectItem>)}</SelectContent>
              </Select>
              {form.tipo === "Outro" && <Input value={form.tipoOutro} onChange={(e) => setForm({ ...form, tipoOutro: e.target.value })} placeholder="Nome da certificação ou treinamento" maxLength={120} />}
              {tipoAtual?.dica && <p className="text-xs text-muted-foreground">{tipoAtual.dica}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Instituição <span className="font-normal text-muted-foreground">(opcional)</span></Label>
              <Input value={form.instituicao} onChange={(e) => setForm({ ...form, instituicao: e.target.value })} placeholder="Ex.: SENAI" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Emissão</Label>
                <DateInput value={form.data_emissao} onChange={(e) => { const v = e.target.value; setForm({ ...form, data_emissao: v }); sugerir(form.tipo, v); }} />
              </div>
              <div className="space-y-1.5">
                <Label>Validade</Label>
                <DateInput value={form.data_validade} onChange={(e) => setForm({ ...form, data_validade: e.target.value })} />
              </div>
            </div>
            {tipoAtual?.validadeMeses && <p className="-mt-1 text-xs text-muted-foreground">A validade é sugerida ({tipoAtual.validadeMeses} meses após a emissão). Confira a regra da sua empresa.</p>}
            <div className="space-y-1.5">
              <Label>Avisar quantos dias antes</Label>
              <Input type="number" min={0} max={365} value={form.alertar_dias} onChange={(e) => setForm({ ...form, alertar_dias: e.target.value })} className="w-28" />
            </div>
            <div className="space-y-1.5">
              <Label>Certificado (PDF ou foto) <span className="font-normal text-muted-foreground">(opcional)</span></Label>
              <Input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => setArquivo(e.target.files?.[0] || null)} />
              {editando?.arquivo_nome && !arquivo && <p className="text-xs text-muted-foreground">Arquivo atual: {editando.arquivo_nome}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Observações <span className="font-normal text-muted-foreground">(opcional)</span></Label>
              <Textarea rows={2} value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setAberto(false)} disabled={salvando}>Cancelar</Button>
            <Button onClick={salvar} disabled={salvando} className="gap-1.5">{salvando && <Loader2 className="h-4 w-4 animate-spin" />} Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!excluindo} onOpenChange={(o) => { if (!o) setExcluindo(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir esta certificação?</AlertDialogTitle>
            <AlertDialogDescription>{excluindo ? `${excluindo.tipo} de ${nomes.get(excluindo.profile_id) || ""}.` : ""} O arquivo anexado também é apagado.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={excluir} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
