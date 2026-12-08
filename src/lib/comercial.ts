/**
 * Comercial — contas dos orçamentos enviados por link e da lista de clientes.
 * Sem banco: recebe as listas já carregadas (testável).
 */
import type { StatusTone } from "@/components/ui/status-dot";
import { soDigitos } from "@/lib/formatosBR";
import { enderecoEmLinha, type PedidoOrcamento } from "@/lib/pedidoOrcamento";

export type LinkOrcamento = {
  id: string;
  token: string;
  os_id: string;
  created_at: string;
  expira_em: string;
  revogado: boolean;
  total_enviado: number | null;
  respondido_em: string | null;
  decisao: "aprovado" | "reprovado" | null;
  cliente_nome: string | null;
  cliente_documento: string | null;
  justificativa: string | null;
};

export type SituacaoOrcamento = "aguardando" | "aprovado" | "recusado" | "vencido";

export const SITUACAO_ORCAMENTO: Record<SituacaoOrcamento, { rotulo: string; tom: StatusTone }> = {
  aguardando: { rotulo: "Aguardando resposta", tom: "atencao" },
  aprovado: { rotulo: "Aprovado", tom: "sucesso" },
  recusado: { rotulo: "Recusado", tom: "perigo" },
  vencido: { rotulo: "Vencido sem resposta", tom: "apagado" },
};

export function situacaoOrcamento(l: Pick<LinkOrcamento, "respondido_em" | "decisao" | "expira_em">, agora: Date = new Date()): SituacaoOrcamento {
  if (l.respondido_em) return l.decisao === "aprovado" ? "aprovado" : "recusado";
  return new Date(l.expira_em).getTime() < agora.getTime() ? "vencido" : "aguardando";
}

/**
 * Só o envio mais recente de cada O.S. conta (um link novo substitui o anterior).
 * Se o mais recente foi cancelado ou excluído, a O.S. sai da lista (um envio antigo não volta a aparecer).
 */
