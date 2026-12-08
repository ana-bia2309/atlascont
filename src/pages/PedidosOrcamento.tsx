import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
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
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Ban, ClipboardList, Copy, ExternalLink, FileText, Link2, Mail, MapPin, MessageCircle, Phone, RefreshCw, RotateCcw, Search, Snowflake,
} from "@/lib/icons";
import { buildPublicAppUrl } from "@/lib/publicAppUrl";
import {
  CONTATO, PERIODO, STATUS_PEDIDO, URGENCIA, enderecoEmLinha, linkMapa, prioridadeDaUrgencia, telefoneWhatsApp,
  type PedidoOrcamento, type StatusPedido,
} from "@/lib/pedidoOrcamento";
import { cn } from "@/lib/utils";

const FILTROS: { k: "abertos" | StatusPedido | "todos"; rotulo: string }[] = [
  { k: "abertos", rotulo: "Em aberto" },
  { k: "novo", rotulo: "Novos" },
  { k: "enviado", rotulo: "Aguardando cliente" },
  { k: "aprovado", rotulo: "Aprovados" },
  { k: "recusado", rotulo: "Recusados" },
  { k: "descartado", rotulo: "Descartados" },
  { k: "todos", rotulo: "Todos" },
];

function FotoPedido({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    supabase.storage.from("chamados-fotos").createSignedUrl(path, 3600).then(({ data }) => setUrl(data?.signedUrl ?? null));
  }, [path]);
  if (!url) return <div className="h-24 w-24 animate-pulse rounded-md bg-muted" />;
  return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="Foto do pedido" className="h-24 w-24 rounded-md border object-cover" /></a>;
}

