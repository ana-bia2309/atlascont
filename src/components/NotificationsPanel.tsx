import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useNavigate } from "react-router-dom";
import { Bell, DollarSign, AlertTriangle, Timer, ShieldAlert } from "@/lib/icons";
import { EVENTO_APARELHO_NOVO } from "@/hooks/use-protecao-sessao";
import { formatarDuracao } from "@/lib/slaPainel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { StatusDot, type StatusTone } from "@/components/ui/status-dot";
import { format, differenceInDays, parseISO } from "date-fns";

interface Notification {
  id: string;
  os_id: string;
  read: boolean;
  created_at: string;
  codigo_os?: string;
  type?: "os" | "boleto";
  titulo?: string;
  dias?: number;
}

interface BoletoAlerta {
  id: string;
  descricao: string;
  data_vencimento: string;
  valor: number;
  status: string;
}

interface OSAtrasada {
  id: string;
  codigo_os: string | null;
  prazo: string;
  status: string | null;
}

interface OrcamentoPendente {
  id: string;
  codigo_os: string | null;
  created_at: string;
}

/** O.S. ou chamado com prazo (SLA) estourado ou vencendo nas próximas horas */
interface PrazoAlerta {
  id: string;
  tipo: "os" | "chamado";
  codigo: string;
  limite: string;
}

/** Entrada na conta por um aparelho que o sistema ainda não conhecia */
interface AparelhoNovo {
  id: string;
  descricao: string;
  primeiro_acesso: string;
}

interface PreventivaVencida {
  id: string;
  codigo_op: string;
  data_inicio: string;
}

