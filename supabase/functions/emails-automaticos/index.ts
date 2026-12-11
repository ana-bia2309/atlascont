// E-mails automáticos do Atlas Control.
// - acao "processar": chamada pelo agendador (a cada 10 min) — envia o que está na fila.
// - acao "status": diz se o serviço de e-mail está conectado.
// - acao "teste": manda um e-mail de teste para quem clicou.
// Sem a chave RESEND_API_KEY, nada é enviado: os e-mails ficam registrados como "simulado".
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const RESEND_KEY = Deno.env.get("RESEND_API_KEY") || "";
const REMETENTE = Deno.env.get("EMAIL_FROM") || "Atlas Control <avisos@atlascontrol.systems>";
const SITE = (Deno.env.get("SITE_URL") || "https://atlascontrol.systems").replace(/\/$/, "");

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

type Fila = { id: string; company_id: string; tipo: string; referencia: string; dados: Record<string, any>; created_at: string };
type Email = { tipo: string; referencia: string; assunto: string; html: string; itens: string[]; para?: string[] };

const ALERTA_DO_TIPO: Record<string, string> = {
  orcamento: "orcamento", chamado_qr: "chamado_qr", documento: "documentos", os_atrasada: "os_atrasadas", estoque: "estoque_baixo", relatorio_mensal: "relatorio_mensal",
  solicitante: "solicitante", pedido_orcamento: "pedido_orcamento", pedido_orcamento_cliente: "pedido_orcamento",
  relatorio_contrato: "relatorio_contrato",
};
const PADRAO = { ativo: true, enviar_para_admins: true, destinatarios_extras: [] as string[], alertas: {} as Record<string, boolean> };

// ── utilidades ───────────────────────────────────────────────────────────────
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const moeda = (v: unknown) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const data = (d: unknown) => {
  if (!d) return "—";
  const [a, m, dia] = String(d).slice(0, 10).split("-");
  return `${dia}/${m}/${a}`;
};
const hojeLocal = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const emailValido = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

const RODAPE_EQUIPE = "Aviso automático do Atlas Control. Para escolher quais avisos receber, acesse Configurações › E-mails automáticos.";

function modelo(empresa: string, titulo: string, corpo: string, botao?: { texto: string; url: string }, rodape = RODAPE_EQUIPE) {
  return `<!doctype html><html><body style="margin:0;padding:0;background:#F4F5F8;font-family:Arial,Helvetica,sans-serif;color:#1A1D2B">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F5F8;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border:1px solid #DDE1E8;border-radius:12px">
<tr><td style="padding:20px 24px;border-bottom:1px solid #DDE1E8">
  <div style="font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#6C6498;font-weight:bold">${esc(empresa)}</div>
  <div style="font-size:20px;font-weight:bold;margin-top:4px;color:#39345B">${esc(titulo)}</div>
</td></tr>
<tr><td style="padding:20px 24px;font-size:14px;line-height:1.55">${corpo}
${botao ? `<div style="margin-top:22px"><a href="${esc(botao.url)}" style="display:inline-block;background:#39345B;color:#FFFFFF;text-decoration:none;padding:11px 18px;border-radius:8px;font-weight:bold;font-size:14px">${esc(botao.texto)}</a></div>` : ""}
</td></tr>
<tr><td style="padding:14px 24px;border-top:1px solid #DDE1E8;font-size:11.5px;color:#5F6675">
  ${esc(rodape)}
</td></tr></table></td></tr></table></body></html>`;
}

const linha = (rotulo: string, valor: string) =>
  `<tr><td style="padding:6px 0;color:#5F6675;width:42%;vertical-align:top">${esc(rotulo)}</td><td style="padding:6px 0;font-weight:bold">${valor}</td></tr>`;
