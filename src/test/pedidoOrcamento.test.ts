import { describe, expect, it } from "vitest";
import { prioridadeDaUrgencia, telefoneWhatsApp, validarPedido, type FormPedido } from "@/lib/pedidoOrcamento";

const ok: FormPedido = {
  nome: "Carlos", empresa: "", documento: "", email: "carlos@teste.com", telefone: "(61) 99999-0000",
  endereco: "Rua A, 10", tipo: "", urgencia: "normal", descricao: "Instalar dois aparelhos de ar", aceite: true,
};

describe("pedido de orçamento", () => {
  it("valida o formulário", () => {
    expect(validarPedido(ok)).toBeNull();
    expect(validarPedido({ ...ok, email: "carlos" })).toMatch(/e-mail/);
    expect(validarPedido({ ...ok, telefone: "9999-0000" })).toMatch(/DDD/);
    expect(validarPedido({ ...ok, descricao: "ar" })).toMatch(/detalhe/);
    expect(validarPedido({ ...ok, aceite: false })).toMatch(/Confirme/);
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
