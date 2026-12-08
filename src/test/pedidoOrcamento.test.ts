import { describe, expect, it } from "vitest";
import {
  FORM_VAZIO, enderecoEmLinha, etapasDoPedido, type AcompanhamentoPedido, prioridadeDaUrgencia, telefoneWhatsApp, validarPedido, type FormPedido,
} from "@/lib/pedidoOrcamento";
import { cnpjValido, cpfValido, mascaraCep, mascaraCnpj, mascaraCpf, mascaraTelefone } from "@/lib/formatosBR";

const ok: FormPedido = {
  ...FORM_VAZIO,
  nome: "Carlos Souza", email: "carlos@teste.com", telefone: "(61) 99999-0000",
  cep: "70297-400", logradouro: "SQS 308 Bloco A", numero: "10", bairro: "Asa Sul", cidade: "Brasília", uf: "DF",
  descricao: "Instalar dois aparelhos de ar", aceite: true,
};
const hoje = new Date("2026-12-08T12:00:00");

describe("pedido de orçamento", () => {
  it("aceita um formulário completo", () => {
    expect(validarPedido(ok, hoje)).toEqual({});
  });

  it("aponta cada campo com problema", () => {
    const e = validarPedido({ ...FORM_VAZIO }, hoje);
    expect(Object.keys(e).sort()).toEqual(["aceite", "bairro", "cep", "cidade", "descricao", "email", "logradouro", "nome", "numero", "telefone", "uf"].sort());
  });

  it("exige empresa e confere CNPJ para pessoa jurídica", () => {
    const e = validarPedido({ ...ok, tipo_pessoa: "juridica", documento: "11.111.111/1111-11" }, hoje);
    expect(e.empresa).toBeTruthy();
    expect(e.documento).toMatch(/CNPJ/);
    expect(validarPedido({ ...ok, tipo_pessoa: "juridica", empresa: "Cond. Sol", documento: "11.222.333/0001-81" }, hoje)).toEqual({});
  });

  it("confere o CPF só se for informado", () => {
    expect(validarPedido({ ...ok, documento: "123.456.789-00" }, hoje).documento).toMatch(/CPF/);
    expect(validarPedido({ ...ok, documento: "529.982.247-25" }, hoje)).toEqual({});
  });

  it("aceita 'sem número' e recusa data no passado", () => {
    expect(validarPedido({ ...ok, numero: "", sem_numero: true }, hoje)).toEqual({});
    expect(validarPedido({ ...ok, prazo_desejado: "2026-12-01" }, hoje).prazo_desejado).toBeTruthy();
    expect(validarPedido({ ...ok, prazo_desejado: "2026-12-20" }, hoje)).toEqual({});
  });

  it("monta o endereço em uma linha", () => {
    expect(enderecoEmLinha({ endereco: "", logradouro: "SQS 308 Bloco A", numero: "10", complemento: "apto 101", bairro: "Asa Sul", cidade: "Brasília", uf: "DF", cep: "70297400" }))
      .toBe("SQS 308 Bloco A, 10, apto 101 — Asa Sul, Brasília/DF — CEP 70297-400");
    expect(enderecoEmLinha({ endereco: "Rua antiga, 1", logradouro: null, numero: null, complemento: null, bairro: null, cidade: null, uf: null, cep: null }))
      .toBe("Rua antiga, 1");
  });

  it("monta o número do WhatsApp", () => {
    expect(telefoneWhatsApp("(61) 99999-0000")).toBe("5561999990000");
    expect(telefoneWhatsApp("+55 61 99999-0000")).toBe("5561999990000");
    expect(telefoneWhatsApp("")).toBe("");
  });

  it("converte urgência em prioridade da O.S.", () => {
    expect(prioridadeDaUrgencia("urgente")).toBe("Alta");
    expect(prioridadeDaUrgencia("normal")).toBe("Média");
    expect(prioridadeDaUrgencia("sem_pressa")).toBe("Baixa");
  });
});