export function ultimosEnvios<T extends Pick<LinkOrcamento, "os_id" | "created_at" | "revogado">>(links: T[]): T[] {
  const porOs = new Map<string, T>();
  for (const l of links) {
    const atual = porOs.get(l.os_id);
    if (!atual || l.created_at > atual.created_at) porOs.set(l.os_id, l);
  }
  return Array.from(porOs.values()).filter((l) => !l.revogado).sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export type ResumoOrcamentos = {
  grupos: Record<SituacaoOrcamento, { quantidade: number; total: number }>;
  /** Aprovados ÷ respondidos */
  taxaAprovacao: number | null;
  /** Horas, em média, entre enviar e o cliente responder */
  tempoMedioRespostaHoras: number | null;
};

export function resumirOrcamentos(links: LinkOrcamento[], agora: Date = new Date()): ResumoOrcamentos {
  const grupos = {
    aguardando: { quantidade: 0, total: 0 }, aprovado: { quantidade: 0, total: 0 },
    recusado: { quantidade: 0, total: 0 }, vencido: { quantidade: 0, total: 0 },
  };
  const tempos: number[] = [];
  for (const l of links) {
    const s = situacaoOrcamento(l, agora);
    grupos[s].quantidade++;
    grupos[s].total += Number(l.total_enviado || 0);
    if (l.respondido_em) tempos.push((new Date(l.respondido_em).getTime() - new Date(l.created_at).getTime()) / 3600_000);
  }
  const respondidos = grupos.aprovado.quantidade + grupos.recusado.quantidade;
  return {
    grupos,
    taxaAprovacao: respondidos ? Math.round((grupos.aprovado.quantidade / respondidos) * 1000) / 10 : null,
    tempoMedioRespostaHoras: tempos.length ? tempos.reduce((a, b) => a + b, 0) / tempos.length : null,
  };
}

// ─── Clientes ───────────────────────────────────────────────────────────────

export type Cliente = {
  chave: string;
  nome: string;
  empresa: string | null;
  documento: string | null;
  email: string | null;
  telefone: string | null;
  cidade: string | null;
  endereco: string | null;
  pedidos: PedidoOrcamento[];
  orcamentos: (LinkOrcamento & { codigo_os?: string | null; titulo?: string | null })[];
  aprovados: number;
  valorAprovado: number;
  ultimoContato: string;
};

/** Mesma pessoa/empresa: pelo CPF/CNPJ; sem documento, pelo e-mail; sem e-mail, pelo telefone. */
export function chaveCliente(p: { documento?: string | null; email?: string | null; telefone?: string | null; nome?: string | null }): string {
  const doc = soDigitos(p.documento || "");
  if (doc.length === 11 || doc.length === 14) return `doc:${doc}`;
  const email = (p.email || "").trim().toLowerCase();
  if (email) return `email:${email}`;
  const tel = soDigitos(p.telefone || "");
  if (tel.length >= 10) return `tel:${tel.slice(-11)}`;
  return `nome:${(p.nome || "").trim().toLowerCase()}`;
}

/**
 * Monta a lista de clientes a partir dos pedidos de orçamento e dos orçamentos enviados.
 * Orçamentos de O.S. que vieram de um pedido entram no cliente desse pedido;
 * os demais entram pelo nome/documento de quem respondeu.
 */
export function agruparClientes(
  pedidos: PedidoOrcamento[],
  links: (LinkOrcamento & { codigo_os?: string | null; titulo?: string | null })[],
): Cliente[] {
  const clientes = new Map<string, Cliente>();
  const pedidoDaOs = new Map<string, string>();

  const garantir = (chave: string, base: Partial<Cliente>, quando: string, doPedido: boolean) => {
    if (base.email) base.email = base.email.trim().toLowerCase();
    let c = clientes.get(chave);
    if (!c) {
      c = {
        chave, nome: base.nome || "Sem nome", empresa: base.empresa ?? null, documento: base.documento ?? null,
        email: base.email ?? null, telefone: base.telefone ?? null, cidade: base.cidade ?? null, endereco: base.endereco ?? null,
        pedidos: [], orcamentos: [], aprovados: 0, valorAprovado: 0, ultimoContato: quando,
      };
      clientes.set(chave, c);
    } else {
      // completa o que faltar com o dado mais recente
      if (quando > c.ultimoContato) {
        c.ultimoContato = quando;
        if (doPedido || c.nome === "Sem nome") c.nome = base.nome || c.nome;
        c.telefone = base.telefone || c.telefone;
        c.email = base.email || c.email;
        c.endereco = base.endereco || c.endereco;
        c.cidade = base.cidade || c.cidade;
      }
      c.empresa = c.empresa || base.empresa || null;
      c.documento = c.documento || base.documento || null;
    }
    return c;
  };

  for (const p of pedidos) {
    const chave = chaveCliente(p);
    const c = garantir(chave, {
      nome: p.nome, empresa: p.empresa_cliente, documento: p.documento, email: p.email, telefone: p.telefone,
      cidade: p.cidade ? `${p.cidade}${p.uf ? `/${p.uf}` : ""}` : null, endereco: enderecoEmLinha(p) || null,
    }, p.created_at, true);
    c.pedidos.push(p);
    if (p.os_id) pedidoDaOs.set(p.os_id, chave);
  }

  for (const l of ultimosEnvios(links)) {
    let chave = pedidoDaOs.get(l.os_id);
    if (!chave) {
      if (!l.cliente_nome && !l.cliente_documento) continue; // ninguém respondeu e não veio de pedido: sem cliente conhecido
      chave = chaveCliente({ documento: l.cliente_documento, nome: l.cliente_nome });
    }
    const c = garantir(chave, { nome: l.cliente_nome || undefined, documento: l.cliente_documento }, l.respondido_em || l.created_at, false);
    c.orcamentos.push(l);
    if (l.respondido_em && l.decisao === "aprovado") {
      c.aprovados++;
      c.valorAprovado += Number(l.total_enviado || 0);
    }
  }

  return Array.from(clientes.values()).sort((a, b) => b.ultimoContato.localeCompare(a.ultimoContato));
}
