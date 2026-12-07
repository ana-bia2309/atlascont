// Agenda no celular: devolve um calendário (formato iCal) com as O.S. e preventivas da pessoa
// (ou da empresa toda), para assinar no Google Agenda, iPhone ou Outlook.
// O endereço leva um código secreto (?t=...) criado em "Calendário Geral › Ver no celular".
import { createClient } from "jsr:@supabase/supabase-js@2";

const SITE = (Deno.env.get("SITE_URL") || "https://atlascontrol.systems").replace(/\/$/, "");
const FINALIZADAS = ["concluída", "concluida", "cancelada"];

type Evento = { uid: string; inicio: string; fim: string; titulo: string; descricao: string; local: string; url: string };

const fmtData = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
const maisUmDia = (iso: string) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return fmtData(d); };
const texto = (s: unknown) => String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

// linhas do iCal têm no máximo 75 bytes; o resto continua na linha seguinte começando com espaço
function dobrar(linha: string) {
  const bytes = new TextEncoder().encode(linha);
  if (bytes.length <= 75) return linha;
  const partes: string[] = [];
  let atual = "";
  for (const ch of linha) {
    if (new TextEncoder().encode(atual + ch).length > (partes.length ? 74 : 75)) { partes.push(atual); atual = ""; }
    atual += ch;
  }
  partes.push(atual);
  return partes.join("\r\n ");
}

function calendario(nome: string, eventos: Evento[]) {
  const agora = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const linhas = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Atlas Control//Agenda//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${texto(nome)}`, "X-WR-TIMEZONE:America/Sao_Paulo", "REFRESH-INTERVAL;VALUE=DURATION:PT4H", "X-PUBLISHED-TTL:PT4H",
  ];
  for (const e of eventos) {
    linhas.push(
      "BEGIN:VEVENT", `UID:${e.uid}@atlascontrol.systems`, `DTSTAMP:${agora}`,
      `DTSTART;VALUE=DATE:${e.inicio.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${maisUmDia(e.fim)}`,
      `SUMMARY:${texto(e.titulo)}`, `DESCRIPTION:${texto(e.descricao)}`,
      ...(e.local ? [`LOCATION:${texto(e.local)}`] : []), `URL:${e.url}`, "TRANSP:TRANSPARENT", "END:VEVENT",
    );
  }
  linhas.push("END:VCALENDAR");
  return linhas.map(dobrar).join("\r\n") + "\r\n";
}

const resposta = (status: number, corpo: string, tipo = "text/plain; charset=utf-8") =>
  new Response(corpo, { status, headers: { "Content-Type": tipo, "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" } });

