import { describe, expect, it } from "vitest";
import { agruparPorDia, rotuloDia, semResposta, textoAcesso, type ItemAgenda } from "@/lib/agendaCliente";

const hoje = new Date(2026, 11, 8, 10, 0); // terça, 08/12/2026
const item = (id: string, data: string, acesso: ItemAgenda["acesso"] = null): ItemAgenda =>
  ({ tipo: "preventiva", id, codigo: id, titulo: "x", data, unidade: "A", local: "", status: "Não Iniciada", acesso });

describe("rotuloDia", () => {
  it("hoje, amanhã e dia da semana", () => {
    expect(rotuloDia("2026-12-08", hoje)).toBe("Hoje");
    expect(rotuloDia("2026-12-09", hoje)).toBe("Amanhã");
    expect(rotuloDia("2026-12-11", hoje)).toBe("Sex, 11/12");
    expect(rotuloDia("2027-01-04", hoje)).toBe("Seg, 04/01");
  });
});

describe("agruparPorDia", () => {
  it("agrupa e ordena por data", () => {
    const g = agruparPorDia([item("b", "2026-12-11"), item("a", "2026-12-09"), item("c", "2026-12-11")], hoje);
    expect(g.map((x) => [x.rotulo, x.itens.map((i) => i.id)])).toEqual([["Amanhã", ["a"]], ["Sex, 11/12", ["b", "c"]]]);
  });
});

describe("textoAcesso", () => {
  it("as três situações", () => {
    expect(textoAcesso(null)).toEqual({ texto: "Aguardando confirmação", tom: "apagado" });
    expect(textoAcesso({ situacao: "confirmado", sugestao: null, observacao: null, nome: "Rita", respondido_em: "" }).texto).toBe("Acesso confirmado por Rita");
    expect(textoAcesso({ situacao: "outro_horario", sugestao: "sexta à tarde", observacao: null, nome: null, respondido_em: "" }))
      .toEqual({ texto: "Pediu outro horário: sexta à tarde", tom: "atencao" });
  });
  it("conta os sem resposta", () => {
    expect(semResposta([item("a", "2026-12-09"), item("b", "2026-12-10", { situacao: "confirmado", sugestao: null, observacao: null, nome: null, respondido_em: "" })])).toBe(1);
  });
});
