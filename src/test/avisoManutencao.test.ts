import { describe, expect, it } from "vitest";
import { dataPorExtenso, horario, mensagemPadrao, quandoTexto, quebrarTexto, textoWhatsApp, type Aviso } from "@/lib/avisoManutencao";

describe("datas e horários", () => {
  it("data por extenso", () => {
    expect(dataPorExtenso("2026-12-12")).toBe("Sábado, 12 de dezembro");
    expect(dataPorExtenso("")).toBe("");
  });
  it("horário", () => {
    expect(horario("08:00", "12:30")).toBe("das 8h às 12h30");
    expect(horario("14:00", "")).toBe("a partir das 14h");
    expect(horario("", "")).toBe("");
  });
  it("quando", () => {
    expect(quandoTexto({ data: "2026-12-11", inicio: "08:00", fim: "12:00" })).toBe("Sexta-feira, 11 de dezembro · das 8h às 12h");
  });
});

describe("mensagemPadrao", () => {
  it("pelo equipamento ou tipo", () => {
    expect(mensagemPadrao("Outros", "Elevador social 1")).toMatch(/escadas/);
    expect(mensagemPadrao("Hidráulica", null)).toMatch(/falta de água/);
    expect(mensagemPadrao(null, "Bomba de recalque 2")).toMatch(/falta de água/);
    expect(mensagemPadrao("Elétrica", null)).toMatch(/falta de energia/);
    expect(mensagemPadrao("Climatização", null)).toMatch(/ar-condicionado/);
    expect(mensagemPadrao(null, null)).toMatch(/barulho/);
  });
});

describe("textoWhatsApp", () => {
  it("monta a mensagem sem linhas vazias sobrando", () => {
    const a: Aviso = { titulo: "Manutenção do elevador social 1", data: "2026-12-11", inicio: "08:00", fim: "12:00", local: "Edifício Aurora", mensagem: "Use as escadas.", contato: "(61) 99999-0000", organizacao: "Condomínio Aurora", prestadora: "APA" };
    expect(textoWhatsApp(a)).toBe(
      "🔧 *AVISO DE MANUTENÇÃO*\n*Manutenção do elevador social 1*\n\n📅 Sexta-feira, 11 de dezembro · das 8h às 12h\n📍 Edifício Aurora\n\nUse as escadas.\n\nPedimos desculpas pelo transtorno.\nDúvidas: (61) 99999-0000\n— Condomínio Aurora",
    );
  });
});

describe("quebrarTexto", () => {
  it("quebra pela largura medida", () => {
    const medir = (s: string) => s.length; // 1 por letra
    expect(quebrarTexto("um dois três quatro", 8, medir)).toEqual(["um dois", "três", "quatro"]);
    expect(quebrarTexto("palavragigante x", 5, medir)).toEqual(["palavragigante", "x"]);
    expect(quebrarTexto("a\n\nb", 10, medir)).toEqual(["a", "", "b"]);
  });
});