Deno.serve(async (req) => {
  try {
    const token = new URL(req.url).searchParams.get("t") || "";
    if (!/^[0-9a-f]{48}$/.test(token)) return resposta(404, "Link de agenda inválido.");

    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data: link } = await db.from("agenda_links").select("id, user_id, company_id, escopo").eq("token", token).maybeSingle();
    if (!link) return resposta(404, "Este link de agenda não existe mais. Gere um novo no Atlas Control.");

    const { data: perfil } = await db.from("profiles").select("id, nome, status").eq("user_id", link.user_id).eq("company_id", link.company_id).maybeSingle();
    if (!perfil || perfil.status !== "ativo") return resposta(404, "Usuário inativo.");
    await db.from("agenda_links").update({ ultimo_acesso: new Date().toISOString() }).eq("id", link.id);

    const hoje = new Date();
    const ini = new Date(hoje); ini.setDate(ini.getDate() - 30);
    const fim = new Date(hoje); fim.setDate(fim.getDate() + 180);
    const de = ini.toISOString().slice(0, 10), ate = fim.toISOString().slice(0, 10);
    const minhas = link.escopo === "minhas";

    const [{ data: blocos }, { data: empresa }] = await Promise.all([
      db.from("blocos").select("id, nome").eq("company_id", link.company_id),
      db.from("companies").select("name").eq("id", link.company_id).maybeSingle(),
    ]);
    const unidade = (id: string | null) => (id ? (blocos || []).find((b: { id: string }) => b.id === id)?.nome || "" : "");
    const local = (b: string | null, andar?: string | null, sala?: string | null) => [unidade(b), andar, sala].filter(Boolean).join(" · ");

    // Preventivas
    let qPrev = db.from("ordens_preventivas")
      .select("id, codigo_op, titulo, status, data_inicio, data_termino, prazo, bloco_id, andar, sala, equipamentos")
      .eq("company_id", link.company_id)
      .or(`and(data_inicio.gte.${de},data_inicio.lte.${ate}),and(data_inicio.is.null,prazo.gte.${de},prazo.lte.${ate})`)
      .limit(1000);
    if (minhas) qPrev = qPrev.eq("responsible_user_id", perfil.id);

    // O.S.: as que são minhas (responsável principal ou um dos responsáveis)
    let idsMinhas: string[] = [];
    if (minhas) {
      const { data: resp } = await db.from("os_responsaveis").select("os_id").eq("profile_id", perfil.id);
      idsMinhas = (resp || []).map((r: { os_id: string }) => r.os_id);
    }
    let qOs = db.from("ordens_servico")
      .select("id, codigo_os, titulo, status, data_inicio, data_termino, prazo, bloco_id, andar, sala, responsible_user_id")
      .eq("company_id", link.company_id).eq("arquivada", false)
      .or(`and(data_inicio.gte.${de},data_inicio.lte.${ate}),and(data_inicio.is.null,prazo.gte.${de},prazo.lte.${ate})`)
      .limit(1000);
    if (minhas) {
      qOs = idsMinhas.length
        ? qOs.or(`responsible_user_id.eq.${perfil.id},id.in.(${idsMinhas.join(",")})`)
        : qOs.eq("responsible_user_id", perfil.id);
    }

    const [{ data: prevs }, { data: oss }] = await Promise.all([qPrev, qOs]);
    const eventos: Evento[] = [];

    for (const p of prevs || []) {
      const inicio = (p.data_inicio || p.prazo) as string;
      if (!inicio) continue;
      const termino = (p.data_termino && p.data_termino >= inicio ? p.data_termino : inicio) as string;
      const feita = FINALIZADAS.includes(String(p.status || "").toLowerCase());
      eventos.push({
        uid: `op-${p.id}`, inicio, fim: termino,
        titulo: `${feita ? "✓ " : ""}Preventiva ${p.codigo_op || ""} — ${p.titulo || p.equipamentos || ""}`.trim(),
        descricao: [`Situação: ${p.status || "—"}`, p.prazo ? `Prazo: ${p.prazo.split("-").reverse().join("/")}` : "", `${SITE}/ordens-preventivas`].filter(Boolean).join("\n"),
        local: local(p.bloco_id, p.andar, p.sala), url: `${SITE}/ordens-preventivas`,
      });
    }
    for (const o of oss || []) {
      const inicio = (o.data_inicio || o.prazo) as string;
      if (!inicio) continue;
      const termino = (o.data_termino && o.data_termino >= inicio ? o.data_termino : inicio) as string;
      const feita = FINALIZADAS.includes(String(o.status || "").toLowerCase());
      eventos.push({
        uid: `os-${o.id}`, inicio, fim: termino,
        titulo: `${feita ? "✓ " : ""}O.S. ${o.codigo_os || ""} — ${o.titulo || ""}`.trim(),
        descricao: [`Situação: ${o.status || "—"}`, o.prazo ? `Prazo: ${o.prazo.split("-").reverse().join("/")}` : "", `${SITE}/ordens-servico`].filter(Boolean).join("\n"),
        local: local(o.bloco_id, o.andar, o.sala), url: `${SITE}/ordens-servico`,
      });
    }

    const nome = minhas ? `Atlas — ${perfil.nome || "minhas tarefas"}` : `Atlas — ${empresa?.name || "empresa"}`;
    return resposta(200, calendario(nome, eventos), "text/calendar; charset=utf-8");
  } catch (e) {
    console.error(e);
    return resposta(500, "Erro ao montar a agenda.");
  }
});
