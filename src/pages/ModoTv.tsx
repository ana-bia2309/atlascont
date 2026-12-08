import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { AlertTriangle, CalendarCheck, Clock, MapPinned, Maximize, MessagesSquare, Minimize, Wrench, X } from "@/lib/icons";
import { montarPainelTv, type ChamadoTv, type OsTv, type PreventivaTv } from "@/lib/modoTv";
import { cn } from "@/lib/utils";
import { PlantasTv } from "@/components/planta/PlantasTv";

const ATUALIZAR_A_CADA = 60_000;

const COR_PRIORIDADE: Record<string, string> = {
  "Crítica": "bg-red-500/15 text-red-300 ring-red-500/40",
  Alta: "bg-orange-500/15 text-orange-300 ring-orange-500/40",
  "Média": "bg-sky-500/15 text-sky-300 ring-sky-500/30",
  Baixa: "bg-zinc-500/15 text-zinc-300 ring-zinc-500/30",
};

function Prioridade({ p }: { p: string | null }) {
  if (!p) return null;
  return <span className={cn("shrink-0 rounded-md px-2 py-0.5 text-sm font-medium ring-1", COR_PRIORIDADE[p] || COR_PRIORIDADE.Baixa)}>{p}</span>;
}

function Contador({ rotulo, valor, detalhe, alerta }: { rotulo: string; valor: number; detalhe?: string; alerta?: boolean }) {
  return (
    <div className={cn("rounded-2xl border border-white/10 bg-white/[0.04] px-6 py-4", alerta && "border-red-500/50 bg-red-500/10")}>
      <p className="text-base font-medium uppercase tracking-wider text-zinc-400">{rotulo}</p>
      <p className={cn("text-6xl font-bold tabular-nums leading-tight", alerta ? "text-red-400" : "text-white")}>{valor}</p>
      {detalhe && <p className={cn("text-base", alerta ? "text-red-300" : "text-zinc-400")}>{detalhe}</p>}
    </div>
  );
}

function Coluna({ titulo, icone: Icone, total, mostrando, vazio, children }: {
  titulo: string; icone: typeof Wrench; total: number; mostrando: number; vazio: string; children: React.ReactNode;
}) {
  return (
    <section className="flex min-h-0 flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <h2 className="mb-3 flex items-center gap-2 text-xl font-semibold text-zinc-200">
        <Icone className="h-5 w-5 text-primary" /> {titulo}
        <span className="ml-auto rounded-full bg-white/10 px-2.5 text-base tabular-nums text-zinc-300">{total}</span>
      </h2>
      {total === 0 ? (
        <p className="flex flex-1 items-center justify-center text-lg text-zinc-500">{vazio}</p>
      ) : (
        <div className="min-h-0 flex-1 space-y-2 overflow-hidden">
          {children}
          {total > mostrando && <p className="pt-1 text-center text-base text-zinc-500">+ {total - mostrando} não cabem na tela</p>}
        </div>
      )}
    </section>
  );
}

/**
 * Modo TV: painel em tela cheia para deixar ligado na sala da manutenção.
 * Atualiza sozinho a cada minuto e tenta impedir que a tela apague.
 */