const tabela = (linhas: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${linhas}</table>`;

// ── montagem de cada tipo de e-mail ─────────────────────────────────────────
function emailOrcamento(empresa: string, f: Fila): Email {
  const d = f.dados;
  const aprovado = d.decisao === "aprovado";
  const assunto = `Orçamento ${aprovado ? "aprovado" : "reprovado"} pelo cliente — O.S. ${d.codigo_os || ""}`.trim();
  const corpo = `<p style="margin:0 0 14px">${esc(d.cliente_nome)} ${aprovado ? "<b>aprovou</b>" : "<b>reprovou</b>"} o orçamento enviado por link.</p>` +
    tabela(linha("O.S.", esc(`${d.codigo_os || ""} — ${d.titulo || ""}`)) + linha("Valor", esc(moeda(d.total))) +
      (!aprovado && d.justificativa ? linha("Motivo", esc(d.justificativa)) : ""));
  return { tipo: "orcamento", referencia: f.referencia, assunto, html: modelo(empresa, assunto, corpo, { texto: "Abrir as ordens de serviço", url: `${SITE}/ordens-servico` }), itens: [f.id] };
}

function emailChamado(empresa: string, f: Fila): Email {
  const d = f.dados;
  const portal = d.canal === "portal";
  const assunto = `Novo chamado ${portal ? "pelo portal" : "pelo QR Code"} — ${d.ativo || (portal ? "local" : "equipamento")}`;
  const local = [d.unidade, d.andar, d.sala].filter(Boolean).join(" · ");
  const corpo = `<p style="margin:0 0 14px">${portal ? "Um solicitante abriu um chamado pelo portal." : "Alguém abriu um chamado escaneando o QR Code do equipamento."}</p>` +
    tabela(linha("Equipamento", esc(`${d.ativo || "—"}${d.ativo_codigo ? ` (${d.ativo_codigo})` : ""}`)) + linha("Local", esc(local || "—")) +
      linha("Problema", esc(d.descricao)) + linha("Quem abriu", esc(`${d.solicitante || "—"}${d.telefone ? ` · ${d.telefone}` : ""}`)) +
      (d.codigo ? linha("Chamado", esc(d.codigo)) : ""));
  return { tipo: "chamado_qr", referencia: f.referencia, assunto, html: modelo(empresa, assunto, corpo, { texto: "Analisar o chamado", url: `${SITE}/chamados-externos` }), itens: [f.id] };
}

// E-mail para quem abriu o chamado (vai só para essa pessoa)
const ETAPA: Record<string, { assunto: string; frase: string }> = {
  aceito: { assunto: "foi aceito pela manutenção", frase: "A equipe de manutenção aceitou o seu chamado e já criou a ordem de serviço." },
  recusado: { assunto: "não foi aprovado", frase: "A equipe de manutenção analisou o seu chamado e ele não foi aprovado." },
  em_execucao: { assunto: "está em atendimento", frase: "O técnico começou a trabalhar no seu chamado." },
  concluido: { assunto: "foi concluído", frase: "O serviço do seu chamado foi concluído. Conte como foi: leva 10 segundos." },
  mensagem: { assunto: "tem uma mensagem da manutenção", frase: "A equipe de manutenção escreveu no seu chamado." },
};
function emailSolicitante(empresa: string, f: Fila): Email {
  const d = f.dados;
  const e = ETAPA[d.etapa] || { assunto: "foi atualizado", frase: "O seu chamado teve uma atualização." };
  const acomp = !!d.acompanhando;
  const assunto = `${acomp ? "O chamado que você acompanha" : "Seu chamado"} ${d.codigo || ""} ${e.assunto}`.replace(/\s+/g, " ");
  const primeiro = String(d.nome || "").trim().split(/\s+/)[0];
  const prazo = d.prazo ? String(d.prazo).slice(0, 10).split("-").reverse().join("/") : "";
  const frase = acomp
    ? String(e.frase).replace(/seu chamado/g, "chamado que você acompanha").replace(/ Conte como foi.*$/, "")
    : e.frase;
  const recado = d.etapa === "mensagem" && d.mensagem
    ? `<div style="margin:0 0 16px;padding:12px 14px;background:#F4F5F8;border-left:3px solid #39345B;border-radius:6px;white-space:pre-line">${esc(d.mensagem)}${d.autor ? `<div style="margin-top:6px;font-size:12px;color:#5F6675">— ${esc(d.autor)}</div>` : ""}</div>`
    : "";
  const corpo = `<p style="margin:0 0 14px">${primeiro ? `Olá, ${esc(primeiro)}. ` : ""}${esc(frase)}</p>` + recado +
    tabela(linha("Chamado", esc(d.codigo || "—")) + linha("Problema", esc(d.descricao || "—")) +
      (d.ativo ? linha("Equipamento", esc(d.ativo)) : "") + (d.local ? linha("Local", esc(d.local)) : "") +
      (d.os && d.etapa !== "recusado" ? linha("Ordem de serviço", esc(d.os)) : "") +
      (d.tecnicos && (d.etapa === "aceito" || d.etapa === "em_execucao") ? linha("Técnico", esc(d.tecnicos)) : "") +
      (prazo && (d.etapa === "aceito" || d.etapa === "em_execucao") ? linha("Previsão", esc(prazo)) : "") +
      (d.etapa === "recusado" && d.motivo ? linha("Motivo", esc(d.motivo)) : ""));
  const botao = { texto: d.etapa === "concluido" && !acomp ? "Avaliar o atendimento" : d.etapa === "mensagem" && !acomp ? "Responder" : "Acompanhar o chamado", url: `${SITE}/portal-cliente?chamado=${encodeURIComponent(d.codigo || "")}` };
  return {
    tipo: "solicitante", referencia: f.referencia, assunto, itens: [f.id], para: [String(d.para || "").trim().toLowerCase()].filter(emailValido),
    html: modelo(empresa, assunto, corpo, botao, acomp
      ? "Você recebe este aviso porque informou no portal que também foi afetado por este problema."
      : "Você recebe este aviso porque abriu um chamado no portal de manutenção."),
  };
}

// Segurança: a conta entrou por um aparelho novo (vai só para o dono da conta, sempre)
function emailAcessoNovo(empresa: string, f: Fila): Email {
  const d = f.dados;
  const primeiro = String(d.nome || "").trim().split(/\s+/)[0];
  const quando = d.quando
    ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(d.quando))
    : "—";
  const assunto = "Novo acesso à sua conta do Atlas Control";
  const corpo = `<p style="margin:0 0 14px">${primeiro ? `Olá, ${esc(primeiro)}. ` : ""}A sua conta entrou no Atlas Control por um aparelho que ainda não conhecíamos.</p>` +
    tabela(linha("Conta", esc(d.para || "—")) + linha("Aparelho", esc(d.descricao || "Aparelho")) + linha("Quando", esc(`${quando} (horário de Brasília)`))) +
    `<p style="margin:16px 0 0"><b>Foi você?</b> Então está tudo certo, não precisa fazer nada.</p>` +
    `<p style="margin:8px 0 0"><b>Não foi você?</b> Troque a sua senha agora e use "Sair de todos os aparelhos" na tela Segurança da conta. Se precisar, peça ajuda ao administrador da sua empresa.</p>`;
  return {
    tipo: "acesso_novo", referencia: f.referencia, assunto, itens: [f.id],
    para: [String(d.para || "").trim().toLowerCase()].filter(emailValido),
    html: modelo(empresa, assunto, corpo, { texto: "Revisar a segurança da conta", url: `${SITE}/seguranca` },
      "Aviso de segurança do Atlas Control. Ele é enviado sempre que a sua conta entra por um aparelho novo."),
  };
}

const URGENCIA: Record<string, string> = { sem_pressa: "Sem pressa", normal: "Normal", urgente: "Urgente" };

// Pedido de orçamento pelo link público: aviso para a equipe
function emailPedidoOrcamento(empresa: string, f: Fila): Email {
  const d = f.dados;
  const assunto = `Novo pedido de orçamento ${d.codigo || ""} — ${d.nome || ""}${d.urgencia === "urgente" ? " (urgente)" : ""}`;
  const corpo = `<p style="margin:0 0 14px">Chegou um pedido de orçamento pelo link público.</p>` +
    tabela(linha("Pedido", esc(d.codigo)) + linha("Cliente", esc(`${d.nome || ""}${d.empresa ? ` — ${d.empresa}` : ""}`)) +
      linha("Contato", esc(`${d.telefone || ""} · ${d.email || ""}`)) + linha("Endereço", esc(d.endereco || "—")) +
      (d.tipo ? linha("Tipo de serviço", esc(d.tipo)) : "") + linha("Urgência", esc(URGENCIA[d.urgencia] || "Normal")) +
      linha("O que precisa", esc(d.descricao)));
  return { tipo: "pedido_orcamento", referencia: f.referencia, assunto, html: modelo(empresa, assunto, corpo, { texto: "Abrir os pedidos de orçamento", url: `${SITE}/pedidos-orcamento` }), itens: [f.id] };
}

// Pedido de orçamento: confirmação para quem pediu
function emailPedidoOrcamentoCliente(empresa: string, f: Fila): Email {
  const d = f.dados;
  const primeiro = String(d.nome || "").trim().split(/\s+/)[0];
  const assunto = `Recebemos o seu pedido de orçamento ${d.codigo || ""}`;
  const corpo = `<p style="margin:0 0 14px">${primeiro ? `Olá, ${esc(primeiro)}. ` : ""}A ${esc(empresa)} recebeu o seu pedido e vai preparar o orçamento. Pelo botão abaixo você acompanha o pedido e, quando o orçamento ficar pronto, aprova ou recusa ali mesmo, sem precisar de cadastro.</p>` +
    tabela(linha("Pedido", esc(d.codigo)) + linha("O que você pediu", esc(d.descricao)));
  return {
    tipo: "pedido_orcamento_cliente", referencia: f.referencia, assunto, itens: [f.id],
    para: [String(d.para || "").trim().toLowerCase()].filter(emailValido),
    html: modelo(empresa, assunto, corpo, d.acompanhar ? { texto: "Acompanhar meu pedido", url: `${SITE}${d.acompanhar}` } : undefined,
      "Você recebe este e-mail porque pediu um orçamento pelo site da empresa."),
  };
}

function emailAvisosDoDia(empresa: string, itens: Fila[]): Email {
  const docs = itens.filter((i) => i.tipo === "documento").sort((a, b) => (a.dados.dias ?? 0) - (b.dados.dias ?? 0));
  const oss = itens.filter((i) => i.tipo === "os_atrasada").sort((a, b) => (b.dados.dias_atraso ?? 0) - (a.dados.dias_atraso ?? 0));
  const est = itens.filter((i) => i.tipo === "estoque").sort((a, b) => String(a.dados.material).localeCompare(String(b.dados.material)));
  const partes: string[] = [];
  if (docs.length) partes.push(`${docs.length} documento${docs.length > 1 ? "s" : ""}`);
  if (oss.length) partes.push(`${oss.length} O.S. atrasada${oss.length > 1 ? "s" : ""}`);
  if (est.length) partes.push(`${est.length} ite${est.length > 1 ? "ns" : "m"} de estoque`);
  const assunto = `Avisos do dia — ${partes.length > 1 ? partes.slice(0, -1).join(", ") + " e " + partes[partes.length - 1] : partes[0]}`;
  let corpo = "";
  if (docs.length) {
    corpo += `<div style="font-weight:bold;color:#39345B;margin:0 0 8px">Documentos e vencimentos</div><ul style="margin:0 0 18px;padding-left:18px">` +
      docs.map((i) => {
        const d = i.dados;
        const prazo = d.dias < 0 ? `<span style="color:#DC2626;font-weight:bold">venceu em ${data(d.data_validade)}</span>` : `vence em ${data(d.data_validade)} (${d.dias} dia${d.dias === 1 ? "" : "s"})`;
        return `<li style="margin-bottom:6px">${esc(d.tipo_doc)}${d.titulo ? ` — ${esc(d.titulo)}` : ""}${d.unidade ? ` · ${esc(d.unidade)}` : ""}<br><span style="color:#5F6675">${prazo}</span></li>`;
      }).join("") + `</ul>`;
  }
  if (oss.length) {
    corpo += `<div style="font-weight:bold;color:#39345B;margin:0 0 8px">O.S. que passaram do prazo</div><ul style="margin:0;padding-left:18px">` +
      oss.slice(0, 40).map((i) => {
        const d = i.dados;
        return `<li style="margin-bottom:6px"><b>${esc(d.codigo_os || "")}</b> — ${esc(d.titulo || "")}${d.unidade ? ` · ${esc(d.unidade)}` : ""}<br><span style="color:#5F6675">prazo ${data(d.prazo)} · ${d.dias_atraso} dia${d.dias_atraso === 1 ? "" : "s"} de atraso · ${esc(d.status || "")}</span></li>`;
      }).join("") + (oss.length > 40 ? `<li>e mais ${oss.length - 40}…</li>` : "") + `</ul>`;
  }
  if (est.length) {
    corpo += `<div style="font-weight:bold;color:#39345B;margin:18px 0 8px">Estoque abaixo do mínimo</div><ul style="margin:0;padding-left:18px">` +
      est.slice(0, 60).map((i) => {
        const d = i.dados;
        const qtd = (v: unknown) => Number(v ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
        const situacao = Number(d.disponivel) <= 0 ? `<span style="color:#DC2626;font-weight:bold">zerado</span>` : `restam ${qtd(d.disponivel)} ${esc(d.unidade || "")}`;
        return `<li style="margin-bottom:6px">${d.codigo ? `<b>${esc(d.codigo)}</b> — ` : ""}${esc(d.material)}<br><span style="color:#5F6675">${situacao} · mínimo ${qtd(d.minimo)} ${esc(d.unidade || "")}</span></li>`;
      }).join("") + (est.length > 60 ? `<li>e mais ${est.length - 60}…</li>` : "") + `</ul>`;
  }
  const soUmTipo = [docs.length, oss.length, est.length].filter(Boolean).length === 1;
  const botao = soUmTipo && docs.length ? { texto: "Abrir documentos", url: `${SITE}/documentos` }
    : soUmTipo && est.length ? { texto: "Abrir o estoque", url: `${SITE}/estoque` }
    : { texto: "Abrir o Atlas Control", url: `${SITE}/dashboard` };
  return { tipo: "avisos_do_dia", referencia: `${hojeLocal()}:${crypto.randomUUID().slice(0, 8)}`, assunto, html: modelo(empresa, assunto, corpo, botao), itens: itens.map((i) => i.id) };
}

function emailRelatorioMensal(empresa: string, f: Fila): Email {
  const d = f.dados;
  const [ano, mes] = String(d.competencia).split("-");
  const rotulo = `${MESES[Number(mes) - 1]} de ${ano}`;
  const assunto = `Resumo de ${rotulo} — ${empresa}`;
  const pctPrazo = d.os_com_prazo ? Math.round((d.os_no_prazo / d.os_com_prazo) * 1000) / 10 : null;
  const pctPrev = d.preventivas_previstas ? Math.round((d.preventivas_executadas / d.preventivas_previstas) * 1000) / 10 : null;
  const pct = (v: number | null) => (v == null ? "—" : `${v.toLocaleString("pt-BR")}%`);
  const corpo = `<p style="margin:0 0 14px">Os números de <b>${esc(rotulo)}</b>:</p>` +
    tabela(
      linha("O.S. abertas", esc(d.os_abertas)) +
      linha("O.S. concluídas", esc(d.os_concluidas)) +
      linha("Concluídas no prazo", esc(`${pct(pctPrazo)}${d.os_com_prazo ? ` (${d.os_no_prazo} de ${d.os_com_prazo})` : ""}`)) +
      linha("Preventivas executadas", esc(`${pct(pctPrev)} (${d.preventivas_executadas} de ${d.preventivas_previstas})`)) +
      linha("Chamados recebidos", esc(`${d.chamados}${d.chamados_qr ? ` (${d.chamados_qr} pelo QR Code)` : ""}`)) +
      linha("Materiais e serviços aplicados", esc(moeda(d.custo_materiais))) +
      linha("Avaliação média", esc(d.avaliacao_media ? `${Number(d.avaliacao_media).toLocaleString("pt-BR")} de 5` : "—"))
    ) +
    `<div style="font-weight:bold;color:#39345B;margin:18px 0 8px">Para ficar de olho hoje</div>` +
    tabela(
      linha("O.S. em aberto", esc(d.os_em_aberto_hoje)) +
      linha("O.S. atrasadas", d.os_atrasadas_hoje > 0 ? `<span style="color:#DC2626">${esc(d.os_atrasadas_hoje)}</span>` : "0") +
      linha("Documentos vencidos", d.documentos_vencidos > 0 ? `<span style="color:#DC2626">${esc(d.documentos_vencidos)}</span>` : "0") +
      linha("Documentos vencendo em 30 dias", esc(d.documentos_30_dias))
    );
  return { tipo: "relatorio_mensal", referencia: f.referencia, assunto, html: modelo(empresa, `Resumo de ${rotulo}`, corpo, { texto: "Abrir o Atlas Control", url: `${SITE}/dashboard` }), itens: [f.id] };
}

// Relatório do mês para o cliente de um contrato (vai para os e-mails cadastrados no contrato)
function emailRelatorioContrato(empresa: string, f: Fila): Email {
  const d = f.dados;
  const a = d.atual || {};
  const b = d.anterior || {};
  const [ano, mes] = String(a.competencia || "").split("-");
  const [anoAnt, mesAnt] = String(b.competencia || "").split("-");
  const rotulo = `${MESES[Number(mes) - 1] || ""} de ${ano || ""}`;
  const rotuloAnt = MESES[Number(mesAnt) - 1] || "mês anterior";
  const num = (v: unknown) => Number(v || 0);
  const pctDe = (x: unknown, y: unknown) => (num(y) ? Math.round((num(x) / num(y)) * 1000) / 10 : null);
  const fmtPct = (v: number | null) => (v == null ? "—" : `${v.toLocaleString("pt-BR")}%`);
  const dif = (atual: number | null, ant: number | null, sufixo = "") => {
    if (atual == null || ant == null) return "";
    const x = Math.round((atual - ant) * 10) / 10;
    if (x === 0) return `<span style="color:#5F6675">igual a ${esc(rotuloAnt)}</span>`;
    return `<span style="color:${x > 0 ? "#15803D" : "#B45309"}">${x > 0 ? "+" : ""}${x.toLocaleString("pt-BR")}${sufixo} vs ${esc(rotuloAnt)}</span>`;
  };
  const horas = (h: unknown) => {
    const v = num(h);
    if (!v) return "—";
    return v >= 48 ? `${Math.round((v / 24) * 10) / 10} dias`.replace(".", ",") : `${Math.round(v)} h`;
  };
  const prazoA = pctDe(a.os_no_prazo, a.os_com_prazo);
  const prazoB = pctDe(b.os_no_prazo, b.os_com_prazo);
  const celula = (valor: string, comparacao: string) => `${valor}${comparacao ? `<div style="font-weight:normal;font-size:12px;margin-top:2px">${comparacao}</div>` : ""}`;

  const assunto = `Relatório de manutenção de ${rotulo} — ${d.cliente || ""}`.trim();
  const servicos: any[] = Array.isArray(a.servicos) ? a.servicos : [];
  const lista = servicos.length
    ? `<div style="font-weight:bold;color:#39345B;margin:20px 0 8px">Serviços concluídos no mês</div><ul style="margin:0;padding-left:18px">` +
      servicos.slice(0, 15).map((s) =>
        `<li style="margin-bottom:6px"><b>${esc(s.codigo || "")}</b> — ${esc(s.titulo || "")}<br><span style="color:#5F6675">${esc([s.tipo, s.unidade, s.concluida_em ? `concluído em ${data(s.concluida_em)}` : ""].filter(Boolean).join(" · "))}${s.no_prazo === false ? ` · <span style="color:#B45309">fora do prazo</span>` : ""}</span></li>`).join("") +
      (servicos.length > 15 ? `<li>e mais ${servicos.length - 15} no relatório completo</li>` : "") + `</ul>`
    : "";

  const corpo = `<p style="margin:0 0 14px">Este é o resumo da manutenção de <b>${esc(rotulo)}</b> do contrato ${esc(d.numero || "")} com a ${esc(empresa)}.</p>` +
    tabela(
      linha("O.S. concluídas", celula(esc(num(a.os_concluidas)), dif(num(a.os_concluidas), num(b.os_concluidas)))) +
      linha("Concluídas no prazo", celula(esc(`${fmtPct(prazoA)}${num(a.os_com_prazo) ? ` (${num(a.os_no_prazo)} de ${num(a.os_com_prazo)})` : ""}`), dif(prazoA, prazoB, " p.p."))) +
      linha("Preventivas executadas", celula(esc(`${num(a.preventivas_executadas)} de ${num(a.preventivas_previstas)}`), "")) +
      linha("Chamados recebidos", celula(esc(`${num(a.chamados)}${num(a.chamados_viraram_os) ? ` (${num(a.chamados_viraram_os)} viraram O.S.)` : ""}`), dif(num(a.chamados), num(b.chamados)))) +
      linha("Avaliação dos serviços", celula(esc(a.avaliacao_media ? `${Number(a.avaliacao_media).toLocaleString("pt-BR")} de 5 (${num(a.avaliacoes)} avaliações)` : "—"), "")) +
      linha("Tempo médio para concluir", celula(esc(horas(a.tempo_medio_horas)), "")) +
      linha("O.S. abertas no mês", celula(esc(num(a.os_abertas)), ""))
    ) + lista +
    (d.link ? "" : `<p style="margin:18px 0 0;color:#5F6675">Para ver o relatório completo e baixar o PDF, peça à ${esc(empresa)} o link do portal do seu contrato.</p>`);

  return {
    tipo: "relatorio_contrato", referencia: f.referencia, assunto, itens: [f.id],
    para: (Array.isArray(d.para) ? d.para : []).map((e: unknown) => String(e || "").trim().toLowerCase()).filter(emailValido).slice(0, 20),
    html: modelo(empresa, `Relatório de ${rotulo}`, corpo,
      d.link ? { texto: "Ver o relatório completo e baixar o PDF", url: `${SITE}${d.link}` } : undefined,
      `Você recebe este relatório todo mês porque está cadastrado no contrato ${d.numero || ""} com a ${empresa}. Para deixar de receber, fale com a ${empresa}.`),
  };
}