export function NotificationsPanel() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [boletosAlerta, setBoletosAlerta] = useState<BoletoAlerta[]>([]);
  const [osAtrasadas, setOsAtrasadas] = useState<OSAtrasada[]>([]);
  const [prazos, setPrazos] = useState<PrazoAlerta[]>([]);
  const [orcamentosPendentes, setOrcamentosPendentes] = useState<OrcamentoPendente[]>([]);
  const [preventivasVencidas, setPreventivasVencidas] = useState<PreventivaVencida[]>([]);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [diasAlerta, setDiasAlerta] = useState<number>(7);
  const [aparelhosNovos, setAparelhosNovos] = useState<AparelhoNovo[]>([]);

  const fetchAparelhosNovos = useCallback(async () => {
    if (!session?.user) return;
    const { data } = await (supabase as any)
      .from("aparelhos_conhecidos")
      .select("id, descricao, primeiro_acesso")
      .eq("aviso_pendente", true)
      .order("primeiro_acesso", { ascending: false })
      .limit(5);
    setAparelhosNovos(data || []);
  }, [session?.user?.id]);

  useEffect(() => {
    fetchAparelhosNovos();
    const aoAvisar = () => fetchAparelhosNovos();
    window.addEventListener(EVENTO_APARELHO_NOVO, aoAvisar);
    return () => window.removeEventListener(EVENTO_APARELHO_NOVO, aoAvisar);
  }, [fetchAparelhosNovos]);

  const confirmarAparelho = async (id: string) => {
    setAparelhosNovos((prev) => prev.filter((a) => a.id !== id));
    await (supabase as any).rpc("confirmar_aparelho", { p_id: id });
  };

  useEffect(() => {
    if (!session?.user) return;
    (supabase as any)
      .from("profiles")
      .select("id, company_id")
      .eq("user_id", session.user.id)
      .maybeSingle()
      .then(({ data }: any) => {
        if (data) {
          setProfileId(data.id);
          setCompanyId(data.company_id);
        }
      });
  }, [session?.user?.id]);

  useEffect(() => {
    const saved = localStorage.getItem("boleto_dias_alerta");
    if (saved) setDiasAlerta(Number(saved));
  }, []);

  const fetchNotifications = useCallback(async () => {
    if (!profileId) return;
    const { data: profileData }: any = await (supabase as any)
      .from("profiles")
      .select("company_id")
      .eq("id", profileId)
      .single();
    if (!profileData?.company_id) return;

    const { data } = await (supabase as any)
      .from("os_notifications")
      .select("id, os_id, read, created_at, titulo")
      .eq("user_id", profileId)
      .order("created_at", { ascending: false })
      .limit(20);
    if (!data) return;
    const osIds = [...new Set(data.map((n: any) => n.os_id).filter(Boolean))];
    if (osIds.length === 0) { setNotifications([]); return; }
    const { data: osList } = await (supabase as any)
      .from("ordens_servico")
      .select("id, codigo_os")
      .eq("company_id", profileData.company_id)
      .in("id", osIds);
    const osMap: Record<string, string> = {};
    (osList || []).forEach((os: any) => { osMap[os.id] = os.codigo_os || os.id.slice(0, 8); });
    setNotifications(data.map((n: any) => ({
      ...n, type: "os", codigo_os: osMap[n.os_id] || n.os_id.slice(0, 8),
    })));
  }, [profileId]);

  const fetchBoletosAlerta = useCallback(async () => {
    if (!companyId) return;
    const limite = new Date();
    limite.setDate(limite.getDate() + diasAlerta);
    const limiteStr = limite.toISOString().slice(0, 10);

    const { data } = await (supabase as any)
      .from("boletos")
      .select("id, descricao, data_vencimento, valor, status")
      .eq("company_id", companyId)
      .in("status", ["pendente", "vencido"])
      .lte("data_vencimento", limiteStr)
      .order("data_vencimento", { ascending: true });

    setBoletosAlerta(data || []);
  }, [companyId, diasAlerta]);

  const fetchAlertas = useCallback(async () => {
    if (!companyId) return;
    const hoje = new Date().toISOString().slice(0, 10);
    const daquiA4h = new Date(Date.now() + 4 * 3600_000).toISOString();
    const daquiA1h = new Date(Date.now() + 3600_000).toISOString();
    const [osRes, orcRes, prevRes, slaRes, chRes] = await Promise.all([
      (supabase as any).from("ordens_servico").select("id, codigo_os, prazo, status")
        .eq("company_id", companyId).eq("arquivada", false).not("status", "in", "(Concluída,Cancelada,Encerrado)")
        .lt("prazo", hoje).not("prazo", "is", null).limit(10),
      (supabase as any).from("os_notifications").select("id, os_id, ordens_servico!inner(codigo_os, orcamento_status)")
        .eq("ordens_servico.company_id", companyId).limit(20),
      (supabase as any).from("ordens_preventivas").select("id, codigo_op, data_inicio")
        .eq("company_id", companyId).not("status", "in", "(Concluída,Cancelada)")
        .lt("data_inicio", hoje).not("data_inicio", "is", null).limit(10),
      (supabase as any).from("ordens_servico").select("id, codigo_os, sla_prazo_limite")
        .eq("company_id", companyId).eq("arquivada", false).not("status", "in", "(Concluída,Cancelada)")
        .lt("sla_prazo_limite", daquiA4h).order("sla_prazo_limite").limit(10),
      (supabase as any).from("chamados").select("id, codigo, sla_resposta_limite")
        .eq("company_id", companyId).eq("status", "Em análise")
        .lt("sla_resposta_limite", daquiA1h).order("sla_resposta_limite").limit(10),
    ]);
    setPrazos([
      ...(chRes.data || []).map((c: any) => ({ id: c.id, tipo: "chamado" as const, codigo: c.codigo, limite: c.sla_resposta_limite })),
      ...(slaRes.data || []).map((o: any) => ({ id: o.id, tipo: "os" as const, codigo: o.codigo_os || "O.S.", limite: o.sla_prazo_limite })),
    ]);
    setOsAtrasadas(osRes.data || []);
    const pendentes = (orcRes.data || []).filter((n: any) => (n.ordens_servico as any)?.orcamento_status === "pendente");
    setOrcamentosPendentes(pendentes.map((n: any) => ({ id: n.id, codigo_os: (n.ordens_servico as any)?.codigo_os, created_at: n.created_at })));
    setPreventivasVencidas(prevRes.data || []);
  }, [companyId]);

  useEffect(() => { fetchNotifications(); }, [fetchNotifications]);
  useEffect(() => { fetchBoletosAlerta(); }, [fetchBoletosAlerta]);
  useEffect(() => { fetchAlertas(); }, [fetchAlertas]);
  useEffect(() => { if (open) { fetchAlertas(); fetchBoletosAlerta(); fetchAparelhosNovos(); } }, [open]);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const totalBadge = aparelhosNovos.length + unreadCount + prazos.length + boletosAlerta.length + osAtrasadas.length + orcamentosPendentes.length + preventivasVencidas.length;

  const markAsRead = async (id: string) => {
    await supabase.from("os_notifications").update({ read: true } as any).eq("id", id);
    setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, read: true } : n));
  };

  const markAllRead = async () => {
    if (!profileId) return;
    const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
    if (unreadIds.length === 0) return;
    await supabase.from("os_notifications").update({ read: true } as any).in("id", unreadIds);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const handleClickNotification = (n: Notification) => {
    markAsRead(n.id);
    setOpen(false);
    navigate(`/ordens-servico`);
  };

  const getBoletoLabel = (b: BoletoAlerta) => {
    const dias = differenceInDays(parseISO(b.data_vencimento), new Date());
    if (b.status === "vencido" || dias < 0) return `Vencido há ${Math.abs(dias)}d`;
    if (dias === 0) return `Vence hoje`;
    return `Vence em ${dias}d`;
  };

  const getBoletoTone = (b: BoletoAlerta): StatusTone => {
    const dias = differenceInDays(parseISO(b.data_vencimento), new Date());
    return b.status === "vencido" || dias < 0 ? "perigo" : "atencao";
  };

  if (totalBadge === 0 && notifications.length === 0 && boletosAlerta.length === 0) return null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-5 w-5" />
          {totalBadge > 0 && (
            <Badge className="absolute -top-1 -right-1 h-5 min-w-5 px-1 text-[10px] bg-destructive text-destructive-foreground border-0">
              {totalBadge}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <span className="text-sm font-semibold">Notificações</span>
          {unreadCount > 0 && (
            <Button variant="ghost" size="sm" className="text-xs h-7" onClick={markAllRead}>
              Marcar todas como lidas
            </Button>
          )}
        </div>
        <div className="max-h-[400px] overflow-y-auto">

          {/* Acesso à conta por um aparelho novo */}
          {aparelhosNovos.length > 0 && (
            <div>
              <div className="px-4 py-2 bg-muted/40 border-b">
                <p className="text-xs font-semibold text-foreground uppercase tracking-wide">Novo acesso à sua conta</p>
              </div>
              {aparelhosNovos.map((a) => (
                <div key={`aparelho-${a.id}`} className="px-4 py-3 border-b">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="h-4 w-4 mt-0.5 text-amber-600 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{a.descricao}</p>
                      <p className="text-xs text-muted-foreground">
                        Entrou em {format(new Date(a.primeiro_acesso), "dd/MM/yyyy 'às' HH:mm")}. Se não foi você, troque a senha e saia de todos os aparelhos.
                      </p>
                      <div className="mt-2 flex gap-2">
                        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => confirmarAparelho(a.id)}>
                          Fui eu
                        </Button>
                        <Button size="sm" variant="destructive" className="h-7 text-xs" onClick={() => { setOpen(false); navigate("/seguranca"); }}>
                          Não fui eu
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Prazos (SLA) estourados ou vencendo */}
          {prazos.length > 0 && (
            <div>
              <div className="px-4 py-2 bg-muted/40 border-b">
                <p className="text-xs font-semibold text-foreground uppercase tracking-wide">Prazos (SLA) ({prazos.length})</p>
              </div>
              {prazos.map((p) => {
                const horas = (new Date(p.limite).getTime() - Date.now()) / 3600_000;
                const estourado = horas < 0;
                return (
                  <button
                    key={`sla-${p.tipo}-${p.id}`}
                    onClick={() => { setOpen(false); navigate(p.tipo === "os" ? `/ordens-servico?os=${p.id}` : `/chamados-externos?chamado=${p.id}`); }}
                    className="w-full text-left px-4 py-3 border-b hover:bg-accent/50 transition-colors"
                  >
                    <div className="flex items-start gap-2">
                      <Timer className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
                      <div>
                        <p className="text-sm font-medium">
                          {p.tipo === "os" ? `${p.codigo} — prazo de conclusão` : `Chamado ${p.codigo} — responder`}
                        </p>
                        <StatusDot tone={estourado ? "perigo" : "atencao"} className="text-xs">
                          {estourado ? `Estourado há ${formatarDuracao(horas)}` : `Vence em ${formatarDuracao(horas)}`}
                        </StatusDot>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Alertas de Boletos */}
          {boletosAlerta.length > 0 && (
            <div>
              <div className="px-4 py-2 bg-muted/40 border-b">
                <p className="text-xs font-semibold text-foreground uppercase tracking-wide">
                  Boletos — Alertas
                </p>
              </div>
              {boletosAlerta.map((b) => (
                <button
                  key={`boleto-${b.id}`}
                  onClick={() => { setOpen(false); navigate("/boletos"); }}
                  className="w-full text-left px-4 py-3 border-b last:border-b-0 hover:bg-accent/50 transition-colors"
                >
                  <div className="flex items-start gap-2">
                    <DollarSign className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
                    <div>
                      <p className="text-sm font-medium truncate">{b.descricao}</p>
                      <StatusDot tone={getBoletoTone(b)} className="text-xs">{getBoletoLabel(b)}</StatusDot>
                      <p className="text-xs text-muted-foreground">
                        R$ {Number(b.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })} · {format(parseISO(b.data_vencimento), "dd/MM/yyyy")}
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* OS Atrasadas */}
          {osAtrasadas.length > 0 && (
            <div>
              <div className="px-4 py-2 bg-muted/40 border-b">
                <p className="text-xs font-semibold text-foreground uppercase tracking-wide">OS Atrasadas ({osAtrasadas.length})</p>
              </div>
              {osAtrasadas.map(os => (
                <button key={`os-${os.id}`} onClick={() => { setOpen(false); navigate("/ordens-servico"); }}
                  className="w-full text-left px-4 py-3 border-b hover:bg-accent/50 transition-colors">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
                    <div>
                      <p className="text-sm font-medium">{os.codigo_os || "OS"} — {os.status}</p>
                      <StatusDot tone="perigo" className="text-xs">Prazo: {format(new Date(os.prazo + "T00:00:00"), "dd/MM/yyyy")}</StatusDot>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Orçamentos Pendentes */}
          {orcamentosPendentes.length > 0 && (
            <div>
              <div className="px-4 py-2 bg-muted/40 border-b">
                <p className="text-xs font-semibold text-foreground uppercase tracking-wide">Orçamentos Pendentes ({orcamentosPendentes.length})</p>
              </div>
              {orcamentosPendentes.map(orc => (
                <button key={`orc-${orc.id}`} onClick={() => { setOpen(false); navigate("/aprovacoes"); }}
                  className="w-full text-left px-4 py-3 border-b hover:bg-accent/50 transition-colors">
                  <p className="text-sm font-medium">{orc.codigo_os || "OS"} — Aguardando aprovação</p>
                  <p className="text-xs text-muted-foreground">Clique para aprovar ou reprovar</p>
                </button>
              ))}
            </div>
          )}

          {/* Preventivas Vencidas */}
          {preventivasVencidas.length > 0 && (
            <div>
              <div className="px-4 py-2 bg-muted/40 border-b">
                <p className="text-xs font-semibold text-foreground uppercase tracking-wide">Preventivas Vencidas ({preventivasVencidas.length})</p>
              </div>
              {preventivasVencidas.map(pv => (
                <button key={`pv-${pv.id}`} onClick={() => { setOpen(false); navigate("/ordens-preventivas"); }}
                  className="w-full text-left px-4 py-3 border-b hover:bg-accent/50 transition-colors">
                  <p className="text-sm font-medium">{pv.codigo_op} — Não executada</p>
                  <StatusDot tone="perigo" className="text-xs">Data: {format(new Date(pv.data_inicio + "T00:00:00"), "dd/MM/yyyy")}</StatusDot>
                </button>
              ))}
            </div>
          )}

          {/* Separador se tiver os dois */}
          {boletosAlerta.length > 0 && notifications.length > 0 && (
            <div className="px-4 py-2 bg-muted/40 border-b">
              <p className="text-xs font-semibold text-foreground uppercase tracking-wide">Ordens de Serviço</p>
            </div>
          )}

          {/* Notificações de OS */}
          {notifications.length === 0 && boletosAlerta.length === 0 && totalBadge === 0 ? (
            <p className="text-sm text-muted-foreground p-4 text-center">Nenhuma notificação</p>
          ) : (
            notifications.map((n) => (
              <button
                key={n.id}
                onClick={() => handleClickNotification(n)}
                className={cn(
                  "w-full text-left px-4 py-3 border-b last:border-b-0 hover:bg-accent/50 transition-colors",
                  !n.read && "bg-primary/5"
                )}
              >
                <div className="flex items-start gap-2">
                  {!n.read && <div className="mt-1.5 h-2 w-2 rounded-full bg-primary shrink-0" />}
                  <div className={cn(!n.read ? "" : "ml-4")}>
                    <p className="text-sm font-medium">{n.titulo ? `O.S. ${n.codigo_os} — ${n.titulo}` : `O.S. ${n.codigo_os} atribuída a você`}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {format(new Date(n.created_at), "dd/MM/yyyy HH:mm")}
                    </p>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}