export default function PedidosOrcamento() {
  const { companyId } = useCompany();
  const { can } = usePermissions();
  const navigate = useNavigate();
  const podeGerarLink = can("pedidos_orcamento.gerenciar_link");
  const podeAtender = can("pedidos_orcamento.atender");
  const podeCriarOS = podeAtender && can("painel_os.criar");
  const [pedidos, setPedidos] = useState<PedidoOrcamento[]>([]);
  const [codigosOS, setCodigosOS] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["k"]>("abertos");
  const [busca, setBusca] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [aberto, setAberto] = useState<PedidoOrcamento | null>(null);
  const [obs, setObs] = useState("");
  const [descartando, setDescartando] = useState(false);
  const [motivo, setMotivo] = useState("");

  const carregar = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    const [p, c] = await Promise.all([
      (supabase as any).from("pedidos_orcamento").select("*").eq("company_id", companyId).order("created_at", { ascending: false }).limit(1000),
      (supabase as any).from("companies").select("pedido_orcamento_token").eq("id", companyId).maybeSingle(),
    ]);
    const lista = (p.data || []) as PedidoOrcamento[];
    setPedidos(lista);
    setToken(c.data?.pedido_orcamento_token ?? null);
    const osIds = lista.map((x) => x.os_id).filter(Boolean) as string[];
    if (osIds.length) {
      const { data } = await (supabase as any).from("ordens_servico").select("id, codigo_os").in("id", osIds);
      setCodigosOS(Object.fromEntries((data || []).map((o: any) => [o.id, o.codigo_os])));
    }
    setLoading(false);
  }, [companyId]);

  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => { setObs(aberto?.observacao_interna || ""); setDescartando(false); setMotivo(""); }, [aberto?.id]);

  const link = token ? buildPublicAppUrl(`/pedir-orcamento/${token}`) : null;
  const calculadora = token ? buildPublicAppUrl(`/calculadora-btu/${token}`) : null;

  const gerarLink = async (trocar = false) => {
    if (trocar && !confirm("Trocar o link? O link antigo deixa de funcionar.")) return;
    const { data, error } = await (supabase as any).rpc("gerar_link_pedido_orcamento", { p_trocar: trocar });
    if (error) { toast({ title: "Não foi possível gerar o link", description: error.message, variant: "destructive" }); return; }
    setToken(data);
    toast({ title: trocar ? "Link trocado" : "Link criado" });
  };

  const copiar = async (texto: string) => {
    try { await navigator.clipboard.writeText(texto); toast({ title: "Copiado" }); }
    catch { toast({ title: "Não foi possível copiar", variant: "destructive" }); }
  };

  const filtrados = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return pedidos.filter((p) => {
      if (filtro === "abertos" && !["novo", "em_orcamento", "enviado"].includes(p.status)) return false;
      if (filtro !== "abertos" && filtro !== "todos" && p.status !== filtro && !(filtro === "novo" && p.status === "em_orcamento")) return false;
      if (t && ![p.codigo, p.nome, p.empresa_cliente, p.email, p.telefone, p.descricao].join(" ").toLowerCase().includes(t)) return false;
      return true;
    });
  }, [pedidos, filtro, busca]);

  const conta = (s: StatusPedido[]) => pedidos.filter((p) => s.includes(p.status)).length;
  const ha30 = Date.now() - 30 * 86400000;
  const aprovados30 = pedidos.filter((p) => p.status === "aprovado" && new Date(p.atualizado_em).getTime() > ha30).length;
  const respondidos30 = pedidos.filter((p) => ["aprovado", "recusado"].includes(p.status) && new Date(p.atualizado_em).getTime() > ha30).length;

  const atualizar = async (id: string, campos: Partial<PedidoOrcamento>) => {
    const { data, error } = await (supabase as any).from("pedidos_orcamento").update(campos).eq("id", id).eq("company_id", companyId).select("*").single();
    if (error) { toast({ title: "Não foi possível salvar", description: error.message, variant: "destructive" }); return null; }
    setPedidos((prev) => prev.map((p) => (p.id === id ? data : p)));
    setAberto((prev) => (prev && prev.id === id ? data : prev));
    return data as PedidoOrcamento;
  };

  const criarOS = (p: PedidoOrcamento) => {
    const cabecalho = [
      `Pedido de orçamento ${p.codigo}`,
      `Cliente: ${p.nome}${p.empresa_cliente ? ` — ${p.empresa_cliente}` : ""}${p.documento ? ` (${p.documento})` : ""}`,
      `Contato: ${p.telefone} · ${p.email}${p.contato_preferido ? ` (prefere ${CONTATO[p.contato_preferido]})` : ""}`,
      `Endereço: ${enderecoEmLinha(p)}${p.tipo_imovel ? ` · ${p.tipo_imovel}` : ""}`,
      p.periodo_visita?.length ? `Visita: ${p.periodo_visita.map((x) => PERIODO[x]).join(", ")}` : "",
      p.prazo_desejado ? `Precisa até: ${p.prazo_desejado.split("-").reverse().join("/")}` : "",
    ].filter(Boolean).join("\n");
    sessionStorage.setItem("pedido_orcamento_prefill", JSON.stringify({
      pedido_id: p.id,
      descricao: `${cabecalho}\n\n${p.descricao}`,
      prioridade: prioridadeDaUrgencia(p.urgencia),
      tipo_servico: p.tipo_servico || "",
      natureza_servico: "Instalação",
      numero_os_externo: p.codigo,
    }));
    navigate("/ordens-servico?criar=true&origem=pedido_orcamento");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={["Comercial", "Pedidos de orçamento"]}
        title="Pedidos de orçamento"
        description="Pedidos feitos pelo link público. Vire O.S., monte o orçamento e mande para o cliente aprovar."
        actions={<Button variant="outline" size="icon" onClick={carregar}><RefreshCw className="h-4 w-4" /></Button>}
      />

      <Card>
        <CardContent className="p-4 flex flex-col gap-3 md:flex-row md:items-center">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Link2 className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="font-medium text-sm">Link para pedir orçamento</p>
            <p className="text-xs text-muted-foreground">Coloque no site, no Instagram, na assinatura do e-mail ou mande pelo WhatsApp. Quem abre não precisa de login.</p>
          </div>
          {link ? (
            <div className="flex flex-wrap items-center gap-2 md:max-w-[560px]">
              <Input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="h-9 w-full font-mono text-xs md:w-72" />
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => copiar(link)}><Copy className="h-4 w-4" /> Copiar</Button>
              <Button size="sm" variant="outline" className="gap-1.5" asChild>
                <a href={`https://wa.me/?text=${encodeURIComponent(`Peça seu orçamento por aqui: ${link}`)}`} target="_blank" rel="noopener"><MessageCircle className="h-4 w-4" /> WhatsApp</a>
              </Button>
              <Button size="sm" variant="ghost" asChild><a href={link} target="_blank" rel="noopener" title="Abrir"><ExternalLink className="h-4 w-4" /></a></Button>
              {podeGerarLink && <Button size="sm" variant="ghost" onClick={() => gerarLink(true)} title="Trocar link"><RotateCcw className="h-4 w-4" /></Button>}
            </div>
          ) : podeGerarLink ? (
            <Button onClick={() => gerarLink(false)} className="gap-1.5"><Link2 className="h-4 w-4" /> Criar link</Button>
          ) : (
            <p className="text-xs text-muted-foreground">Peça a um administrador para criar o link.</p>
          )}
        </CardContent>
      </Card>

      {calculadora && (
        <Card>
          <CardContent className="p-4 flex flex-col gap-3 md:flex-row md:items-center">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-500/10 text-sky-600"><Snowflake className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <p className="font-medium text-sm">Calculadora de BTU</p>
              <p className="text-xs text-muted-foreground">A pessoa descobre o tamanho do ar-condicionado e, no final, pede o orçamento de instalação já com a conta pronta.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 md:max-w-[560px]">
              <Input readOnly value={calculadora} onFocus={(e) => e.currentTarget.select()} className="h-9 w-full font-mono text-xs md:w-72" />
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => copiar(calculadora)}><Copy className="h-4 w-4" /> Copiar</Button>
              <Button size="sm" variant="outline" className="gap-1.5" asChild>
                <a href={`https://wa.me/?text=${encodeURIComponent(`Descubra quantos BTUs o seu ambiente precisa: ${calculadora}`)}`} target="_blank" rel="noopener"><MessageCircle className="h-4 w-4" /> WhatsApp</a>
              </Button>
              <Button size="sm" variant="ghost" asChild><a href={calculadora} target="_blank" rel="noopener" title="Abrir"><ExternalLink className="h-4 w-4" /></a></Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Novos" tone="atencao" destacar={conta(["novo"]) > 0} value={conta(["novo"])} detalhe="Ainda sem O.S." onClick={() => setFiltro("novo")} />
        <StatTile label="Montando orçamento" tone="info" value={conta(["em_orcamento"])} onClick={() => setFiltro("novo")} />
        <StatTile label="Aguardando o cliente" tone="roxo" value={conta(["enviado"])} onClick={() => setFiltro("enviado")} />
        <StatTile label="Aprovados (30 dias)" tone="sucesso" value={aprovados30}
          detalhe={respondidos30 ? `${Math.round((aprovados30 / respondidos30) * 100)}% dos respondidos` : "—"} onClick={() => setFiltro("aprovado")} />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
          {FILTROS.map((x) => (
            <button key={x.k} onClick={() => setFiltro(x.k)}
              className={cn("h-8 rounded-md px-3 text-sm font-medium", filtro === x.k ? "bg-card text-primary shadow-sm" : "text-muted-foreground")}>
              {x.rotulo}
            </button>
          ))}
        </div>
        <div className="relative sm:ml-auto sm:w-72">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome, código, e-mail…" className="h-9 pl-8" />
        </div>
      </div>

      <div className="overflow-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[90px]">Pedido</TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead className="hidden md:table-cell">O que precisa</TableHead>
              <TableHead className="w-[110px]">Recebido</TableHead>
              <TableHead className="w-[180px]">Situação</TableHead>
              <TableHead className="w-[100px]">O.S.</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? Array.from({ length: 4 }).map((_, i) => (
              <TableRow key={i}><TableCell colSpan={6}><Skeleton className="h-6" /></TableCell></TableRow>
            )) : filtrados.length === 0 ? (
              <TableRow><TableCell colSpan={6}>
                <EmptyState icon={FileText} title="Nenhum pedido aqui" description={link ? "Divulgue o link acima para receber pedidos." : "Crie o link acima para começar a receber pedidos."} className="py-6" />
              </TableCell></TableRow>
            ) : filtrados.map((p) => (
              <TableRow key={p.id} className="cursor-pointer" onClick={() => setAberto(p)}>
                <TableCell className="font-mono font-medium text-primary">{p.codigo}</TableCell>
                <TableCell>
                  <div className="font-medium">{p.nome}</div>
                  <div className="text-xs text-muted-foreground">{p.empresa_cliente || p.telefone}{p.cidade ? ` · ${p.bairro ? `${p.bairro}, ` : ""}${p.cidade}/${p.uf}` : ""}</div>
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  <div className="line-clamp-2 text-sm">{p.descricao}</div>
                  <div className="mt-0.5 flex flex-wrap gap-1">
                    {p.tipo_servico && <Badge variant="outline" className="text-[11px]">{p.tipo_servico}</Badge>}
                    {p.urgencia === "urgente" && <Badge variant="outline" className="border-red-300 text-[11px] text-red-700">Urgente</Badge>}
                    {p.fotos.length > 0 && <Badge variant="outline" className="text-[11px]">{p.fotos.length} foto(s)</Badge>}
                  </div>
                </TableCell>
                <TableCell className="text-xs">{format(new Date(p.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}</TableCell>
                <TableCell><StatusDot tone={STATUS_PEDIDO[p.status].tom}>{STATUS_PEDIDO[p.status].rotulo}</StatusDot></TableCell>
                <TableCell className="font-mono text-xs">{p.os_id ? codigosOS[p.os_id] || "—" : "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={!!aberto} onOpenChange={(o) => { if (!o) setAberto(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[620px]">
          {aberto && (
            <>
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2">
                  Pedido {aberto.codigo}
                  <StatusDot tone={STATUS_PEDIDO[aberto.status].tom} className="text-sm font-normal">{STATUS_PEDIDO[aberto.status].rotulo}</StatusDot>
                </DialogTitle>
                <DialogDescription>Recebido em {format(new Date(aberto.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })} · {STATUS_PEDIDO[aberto.status].explicacao}</DialogDescription>
              </DialogHeader>

              <div className="space-y-4 text-sm">
                <div className="rounded-lg border p-3 space-y-1">
                  <p className="font-semibold">{aberto.nome}{aberto.empresa_cliente ? ` — ${aberto.empresa_cliente}` : ""}</p>
                  {aberto.documento && <p className="text-muted-foreground">{aberto.tipo_pessoa === "juridica" ? "CNPJ" : aberto.tipo_pessoa === "fisica" ? "CPF" : "CPF/CNPJ"}: {aberto.documento}</p>}
                  <p className="text-muted-foreground flex items-start gap-1.5">
                    <MapPin className="h-4 w-4 mt-0.5 shrink-0" />
                    <span>
                      {enderecoEmLinha(aberto)}{aberto.tipo_imovel ? ` · ${aberto.tipo_imovel}` : ""}{" "}
                      <a href={linkMapa(enderecoEmLinha(aberto))} target="_blank" rel="noopener" className="text-primary hover:underline whitespace-nowrap">ver no mapa</a>
                    </span>
                  </p>
                  {(aberto.contato_preferido || aberto.periodo_visita?.length || aberto.prazo_desejado) && (
                    <p className="text-xs text-muted-foreground">
                      {[aberto.contato_preferido && `Prefere contato por ${CONTATO[aberto.contato_preferido]}`,
                        aberto.periodo_visita?.length && `Visita: ${aberto.periodo_visita.map((x) => PERIODO[x]).join(", ")}`,
                        aberto.prazo_desejado && `Precisa até ${aberto.prazo_desejado.split("-").reverse().join("/")}`].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1.5">
                    <Button size="sm" variant="outline" className="gap-1.5" asChild>
                      <a href={`https://wa.me/${telefoneWhatsApp(aberto.telefone)}`} target="_blank" rel="noopener"><MessageCircle className="h-4 w-4" /> {aberto.telefone}</a>
                    </Button>
                    <Button size="sm" variant="outline" className="gap-1.5" asChild>
                      <a href={`mailto:${aberto.email}?subject=${encodeURIComponent(`Seu pedido de orçamento ${aberto.codigo}`)}`}><Mail className="h-4 w-4" /> {aberto.email}</a>
                    </Button>
                    <Button size="sm" variant="ghost" className="gap-1.5" asChild>
                      <a href={`tel:${aberto.telefone.replace(/[^\d+]/g, "")}`}><Phone className="h-4 w-4" /> Ligar</a>
                    </Button>
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex flex-wrap gap-1.5">
                    {aberto.tipo_servico && <Badge variant="outline">{aberto.tipo_servico}</Badge>}
                    <Badge variant="outline" className={aberto.urgencia === "urgente" ? "border-red-300 text-red-700" : ""}>Urgência: {URGENCIA[aberto.urgencia]}</Badge>
                  </div>
                  <p className="whitespace-pre-wrap rounded-md border bg-muted/40 p-3">{aberto.descricao}</p>
                </div>

                {aberto.acompanhamento_token && (() => {
                  const linkCliente = buildPublicAppUrl(`/acompanhar-pedido/${aberto.acompanhamento_token}`);
                  return (
                    <div className="rounded-md border p-3 space-y-2">
                      <p className="text-xs font-medium text-muted-foreground">Link de acompanhamento do cliente (sem login)</p>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => copiar(linkCliente)}><Copy className="h-4 w-4" /> Copiar</Button>
                        <Button size="sm" variant="outline" className="gap-1.5" asChild>
                          <a href={`https://wa.me/${telefoneWhatsApp(aberto.telefone)}?text=${encodeURIComponent(`Olá, ${aberto.nome.split(" ")[0]}! Acompanhe o seu pedido de orçamento ${aberto.codigo} por aqui: ${linkCliente}`)}`} target="_blank" rel="noopener">
                            <MessageCircle className="h-4 w-4" /> Mandar ao cliente
                          </a>
                        </Button>
                        <Button size="sm" variant="ghost" asChild><a href={linkCliente} target="_blank" rel="noopener" title="Ver como o cliente vê"><ExternalLink className="h-4 w-4" /></a></Button>
                      </div>
                    </div>
                  );
                })()}

                {aberto.fotos.length > 0 && (
                  <div className="flex flex-wrap gap-2">{aberto.fotos.map((f) => <FotoPedido key={f} path={f} />)}</div>
                )}

                <div>
                  <label className="text-xs font-medium text-muted-foreground">Anotação interna (o cliente não vê)</label>
                  <Textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={2} className="mt-1" disabled={!podeAtender}
                    onBlur={() => { if (obs !== (aberto.observacao_interna || "")) atualizar(aberto.id, { observacao_interna: obs || null }); }} />
                </div>

                {aberto.status === "descartado" && aberto.motivo_descarte && (
                  <p className="text-muted-foreground">Motivo do descarte: {aberto.motivo_descarte}</p>
                )}

                {aberto.os_id && aberto.status === "em_orcamento" && (
                  <p className="rounded-md border border-primary/20 bg-primary/5 p-3 text-xs">
                    Próximo passo: abra a O.S., lance os materiais e serviços e use <b>Enviar para aprovação</b> para mandar o orçamento ao cliente.
                    Quando ele responder, este pedido muda sozinho para Aprovado ou Recusado.
                  </p>
                )}

                {descartando && (
                  <div className="space-y-2 rounded-md border p-3">
                    <label className="text-sm font-medium">Por que não vai atender?</label>
                    <Input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: fora da nossa área de atendimento" />
                    <div className="flex gap-2">
                      <Button size="sm" variant="destructive" onClick={async () => { if (await atualizar(aberto.id, { status: "descartado", motivo_descarte: motivo || null })) setDescartando(false); }}>Descartar</Button>
                      <Button size="sm" variant="ghost" onClick={() => setDescartando(false)}>Voltar</Button>
                    </div>
                  </div>
                )}
              </div>

              <DialogFooter className="flex-wrap gap-2 sm:justify-between">
                <div className="flex gap-2">
                  {!podeAtender ? null : aberto.status === "descartado" ? (
                    <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => atualizar(aberto.id, { status: aberto.os_id ? "em_orcamento" : "novo", motivo_descarte: null })}>
                      <RotateCcw className="h-4 w-4" /> Reabrir
                    </Button>
                  ) : !descartando && ["novo", "em_orcamento"].includes(aberto.status) && (
                    <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={() => setDescartando(true)}>
                      <Ban className="h-4 w-4" /> Não vamos atender
                    </Button>
                  )}
                </div>
                {aberto.os_id ? (
                  <Button className="gap-1.5" onClick={() => navigate(`/ordens-servico?os=${aberto.os_id}`)}>
                    <ClipboardList className="h-4 w-4" /> Abrir O.S. {codigosOS[aberto.os_id] || ""}
                  </Button>
                ) : aberto.status !== "descartado" && podeCriarOS && (
                  <Button className="gap-1.5" onClick={() => criarOS(aberto)}>
                    <ClipboardList className="h-4 w-4" /> Criar O.S. e montar orçamento
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