// ── envio ────────────────────────────────────────────────────────────────────
async function enviar(para: string[], assunto: string, html: string): Promise<{ status: string; erro?: string }> {
  if (!para.length) return { status: "sem_destinatario" };
  if (!RESEND_KEY) return { status: "simulado" };
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: REMETENTE, to: para, subject: assunto, html }),
  });
  if (r.ok) return { status: "enviado" };
  return { status: "erro", erro: `${r.status}: ${(await r.text()).slice(0, 300)}` };
}

async function destinatarios(admin: SupabaseClient, companyId: string, cfg: typeof PADRAO) {
  const lista = new Set<string>();
  if (cfg.enviar_para_admins) {
    const { data: papeis } = await admin.from("user_roles").select("user_id").eq("role", "administrador");
    const idsAdmin = (papeis || []).map((p: { user_id: string }) => p.user_id);
    if (idsAdmin.length) {
      const { data: adms } = await admin.from("profiles").select("email")
        .eq("company_id", companyId).eq("status", "ativo").in("id", idsAdmin);
      (adms || []).forEach((a: { email: string | null }) => a.email && lista.add(a.email.trim().toLowerCase()));
    }
  }
  (cfg.destinatarios_extras || []).forEach((e) => e && lista.add(e.trim().toLowerCase()));
  return [...lista].filter(emailValido).slice(0, 40);
}

