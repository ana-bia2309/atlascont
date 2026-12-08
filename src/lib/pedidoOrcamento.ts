/**
 * Pedido de orçamento por link público (sem login).
 * A pessoa preenche o formulário em /pedir-orcamento/<código>; o pedido aparece em "Pedidos de orçamento".
 */
import { supabase } from "@/integrations/supabase/client";
import type { StatusTone } from "@/components/ui/status-dot";
import { cnpjValido, cpfValido, soDigitos, UFS } from "@/lib/formatosBR";

export type StatusPedido = "novo" | "em_orcamento" | "enviado" | "aprovado" | "recusado" | "descartado";
export type Urgencia = "sem_pressa" | "normal" | "urgente";

export type PedidoOrcamento = {
  id: string;
  codigo: string;
  nome: string;
  empresa_cliente: string | null;
  documento: string | null;
  email: string;
  telefone: string;
  endereco: string;
  tipo_servico: string | null;
  urgencia: Urgencia;
  descricao: string;
  fotos: string[];
  status: StatusPedido;
  os_id: string | null;
  observacao_interna: string | null;
  motivo_descarte: string | null;
  tipo_pessoa?: "fisica" | "juridica" | null;
  cep?: string | null;
  logradouro?: string | null;
  numero?: string | null;
  complemento?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  uf?: string | null;
  tipo_imovel?: string | null;
  contato_preferido?: Contato | null;
  periodo_visita?: Periodo[];
  prazo_desejado?: string | null;
  acompanhamento_token?: string;
  created_at: string;
  atualizado_em: string;
};

export const STATUS_PEDIDO: Record<StatusPedido, { rotulo: string; tom: StatusTone; explicacao: string }> = {
  novo: { rotulo: "Novo", tom: "atencao", explicacao: "Ainda ninguém abriu a O.S." },
  em_orcamento: { rotulo: "Montando orçamento", tom: "info", explicacao: "A O.S. foi criada; falta enviar o orçamento" },
  enviado: { rotulo: "Orçamento enviado", tom: "roxo", explicacao: "Aguardando o cliente aprovar ou recusar" },
  aprovado: { rotulo: "Aprovado", tom: "sucesso", explicacao: "O cliente aprovou o orçamento" },
  recusado: { rotulo: "Recusado", tom: "perigo", explicacao: "O cliente recusou o orçamento" },
  descartado: { rotulo: "Descartado", tom: "apagado", explicacao: "A empresa não vai atender" },
};

export const URGENCIA: Record<Urgencia, string> = {
  sem_pressa: "Sem pressa",
  normal: "Normal",
  urgente: "Urgente",
};

/** Prioridade da O.S. a partir da urgência informada por quem pediu */
export const prioridadeDaUrgencia = (u: Urgencia) => (u === "urgente" ? "Alta" : u === "sem_pressa" ? "Baixa" : "Média");

export const TIPOS_SERVICO = ["Climatização", "Elétrica", "Hidráulica", "Civil", "Outros"];
export const TIPOS_IMOVEL = ["Casa", "Apartamento", "Condomínio", "Comercial", "Indústria", "Órgão público"];

export type Contato = "whatsapp" | "ligacao" | "email";
export const CONTATO: Record<Contato, string> = { whatsapp: "WhatsApp", ligacao: "Ligação", email: "E-mail" };

export type Periodo = "manha" | "tarde" | "sabado";
export const PERIODO: Record<Periodo, string> = { manha: "Manhã", tarde: "Tarde", sabado: "Sábado" };

export type FormPedido = {
  tipo_pessoa: "fisica" | "juridica";
  nome: string; empresa: string; documento: string; email: string; telefone: string;
  contato_preferido: Contato;
  cep: string; logradouro: string; numero: string; sem_numero: boolean; complemento: string;
  bairro: string; cidade: string; uf: string; tipo_imovel: string;
  tipo: string; urgencia: Urgencia; descricao: string;
  periodo_visita: Periodo[]; prazo_desejado: string;
  aceite: boolean;
};

export const FORM_VAZIO: FormPedido = {
  tipo_pessoa: "fisica", nome: "", empresa: "", documento: "", email: "", telefone: "", contato_preferido: "whatsapp",
  cep: "", logradouro: "", numero: "", sem_numero: false, complemento: "", bairro: "", cidade: "", uf: "", tipo_imovel: "",
  tipo: "", urgencia: "normal", descricao: "", periodo_visita: [], prazo_desejado: "", aceite: false,
};

