import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { usePermissions } from "@/hooks/use-permissions";
import { toast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  ClipboardList, Eye, ImageUp, Loader2, Map as MapIcon, MapPin, MousePointerClick, Pencil, Plus, Search, Tag, Trash2, Wrench, X,
} from "@/lib/icons";
import { cn } from "@/lib/utils";
import { PlantaView, LegendaPlanta } from "@/components/planta/PlantaView";
import {
  SITUACAO, ativosParaMarcar, contarSituacoes, enderecoDaPlanta, medirImagem, pdfParaImagem, situacaoValida,
  type AtivoParaPlanta, type Planta, type PontoPlanta,
} from "@/lib/plantaBaixa";

const NENHUM = "__nenhum__";
type FormPlanta = { id?: string; nome: string; bloco_id: string; andar: string; arquivo: File | null };
const fmtData = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "sem prazo");

/** Cadastros › Planta baixa: a planta de cada andar com os equipamentos e a situação de cada um. */
export default function PlantaBaixa() {
  const { companyId } = useCompany();
  const { can } = usePermissions();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const podeEditar = can("plantas.editar");

  const [plantas, setPlantas] = useState<Planta[]>([]);
  const [blocos, setBlocos] = useState<{ id: string; nome: string }[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [atualId, setAtualId] = useState<string | null>(params.get("planta"));
  const [src, setSrc] = useState<string | null>(null);
  const [pontos, setPontos] = useState<PontoPlanta[]>([]);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [destaqueAtivo, setDestaqueAtivo] = useState<string | null>(params.get("ativo"));
  const [editando, setEditando] = useState(false);
  const [ativos, setAtivos] = useState<AtivoParaPlanta[]>([]);
  const [ativosCarregados, setAtivosCarregados] = useState(false);
  const [buscaAtivo, setBuscaAtivo] = useState("");
  const [paraMarcar, setParaMarcar] = useState<AtivoParaPlanta | null>(null);
  const [rotulos, setRotulos] = useState(false);
  const [form, setForm] = useState<FormPlanta | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [apagar, setApagar] = useState<Planta | null>(null);
  const arquivoRef = useRef<HTMLInputElement>(null);

  const atual = plantas.find((p) => p.id === atualId) || null;
  const nomeBloco = useCallback((id: string | null) => blocos.find((b) => b.id === id)?.nome || null, [blocos]);

  const carregarPlantas = useCallback(async () => {
    if (!companyId) return;
    const db = supabase as any;
    const [p, b] = await Promise.all([
      db.from("plantas").select("*").eq("company_id", companyId).order("ordem").order("nome"),
      db.from("blocos").select("id, nome").eq("company_id", companyId).order("nome"),
    ]);
    const lista = (p.data as Planta[]) || [];
    setPlantas(lista);
    setBlocos(b.data || []);
    setAtualId((id) => (id && lista.some((x) => x.id === id) ? id : lista[0]?.id || null));
    setCarregando(false);
  }, [companyId]);
  useEffect(() => { carregarPlantas(); }, [carregarPlantas]);

  const carregarPontos = useCallback(async () => {
    if (!atualId) { setPontos([]); return; }
    const { data } = await (supabase as any).rpc("planta_situacao", { p_planta: atualId });
    setPontos(((data as any[]) || []).map((p) => ({
      ...p, x: Number(p.x), y: Number(p.y), situacao: situacaoValida(p.situacao), ordens: p.ordens || [],
    })));
  }, [atualId]);

  // Troca de planta: imagem + pontos
  useEffect(() => {
    let vivo = true;
    setSrc(null); setSelecionado(null); setParaMarcar(null);
    if (!atual) return;
    enderecoDaPlanta(atual).then((u) => { if (vivo) setSrc(u); });
    carregarPontos();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atual?.id, atual?.arquivo_path, atual?.imagem_url]);

  // Situação atualizada a cada minuto (quando não está editando)
  useEffect(() => {
    if (editando || !atualId) return;
    const t = setInterval(carregarPontos, 60_000);
    return () => clearInterval(t);
  }, [editando, atualId, carregarPontos]);

  // Veio de "Abrir planta" na O.S.: seleciona o equipamento
  useEffect(() => {
    if (!destaqueAtivo || pontos.length === 0) return;
    const p = pontos.find((x) => x.ativo_id === destaqueAtivo);
    if (p) setSelecionado(p.ponto_id);
  }, [destaqueAtivo, pontos]);

  const escolherPlanta = (id: string) => {
    setAtualId(id); setDestaqueAtivo(null);
    const n = new URLSearchParams(params); n.set("planta", id); n.delete("ativo"); setParams(n, { replace: true });
  };

  // Equipamentos (só ao marcar)
  useEffect(() => {
    if (!editando || !companyId || ativosCarregados) return;
    (supabase as any).from("ativos").select("id, nome, codigo_identificacao, bloco_id, andar, sala").eq("company_id", companyId).order("nome")
      .then(({ data }: any) => { setAtivos(data || []); setAtivosCarregados(true); });
  }, [editando, companyId, ativosCarregados]);

  const marcados = useMemo(() => new Set(pontos.map((p) => p.ativo_id)), [pontos]);
  const sugestoes = useMemo(() => (atual ? ativosParaMarcar(ativos, atual, marcados, buscaAtivo).slice(0, 60) : []), [ativos, atual, marcados, buscaAtivo]);
  const contagem = useMemo(() => contarSituacoes(pontos), [pontos]);
  const pontoSel = pontos.find((p) => p.ponto_id === selecionado) || null;

  const marcarAqui = async (pos: { x: number; y: number }) => {
    if (!editando || !paraMarcar || !atual) return;
    const { error } = await (supabase as any).from("planta_pontos").insert({ planta_id: atual.id, ativo_id: paraMarcar.id, x: pos.x, y: pos.y, company_id: companyId });
    if (error) { toast({ title: "Não foi possível marcar", description: error.message, variant: "destructive" }); return; }
    toast({ title: `${paraMarcar.nome} marcado na planta` });
    setParaMarcar(null);
    carregarPontos();
  };
  const moverPonto = async (id: string, pos: { x: number; y: number }) => {
    setPontos((l) => l.map((p) => (p.ponto_id === id ? { ...p, ...pos } : p)));
    const { error } = await (supabase as any).from("planta_pontos").update({ x: pos.x, y: pos.y }).eq("id", id);
    if (error) { toast({ title: "Não foi possível mover", description: error.message, variant: "destructive" }); carregarPontos(); }
  };
  const tirarPonto = async (id: string) => {
    const { error } = await (supabase as any).from("planta_pontos").delete().eq("id", id);
    if (error) { toast({ title: "Não foi possível tirar", description: error.message, variant: "destructive" }); return; }
    setSelecionado(null);
    carregarPontos();
  };

  const abrirOSPara = (p: PontoPlanta) => {
    const a = ativos.find((x) => x.id === p.ativo_id);
    sessionStorage.setItem("chamado_prefill", JSON.stringify({ ativo_id: p.ativo_id, bloco_id: atual?.bloco_id || a?.bloco_id || undefined, andar: atual?.andar || undefined, sala: p.sala || undefined }));
    navigate("/ordens-servico?criar=true");
  };

  const salvarPlanta = async () => {
    if (!form || !companyId) return;
    const nome = form.nome.trim();
    if (nome.length < 2) { toast({ title: "Dê um nome à planta", description: "Ex.: Bloco A — 3º andar", variant: "destructive" }); return; }
    if (!form.id && !form.arquivo) { toast({ title: "Escolha a imagem ou o PDF da planta", variant: "destructive" }); return; }
    setSalvando(true);
    try {
      const campos: any = { nome, bloco_id: form.bloco_id || null, andar: form.andar.trim() || null };
      let caminhoAntigo: string | null = null;
      if (form.arquivo) {
        let arq = form.arquivo;
        if (arq.type === "application/pdf" || /\.pdf$/i.test(arq.name)) arq = await pdfParaImagem(arq);
        if (!/^image\/(png|jpeg|webp)$/.test(arq.type)) throw new Error("Use uma imagem (JPG, PNG ou WEBP) ou um PDF.");
        if (arq.size > 15 * 1024 * 1024) throw new Error("A imagem passou de 15 MB. Diminua a resolução e tente de novo.");
        const { largura, altura } = await medirImagem(arq);
        const ext = arq.type === "image/png" ? "png" : arq.type === "image/webp" ? "webp" : "jpg";
        const caminho = `${companyId}/${crypto.randomUUID()}.${ext}`;
        const { error: eUp } = await supabase.storage.from("plantas").upload(caminho, arq, { contentType: arq.type });
        if (eUp) throw eUp;
        Object.assign(campos, { arquivo_path: caminho, imagem_url: null, largura: largura || null, altura: altura || null });
        caminhoAntigo = form.id ? plantas.find((p) => p.id === form.id)?.arquivo_path || null : null;
      }
      const db = supabase as any;
      const r = form.id
        ? await db.from("plantas").update(campos).eq("id", form.id).select("id").single()
        : await db.from("plantas").insert({ ...campos, company_id: companyId, ordem: plantas.length }).select("id").single();
      if (r.error) throw r.error;
      if (caminhoAntigo) supabase.storage.from("plantas").remove([caminhoAntigo]);
      toast({ title: form.id ? "Planta atualizada" : "Planta criada", description: form.id ? undefined : "Agora clique em \"Marcar equipamentos\" para posicionar cada um." });
      setForm(null);
      await carregarPlantas();
      escolherPlanta(r.data.id);
      if (!form.id && podeEditar) setEditando(true);
    } catch (e: any) {
      toast({ title: "Não foi possível salvar a planta", description: e?.message || String(e), variant: "destructive" });
    } finally {
      setSalvando(false);
    }
  };

  const confirmarApagar = async () => {
    if (!apagar) return;
    const { error } = await (supabase as any).from("plantas").delete().eq("id", apagar.id);
    if (error) toast({ title: "Não foi possível apagar", description: error.message, variant: "destructive" });
    else {
      if (apagar.arquivo_path) supabase.storage.from("plantas").remove([apagar.arquivo_path]);
      toast({ title: "Planta apagada" });
      setAtualId(null); setEditando(false);
      carregarPlantas();
    }
    setApagar(null);
  };

  const grupos = useMemo(() => {
    const m = new Map<string, Planta[]>();
    for (const p of plantas) {
      const k = nomeBloco(p.bloco_id) || "Sem unidade";
      m.set(k, [...(m.get(k) || []), p]);
    }
    return [...m.entries()];
  }, [plantas, nomeBloco]);

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={["Cadastros", "Planta baixa"]}
        title="Planta baixa"
        description="A planta de cada andar com os equipamentos marcados. A cor mostra a situação na hora: verde tudo certo, amarelo com O.S. aberta, vermelho com O.S. atrasada ou equipamento parado."
        actions={podeEditar ? <Button className="gap-1.5" onClick={() => setForm({ nome: "", bloco_id: "", andar: "", arquivo: null })}><Plus className="h-4 w-4" /> Nova planta</Button> : undefined}
      />

      {carregando ? (
        <Skeleton className="h-[420px] rounded-xl" />
      ) : plantas.length === 0 ? (
        <EmptyState
          icon={MapIcon}
          title="Nenhuma planta ainda"
          description="Envie a planta de um andar (foto, imagem ou PDF) e marque onde fica cada equipamento. Depois é só olhar a cor de cada ponto para saber o que precisa de atenção."
          action={podeEditar ? { label: "Enviar a primeira planta", onClick: () => setForm({ nome: "", bloco_id: "", andar: "", arquivo: null }) } : undefined}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)_300px]">
          {/* Lista de plantas */}
          <div className="space-y-3">
            {grupos.map(([bloco, lista]) => (
              <div key={bloco}>
                <div className="mb-1 px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{bloco}</div>
                <div className="space-y-1">
                  {lista.map((p) => (
                    <button key={p.id} type="button" onClick={() => { escolherPlanta(p.id); setEditando(false); }}
                      className={cn("w-full rounded-lg border px-3 py-2 text-left text-sm transition-colors", p.id === atualId ? "border-primary bg-primary/5 font-medium" : "bg-card hover:bg-muted")}>
                      {p.nome}
                      {p.andar && <span className="block text-xs text-muted-foreground">{p.andar}</span>}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Planta */}
          <div className="min-w-0 space-y-3">
            {atual && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate font-semibold">{atual.nome}</h2>
                  <LegendaPlanta contagem={contagem} className="mt-1" />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setRotulos((v) => !v)}>
                    <Tag className="h-3.5 w-3.5" /> {rotulos ? "Esconder códigos" : "Mostrar códigos"}
                  </Button>
                  {podeEditar && (
                    <>
                      <Button size="sm" variant={editando ? "default" : "outline"} className="gap-1.5" onClick={() => { setEditando((v) => !v); setParaMarcar(null); setSelecionado(null); }}>
                        {editando ? <><Eye className="h-3.5 w-3.5" /> Concluir</> : <><MapPin className="h-3.5 w-3.5" /> Marcar equipamentos</>}
                      </Button>
                      <Button size="sm" variant="ghost" aria-label="Editar planta" title="Editar nome ou trocar a imagem"
                        onClick={() => setForm({ id: atual.id, nome: atual.nome, bloco_id: atual.bloco_id || "", andar: atual.andar || "", arquivo: null })}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" aria-label="Apagar planta" className="text-destructive" onClick={() => setApagar(atual)}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </>
                  )}
                </div>
              </div>
            )}
            {editando && (
              <div className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-sm", paraMarcar ? "border-primary bg-primary/5" : "bg-muted/40")}>
                <MousePointerClick className="h-4 w-4 shrink-0 text-primary" />
                {paraMarcar
                  ? <span>Clique na planta onde fica <b>{paraMarcar.nome}</b>.</span>
                  : <span>Escolha um equipamento na lista ao lado e clique na planta onde ele fica. Arraste um ponto para mudar de lugar.</span>}
                {paraMarcar && <Button size="sm" variant="ghost" className="ml-auto h-7" onClick={() => setParaMarcar(null)}>Cancelar</Button>}
              </div>
            )}
            {atual && src ? (
              <PlantaView
                src={src}
                editavel={editando}
                cursorMarcar={editando && !!paraMarcar}
                mostrarRotulos={rotulos || editando}
                selecionado={selecionado}
                destaque={pontos.find((p) => p.ativo_id === destaqueAtivo)?.ponto_id || null}
                pinos={pontos.map((p) => ({ id: p.ponto_id, x: p.x, y: p.y, situacao: p.situacao, titulo: p.nome, rotulo: p.codigo || p.nome.slice(0, 14) }))}
                onClicarPlanta={editando && paraMarcar ? marcarAqui : () => setSelecionado(null)}
                onClicarPino={(id) => setSelecionado(id)}
                onMoverPino={moverPonto}
              />
            ) : atual ? (
              <Skeleton className="aspect-[3/2] w-full rounded-lg" />
            ) : null}
          </div>

          {/* Painel lateral */}
          <div className="space-y-3">
            {pontoSel ? (
              <div className="rounded-xl border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold leading-tight">{pontoSel.nome}</div>
                    <div className="text-xs text-muted-foreground">{[pontoSel.codigo, pontoSel.sala].filter(Boolean).join(" · ")}</div>
                  </div>
                  <button type="button" aria-label="Fechar" className="text-muted-foreground hover:text-foreground" onClick={() => setSelecionado(null)}><X className="h-4 w-4" /></button>
                </div>
                <div className={cn("mt-2 flex items-center gap-1.5 text-sm font-medium", SITUACAO[pontoSel.situacao].texto)}>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: SITUACAO[pontoSel.situacao].cor }} /> {SITUACAO[pontoSel.situacao].rotulo}
                </div>
                {pontoSel.ordens.length > 0 ? (
                  <div className="mt-3 space-y-1.5">
                    <div className="text-xs font-medium text-muted-foreground">O.S. abertas</div>
                    {pontoSel.ordens.map((o) => (
                      <button key={o.id} type="button" onClick={() => navigate(`/ordens-servico?os=${o.id}`)}
                        className="w-full rounded-lg border px-2.5 py-1.5 text-left text-xs hover:bg-muted">
                        <span className="font-semibold">{o.codigo_os || "O.S."}</span> · {o.status}
                        {o.titulo && <span className="block truncate text-muted-foreground">{o.titulo}</span>}
                        <span className={cn("block", o.atrasada ? "font-medium text-destructive" : "text-muted-foreground")}>{o.atrasada ? "Atrasada · " : ""}prazo {fmtData(o.prazo)}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">Nenhuma O.S. aberta para este equipamento.</p>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" className="gap-1.5" onClick={() => navigate(`/ativos/${pontoSel.ativo_id}`)}><Wrench className="h-3.5 w-3.5" /> Histórico</Button>
                  {can("painel_os.criar") && <Button size="sm" className="gap-1.5" onClick={() => abrirOSPara(pontoSel)}><ClipboardList className="h-3.5 w-3.5" /> Abrir O.S.</Button>}
                  {editando && <Button size="sm" variant="ghost" className="gap-1.5 text-destructive" onClick={() => tirarPonto(pontoSel.ponto_id)}><Trash2 className="h-3.5 w-3.5" /> Tirar da planta</Button>}
                </div>
              </div>
            ) : editando ? (
              <div className="rounded-xl border bg-card p-3">
                <div className="mb-2 text-sm font-semibold">Equipamentos para marcar</div>
                <div className="relative mb-2">
                  <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input className="h-8 pl-8 text-sm" placeholder="Buscar por nome, código ou sala" value={buscaAtivo} onChange={(e) => setBuscaAtivo(e.target.value)} />
                </div>
                <div className="max-h-[480px] space-y-1 overflow-y-auto">
                  {sugestoes.length === 0 ? (
                    <p className="px-1 py-4 text-center text-xs text-muted-foreground">{!ativosCarregados ? "Carregando…" : ativos.length === 0 ? "Nenhum equipamento cadastrado em Ativos." : "Todos os equipamentos encontrados já estão na planta."}</p>
                  ) : sugestoes.map((a) => (
                    <button key={a.id} type="button" onClick={() => setParaMarcar(a)}
                      className={cn("w-full rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors", paraMarcar?.id === a.id ? "border-primary bg-primary/10" : "hover:bg-muted")}>
                      <span className="block truncate font-medium">{a.nome}</span>
                      <span className="block truncate text-muted-foreground">{[a.codigo_identificacao, nomeBloco(a.bloco_id), a.andar, a.sala].filter(Boolean).join(" · ")}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border bg-muted/30 p-4 text-sm text-muted-foreground">
                {pontos.length === 0
                  ? (podeEditar ? "Nenhum equipamento marcado nesta planta. Clique em \"Marcar equipamentos\"." : "Nenhum equipamento marcado nesta planta.")
                  : "Clique num ponto da planta para ver o equipamento, as O.S. abertas e o histórico."}
              </div>
            )}
          </div>
        </div>
      )}

      <Dialog open={!!form} onOpenChange={(o) => !o && !salvando && setForm(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{form?.id ? "Editar planta" : "Nova planta"}</DialogTitle>
            <DialogDescription>Uma planta por andar ou área. Vale foto do papel, imagem ou PDF (usamos a 1ª página).</DialogDescription>
          </DialogHeader>
          {form && (
            <div className="space-y-3">
              <div>
                <Label>Nome *</Label>
                <Input value={form.nome} maxLength={120} placeholder="Ex.: Bloco A — 3º andar" onChange={(e) => setForm({ ...form, nome: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Unidade</Label>
                  <Select value={form.bloco_id || NENHUM} onValueChange={(v) => setForm({ ...form, bloco_id: v === NENHUM ? "" : v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NENHUM}>—</SelectItem>
                      {blocos.map((b) => <SelectItem key={b.id} value={b.id}>{b.nome}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Andar</Label>
                  <Input value={form.andar} placeholder="Ex.: Térreo" onChange={(e) => setForm({ ...form, andar: e.target.value })} />
                </div>
              </div>
              <div>
                <Label>{form.id ? "Trocar a imagem (opcional)" : "Imagem ou PDF da planta *"}</Label>
                <input ref={arquivoRef} type="file" accept="image/png,image/jpeg,image/webp,application/pdf" className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0] || null; setForm({ ...form, arquivo: f }); e.target.value = ""; }} />
                <Button type="button" variant="outline" className="mt-1 w-full justify-start gap-2" onClick={() => arquivoRef.current?.click()}>
                  <ImageUp className="h-4 w-4" /> <span className="truncate">{form.arquivo ? form.arquivo.name : "Escolher arquivo"}</span>
                </Button>
                {form.id && form.arquivo && <p className="mt-1 text-xs text-muted-foreground">Os pontos continuam no mesmo lugar (em %). Se a nova imagem tiver outro enquadramento, arraste os pontos depois.</p>}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={salvando} onClick={() => setForm(null)}>Cancelar</Button>
            <Button onClick={salvarPlanta} disabled={salvando} className="gap-1.5">{salvando && <Loader2 className="h-4 w-4 animate-spin" />} Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!apagar} onOpenChange={(o) => !o && setApagar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar a planta "{apagar?.nome}"?</AlertDialogTitle>
            <AlertDialogDescription>Os equipamentos e as O.S. não são apagados, só a planta e os pontos marcados nela.</AlertDialogDescription>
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
