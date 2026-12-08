// Portal do cliente: dados de um contrato para o cliente acompanhar sem login.
// O link leva um código secreto (?t=...) criado na tela Medição Mensal › Portal do cliente.
// Só devolve o que é das unidades do contrato. Dados pessoais de quem abriu chamado não saem pelo link;
// o gestor do contrato (logado, ?contrato=<id>) vê também nomes, orçamentos pendentes e quem abre chamados.
// Agenda: preventivas e visitas programadas nos próximos 45 dias; o cliente confirma o acesso
// ou pede outro horário (POST { acao: "acesso", tipo, id, situacao, sugestao, observacao, nome }).
// ?resumo=AAAA-MM: relatório do mês do contrato (e o mês anterior, para comparar).
// ?plantas=1: plantas baixas das unidades, com a situação de cada equipamento (só para ver).
import { createClient } from "jsr:@supabase/supabase-js@2";

const FINALIZADAS = ["concluída", "concluida", "cancelada"];
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const DIAS_AGENDA = 45;
const hojeSP = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
const somarDias = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const texto = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "") || null;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const url = new URL(req.url);
    const token = url.searchParams.get("t") || "";
    const contratoParam = url.searchParams.get("contrato") || "";
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

    // Dois jeitos de entrar: link secreto (?t=...) ou gestor do contrato logado (?contrato=<id> + login)
    let link: { id: string | null; company_id: string; contrato_id: string };
    let gestor = false;
    if (contratoParam) {
      if (!/^[0-9a-f-]{36}$/.test(contratoParam)) return json({ error: "Contrato inválido." }, 404);
      const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      const { data: { user } } = await db.auth.getUser(jwt);
      if (!user) return json({ error: "Faça login novamente." }, 401);
      const { data: perfis } = await db.from("profiles").select("id, company_id").eq("user_id", user.id);
      const ids = (perfis || []).map((p: { id: string }) => p.id);
      let { data: g } = ids.length
        ? await db.from("contrato_gestores").select("company_id, contrato_id").eq("contrato_id", contratoParam).in("profile_id", ids).limit(1).maybeSingle()
        : { data: null };
      if (!g) {
        // Administrador da empresa dona do contrato também vê o painel
        const { data: ct } = await db.from("contratos").select("id, company_id").eq("id", contratoParam).maybeSingle();
        const mesmaEmpresa = !!ct && (perfis || []).some((p: { company_id: string | null }) => p.company_id === ct.company_id);
        const { data: ehAdmin } = mesmaEmpresa ? await db.rpc("has_role", { _user_id: user.id, _role: "administrador" }) : { data: false };
        if (mesmaEmpresa && ehAdmin) g = { company_id: ct!.company_id, contrato_id: ct!.id };
      }
      if (!g) return json({ error: "Você não tem acesso a este contrato." }, 403);
      link = { id: null, company_id: g.company_id, contrato_id: g.contrato_id };
      gestor = true;
    } else {
      if (!/^[0-9a-f]{48}$/.test(token)) return json({ error: "Link inválido." }, 404);
      const { data: l } = await db.from("portal_links").select("id, company_id, contrato_id, revogado").eq("token", token).maybeSingle();
      if (!l || l.revogado) return json({ error: "Este link não está mais ativo. Peça um novo à empresa." }, 404);
      link = l;
    }

    const { data: contrato } = await db.from("contratos").select("*").eq("id", link.contrato_id).eq("company_id", link.company_id).maybeSingle();
    if (!contrato || !contrato.ativo) return json({ error: "Este contrato não está mais ativo." }, 404);
    if (link.id) await db.from("portal_links").update({ ultimo_acesso: new Date().toISOString() }).eq("id", link.id);

    const [{ data: empresa }, { data: blocosTodos }] = await Promise.all([
      db.from("companies").select("name, logo_url, telefone").eq("id", link.company_id).maybeSingle(),
      db.from("blocos").select("id, nome").eq("company_id", link.company_id).order("nome"),
    ]);
    const todasUnidades = !contrato.bloco_ids?.length;
    const blocos = (blocosTodos || []).filter((b: { id: string }) => todasUnidades || contrato.bloco_ids.includes(b.id));
    const ids = blocos.map((b: { id: string }) => b.id);
    const nomeUnidade = (id: string | null) => blocos.find((b: { id: string }) => b.id === id)?.nome || "";
    if (!ids.length) return json({ error: "Nenhuma unidade vinculada a este contrato." }, 404);

    // Resposta da agenda: confirmar acesso ou pedir outro horário
    if (req.method === "POST") {
      const corpo = await req.json().catch(() => ({}));
      if (corpo?.acao !== "acesso") return json({ error: "Ação inválida." }, 400);
      const tipo = corpo.tipo === "preventiva" ? "preventiva" : corpo.tipo === "os" ? "os" : null;
      const situacao = corpo.situacao === "confirmado" || corpo.situacao === "outro_horario" ? corpo.situacao : null;
      if (!tipo || !situacao || !/^[0-9a-f-]{36}$/.test(String(corpo.id || ""))) return json({ error: "Dados inválidos." }, 400);
      const tabela = tipo === "preventiva" ? "ordens_preventivas" : "ordens_servico";
      const { data: item } = await db.from(tabela).select("id, bloco_id, status").eq("id", corpo.id).eq("company_id", link.company_id).maybeSingle();
      if (!item || !ids.includes(item.bloco_id) || FINALIZADAS.includes(String(item.status || "").toLowerCase())) return json({ error: "Este serviço não está mais na agenda." }, 404);
      const sugestao = texto(corpo.sugestao, 200);
      if (situacao === "outro_horario" && !sugestao) return json({ error: "Diga qual dia ou horário fica melhor." }, 400);
      const { error } = await db.from("agenda_acesso").upsert({
        company_id: link.company_id, contrato_id: contrato.id, tipo, item_id: item.id, situacao,
        sugestao: situacao === "outro_horario" ? sugestao : null, observacao: texto(corpo.observacao, 500), nome: texto(corpo.nome, 120),
        via: gestor ? "gestor" : "link", respondido_em: new Date().toISOString(), visto_em: null, visto_por: null,
      }, { onConflict: "tipo,item_id" });
      if (error) { console.error(error); return json({ error: "Não foi possível registrar a resposta." }, 500); }
      return json({ ok: true });
    }

    // Relatório do mês do contrato
    const resumoParam = url.searchParams.get("resumo") || "";
    if (resumoParam) {
      if (!/^\d{4}-\d{2}$/.test(resumoParam)) return json({ error: "Mês inválido." }, 400);
      const ini = new Date(`${resumoParam}-01T12:00:00Z`);
      const ant = new Date(ini); ant.setUTCMonth(ant.getUTCMonth() - 1);
      const [a, b] = await Promise.all([
        db.rpc("resumo_mes_contrato", { p_company: link.company_id, p_blocos: ids, p_mes: `${resumoParam}-01` }),
        db.rpc("resumo_mes_contrato", { p_company: link.company_id, p_blocos: ids, p_mes: ant.toISOString().slice(0, 10) }),
      ]);
      if (a.error) { console.error(a.error); return json({ error: "Não foi possível montar o relatório." }, 500); }
      return json({ atual: a.data, anterior: b.data || null });
    }

    // Plantas baixas das unidades (só para ver)
    if (url.searchParams.get("plantas") === "1") {
      const { data: pl } = await db.from("plantas").select("id, nome, bloco_id, andar, arquivo_path, imagem_url, largura, altura, ordem")
        .eq("company_id", link.company_id).order("ordem").order("nome");
      const plantas = [];
      for (const p of (pl || []) as Record<string, any>[]) {
        if (!(p.bloco_id ? ids.includes(p.bloco_id) : todasUnidades)) continue;
        let src: string | null = p.imagem_url || null;
        if (!src && p.arquivo_path) {
          const { data: s } = await db.storage.from("plantas").createSignedUrl(p.arquivo_path, 3600);
          src = s?.signedUrl || null;
        }
        if (!src) continue;
        const { data: pts } = await db.rpc("planta_situacao_empresa", { p_company: link.company_id, p_planta: p.id });
        plantas.push({
          id: p.id, nome: p.nome, unidade: nomeUnidade(p.bloco_id), andar: p.andar, src, largura: p.largura, altura: p.altura,
          pontos: ((pts || []) as Record<string, any>[]).map((x) => ({
            id: x.ponto_id, x: Number(x.x), y: Number(x.y), nome: x.nome, codigo: x.codigo, sala: x.sala, situacao: x.situacao,
            ordens: ((x.ordens || []) as Record<string, any>[]).map((o) => ({ codigo: o.codigo_os, titulo: o.titulo, status: o.status, prazo: o.prazo, atrasada: o.atrasada })),
          })),
        });
      }
      return json({ plantas });
    }

    const desde = new Date(); desde.setDate(desde.getDate() - 90);
    const desdeIso = desde.toISOString();

    const hojeAg = hojeSP(), fimAg = somarDias(hojeAg, DIAS_AGENDA);
    const [chamadosRes, osAbertasRes, osFeitasRes, medRes, docsRes, prevAgRes, osAgRes, plantasRes] = await Promise.all([
      db.from("chamados").select("codigo, created_at, bloco_id, bloco_nome, andar, sala, ativo_nome, descricao_problema, status, os_id, solicitante_nome, cancelado_em")
        .eq("company_id", link.company_id).in("bloco_id", ids).gte("created_at", desdeIso).order("created_at", { ascending: false }).limit(200),
      db.from("ordens_servico").select("codigo_os, titulo, bloco_id, andar, sala, status, prazo, data_inicio, finalizado_em, created_at")
        .eq("company_id", link.company_id).eq("arquivada", false).in("bloco_id", ids)
        .not("status", "in", '("Concluída","Cancelada")').order("created_at", { ascending: false }).limit(200),
      db.from("ordens_servico").select("codigo_os, titulo, bloco_id, andar, sala, status, prazo, data_inicio, finalizado_em, created_at")
        .eq("company_id", link.company_id).eq("arquivada", false).in("bloco_id", ids).eq("status", "Concluída")
        .gte("finalizado_em", desdeIso).order("finalizado_em", { ascending: false }).limit(200),
      db.from("medicoes").select("*").eq("contrato_id", contrato.id).eq("status", "fechada").order("competencia", { ascending: false }).limit(24),
      db.from("documentos_prediais").select("id, tipo, titulo, numero, bloco_id, data_emissao, data_validade, alertar_dias, arquivo_path, arquivo_nome")
        .eq("company_id", link.company_id).order("data_validade", { ascending: true, nullsFirst: false }),
      db.from("ordens_preventivas").select("id, codigo_op, titulo, bloco_id, andar, sala, status, data_inicio, prazo")
        .eq("company_id", link.company_id).in("bloco_id", ids).not("status", "in", '("Concluída","Cancelada")')
        .or(`and(data_inicio.gte.${hojeAg},data_inicio.lte.${fimAg}),and(data_inicio.is.null,prazo.gte.${hojeAg},prazo.lte.${fimAg})`).limit(300),
      db.from("ordens_servico").select("id, codigo_os, titulo, bloco_id, andar, sala, status, data_inicio")
        .eq("company_id", link.company_id).eq("arquivada", false).in("bloco_id", ids).not("status", "in", '("Concluída","Cancelada")')
        .gte("data_inicio", hojeAg).lte("data_inicio", fimAg).limit(300),
      db.from("plantas").select("bloco_id").eq("company_id", link.company_id).limit(500),
    ]);
    const temPlantas = ((plantasRes.data || []) as { bloco_id: string | null }[]).some((p) => (p.bloco_id ? ids.includes(p.bloco_id) : todasUnidades));

    // Agenda dos próximos dias, com a resposta de acesso de cada item
    const agendaBase = [
      ...(prevAgRes.data || []).map((p: Record<string, any>) => ({ tipo: "preventiva", id: p.id, codigo: p.codigo_op, titulo: p.titulo, data: p.data_inicio || p.prazo,
        unidade: nomeUnidade(p.bloco_id), local: [p.andar, p.sala].filter(Boolean).join(" · "), status: p.status })),
      ...(osAgRes.data || []).map((o: Record<string, any>) => ({ tipo: "os", id: o.id, codigo: o.codigo_os, titulo: o.titulo, data: o.data_inicio,
        unidade: nomeUnidade(o.bloco_id), local: [o.andar, o.sala].filter(Boolean).join(" · "), status: o.status })),
    ].filter((a) => a.data).sort((a, b) => String(a.data).localeCompare(String(b.data)));
    const { data: respostas } = agendaBase.length
      ? await db.from("agenda_acesso").select("tipo, item_id, situacao, sugestao, observacao, nome, respondido_em").in("item_id", agendaBase.map((a) => a.id))
      : { data: [] };
    const agenda = agendaBase.map((a) => {
      const r = (respostas || []).find((x: { tipo: string; item_id: string }) => x.tipo === a.tipo && x.item_id === a.id) as Record<string, any> | undefined;
      return { ...a, acesso: r ? { situacao: r.situacao, sugestao: r.sugestao, observacao: r.observacao, nome: r.nome, respondido_em: r.respondido_em } : null };
    });

    const os = (o: Record<string, any>) => ({
      codigo: o.codigo_os, titulo: o.titulo, unidade: nomeUnidade(o.bloco_id), local: [o.andar, o.sala].filter(Boolean).join(" · "),
      status: o.status, prazo: o.prazo, inicio: o.data_inicio, concluida_em: o.finalizado_em, aberta_em: o.created_at,
    });
    const osAbertas = (osAbertasRes.data || []).filter((o: { status: string }) => !FINALIZADAS.includes(String(o.status || "").toLowerCase())).map(os);
    const osFeitas = (osFeitasRes.data || []).map(os);
    const comPrazo = (osFeitasRes.data || []).filter((o: { prazo: string | null }) => o.prazo);
    const noPrazo = comPrazo.filter((o: { prazo: string; finalizado_em: string }) => o.finalizado_em.slice(0, 10) <= o.prazo);

    const hoje = new Date().toISOString().slice(0, 10);
    const documentos = [];
    for (const d of docsRes.data || []) {
      if (!(d.bloco_id ? ids.includes(d.bloco_id) : todasUnidades)) continue;
      let url: string | null = null;
      if (d.arquivo_path) {
        const { data: s } = await db.storage.from("documentos").createSignedUrl(d.arquivo_path, 3600, { download: d.arquivo_nome || true });
        url = s?.signedUrl || null;
      }
      const dias = d.data_validade ? Math.round((new Date(d.data_validade).getTime() - new Date(hoje).getTime()) / 86400000) : null;
      documentos.push({
        tipo: d.tipo, titulo: d.titulo, numero: d.numero, unidade: nomeUnidade(d.bloco_id) || "Todas as unidades",
        emissao: d.data_emissao, validade: d.data_validade,
        situacao: dias == null ? "sem_validade" : dias < 0 ? "vencido" : dias <= (d.alertar_dias ?? 30) ? "vencendo" : "em_dia",
        url,
      });
    }

    const chamados = (chamadosRes.data || []).map((c: Record<string, any>) => ({
      codigo: c.codigo, aberto_em: c.created_at, unidade: nomeUnidade(c.bloco_id) || c.bloco_nome,
      local: [c.andar, c.sala].filter(Boolean).join(" · "), equipamento: c.ativo_nome,
      descricao: String(c.descricao_problema || "").slice(0, 200), status: c.cancelado_em ? "Cancelado" : c.status, virou_os: !!c.os_id,
      ...(gestor ? { solicitante: c.solicitante_nome || null } : {}),
    }));

    // Só para o gestor logado: orçamentos esperando resposta e quem abre chamados
    let orcamentosPendentes: unknown[] = [];
    let solicitantes: unknown[] = [];
    if (gestor) {
      const agora = new Date().toISOString();
      const umAno = new Date(); umAno.setFullYear(umAno.getFullYear() - 1);
      const [orcRes, chSolRes, convRes] = await Promise.all([
        db.from("orcamento_links").select("token, total_enviado, created_at, expira_em, os_id, ordens_servico(codigo_os, titulo, bloco_id, orcamento_status)")
          .eq("company_id", link.company_id).eq("revogado", false).is("respondido_em", null).gt("expira_em", agora)
          .order("created_at", { ascending: false }).limit(200),
        db.from("chamados").select("solicitante_id, created_at").eq("company_id", link.company_id).in("bloco_id", ids)
          .not("solicitante_id", "is", null).gte("created_at", umAno.toISOString()).limit(5000),
        db.from("contrato_convites").select("profile_id, nome, email, created_at").eq("contrato_id", contrato.id),
      ]);
      const vistos = new Set<string>();
      for (const o of (orcRes.data || []) as Record<string, any>[]) {
        const os = o.ordens_servico;
        if (!os || vistos.has(o.os_id) || !ids.includes(os.bloco_id) || (os.orcamento_status && os.orcamento_status !== "pendente")) continue;
        vistos.add(o.os_id);
        orcamentosPendentes.push({ codigo_os: os.codigo_os, titulo: os.titulo, unidade: nomeUnidade(os.bloco_id), total: Number(o.total_enviado || 0),
          enviado_em: o.created_at, expira_em: o.expira_em, caminho: `/orcamento/${o.token}` });
      }
      const porPessoa = new Map<string, { chamados: number; ultimo: string }>();
      for (const c of (chSolRes.data || []) as { solicitante_id: string; created_at: string }[]) {
        const atual = porPessoa.get(c.solicitante_id) || { chamados: 0, ultimo: c.created_at };
        atual.chamados++;
        if (c.created_at > atual.ultimo) atual.ultimo = c.created_at;
        porPessoa.set(c.solicitante_id, atual);
      }
      const convites = (convRes.data || []) as { profile_id: string | null; nome: string | null; email: string | null; created_at: string }[];
      const pessoasIds = [...new Set([...porPessoa.keys(), ...convites.map((c) => c.profile_id).filter(Boolean) as string[]])];
      const { data: pessoas } = pessoasIds.length
        ? await db.from("profiles").select("id, nome, email").in("id", pessoasIds)
        : { data: [] };
      solicitantes = pessoasIds.map((id) => {
        const p = (pessoas || []).find((x: { id: string }) => x.id === id) as { nome?: string; email?: string } | undefined;
        const conv = convites.find((c) => c.profile_id === id);
        const uso = porPessoa.get(id);
        return { nome: p?.nome || conv?.nome || "", email: p?.email || conv?.email || "", chamados: uso?.chamados || 0, ultimo: uso?.ultimo || null, convidado_em: conv?.created_at || null };
      }).sort((a, b) => b.chamados - a.chamados || a.nome.localeCompare(b.nome));
      // convites ainda sem perfil vinculado
      for (const c of convites.filter((c) => !c.profile_id)) solicitantes.push({ nome: c.nome || "", email: c.email || "", chamados: 0, ultimo: null, convidado_em: c.created_at });
    }

    const { bloco_ids: _b, company_id: _c, ...contratoPublico } = contrato;
    return json({
      empresa: { nome: empresa?.name || "", logo_url: empresa?.logo_url || null, telefone: empresa?.telefone || null },
      contrato: { ...contratoPublico, bloco_ids: contrato.bloco_ids },
      unidades: blocos.map((b: { nome: string }) => b.nome),
      resumo: {
        chamados_abertos: chamados.filter((c: { status: string }) => !["encerrado", "cancelado"].includes(String(c.status || "").toLowerCase())).length,
        os_em_andamento: osAbertas.length,
        os_concluidas_90: osFeitas.length,
        pct_prazo_90: comPrazo.length ? Math.round((noPrazo.length / comPrazo.length) * 1000) / 10 : null,
      },
      chamados, os_abertas: osAbertas, os_concluidas: osFeitas, agenda, tem_plantas: temPlantas,
      medicoes: medRes.data || [],
      documentos,
      ...(gestor ? { gestor: true, orcamentos_pendentes: orcamentosPendentes, solicitantes } : {}),
      gerado_em: new Date().toISOString(),
    });
  } catch (e) {
    console.error(e);
    return json({ error: "Erro ao carregar o portal." }, 500);
  }
});