async function processar(admin: SupabaseClient) {
  const { data: fila, error } = await admin.from("email_fila").select("*").is("processado_em", null).order("created_at").limit(300);
  if (error) throw error;
  if (!fila?.length) return { processados: 0, emails: 0 };

  const porEmpresa = new Map<string, Fila[]>();
  for (const f of fila as Fila[]) porEmpresa.set(f.company_id, [...(porEmpresa.get(f.company_id) || []), f]);

  const ids = [...porEmpresa.keys()];
  const [{ data: cfgs }, { data: empresas }] = await Promise.all([
    admin.from("email_config").select("*").in("company_id", ids),
    admin.from("companies").select("id, name").in("id", ids),
  ]);
  let emails = 0;

  for (const [companyId, itens] of porEmpresa) {
    const cfg = { ...PADRAO, ...((cfgs || []).find((c: { company_id: string }) => c.company_id === companyId) || {}) };
    const empresa = (empresas || []).find((e: { id: string }) => e.id === companyId)?.name || "Atlas Control";
    // Aviso de segurança (aparelho novo) sai sempre, mesmo com os avisos da empresa desligados
    const ativos = itens.filter((i) => i.tipo === "acesso_novo" || (cfg.ativo && cfg.alertas?.[ALERTA_DO_TIPO[i.tipo]] !== false));
    const ignorados = itens.filter((i) => !ativos.includes(i)).map((i) => i.id);
    if (ignorados.length) await admin.from("email_fila").update({ processado_em: new Date().toISOString() }).in("id", ignorados);
    if (!ativos.length) continue;

    const lote: Email[] = [];
    for (const f of ativos) {
      if (f.tipo === "orcamento") lote.push(emailOrcamento(empresa, f));
      else if (f.tipo === "chamado_qr") lote.push(emailChamado(empresa, f));
      else if (f.tipo === "relatorio_mensal") lote.push(emailRelatorioMensal(empresa, f));
      else if (f.tipo === "solicitante") lote.push(emailSolicitante(empresa, f));
      else if (f.tipo === "pedido_orcamento") lote.push(emailPedidoOrcamento(empresa, f));
      else if (f.tipo === "pedido_orcamento_cliente") lote.push(emailPedidoOrcamentoCliente(empresa, f));
      else if (f.tipo === "acesso_novo") lote.push(emailAcessoNovo(empresa, f));
      else if (f.tipo === "relatorio_contrato") lote.push(emailRelatorioContrato(empresa, f));
    }
    const diarios = ativos.filter((f) => f.tipo === "documento" || f.tipo === "os_atrasada" || f.tipo === "estoque");
    if (diarios.length) lote.push(emailAvisosDoDia(empresa, diarios));

    const equipe = lote.some((e) => !e.para) ? await destinatarios(admin, companyId, cfg) : [];
    for (const e of lote) {
      const para = e.para || equipe;
      const res = await enviar(para, e.assunto, e.html);
      await admin.from("emails_enviados").upsert({
        company_id: companyId, tipo: e.tipo, referencia: e.referencia, para, assunto: e.assunto, status: res.status, erro: res.erro || null,
      }, { onConflict: "company_id,tipo,referencia", ignoreDuplicates: true });
      await admin.from("email_fila").update({ processado_em: new Date().toISOString() }).in("id", e.itens);
      emails++;
      if (res.status === "enviado") await espera(600); // limite do serviço: 2 envios por segundo
    }
  }
  return { processados: fila.length, emails, modo: RESEND_KEY ? "envio" : "simulado" };
}