export type ErrosPedido = Partial<Record<keyof FormPedido, string>>;

/** Confere o formulário antes de enviar. Devolve os erros por campo (vazio = tudo certo). */
export function validarPedido(f: FormPedido, hoje: Date = new Date()): ErrosPedido {
  const e: ErrosPedido = {};
  if (f.nome.trim().length < 2) e.nome = "Informe o seu nome.";
  if (f.tipo_pessoa === "juridica" && f.empresa.trim().length < 2) e.empresa = "Informe o nome da empresa ou do condomínio.";
  const doc = soDigitos(f.documento);
  if (doc) {
    if (f.tipo_pessoa === "fisica" && !cpfValido(doc)) e.documento = "CPF inválido. Confira os números.";
    if (f.tipo_pessoa === "juridica" && !cnpjValido(doc)) e.documento = "CNPJ inválido. Confira os números.";
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = "Informe um e-mail válido.";
  const tel = soDigitos(f.telefone);
  if (tel.length < 10 || tel.length > 11) e.telefone = "Informe o telefone com DDD.";
  if (soDigitos(f.cep).length !== 8) e.cep = "Informe o CEP com 8 números.";
  if (f.logradouro.trim().length < 3) e.logradouro = "Informe a rua.";
  if (!f.sem_numero && !f.numero.trim()) e.numero = "Informe o número.";
  if (f.bairro.trim().length < 2) e.bairro = "Informe o bairro.";
  if (f.cidade.trim().length < 2) e.cidade = "Informe a cidade.";
  if (!UFS.includes(f.uf.trim().toUpperCase())) e.uf = "Escolha a UF.";
  if (f.descricao.trim().length < 10) e.descricao = "Conte com um pouco mais de detalhe o que você precisa.";
  if (f.prazo_desejado) {
    const d = new Date(`${f.prazo_desejado}T23:59:59`);
    if (isNaN(d.getTime()) || d < hoje) e.prazo_desejado = "Escolha uma data a partir de hoje.";
  }
  if (!f.aceite) e.aceite = "Confirme que a empresa pode usar seus dados para responder ao pedido.";
  return e;
}

/** Endereço numa linha, como aparece na O.S. */
export function enderecoEmLinha(p: Pick<PedidoOrcamento, "endereco" | "logradouro" | "numero" | "complemento" | "bairro" | "cidade" | "uf" | "cep">): string {
  if (!p.logradouro) return p.endereco;
  const cep = soDigitos(p.cep || "");
  return `${[p.logradouro, p.numero, p.complemento].filter(Boolean).join(", ")} — ${p.bairro}, ${p.cidade}/${p.uf}${cep.length === 8 ? ` — CEP ${cep.slice(0, 5)}-${cep.slice(5)}` : ""}`;
}

/** Link do Google Maps para o endereço */
export const linkMapa = (endereco: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(endereco)}`;

/** (61) 99999-0000 → 5561999990000, para abrir o WhatsApp */
export function telefoneWhatsApp(tel: string): string {
  const d = tel.replace(/\D/g, "");
  if (!d) return "";
  return d.length <= 11 ? `55${d}` : d;
}

export const empresaDoLink = async (token: string) => {
  const { data, error } = await (supabase as any).rpc("pedido_orcamento_empresa", { p_token: token });
  if (error) throw new Error(error.message);
  return data as { nome: string; logo_url: string | null; telefone: string | null } | null;
};

export async function enviarPedido(token: string, f: FormPedido, fotos: string[]) {
  const { aceite: _a, sem_numero, ...dados } = f;
  const { data, error } = await (supabase as any).rpc("enviar_pedido_orcamento_v2", {
    p_token: token,
    p_dados: { ...dados, numero: sem_numero ? "S/N" : f.numero, empresa: f.tipo_pessoa === "juridica" ? f.empresa : "", uf: f.uf.toUpperCase() },
    p_fotos: fotos,
  });
  if (error) throw new Error(error.message || "Não foi possível enviar. Tente de novo.");
  return data as { codigo: string; acompanhamento: string };
}

// ─── Acompanhamento sem cadastro ────────────────────────────────────────────

export type AcompanhamentoPedido = {
  codigo: string;
  status: StatusPedido;
  criado_em: string;
  atualizado_em: string;
  nome: string;
  descricao: string;
  tipo_servico: string | null;
  local: string | null;
  motivo_descarte: string | null;
  empresa: { nome: string; logo_url: string | null; telefone: string | null };
  os: { codigo: string; status: string | null; inicio: string | null; prazo: string | null; concluida_em: string | null } | null;
  orcamento: {
    caminho: string; total: number; enviado_em: string; expira_em: string;
    respondido_em: string | null; decisao: "aprovado" | "reprovado" | null;
  } | null;
};

export const acompanharPedido = async (token: string) => {
  const { data, error } = await (supabase as any).rpc("pedido_orcamento_acompanhar", { p_token: token });
  if (error) throw new Error(error.message);
  return data as AcompanhamentoPedido | null;
};

export type EtapaPedido = { titulo: string; detalhe?: string; quando?: string | null; feita: boolean; atual: boolean; problema?: boolean };

/** Linha do tempo do pedido, do jeito que quem pediu entende */
export function etapasDoPedido(a: AcompanhamentoPedido, agora: Date = new Date()): EtapaPedido[] {
  const orc = a.orcamento;
  const decisao = orc?.respondido_em ? orc.decisao : null;
  const osStatus = (a.os?.status || "").toLowerCase();
  const concluida = osStatus.startsWith("conclu");
  const emAndamento = !concluida && !!a.os && /execu|andamento|aguardando material/.test(osStatus);
  const vencido = !!orc && !orc.respondido_em && new Date(orc.expira_em).getTime() < agora.getTime();

  const etapas: EtapaPedido[] = [
    { titulo: "Pedido recebido", quando: a.criado_em, feita: true, atual: false },
    {
      titulo: "Preparando o orçamento",
      detalhe: !orc && a.status !== "descartado" ? "A equipe está analisando o que você pediu." : undefined,
      feita: !!orc, atual: !orc && a.status !== "descartado",
    },
  ];
  if (a.status === "descartado") {
    etapas.push({ titulo: "Pedido não atendido", detalhe: a.motivo_descarte || "A empresa não vai poder atender este pedido.", feita: true, atual: true, problema: true });
    return etapas;
  }
  etapas.push({
    titulo: "Orçamento pronto",
    detalhe: orc && !orc.respondido_em ? (vencido ? "O prazo para responder passou. Peça um novo orçamento à empresa." : "Veja os valores e aprove ou recuse.") : undefined,
    quando: orc?.enviado_em, feita: !!orc, atual: !!orc && !orc.respondido_em, problema: vencido,
  });
  if (decisao === "reprovado") {
    etapas.push({ titulo: "Orçamento recusado", quando: orc?.respondido_em, feita: true, atual: true, problema: true });
    return etapas;
  }
  etapas.push({ titulo: "Orçamento aprovado", quando: decisao === "aprovado" ? orc?.respondido_em : null, feita: decisao === "aprovado", atual: false });
  etapas.push({ titulo: "Serviço em andamento", feita: emAndamento || concluida, atual: decisao === "aprovado" && !concluida });
  etapas.push({ titulo: "Serviço concluído", quando: a.os?.concluida_em, feita: concluida, atual: concluida });
  return etapas;
}

// Pedidos feitos neste aparelho (para a pessoa achar o acompanhamento depois)
type PedidoSalvo = { codigo: string; token: string; criado_em: string };
const chaveMeus = (linkEmpresa: string) => `pedidos-orcamento-meus:${linkEmpresa}`;

export function meusPedidos(linkEmpresa: string): PedidoSalvo[] {
  try { return JSON.parse(localStorage.getItem(chaveMeus(linkEmpresa)) || "[]"); } catch { return []; }
}
export function guardarMeuPedido(linkEmpresa: string, p: PedidoSalvo) {
  try {
    const lista = [p, ...meusPedidos(linkEmpresa).filter((x) => x.token !== p.token)].slice(0, 10);
    localStorage.setItem(chaveMeus(linkEmpresa), JSON.stringify(lista));
  } catch { /* navegador sem armazenamento */ }
}
