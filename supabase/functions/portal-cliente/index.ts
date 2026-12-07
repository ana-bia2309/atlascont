// Portal do cliente: dados de um contrato para o cliente acompanhar sem login.
// O link leva um código secreto (?t=...) criado na tela Medição Mensal › Portal do cliente.
// Só devolve o que é das unidades do contrato. Dados pessoais de quem abriu chamado não saem daqui.
import { createClient } from "jsr:@supabase/supabase-js@2";

const FINALIZADAS = ["concluída", "concluida", "cancelada"];
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const token = new URL(req.url).searchParams.get("t") || "";
    if (!/^[0-9a-f]{48}$/.test(token)) return json({ error: "Link inválido." }, 404);

    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data: link } = await db.from("portal_links").select("id, company_id, contrato_id, revogado").eq("token", token).maybeSingle();
    if (!link || link.revogado) return json({ error: "Este link não está mais ativo. Peça um novo à empresa." }, 404);

    const { data: contrato } = await db.from("contratos").select("*").eq("id", link.contrato_id).eq("company_id", link.company_id).maybeSingle();
    if (!contrato || !contrato.ativo) return json({ error: "Este contrato não está mais ativo." }, 404);
    await db.from("portal_links").update({ ultimo_acesso: new Date().toISOString() }).eq("id", link.id);

    const [{ data: empresa }, { data: blocosTodos }] = await Promise.all([
      db.from("companies").select("name, logo_url, telefone").eq("id", link.company_id).maybeSingle(),
      db.from("blocos").select("id, nome").eq("company_id", link.company_id).order("nome"),
    ]);
    const todasUnidades = !contrato.bloco_ids?.length;
    const blocos = (blocosTodos || []).filter((b: { id: string }) => todasUnidades || contrato.bloco_ids.includes(b.id));
    const ids = blocos.map((b: { id: string }) => b.id);
    const nomeUnidade = (id: string | null) => blocos.find((b: { id: string }) => b.id === id)?.nome || "";
    if (!ids.length) return json({ error: "Nenhuma unidade vinculada a este contrato." }, 404);

    const desde = new Date(); desde.setDate(desde.getDate() - 90);
    const desdeIso = desde.toISOString();

    const [chamadosRes, osAbertasRes, osFeitasRes, medRes, docsRes] = await Promise.all([
      db.from("chamados").select("codigo, created_at, bloco_id, bloco_nome, andar, sala, ativo_nome, descricao_problema, status, os_id")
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
    ]);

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
      descricao: String(c.descricao_problema || "").slice(0, 200), status: c.status, virou_os: !!c.os_id,
    }));

    const { bloco_ids: _b, company_id: _c, ...contratoPublico } = contrato;
    return json({
      empresa: { nome: empresa?.name || "", logo_url: empresa?.logo_url || null, telefone: empresa?.telefone || null },
      contrato: { ...contratoPublico, bloco_ids: contrato.bloco_ids },
      unidades: blocos.map((b: { nome: string }) => b.nome),
      resumo: {
        chamados_abertos: chamados.filter((c: { status: string }) => String(c.status || "").toLowerCase() !== "encerrado").length,
        os_em_andamento: osAbertas.length,
        os_concluidas_90: osFeitas.length,
        pct_prazo_90: comPrazo.length ? Math.round((noPrazo.length / comPrazo.length) * 1000) / 10 : null,
      },
      chamados, os_abertas: osAbertas, os_concluidas: osFeitas,
      medicoes: medRes.data || [],
      documentos,
      gerado_em: new Date().toISOString(),
    });
  } catch (e) {
    console.error(e);
    return json({ error: "Erro ao carregar o portal." }, 500);
  }
});