// ── entrada ──────────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

    if (body.acao === "processar") {
      const segredo = req.headers.get("x-cron-secret") || "";
      const { data: ok } = await admin.rpc("conferir_segredo_cron_emails", { p_segredo: segredo });
      if (!ok) return json({ error: "Não autorizado" }, 401);
      return json(await processar(admin));
    }

    // Ações da tela: precisa estar logado e ter a permissão
    const usuario = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
      auth: { persistSession: false },
    });
    const { data: { user } } = await usuario.auth.getUser();
    if (!user) return json({ error: "Faça login novamente." }, 401);
    const { data: podeVer } = await usuario.rpc("has_permission", { _permission: "emails_automaticos.visualizar" });
    if (!podeVer) return json({ error: "Sem permissão." }, 403);

    if (body.acao === "status") {
      return json({ configurado: !!RESEND_KEY, remetente: REMETENTE });
    }

    if (body.acao === "teste") {
      const { data: podeEditar } = await usuario.rpc("has_permission", { _permission: "emails_automaticos.editar" });
      if (!podeEditar) return json({ error: "Sem permissão." }, 403);
      const { data: perfil } = await admin.from("profiles").select("nome, email, company_id").eq("user_id", user.id).maybeSingle();
      const { data: empresa } = await admin.from("companies").select("name").eq("id", perfil?.company_id).maybeSingle();
      const para = [String(perfil?.email || user.email || "").toLowerCase()].filter(emailValido);
      const assunto = "Teste de e-mail do Atlas Control";
      const html = modelo(empresa?.name || "Atlas Control", "Tudo certo com os e-mails!",
        `<p style="margin:0">Olá, ${esc(perfil?.nome || "")}. Este é um e-mail de teste: os avisos automáticos do Atlas Control estão chegando na sua caixa de entrada.</p>`,
        { texto: "Abrir o Atlas Control", url: `${SITE}/dashboard` });
      const res = await enviar(para, assunto, html);
      if (perfil?.company_id) {
        await admin.from("emails_enviados").insert({
          company_id: perfil.company_id, tipo: "teste", referencia: crypto.randomUUID(), para, assunto, status: res.status, erro: res.erro || null,
        });
      }
      return json({ ...res, para });
    }

    return json({ error: "Ação desconhecida." }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
});
