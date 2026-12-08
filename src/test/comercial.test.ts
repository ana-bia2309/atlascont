import { describe, expect, it } from "vitest";
import { agruparClientes, chaveCliente, resumirOrcamentos, situacaoOrcamento, ultimosEnvios, type LinkOrcamento } from "@/lib/comercial";
import type { PedidoOrcamento } from "@/lib/pedidoOrcamento";

const agora = new Date("2026-12-10T12:00:00Z");
const link = (p: Partial<LinkOrcamento>): LinkOrcamento => ({
  id: Math.random().toString(36), token: "t", os_id: "os1", created_at: "2026-12-05T12:00:00Z", expira_em: "2026-12-20T12:00:00Z",
  revogado: false, total_enviado: 1000, respondido_em: null, decisao: null, cliente_nome: null, cliente_documento: null, justificativa: null, ...p,
});
const pedido = (p: Partial<PedidoOrcamento>): PedidoOrcamento => ({
  id: Math.random().toString(36), codigo: "PO-0001", nome: "Carlos Souza", empresa_cliente: null, documento: null,
  email: "carlos@x.com", telefone: "(61) 99999-0000", endereco: "Rua A", tipo_servico: null, urgencia: "normal",
  descricao: "x", fotos: [], status: "novo", os_id: null, observacao_interna: null, motivo_descarte: null,
  created_at: "2026-12-01T12:00:00Z", atualizado_em: "2026-12-01T12:00:00Z", ...p,
});

describe("orçamentos enviados", () => {
  it("classifica a situação", () => {
    expect(situacaoOrcamento(link({}), agora)).toBe("aguardando");
    expect(situacaoOrcamento(link({ expira_em: "2026-12-09T12:00:00Z" }), agora)).toBe("vencido");
    expect(situacaoOrcamento(link({ respondido_em: "2026-12-06T12:00:00Z", decisao: "aprovado" }), agora)).toBe("aprovado");
    expect(situacaoOrcamento(link({ respondido_em: "2026-12-06T12:00:00Z", decisao: "reprovado" }), agora)).toBe("recusado");
  });

  it("fica só com o envio mais recente de cada O.S.", () => {
    const l = ultimosEnvios([
      link({ os_id: "a", created_at: "2026-12-01T00:00:00Z" }),
      link({ os_id: "a", created_at: "2026-12-03T00:00:00Z" }),
      link({ os_id: "b", created_at: "2026-12-04T00:00:00Z", revogado: true }),
      // excluído: o envio antigo (já respondido) não volta para a lista
      link({ os_id: "c", created_at: "2026-12-01T00:00:00Z", respondido_em: "2026-12-02T00:00:00Z", decisao: "reprovado" }),
      link({ os_id: "c", created_at: "2026-12-05T00:00:00Z", revogado: true }),
    ]);
    expect(l).toHaveLength(1);
    expect(l[0].created_at).toBe("2026-12-03T00:00:00Z");
  });

  it("resume valores e taxa de aprovação", () => {
    const r = resumirOrcamentos([
      link({ total_enviado: 1000 }),
      link({ total_enviado: 2000, respondido_em: "2026-12-05T18:00:00Z", decisao: "aprovado" }),
      link({ total_enviado: 500, respondido_em: "2026-12-06T12:00:00Z", decisao: "reprovado" }),
      link({ total_enviado: 300, expira_em: "2026-12-09T00:00:00Z" }),
    ], agora);
    expect(r.grupos.aguardando).toEqual({ quantidade: 1, total: 1000 });
    expect(r.grupos.aprovado.total).toBe(2000);
    expect(r.grupos.vencido.quantidade).toBe(1);
    expect(r.taxaAprovacao).toBe(50);
    expect(r.tempoMedioRespostaHoras).toBe(15);
  });
});

describe("clientes", () => {
  it("identifica o cliente por documento, e-mail ou telefone", () => {
    expect(chaveCliente({ documento: "529.982.247-25", email: "a@b.com" })).toBe("doc:52998224725");
    expect(chaveCliente({ email: " A@B.com " })).toBe("email:a@b.com");
    expect(chaveCliente({ telefone: "+55 (61) 99999-0000" })).toBe("tel:61999990000");
  });

  it("junta pedidos e orçamentos do mesmo cliente", () => {
    const c = agruparClientes(
      [
        pedido({ codigo: "PO-0001", os_id: "os1" }),
        pedido({ codigo: "PO-0002", email: "CARLOS@x.com", created_at: "2026-12-04T12:00:00Z", telefone: "(61) 98888-0000" }),
        pedido({ codigo: "PO-0003", nome: "Ana", email: "ana@y.com" }),
      ],
      [
        link({ os_id: "os1", total_enviado: 2500, respondido_em: "2026-12-06T12:00:00Z", decisao: "aprovado", cliente_nome: "Carlos S." }),
        link({ os_id: "os9", cliente_nome: "Condomínio Sol", cliente_documento: "11.222.333/0001-81", respondido_em: "2026-12-07T12:00:00Z", decisao: "reprovado" }),
        link({ os_id: "os8" }), // sem pedido e sem resposta: não entra
      ],
    );
    expect(c).toHaveLength(3);
    const carlos = c.find((x) => x.email === "carlos@x.com")!;
    expect(carlos.pedidos).toHaveLength(2);
    expect(carlos.telefone).toBe("(61) 98888-0000"); // dado mais recente
    expect(carlos).toMatchObject({ aprovados: 1, valorAprovado: 2500 });
    expect(c[0].nome).toBe("Condomínio Sol"); // contato mais recente primeiro
  });
});