export default function ModoTv() {
  const { companyId } = useCompany();
  const navigate = useNavigate();
  const [agora, setAgora] = useState(new Date());
  const [dados, setDados] = useState<{ os: OsTv[]; chamados: ChamadoTv[]; preventivas: PreventivaTv[] } | null>(null);
  const [empresa, setEmpresa] = useState<{ nome: string; logo: string | null } | null>(null);
  const [atualizadoEm, setAtualizadoEm] = useState<Date | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [telaCheia, setTelaCheia] = useState(false);
  // "Plantas": troca as colunas pela planta baixa com os equipamentos coloridos (?plantas=1 mantém ao reabrir)
  const [params, setParams] = useSearchParams();
  const modoPlanta = params.get("plantas") === "1";
  const alternarPlanta = () => {
    const n = new URLSearchParams(params);
    if (modoPlanta) n.delete("plantas"); else n.set("plantas", "1");
    setParams(n, { replace: true });
  };

  const carregar = useCallback(async () => {
    if (!companyId) return;
    try {
      const [os, ch, op, bl] = await Promise.all([
        (supabase as any).from("ordens_servico")
          .select("id, codigo_os, titulo, status, prioridade, prazo, sla_prazo_limite, bloco_id, ativo_ambiente")
          .eq("company_id", companyId).not("status", "in", '("Concluída","Cancelada")').limit(500),
        (supabase as any).from("chamados")
          .select("id, codigo, status, prioridade, created_at, sla_resposta_limite, cancelado_em, descricao_problema, ativo_nome, bloco_nome, ambiente")
          .eq("company_id", companyId).eq("status", "Em análise").limit(200),
        (supabase as any).from("ordens_preventivas")
          .select("id, codigo_op, titulo, status, data_inicio, prazo, bloco_id, sala")
          .eq("company_id", companyId).not("status", "in", '("Concluída","Cancelada")').limit(500),
        (supabase as any).from("blocos").select("id, nome").eq("company_id", companyId),
      ]);
      if (os.error) throw os.error;
      const bloco = new Map<string, string>((bl.data || []).map((b: any) => [b.id, b.nome]));
      const osIds = (os.data || []).filter((o: any) => o.status === "Em execução").map((o: any) => o.id);
      const tecnicos = new Map<string, string[]>();
      if (osIds.length) {
        const { data: resp } = await (supabase as any).from("os_responsaveis").select("os_id, profiles(nome)").in("os_id", osIds);
        for (const r of resp || []) {
          const nome = (r.profiles?.nome || "").trim().split(/\s+/).slice(0, 2).join(" ");
          if (nome) tecnicos.set(r.os_id, [...(tecnicos.get(r.os_id) || []), nome]);
        }
      }
      const local = (...partes: (string | null | undefined)[]) => partes.filter(Boolean).join(" · ") || null;
      setDados({
        os: (os.data || []).map((o: any) => ({
          id: o.id, codigo_os: o.codigo_os, titulo: o.titulo, status: o.status, prioridade: o.prioridade, prazo: o.prazo,
          sla_prazo_limite: o.sla_prazo_limite, local: local(bloco.get(o.bloco_id), o.ativo_ambiente), tecnicos: tecnicos.get(o.id) || [],
        })),
        chamados: (ch.data || []).map((c: any) => ({
          id: c.id, codigo: c.codigo, status: c.status, prioridade: c.prioridade, created_at: c.created_at,
          sla_resposta_limite: c.sla_resposta_limite, cancelado_em: c.cancelado_em,
          titulo: c.ativo_nome || (c.descricao_problema || "").slice(0, 80), local: local(c.bloco_nome, c.ambiente),
        })),
        preventivas: (op.data || []).map((p: any) => ({
          id: p.id, codigo_op: p.codigo_op, titulo: p.titulo, status: p.status, data_inicio: p.data_inicio, prazo: p.prazo,
          local: local(bloco.get(p.bloco_id), p.sala),
        })),
      });
      setAtualizadoEm(new Date());
      setFalhou(false);
    } catch {
      setFalhou(true); // mantém o último painel na tela e tenta de novo no próximo minuto
    }
  }, [companyId]);

  useEffect(() => {
    if (!companyId) return;
    (supabase as any).from("companies").select("name, logo_url").eq("id", companyId).maybeSingle()
      .then(({ data }: any) => setEmpresa(data ? { nome: data.name, logo: data.logo_url } : null));
  }, [companyId]);

  useEffect(() => {
    carregar();
    const t = setInterval(carregar, ATUALIZAR_A_CADA);
    return () => clearInterval(t);
  }, [carregar]);

  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);

  // Não deixa a tela apagar enquanto o painel está aberto (quando o navegador permite)
  useEffect(() => {
    let trava: any = null;
    const pedir = async () => {
      try { trava = await (navigator as any).wakeLock?.request("screen"); } catch { /* navegador não permite */ }
    };
    pedir();
    const voltar = () => { if (document.visibilityState === "visible") pedir(); };
    document.addEventListener("visibilitychange", voltar);
    return () => { document.removeEventListener("visibilitychange", voltar); try { trava?.release(); } catch { /* já liberada */ } };
  }, []);

  useEffect(() => {
    const mudou = () => setTelaCheia(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", mudou);
    return () => document.removeEventListener("fullscreenchange", mudou);
  }, []);

  const alternarTelaCheia = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { /* navegador não permite */ }
  };

  const sair = async () => {
    try { if (document.fullscreenElement) await document.exitFullscreen(); } catch { /* ok */ }
    navigate("/ordens-servico");
  };

  const painel = useMemo(() => (dados ? montarPainelTv(dados.os, dados.chamados, dados.preventivas, agora) : null), [dados, agora]);

  const MAX_ALERTAS = 7;
  const MAX_EXEC = 7;
  const MAX_CH = 4;
  const MAX_PREV = 3;

  return (
    <div className="dark fixed inset-0 z-[60] flex flex-col gap-5 overflow-hidden bg-[#0b0b14] p-6 text-white">
      {/* Topo */}
      <header className="flex items-center gap-4">
        {empresa?.logo ? <img src={empresa.logo} alt="" className="h-12 max-w-[180px] rounded bg-white/90 object-contain p-1" />
          : <img src="/icons/icon-128.png" alt="" className="h-11 w-11" />}
        <div className="min-w-0">
          <p className="truncate text-2xl font-bold">{empresa?.nome || "Atlas Control"}</p>
          <p className="text-base text-zinc-400">Painel da manutenção</p>
        </div>
        <div className="ml-auto text-right">
          <p className="text-5xl font-bold tabular-nums leading-none">{format(agora, "HH:mm")}</p>
          <p className="text-base text-zinc-400">{(() => { const t = format(agora, "EEEE, d 'de' MMMM", { locale: ptBR }); return t.charAt(0).toUpperCase() + t.slice(1); })()}</p>
        </div>
        <div className="flex flex-col gap-1.5 opacity-40 transition-opacity hover:opacity-100">
          <button onClick={alternarTelaCheia} className="rounded-md border border-white/20 p-2 hover:bg-white/10" title={telaCheia ? "Sair da tela cheia" : "Tela cheia"}>
            {telaCheia ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
          </button>
          <button onClick={alternarPlanta} className={cn("rounded-md border border-white/20 p-2 hover:bg-white/10", modoPlanta && "bg-white/15")} title={modoPlanta ? "Voltar para as listas" : "Mostrar a planta baixa"}><MapPinned className="h-5 w-5" /></button>
          <button onClick={sair} className="rounded-md border border-white/20 p-2 hover:bg-white/10" title="Fechar o modo TV"><X className="h-5 w-5" /></button>
        </div>
      </header>

      {!painel ? (
        <div className="flex flex-1 items-center justify-center text-2xl text-zinc-500">Carregando o painel…</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Contador rotulo="O.S. abertas" valor={painel.contadores.abertas} />
            <Contador rotulo="Atrasadas" valor={painel.contadores.atrasadas} alerta={painel.contadores.atrasadas > 0}
              detalhe={painel.contadores.atrasadas ? "passaram do prazo" : "nenhuma fora do prazo"} />
            <Contador rotulo="Em execução" valor={painel.contadores.emExecucao} detalhe="técnicos trabalhando agora" />
            <Contador rotulo="Chamados aguardando" valor={painel.contadores.chamados} alerta={painel.contadores.chamadosAtrasados > 0}
              detalhe={painel.contadores.chamadosAtrasados ? `${painel.contadores.chamadosAtrasados} sem resposta no prazo` : "esperando análise"} />
          </div>

          {modoPlanta ? <PlantasTv companyId={companyId} atualizarEm={atualizadoEm?.getTime() || 0} /> : (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-3">
            <Coluna titulo="Precisa de atenção" icone={AlertTriangle} total={painel.alertas.length} mostrando={Math.min(MAX_ALERTAS, painel.alertas.length)} vazio="Tudo dentro do prazo 👍">
              {painel.alertas.slice(0, MAX_ALERTAS).map((o) => (
                <div key={o.id} className={cn("rounded-xl px-4 py-2.5", o.atrasada ? "bg-red-500/10 ring-1 ring-red-500/30" : "bg-white/[0.04]")}>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-base text-zinc-400">{o.codigo_os}</span>
                    <span className={cn("ml-auto text-base font-semibold", o.atrasada ? "text-red-300" : "text-amber-300")}>{o.motivo}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <p className="truncate text-lg font-medium">{o.titulo}</p>
                    <span className="ml-auto"><Prioridade p={o.prioridade} /></span>
                  </div>
                  {o.local && <p className="truncate text-base text-zinc-400">{o.local}</p>}
                </div>
              ))}
            </Coluna>

            <Coluna titulo="Em execução agora" icone={Wrench} total={painel.execucao.length} mostrando={Math.min(MAX_EXEC, painel.execucao.length)} vazio="Nenhuma O.S. em execução">
              {painel.execucao.slice(0, MAX_EXEC).map((o) => (
                <div key={o.id} className="rounded-xl bg-white/[0.04] px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-base text-zinc-400">{o.codigo_os}</span>
                    <span className="ml-auto truncate text-base font-medium text-sky-300">{o.tecnicos.join(", ") || "Sem técnico"}</span>
                  </div>
                  <p className="truncate text-lg font-medium">{o.titulo}</p>
                  {o.local && <p className="truncate text-base text-zinc-400">{o.local}</p>}
                </div>
              ))}
            </Coluna>

            <div className="flex min-h-0 flex-col gap-4">
              <Coluna titulo="Chamados aguardando" icone={MessagesSquare} total={painel.chamados.length} mostrando={Math.min(MAX_CH, painel.chamados.length)} vazio="Nenhum chamado esperando">
                {painel.chamados.slice(0, MAX_CH).map((c) => (
                  <div key={c.id} className={cn("rounded-xl px-4 py-2", c.situacao?.atrasado ? "bg-red-500/10 ring-1 ring-red-500/30" : "bg-white/[0.04]")}>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-base text-zinc-400">{c.codigo}</span>
                      {c.situacao && <span className={cn("ml-auto text-base font-semibold", c.situacao.atrasado ? "text-red-300" : c.situacao.urgente ? "text-amber-300" : "text-zinc-300")}>{c.situacao.texto}</span>}
                    </div>
                    <p className="truncate text-lg">{c.titulo}</p>
                  </div>
                ))}
              </Coluna>
              <Coluna titulo="Preventivas de hoje" icone={CalendarCheck} total={painel.preventivas.length} mostrando={Math.min(MAX_PREV, painel.preventivas.length)} vazio="Nenhuma preventiva para hoje">
                {painel.preventivas.slice(0, MAX_PREV).map((p) => (
                  <div key={p.id} className={cn("rounded-xl px-4 py-2", p.atrasada ? "bg-red-500/10 ring-1 ring-red-500/30" : "bg-white/[0.04]")}>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-base text-zinc-400">{p.codigo_op}</span>
                      {p.atrasada && <span className="ml-auto text-base font-semibold text-red-300">Atrasada</span>}
                    </div>
                    <p className="truncate text-lg">{p.titulo}</p>
                  </div>
                ))}
              </Coluna>
            </div>
          </div>
          )}
        </>
      )}

      <footer className="flex items-center gap-2 text-sm text-zinc-500">
        <Clock className="h-4 w-4" />
        {atualizadoEm ? `Atualizado às ${format(atualizadoEm, "HH:mm")} · atualiza sozinho a cada minuto` : "Carregando…"}
        {falhou && <span className="text-amber-400">· sem conexão, tentando de novo</span>}
        <span className="ml-auto">Atlas Control</span>
      </footer>
    </div>
  );
}