describe("formatos brasileiros", () => {
  it("aplica máscaras", () => {
    expect(mascaraTelefone("61999990000")).toBe("(61) 99999-0000");
    expect(mascaraTelefone("6133334444")).toBe("(61) 3333-4444");
    expect(mascaraCep("70297400")).toBe("70297-400");
    expect(mascaraCpf("52998224725")).toBe("529.982.247-25");
    expect(mascaraCnpj("11222333000181")).toBe("11.222.333/0001-81");
  });
  it("valida CPF e CNPJ", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("111.111.111-11")).toBe(false);
    expect(cnpjValido("11.222.333/0001-81")).toBe(true);
    expect(cnpjValido("11.222.333/0001-80")).toBe(false);
  });
});


describe("acompanhamento do pedido", () => {
  const agora = new Date("2026-12-10T12:00:00Z");
  const base: AcompanhamentoPedido = {
    codigo: "PO-0001", status: "novo", criado_em: "2026-12-08T12:00:00Z", atualizado_em: "2026-12-08T12:00:00Z",
    nome: "Carlos", descricao: "x", tipo_servico: null, local: null, motivo_descarte: null,
    empresa: { nome: "APA", logo_url: null, telefone: null }, os: null, orcamento: null,
  };
  const orc = { caminho: "/orcamento/t", total: 1000, enviado_em: "2026-12-09T12:00:00Z", expira_em: "2026-12-30T12:00:00Z", respondido_em: null, decisao: null };
  const atual = (a: AcompanhamentoPedido) => etapasDoPedido(a, agora).filter((e) => e.atual).map((e) => e.titulo);

  it("começa preparando o orçamento", () => {
    expect(atual(base)).toEqual(["Preparando o orçamento"]);
  });
  it("mostra orçamento pronto para responder", () => {
    expect(atual({ ...base, status: "enviado", orcamento: orc })).toEqual(["Orçamento pronto"]);
  });
  it("aprovado e em execução", () => {
    const a = { ...base, status: "aprovado" as const, orcamento: { ...orc, respondido_em: "2026-12-09T15:00:00Z", decisao: "aprovado" as const },
      os: { codigo: "OS-1", status: "Em execução", inicio: null, prazo: null, concluida_em: null } };
    const e = etapasDoPedido(a, agora);
    expect(e.find((x) => x.titulo === "Orçamento aprovado")?.feita).toBe(true);
    expect(atual(a)).toEqual(["Serviço em andamento"]);
  });
  it("concluído", () => {
    const a = { ...base, status: "aprovado" as const, orcamento: { ...orc, respondido_em: "2026-12-09T15:00:00Z", decisao: "aprovado" as const },
      os: { codigo: "OS-1", status: "Concluída", inicio: null, prazo: null, concluida_em: "2026-12-10T10:00:00Z" } };
    expect(etapasDoPedido(a, agora).every((x) => x.feita)).toBe(true);
  });
  it("recusado e descartado encerram a linha do tempo", () => {
    const r = etapasDoPedido({ ...base, status: "recusado", orcamento: { ...orc, respondido_em: "2026-12-09T15:00:00Z", decisao: "reprovado" } }, agora);
    expect(r[r.length - 1]).toMatchObject({ titulo: "Orçamento recusado", problema: true });
    const d = etapasDoPedido({ ...base, status: "descartado", motivo_descarte: "Fora da área" }, agora);
    expect(d[d.length - 1]).toMatchObject({ titulo: "Pedido não atendido", detalhe: "Fora da área" });
  });
  it("avisa quando o prazo de resposta passou", () => {
    const v = etapasDoPedido({ ...base, status: "enviado", orcamento: { ...orc, expira_em: "2026-12-09T13:00:00Z" } }, agora);
    expect(v.find((x) => x.titulo === "Orçamento pronto")?.problema).toBe(true);
  });
});
