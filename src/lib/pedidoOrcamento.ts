/**
 * Pedido de orçamento por link público (sem login).
 * A pessoa preenche o formulário em /pedir-orcamento/<código>; o pedido aparece em "Pedidos de orçamento".
 */
import { supabase } from "@/integrations/supabase/client";
import type { StatusTone } from "@/components/ui/status-dot";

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

export type FormPedido = {
  nome: string; empresa: string; documento: string; email: string; telefone: string;
  endereco: string; tipo: string; urgencia: Urgencia; descricao: string; aceite: boolean;
};

/** Confere o formulário antes de enviar. Devolve a primeira mensagem de erro (ou null). */
export function validarPedido(f: FormPedido): string | null {
  if (f.nome.trim().length < 2) return "Informe o seu nome.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return "Informe um e-mail válido.";
  if (f.telefone.replace(/\D/g, "").length < 10) return "Informe um telefone com DDD.";
  if (f.endereco.trim().length < 5) return "Informe o endereço onde o serviço será feito.";
  if (f.descricao.trim().length < 10) return "Conte com um pouco mais de detalhe o que você precisa.";
  if (!f.aceite) return "Confirme que a empresa pode usar seus dados para responder ao pedido.";
  return null;
}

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
  const { data, error } = await (supabase as any).rpc("enviar_pedido_orcamento", {
    p_token: token, p_nome: f.nome, p_empresa: f.empresa, p_documento: f.documento, p_email: f.email,
    p_telefone: f.telefone, p_endereco: f.endereco, p_tipo: f.tipo || null, p_urgencia: f.urgencia,
    p_descricao: f.descricao, p_fotos: fotos,
  });
  if (error) throw new Error(error.message || "Não foi possível enviar. Tente de novo.");
  return data as { codigo: string };
}
